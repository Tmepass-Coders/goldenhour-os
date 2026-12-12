import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { requireOfficial } from '../../../../lib/authServer';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { decodeSmsPayload, encodeSmsPayload } from '../../../../lib/smsPayload';
import { evaluateTriage } from '../../../../lib/triageEngine';
import { rankHospitalsForCrash } from '../../../../lib/routingEngine';
import {
  DUPLICATE_MERGE_CONFIG,
  findDuplicateIncident,
  mergeWorstCaseTriage,
  type MergeCandidateIncident,
} from '../../../../lib/duplicateMerge';
import type { TrafficRegime } from '../../../../types';
import type { EscalationEntry, HospitalRow, IncidentRow } from '../../../../types/db';

const VALID_TRAFFIC = new Set<TrafficRegime>(['FREE_FLOW', 'MODERATE', 'PEAK_CONGESTION']);

function makeCode(prefix: string): string {
  const rand = crypto.randomInt(1000, 9999);
  const stamp = Date.now().toString().slice(-4);
  return `${prefix}-${stamp}${rand}`;
}

export async function POST(request: Request) {
  try {
    const auth = await requireOfficial(request, ['dispatch']);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const rawSms = String(body?.rawSms ?? '').trim();
    const trafficRegime = (body?.trafficRegime ?? 'MODERATE') as TrafficRegime;
    const customLabel = String(body?.locationLabel ?? '').trim();

    if (!rawSms) {
      return NextResponse.json({ error: 'SMS payload string is required.' }, { status: 400 });
    }
    if (!VALID_TRAFFIC.has(trafficRegime)) {
      return NextResponse.json({ error: 'Invalid trafficRegime.' }, { status: 400 });
    }

    let decoded;
    try {
      decoded = decodeSmsPayload(rawSms);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Malformed GH1 SMS payload.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const windowStartIso = new Date(
      Date.now() - (DUPLICATE_MERGE_CONFIG.maxWindowMinutes + 1) * 60_000
    ).toISOString();

    const [{ data: hospitals, error: hospErr }, { data: recentOpen, error: openErr }] =
      await Promise.all([
        supabase.from('hospitals').select('*').order('code', { ascending: true }),
        supabase
          .from('incidents')
          .select(
            'id, incident_code, status, crash_lat, crash_lng, created_at, avpu, bleeding, airway, mechanism, triage_level, triage_score, report_count, escalation_log'
          )
          .in('status', ['triaged', 'dispatched', 'en_route'])
          .gte('created_at', windowStartIso)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

    if (hospErr || !hospitals || hospitals.length === 0) {
      return NextResponse.json(
        { error: `Hospital registry unavailable: ${hospErr?.message ?? '0 rows'}` },
        { status: 503 }
      );
    }
    if (openErr) {
      return NextResponse.json({ error: openErr.message }, { status: 500 });
    }

    const typedHospitals = hospitals as HospitalRow[];
    const incomingTriage = evaluateTriage(decoded.triageInput);
    const locationLabel =
      customLabel.slice(0, 200) ||
      `2G SMS Ingest (${decoded.lat.toFixed(4)}, ${decoded.lng.toFixed(4)})`;
    const reportCode = makeCode('SMS');
    const reporterToken = crypto.randomBytes(24).toString('hex');

    const dupMatch = findDuplicateIncident({
      crashLat: decoded.lat,
      crashLng: decoded.lng,
      reportedAtMs: Date.now(),
      candidates: (recentOpen ?? []) as MergeCandidateIncident[],
    });

    if (dupMatch) {
      const parent = dupMatch.candidate;
      const mergeOutcome = mergeWorstCaseTriage({
        existing: {
          avpu: parent.avpu,
          bleeding: parent.bleeding,
          airway: parent.airway,
          mechanism: parent.mechanism,
        },
        incoming: decoded.triageInput,
        reportCode,
      });

      const decision = rankHospitalsForCrash({
        crashLat: parent.crash_lat,
        crashLng: parent.crash_lng,
        triageInput: mergeOutcome.mergedInput,
        hospitals: typedHospitals,
        trafficRegime,
      });

      const nextReportCount = (parent.report_count ?? 1) + 1;
      const existingLog: EscalationEntry[] = Array.isArray(parent.escalation_log)
        ? parent.escalation_log
        : [];
      const nextLog = mergeOutcome.escalationEntry
        ? [...existingLog, mergeOutcome.escalationEntry]
        : existingLog;

      const updatedSms = encodeSmsPayload({
        incidentCode: parent.incident_code,
        lat: parent.crash_lat,
        lng: parent.crash_lng,
        triageLevel: mergeOutcome.mergedTriage.level,
        triageInput: mergeOutcome.mergedInput,
        recommendedHospitalCode: decision.recommendedHospital.hospital.code,
      });

      const routingSnapshot = decision.rankedHospitals.slice(0, 6).map((item) => ({
        hospital_id: (item.hospital as HospitalRow).id,
        hospital_code: item.hospital.code,
        hospital_name: item.hospital.name,
        etdc_min: item.etdcMin,
        travel_eta_min: item.travelEtaMin,
        distance_km: item.distanceKm,
        capability_match: item.capabilityMatch,
      }));

      const incidentUpdates: Record<string, unknown> = {
        avpu: mergeOutcome.mergedInput.avpu,
        bleeding: mergeOutcome.mergedInput.bleeding,
        airway: mergeOutcome.mergedInput.airway,
        mechanism: mergeOutcome.mergedInput.mechanism,
        triage_level: mergeOutcome.mergedTriage.level,
        triage_score: mergeOutcome.mergedTriage.score,
        triage_reasons: mergeOutcome.mergedTriage.reasons,
        sms_payload: updatedSms,
        report_count: nextReportCount,
        escalation_log: nextLog,
        routing_snapshot: routingSnapshot,
        recommended_etdc_min: decision.recommendedHospital.etdcMin,
        nearest_etdc_min: decision.nearestHospital.etdcMin,
      };

      if (parent.status === 'triaged') {
        incidentUpdates.selected_hospital_id = (decision.recommendedHospital.hospital as HospitalRow).id;
        incidentUpdates.nearest_hospital_id = (decision.nearestHospital.hospital as HospitalRow).id;
      }

      const { data: updatedInc, error: updErr } = await supabase
        .from('incidents')
        .update(incidentUpdates)
        .eq('id', parent.id)
        .select('*')
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      await supabase.from('incident_reports').insert({
        incident_id: parent.id,
        report_code: reportCode,
        reporter_token: reporterToken,
        source_mode: 'sms_fallback',
        language: 'en',
        crash_lat: decoded.lat,
        crash_lng: decoded.lng,
        location_label: locationLabel,
        avpu: decoded.triageInput.avpu,
        bleeding: decoded.triageInput.bleeding,
        airway: decoded.triageInput.airway,
        mechanism: decoded.triageInput.mechanism,
        triage_level: incomingTriage.level,
        triage_score: incomingTriage.score,
        merged_into_existing: true,
        triggered_escalation: mergeOutcome.escalated,
      });

      return NextResponse.json(
        {
          incident: updatedInc as IncidentRow,
          decoded,
          decision,
          merged: true,
          escalated: mergeOutcome.escalated,
          reportCode,
        },
        { status: 200 }
      );
    }

    // New incident created from decoded 2G SMS
    const decision = rankHospitalsForCrash({
      crashLat: decoded.lat,
      crashLng: decoded.lng,
      triageInput: decoded.triageInput,
      hospitals: typedHospitals,
      trafficRegime,
    });

    const incidentCode = makeCode('GH-SMS');
    const canonicalSms = encodeSmsPayload({
      incidentCode,
      lat: decoded.lat,
      lng: decoded.lng,
      triageLevel: decision.triage.level,
      triageInput: decoded.triageInput,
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

    const { data: insertedInc, error: insErr } = await supabase
      .from('incidents')
      .insert({
        incident_code: incidentCode,
        source_mode: 'sms_fallback',
        crash_lat: decoded.lat,
        crash_lng: decoded.lng,
        corridor_zone: decision.matchedZoneId ?? 'HAVERSINE_FALLBACK',
        location_label: locationLabel,
        avpu: decoded.triageInput.avpu,
        bleeding: decoded.triageInput.bleeding,
        airway: decoded.triageInput.airway,
        mechanism: decoded.triageInput.mechanism,
        triage_level: decision.triage.level,
        triage_score: decision.triage.score,
        triage_reasons: decision.triage.reasons,
        sms_payload: canonicalSms,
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

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    const typedInc = insertedInc as IncidentRow;
    await supabase.from('incident_reports').insert({
      incident_id: typedInc.id,
      report_code: reportCode,
      reporter_token: reporterToken,
      source_mode: 'sms_fallback',
      language: 'en',
      crash_lat: decoded.lat,
      crash_lng: decoded.lng,
      location_label: locationLabel,
      avpu: decoded.triageInput.avpu,
      bleeding: decoded.triageInput.bleeding,
      airway: decoded.triageInput.airway,
      mechanism: decoded.triageInput.mechanism,
      triage_level: incomingTriage.level,
      triage_score: incomingTriage.score,
      merged_into_existing: false,
      triggered_escalation: false,
    });

    return NextResponse.json(
      {
        incident: typedInc,
        decoded,
        decision,
        merged: false,
        escalated: false,
        reportCode,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error ingesting SMS.' },
      { status: 500 }
    );
  }
}
