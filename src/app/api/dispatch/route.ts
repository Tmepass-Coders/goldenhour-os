import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../lib/authServer';
import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';
import { rankHospitalsForCrash } from '../../../lib/routingEngine';
import type { TrafficRegime } from '../../../types';
import type {
  DispatchOverrideRow,
  HospitalRow,
  IncidentRow,
  MockHandoverPacket,
  OverrideReasonCode,
} from '../../../types/db';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

    const [{ data: incident, error: incErr }, { data: hospitals, error: hospErr }] =
      await Promise.all([
        supabase.from('incidents').select('*').eq('id', incidentId).single(),
        supabase.from('hospitals').select('*'),
      ]);

    if (incErr || !incident) {
      return NextResponse.json({ error: 'Incident not found.' }, { status: 404 });
    }
    if (hospErr || !hospitals) {
      return NextResponse.json({ error: 'Failed to load hospitals.' }, { status: 500 });
    }

    const typedIncident = incident as IncidentRow;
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

    const mockPacket: MockHandoverPacket = {
      disclaimer:
        'PM-RAHAT-STYLE MOCK HANDOVER PACKET FOR PROTOTYPE DEMO — NOT CONNECTED TO OFFICIAL e-DAR OR NHA SYSTEMS.',
      packet_version: 'PM_RAHAT_MOCK_V1',
      incident_code: typedIncident.incident_code,
      crash_timestamp_utc: typedIncident.created_at,
      dispatched_at: dispatchedAtIso,
      crash_coordinates: {
        lat: typedIncident.crash_lat,
        lng: typedIncident.crash_lng,
      },
      location_label: typedIncident.location_label,
      triage_summary: {
        level: typedIncident.triage_level,
        score: typedIncident.triage_score,
        avpu: typedIncident.avpu,
        bleeding: typedIncident.bleeding,
        airway: typedIncident.airway,
        mechanism: typedIncident.mechanism,
        reasons: typedIncident.triage_reasons,
      },
      receiving_hospital: {
        code: targetHospital.code,
        name: targetHospital.name,
        sim_trauma_level: targetHospital.sim_trauma_level,
        effective_trauma_level:
          selectedEval?.effectiveTraumaLevel ?? targetHospital.sim_trauma_level,
        capability_downgraded: selectedEval?.capabilityDowngraded ?? false,
        missing_critical_assets: selectedEval?.missingCriticalAssets ?? [],
        sim_pm_rahat_status: targetHospital.sim_pm_rahat_status,
        status_label: 'SIMULATED',
      },
      mock_cashless_intake: {
        scheme_reference: 'PM-RAHAT (MOCK PRE-ARRIVAL PACKET — NOT REAL e-DAR)',
        edar_verification_status: 'MOCK_PENDING_POLICE_VERIFICATION',
        sms_fallback_string: typedIncident.sms_payload,
      },
    };

    const { data: updatedIncident, error: updErr } = await supabase
      .from('incidents')
      .update({
        status: 'dispatched',
        selected_hospital_id: targetHospital.id,
        recommended_etdc_min: selectedEval?.etdcMin ?? typedIncident.recommended_etdc_min,
        nearest_etdc_min: decision.nearestHospital.etdcMin,
      })
      .eq('id', incidentId)
      .select('*')
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    const { data: handover, error: handErr } = await supabase
      .from('handovers')
      .upsert(
        {
          incident_id: incidentId,
          hospital_id: targetHospital.id,
          packet_type: 'PM_RAHAT_MOCK_PACKET',
          is_mock: true,
          eta_minutes: etaMinutes,
          mock_packet_payload: mockPacket,
          acknowledged_by_er: false,
          acknowledged_at: null,
        },
        { onConflict: 'incident_id' }
      )
      .select('*')
      .single();

    if (handErr) {
      return NextResponse.json({ error: handErr.message }, { status: 500 });
    }

    let overrideRecord: DispatchOverrideRow | null = null;
    if (isOverride && overrideReasonCode) {
      const { data: ovData, error: ovErr } = await supabase
        .from('dispatch_overrides')
        .insert({
          incident_id: incidentId,
          dispatcher_user_id: auth.official.userId,
          recommended_hospital_id: recommendedRow.id,
          chosen_hospital_id: targetHospital.id,
          recommended_etdc_min: decision.recommendedHospital.etdcMin,
          chosen_etdc_min: selectedEval?.etdcMin ?? etaMinutes,
          reason_code: overrideReasonCode,
          notes: overrideNotes,
        })
        .select('*')
        .single();

      if (ovErr) {
        return NextResponse.json({ error: `Override audit log failed: ${ovErr.message}` }, { status: 500 });
      }
      overrideRecord = ovData as DispatchOverrideRow;
    }

    return NextResponse.json(
      { incident: updatedIncident, handover, override: overrideRecord },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected dispatch error.' },
      { status: 500 }
    );
  }
}
