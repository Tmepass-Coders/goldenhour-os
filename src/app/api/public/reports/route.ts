import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import { evaluateTriage } from '../../../../lib/triageEngine';
import { rankHospitalsForCrash } from '../../../../lib/routingEngine';
import { encodeSmsPayload } from '../../../../lib/smsPayload';
import {
  DUPLICATE_MERGE_CONFIG,
  findDuplicateIncident,
  mergeWorstCaseTriage,
  type MergeCandidateIncident,
} from '../../../../lib/duplicateMerge';
import { getClientIp, publicReportRateLimiter } from '../../../../lib/rateLimit';
import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  ReportLanguage,
  TrafficRegime,
  TriageInput,
} from '../../../../types';
import type { EscalationEntry, HospitalRow, IncidentReportRow, IncidentRow } from '../../../../types/db';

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
const VALID_LANG = new Set<ReportLanguage>(['en', 'kn', 'hi']);

async function insertIncidentReportSafe(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  payload: Record<string, unknown>
) {
  const first = await supabase
    .from('incident_reports')
    .insert(payload)
    .select('*')
    .single();

  if (
    first.error &&
    payload.language === 'hi' &&
    first.error.message.includes('incident_reports_language_check')
  ) {
    // Graceful fallback if migration 005_add_hindi_language.sql hasn't been applied yet
    return supabase
      .from('incident_reports')
      .insert({ ...payload, language: 'en' })
      .select('*')
      .single();
  }
  return first;
}

async function loadExistingReceiptByOfflineId(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  clientOfflineId: string
) {
  const { data: existingReport, error: repErr } = await supabase
    .from('incident_reports')
    .select('*')
    .eq('client_offline_id', clientOfflineId)
    .maybeSingle();

  if (repErr || !existingReport) return { receipt: null, error: repErr };

  const typedRep = existingReport as IncidentReportRow;
  const { data: parentInc } = await supabase
    .from('incidents')
    .select('incident_code, status, triage_level, report_count, sms_payload, updated_at')
    .eq('id', typedRep.incident_id)
    .single();

  return {
    error: null,
    receipt: {
      reportCode: typedRep.report_code,
      reporterToken: typedRep.reporter_token,
      incidentCode: parentInc?.incident_code ?? 'PENDING',
      incidentStatus: parentInc?.status ?? 'triaged',
      triageLevel: parentInc?.triage_level ?? typedRep.triage_level,
      mergedIntoExisting: typedRep.merged_into_existing,
      triggeredEscalation: typedRep.triggered_escalation,
      reportCount: parentInc?.report_count ?? 1,
      locationLabel: typedRep.location_label,
      smsPayload: parentInc?.sms_payload ?? '',
      createdAt: typedRep.created_at,
      updatedAt: parentInc?.updated_at ?? typedRep.created_at,
    },
  };
}

function makeCode(prefix: string): string {
  const rand = crypto.randomInt(1000, 9999);
  const stamp = Date.now().toString().slice(-4);
  return `${prefix}-${stamp}${rand}`;
}

export async function POST(request: Request) {
  try {
    // 1. Rate-limit public submissions per IP (10 requests / 60s)
    const ip = getClientIp(request);
    const limit = publicReportRateLimiter.check(ip);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many reports from this network. Please wait ${limit.retryAfterSec}s before trying again (or dial 108 directly).`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(limit.retryAfterSec) },
        }
      );
    }

    const body = await request.json();

    // Explicitly ignore any extraneous fields so zero PII can ever be persisted.
    const crashLat = Number(body?.crashLat);
    const crashLng = Number(body?.crashLng);
    const locationLabel = String(body?.locationLabel ?? '').trim();
    const trafficRegime = (body?.trafficRegime ?? 'MODERATE') as TrafficRegime;
    const language = (body?.language ?? 'en') as ReportLanguage;
    const sourceMode = body?.sourceMode === 'offline_sync' ? 'offline_sync' : 'public_report';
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
    if (!VALID_LANG.has(language)) {
      return NextResponse.json({ error: "Invalid language (must be 'en', 'kn', or 'hi')." }, { status: 400 });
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

    // 2. Idempotency check via client_offline_id (returns only the caller's own scoped receipt)
    if (clientOfflineId) {
      const existing = await loadExistingReceiptByOfflineId(supabase, clientOfflineId);
      if (existing.error) {
        return NextResponse.json({ error: existing.error.message }, { status: 500 });
      }
      if (existing.receipt) {
        return NextResponse.json(
          { deduplicated: true, receipt: existing.receipt },
          { status: 200 }
        );
      }
    }

    // 3. Load hospitals and recent open incidents (within <= 10 minutes) for duplicate merge check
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

    if (hospErr) {
      return NextResponse.json({ error: `Failed to load hospitals: ${hospErr.message}` }, { status: 500 });
    }
    if (!hospitals || hospitals.length === 0) {
      return NextResponse.json({ error: 'Corridor hospital registry not seeded.' }, { status: 503 });
    }
    if (openErr) {
      return NextResponse.json({ error: `Failed checking open incidents: ${openErr.message}` }, { status: 500 });
    }

    const typedHospitals = hospitals as HospitalRow[];
    const incomingTriage = evaluateTriage(triageInput);
    const reportCode = makeCode('RPT');
    const reporterToken = crypto.randomBytes(24).toString('hex');
    const nowMs = Date.now();

    const dupMatch = findDuplicateIncident({
      crashLat,
      crashLng,
      reportedAtMs: nowMs,
      candidates: (recentOpen ?? []) as MergeCandidateIncident[],
    });

    // 4A. DUPLICATE MERGE PATH (<= 300 m and <= 10 min of open incident)
    if (dupMatch) {
      const parent = dupMatch.candidate;
      const mergeOutcome = mergeWorstCaseTriage({
        existing: {
          avpu: parent.avpu,
          bleeding: parent.bleeding,
          airway: parent.airway,
          mechanism: parent.mechanism,
        },
        incoming: triageInput,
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

      // Only auto-switch selected_hospital_id if not yet manually dispatched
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

      const { data: insertedReport, error: repInsErr } = await insertIncidentReportSafe(supabase, {
        incident_id: parent.id,
        report_code: reportCode,
        reporter_token: reporterToken,
        client_offline_id: clientOfflineId,
        source_mode: sourceMode,
        language,
        crash_lat: crashLat,
        crash_lng: crashLng,
        location_label: locationLabel,
        avpu: triageInput.avpu,
        bleeding: triageInput.bleeding,
        airway: triageInput.airway,
        mechanism: triageInput.mechanism,
        triage_level: incomingTriage.level,
        triage_score: incomingTriage.score,
        merged_into_existing: true,
        triggered_escalation: mergeOutcome.escalated,
      });

      if (repInsErr) {
        if (repInsErr.code === '23505' && clientOfflineId) {
          const raced = await loadExistingReceiptByOfflineId(supabase, clientOfflineId);
          if (raced.receipt) {
            return NextResponse.json(
              { deduplicated: true, receipt: raced.receipt },
              { status: 200 }
            );
          }
        }
        return NextResponse.json({ error: repInsErr.message }, { status: 500 });
      }

      const typedInc = updatedInc as IncidentRow;
      return NextResponse.json(
        {
          deduplicated: false,
          receipt: {
            reportCode: insertedReport.report_code,
            reporterToken,
            incidentCode: typedInc.incident_code,
            incidentStatus: typedInc.status,
            triageLevel: typedInc.triage_level,
            mergedIntoExisting: true,
            triggeredEscalation: mergeOutcome.escalated,
            reportCount: typedInc.report_count,
            locationLabel,
            smsPayload: typedInc.sms_payload,
            createdAt: insertedReport.created_at,
            updatedAt: typedInc.updated_at,
          },
        },
        { status: 201 }
      );
    }

    // 4B. NEW INCIDENT PATH
    const decision = rankHospitalsForCrash({
      crashLat,
      crashLng,
      triageInput,
      hospitals: typedHospitals,
      trafficRegime,
    });

    const incidentCode = makeCode('GH-26');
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

    const { data: insertedInc, error: incErr } = await supabase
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

    if (incErr) {
      if (incErr.code === '23505' && clientOfflineId) {
        const raced = await loadExistingReceiptByOfflineId(supabase, clientOfflineId);
        if (raced.receipt) {
          return NextResponse.json(
            { deduplicated: true, receipt: raced.receipt },
            { status: 200 }
          );
        }
      }
      return NextResponse.json({ error: incErr.message }, { status: 500 });
    }

    const typedInc = insertedInc as IncidentRow;
    const { data: insertedReport, error: repErr } = await insertIncidentReportSafe(supabase, {
      incident_id: typedInc.id,
      report_code: reportCode,
      reporter_token: reporterToken,
      client_offline_id: clientOfflineId,
      source_mode: sourceMode,
      language,
      crash_lat: crashLat,
      crash_lng: crashLng,
      location_label: locationLabel,
      avpu: triageInput.avpu,
      bleeding: triageInput.bleeding,
      airway: triageInput.airway,
      mechanism: triageInput.mechanism,
      triage_level: incomingTriage.level,
      triage_score: incomingTriage.score,
      merged_into_existing: false,
      triggered_escalation: false,
    });

    if (repErr) {
      if (repErr.code === '23505' && clientOfflineId) {
        const raced = await loadExistingReceiptByOfflineId(supabase, clientOfflineId);
        if (raced.receipt) {
          return NextResponse.json(
            { deduplicated: true, receipt: raced.receipt },
            { status: 200 }
          );
        }
      }
      return NextResponse.json({ error: repErr.message }, { status: 500 });
    }

    return NextResponse.json(
      {
        deduplicated: false,
        receipt: {
          reportCode: insertedReport.report_code,
          reporterToken,
          incidentCode: typedInc.incident_code,
          incidentStatus: typedInc.status,
          triageLevel: typedInc.triage_level,
          mergedIntoExisting: false,
          triggeredEscalation: false,
          reportCount: 1,
          locationLabel,
          smsPayload: typedInc.sms_payload,
          createdAt: insertedReport.created_at,
          updatedAt: typedInc.updated_at,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unexpected error submitting crash report.' },
      { status: 500 }
    );
  }
}
