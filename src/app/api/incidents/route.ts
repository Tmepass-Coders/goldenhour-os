import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../lib/authServer';
import { getSupabaseAdmin } from '../../../lib/supabaseAdmin';
import { rankHospitalsForCrash } from '../../../lib/routingEngine';
import { encodeSmsPayload } from '../../../lib/smsPayload';
import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  TrafficRegime,
  TriageInput,
} from '../../../types';
import type { HospitalRow } from '../../../types/db';

const VALID_AVPU = new Set<AvpuState>(['A', 'V', 'P', 'U']);
const VALID_BLEEDING = new Set<BleedingState>(['NONE', 'CONTROLLED', 'SEVERE_UNCONTROLLED']);
const VALID_AIRWAY = new Set<AirwayState>(['CLEAR', 'COMPROMISED', 'OBSTRUCTED']);
const VALID_MECHANISM = new Set<CrashMechanism>([
  'LOW_SPEED_FALL',
  'TWO_WHEELER_MODERATE',
  'HIGH_SPEED_COLLISION',
  'PEDESTRIAN_STRUCK',
  'EJECTION_OR_ROLLOVER',
]);
const VALID_TRAFFIC = new Set<TrafficRegime>(['FREE_FLOW', 'MODERATE', 'PEAK_CONGESTION']);
const VALID_SOURCE = new Set(['live', 'simulated_crash', 'offline_sync', 'sms_fallback']);

function makeIncidentCode(): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  const stamp = Date.now().toString().slice(-4);
  return `GH-2026-${stamp}${rand}`.slice(0, 16);
}

export async function POST(request: Request) {
  try {
    // Stage 1 RBAC: Only authenticated 108 Dispatch officials can create official incidents here.
    // Public/bystander reporters use /api/public/reports (Stage 2).
    const auth = await requireOfficial(request, ['dispatch']);
    if (!auth.ok) return auth.response;

    const body = await request.json();

    const crashLat = Number(body?.crashLat);
    const crashLng = Number(body?.crashLng);
    const locationLabel = String(body?.locationLabel ?? '').trim();
    const trafficRegime = (body?.trafficRegime ?? 'MODERATE') as TrafficRegime;
    const sourceMode = String(body?.sourceMode ?? 'live');
    const clientOfflineId =
      typeof body?.clientOfflineId === 'string' && body.clientOfflineId.trim().length > 0
        ? body.clientOfflineId.trim().slice(0, 100)
        : null;

    const ti = body?.triageInput as Partial<TriageInput> | undefined;

    if (!Number.isFinite(crashLat) || crashLat < -90 || crashLat > 90) {
      return NextResponse.json({ error: 'Invalid crashLat (-90 to 90 required).' }, { status: 400 });
    }
    if (!Number.isFinite(crashLng) || crashLng < -180 || crashLng > 180) {
      return NextResponse.json({ error: 'Invalid crashLng (-180 to 180 required).' }, { status: 400 });
    }
    if (!locationLabel || locationLabel.length > 200) {
      return NextResponse.json({ error: 'Valid locationLabel (1-200 chars) is required.' }, { status: 400 });
    }
    if (!VALID_TRAFFIC.has(trafficRegime)) {
      return NextResponse.json({ error: 'Invalid trafficRegime.' }, { status: 400 });
    }
    if (!VALID_SOURCE.has(sourceMode)) {
      return NextResponse.json({ error: 'Invalid sourceMode.' }, { status: 400 });
    }
    if (
      !ti ||
      !VALID_AVPU.has(ti.avpu as AvpuState) ||
      !VALID_BLEEDING.has(ti.bleeding as BleedingState) ||
      !VALID_AIRWAY.has(ti.airway as AirwayState) ||
      !VALID_MECHANISM.has(ti.mechanism as CrashMechanism)
    ) {
      return NextResponse.json(
        { error: 'Invalid triageInput (avpu, bleeding, airway, mechanism).' },
        { status: 400 }
      );
    }

    const triageInput: TriageInput = {
      avpu: ti.avpu as AvpuState,
      bleeding: ti.bleeding as BleedingState,
      airway: ti.airway as AirwayState,
      mechanism: ti.mechanism as CrashMechanism,
    };

    const supabase = getSupabaseAdmin();

    // Idempotency check via client_offline_id
    if (clientOfflineId) {
      const { data: existing, error: existingErr } = await supabase
        .from('incidents')
        .select('*')
        .eq('client_offline_id', clientOfflineId)
        .maybeSingle();

      if (existingErr) {
        return NextResponse.json({ error: existingErr.message }, { status: 500 });
      }
      if (existing) {
        return NextResponse.json({ incident: existing, deduplicated: true }, { status: 200 });
      }
    }

    const { data: hospitals, error: hospErr } = await supabase
      .from('hospitals')
      .select('*')
      .order('code', { ascending: true });

    if (hospErr) {
      return NextResponse.json({ error: `Failed to load hospitals: ${hospErr.message}` }, { status: 500 });
    }
    if (!hospitals || hospitals.length === 0) {
      return NextResponse.json(
        { error: 'No hospitals seeded in database. Run `npm run seed` first.' },
        { status: 503 }
      );
    }

    const typedHospitals = hospitals as HospitalRow[];
    const decision = rankHospitalsForCrash({
      crashLat,
      crashLng,
      triageInput,
      hospitals: typedHospitals,
      trafficRegime,
    });

    const incidentCode = makeIncidentCode();
    const smsPayload = encodeSmsPayload({
      incidentCode,
      lat: crashLat,
      lng: crashLng,
      triageLevel: decision.triage.level,
      triageInput,
      recommendedHospitalCode: decision.recommendedHospital.hospital.code,
    });

    const nearestRow = decision.nearestHospital.hospital as HospitalRow;
    const recommendedRow = decision.recommendedHospital.hospital as HospitalRow;

    const routingSnapshot = decision.rankedHospitals.slice(0, 6).map((item) => ({
      hospital_id: (item.hospital as HospitalRow).id,
      hospital_code: item.hospital.code,
      hospital_name: item.hospital.name,
      etdc_min: item.etdcMin,
      travel_eta_min: item.travelEtaMin,
      distance_km: item.distanceKm,
      capability_match: item.capabilityMatch,
    }));

    const { data: inserted, error: insertErr } = await supabase
      .from('incidents')
      .insert({
        incident_code: incidentCode,
        client_offline_id: clientOfflineId,
        source_mode: sourceMode,
        crash_lat: crashLat,
        crash_lng: crashLng,
        corridor_zone: decision.matchedZoneId ?? 'HAVERSINE_FALLBACK',
        location_label: locationLabel,
        avpu: triageInput.avpu,
        bleeding: triageInput.bleeding,
        airway: triageInput.airway,
        mechanism: triageInput.mechanism,
        triage_level: decision.triage.level,
        triage_score: decision.triage.score,
        triage_reasons: decision.triage.reasons,
        sms_payload: smsPayload,
        status: 'triaged',
        selected_hospital_id: recommendedRow.id,
        nearest_hospital_id: nearestRow.id,
        recommended_etdc_min: decision.recommendedHospital.etdcMin,
        nearest_etdc_min: decision.nearestHospital.etdcMin,
        report_count: 1,
        escalation_log: [],
        routing_snapshot: routingSnapshot,
      })
      .select('*')
      .single();

    if (insertErr) {
      if (insertErr.code === '23505' && clientOfflineId) {
        const { data: existing } = await supabase
          .from('incidents')
          .select('*')
          .eq('client_offline_id', clientOfflineId)
          .maybeSingle();
        if (existing) {
          return NextResponse.json({ incident: existing, deduplicated: true }, { status: 200 });
        }
      }
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json(
      { incident: inserted, decision, deduplicated: false },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error creating incident.' },
      { status: 500 }
    );
  }
}
