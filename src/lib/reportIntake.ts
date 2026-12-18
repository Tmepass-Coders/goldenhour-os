import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReportLanguage, TriageInput } from '../types';
import type { IncidentReportRow, IncidentRow } from '../types/db';
import { DUPLICATE_MERGE_CONFIG, findDuplicateIncident, mergeWorstCaseTriage, type MergeCandidateIncident } from './duplicateMerge';
import { encodeSmsPayload } from './smsPayload';
import { evaluateTriage } from './triageEngine';

interface ReportInput {
  crashLat: number;
  crashLng: number;
  locationLabel: string;
  triageInput: TriageInput;
  language: ReportLanguage;
  sourceMode: 'public_report' | 'offline_sync' | 'sms_fallback';
  clientOfflineId: string | null;
}

type Candidate = MergeCandidateIncident & { updated_at: string };
interface IntakeResult {
  incident: IncidentRow;
  report: IncidentReportRow;
  deduplicated: boolean;
}

export class ReportIntakeConflict extends Error {}

export async function queueReportForReview(
  supabase: SupabaseClient,
  { crashLat, crashLng, locationLabel, triageInput, language, sourceMode, clientOfflineId }: ReportInput,
): Promise<IntakeResult> {
  const observed = evaluateTriage(triageInput);
  const reportCode = `RPT-${randomBytes(6).toString('hex').toUpperCase()}`;
  const newIncidentCode = `GH-${randomBytes(6).toString('hex').toUpperCase()}`;
  const reporterToken = randomBytes(24).toString('hex');
  // A degree of latitude is roughly 111 km. Widen the prefilter to cover every
  // possible 300 metre match, then apply the precise Haversine test.
  const latPadding = DUPLICATE_MERGE_CONFIG.maxDistanceMeters / 100_000;
  const minLat = crashLat - latPadding;
  const maxLat = crashLat + latPadding;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const nowMs = Date.now();
    const windowStart = new Date(nowMs - DUPLICATE_MERGE_CONFIG.maxWindowMinutes * 60_000).toISOString();
    const { data, error } = await supabase.from('incidents')
      .select('id, incident_code, status, crash_lat, crash_lng, created_at, updated_at, avpu, bleeding, airway, mechanism, triage_level, triage_score, escalation_log')
      .in('status', DUPLICATE_MERGE_CONFIG.openStatuses)
      .gte('created_at', windowStart)
      .gte('crash_lat', minLat)
      .lte('crash_lat', maxLat);
    if (error) throw new Error(error.message);

    const candidates = (data ?? []) as Candidate[];
    const match = findDuplicateIncident({ crashLat, crashLng, reportedAtMs: nowMs, candidates });
    const parent = match?.candidate;
    const merge = parent && mergeWorstCaseTriage({
      existing: parent,
      incoming: triageInput,
      reportCode,
      atIso: new Date(nowMs).toISOString(),
    });
    const incidentCode = parent?.incident_code ?? newIncidentCode;
    const mergedInput = merge?.mergedInput ?? triageInput;
    const mergedTriage = merge?.mergedTriage ?? observed;
    const escalationLog = parent?.escalation_log ?? [];

    const { data: committed, error: commitError } = await supabase.rpc('commit_report_intake', {
      p_incident: {
        id: parent?.id,
        incident_code: incidentCode,
        ...mergedInput,
        triage_level: mergedTriage.level,
        triage_score: mergedTriage.score,
        triage_reasons: mergedTriage.reasons,
        sms_payload: encodeSmsPayload({
          incidentCode,
          lat: parent?.crash_lat ?? crashLat,
          lng: parent?.crash_lng ?? crashLng,
          triageInput: mergedInput,
          triageLevel: mergedTriage.level,
        }),
        escalation_log: merge?.escalationEntry ? [...escalationLog, merge.escalationEntry] : escalationLog,
      },
      p_report: {
        report_code: reportCode,
        reporter_token: reporterToken,
        client_offline_id: clientOfflineId,
        crash_lat: crashLat,
        crash_lng: crashLng,
        location_label: locationLabel,
        language,
        source_mode: sourceMode,
        ...triageInput,
        triage_level: observed.level,
        triage_score: observed.score,
        merged_into_existing: Boolean(parent),
        triggered_escalation: merge?.escalated ?? false,
      },
      p_expected_parent_updated_at: parent?.updated_at ?? null,
      p_window_start: windowStart,
      p_min_lat: minLat,
      p_max_lat: maxLat,
      p_seen_ids: candidates.map(({ id }) => id),
    });
    if (commitError) throw new Error(commitError.message);
    if (committed) return committed as IntakeResult;
  }

  throw new ReportIntakeConflict('The incident changed during submission. Please retry.');
}

export function makePublicReceipt(incident: IncidentRow, report: IncidentReportRow) {
  return {
    reportCode: report.report_code,
    incidentCode: incident.incident_code,
    incidentStatus: incident.status,
    dispatcherConfirmationRequired: incident.dispatcher_confirmation_required,
    triageLevel: incident.triage_level,
    mergedIntoExisting: report.merged_into_existing,
    triggeredEscalation: report.triggered_escalation,
    reportCount: incident.report_count,
    locationLabel: report.location_label,
    // The receipt SMS is based on the reporter's own unassigned observation.
    smsPayload: encodeSmsPayload({
      incidentCode: report.report_code,
      lat: report.crash_lat,
      lng: report.crash_lng,
      triageInput: report,
      triageLevel: report.triage_level,
    }),
    createdAt: report.created_at,
    updatedAt: incident.updated_at,
  };
}
