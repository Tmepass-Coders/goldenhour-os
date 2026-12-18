import { NextResponse } from 'next/server';
import { buildMockHandoverPacket } from '../../../lib/mockHandover';
import { requireOfficial } from '../../../lib/authServer';
import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';
import { rankHospitalsForCrash } from '../../../lib/routingEngine';
import type { TrafficRegime } from '../../../types';
import type {
  HospitalRow,
  IncidentRow,
  OverrideReasonCode,
} from '../../../types/db';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const VALID_TRAFFIC = new Set<TrafficRegime>(['FREE_FLOW', 'MODERATE', 'PEAK_CONGESTION']);
const OPEN_STATUSES = ['triaged', 'dispatched', 'en_route'];

export async function PATCH(request: Request) {
  const auth = await requireOfficial(request, ['dispatch']);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const incidentId = String(body?.incidentId ?? '');
  const action = body?.action;
  const version = body?.updatedAt;
  if (!UUID_REGEX.test(incidentId) || !['confirm', 'dismiss'].includes(action) ||
      typeof version !== 'string' || !Number.isFinite(Date.parse(version))) {
    return NextResponse.json({ error: 'Incident, review action, and displayed version are required.' }, { status: 400 });
  }

  const statuses = action === 'dismiss' ? ['triaged'] : OPEN_STATUSES;
  const { data, error } = await getSupabaseAdmin().from('incidents')
    .update({
      dispatcher_confirmation_required: false,
      dispatcher_reviewed_at: new Date().toISOString(),
      dispatcher_reviewed_by: auth.official.userId,
      ...(action === 'dismiss' ? { status: 'dismissed', selected_hospital_id: null } : {}),
    })
    .eq('id', incidentId)
    .eq('updated_at', version)
    .eq('dispatcher_confirmation_required', true)
    .in('status', statuses)
    .select('*')
    .maybeSingle();

  if (error) return NextResponse.json({ error: 'Unable to record dispatcher review.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'The report changed. Review its latest details.' }, { status: 409 });
  return NextResponse.json({ incident: data });
}

const VALID_OVERRIDE_REASONS = new Set<OverrideReasonCode>([
  'ROAD_BLOCKED',
  'HOSPITAL_DIVERSION_BY_PHONE',
  'CLINICIAN_DIRECTIVE',
  'AMBULANCE_PROXIMITY',
  'OTHER',
]);

export async function POST(request: Request) {
  try {
    const auth = await requireOfficial(request, ['dispatch']);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const incidentId = String(body?.incidentId ?? '');
    const hospitalId = String(body?.hospitalId ?? '');
    const trafficRegime = (body?.trafficRegime ?? 'MODERATE') as TrafficRegime;
    const overrideReasonCode = body?.overrideReasonCode
      ? (String(body.overrideReasonCode) as OverrideReasonCode)
      : null;
    const overrideNotes =
      typeof body?.overrideNotes === 'string' && body.overrideNotes.trim().length > 0
        ? body.overrideNotes.trim().slice(0, 300)
        : null;

    if (!UUID_REGEX.test(incidentId) || !UUID_REGEX.test(hospitalId)) {
      return NextResponse.json(
        { error: 'Valid UUIDs for incidentId and hospitalId are required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    if (!VALID_TRAFFIC.has(trafficRegime)) {
      return NextResponse.json({ error: 'Invalid traffic regime.' }, { status: 400 });
    }
    const { data: incident, error: incErr } = await supabase.from('incidents')
      .select('*').eq('id', incidentId).single();
    if (incErr || !incident) {
      return NextResponse.json({ error: 'Incident not found.' }, { status: 404 });
    }

    const typedIncident = incident as IncidentRow;
    if (typedIncident.dispatcher_confirmation_required !== false || !OPEN_STATUSES.includes(typedIncident.status)) {
      return NextResponse.json({ error: 'Dispatcher confirmation required for this open incident.' }, { status: 409 });
    }

    const { data: hospitals, error: hospErr } = await supabase.from('hospitals').select('*');
    if (hospErr || !hospitals?.length) {
      return NextResponse.json({ error: 'Failed to load hospitals.' }, { status: 500 });
    }
    const typedHospitals = hospitals as HospitalRow[];
    const targetHospital = typedHospitals.find((h) => h.id === hospitalId);

    if (!targetHospital) {
      return NextResponse.json({ error: 'Target hospital not found.' }, { status: 404 });
    }

    const decision = rankHospitalsForCrash({
      crashLat: typedIncident.crash_lat,
      crashLng: typedIncident.crash_lng,
      triageInput: {
        avpu: typedIncident.avpu,
        bleeding: typedIncident.bleeding,
        airway: typedIncident.airway,
        mechanism: typedIncident.mechanism,
      },
      hospitals: typedHospitals,
      trafficRegime,
    });

    const recommendedRow = decision.recommendedHospital.hospital as HospitalRow;
    const selectedEval = decision.rankedHospitals.find(
      (r) => (r.hospital as HospitalRow).id === hospitalId
    );
    const isOverride = recommendedRow.id !== targetHospital.id;

    // Human-in-the-loop governance: require an explicit reason code when overriding #1 recommendation
    if (isOverride) {
      if (!overrideReasonCode || !VALID_OVERRIDE_REASONS.has(overrideReasonCode)) {
        return NextResponse.json(
          {
            error:
              'Dispatching to a non-recommended hospital requires a valid overrideReasonCode (ROAD_BLOCKED, HOSPITAL_DIVERSION_BY_PHONE, CLINICIAN_DIRECTIVE, AMBULANCE_PROXIMITY, or OTHER).',
          },
          { status: 400 }
        );
      }
    }

    const etaMinutes =
      typeof body?.etaMinutes === 'number' && Number.isFinite(body.etaMinutes) && body.etaMinutes > 0
        ? Math.round(body.etaMinutes * 10) / 10
        : selectedEval?.travelEtaMin ?? 12;

    const dispatchedAtIso = new Date().toISOString();

    const mockPacket = buildMockHandoverPacket(typedIncident, targetHospital, dispatchedAtIso, selectedEval);

    const { data, error } = await supabase.rpc('commit_reviewed_dispatch', {
      p_incident_id: incidentId,
      p_expected_updated_at: typedIncident.updated_at,
      p_assignment: {
        selected_hospital_id: targetHospital.id,
        nearest_hospital_id: decision.nearestHospital.hospital.id,
        corridor_zone: decision.matchedZoneId ?? 'HAVERSINE_FALLBACK',
        recommended_etdc_min: selectedEval?.etdcMin ?? typedIncident.recommended_etdc_min,
        nearest_etdc_min: decision.nearestHospital.etdcMin,
        routing_snapshot: decision.rankedHospitals.slice(0, 6).map((item) => ({
          hospital_id: item.hospital.id,
          hospital_code: item.hospital.code,
          hospital_name: item.hospital.name,
          etdc_min: item.etdcMin,
          travel_eta_min: item.travelEtaMin,
          distance_km: item.distanceKm,
          capability_match: item.capabilityMatch,
        })),
      },
      p_eta_minutes: etaMinutes,
      p_packet: mockPacket,
      p_override: isOverride ? {
        dispatcher_user_id: auth.official.userId,
        recommended_hospital_id: recommendedRow.id,
        recommended_etdc_min: decision.recommendedHospital.etdcMin,
        chosen_etdc_min: selectedEval?.etdcMin ?? etaMinutes,
        reason_code: overrideReasonCode,
        notes: overrideNotes,
      } : null,
    });
    if (error) return NextResponse.json({ error: 'Unable to record dispatch and mock handover.' }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'The incident changed. Review it before dispatching.' }, { status: 409 });
    return NextResponse.json(data);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected dispatch error.' },
      { status: 500 }
    );
  }
}
