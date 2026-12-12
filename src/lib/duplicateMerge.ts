import { haversineKm } from './routingEngine';
import { evaluateTriage } from './triageEngine';
import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  TriageInput,
  TriageLevel,
  TriageResult,
} from '../types';
import type { EscalationEntry } from '../types/db';

/**
 * Engineering parameters for spatiotemporal duplicate-report clustering.
 * ASSUMPTION (prototype configuration): Reports within 300 m and 10 min of an open
 * incident are treated as duplicate bystander calls for the same crash scene.
 */
export const DUPLICATE_MERGE_CONFIG = {
  maxDistanceMeters: 300,
  maxWindowMinutes: 10,
  openStatuses: ['triaged', 'dispatched', 'en_route'] as const,
} as const;

const AVPU_RANK: Record<AvpuState, number> = {
  A: 0,
  V: 1,
  P: 2,
  U: 3,
};

const BLEEDING_RANK: Record<BleedingState, number> = {
  NONE: 0,
  CONTROLLED: 1,
  SEVERE_UNCONTROLLED: 2,
};

const AIRWAY_RANK: Record<AirwayState, number> = {
  CLEAR: 0,
  COMPROMISED: 1,
  OBSTRUCTED: 2,
};

const MECHANISM_RANK: Record<CrashMechanism, number> = {
  LOW_SPEED_FALL: 0,
  TWO_WHEELER_MODERATE: 1,
  HIGH_SPEED_COLLISION: 2,
  PEDESTRIAN_STRUCK: 3,
  EJECTION_OR_ROLLOVER: 3,
};

const LEVEL_SEVERITY_RANK: Record<TriageLevel, number> = {
  L3: 1,
  L2: 2,
  L1: 3,
};

export interface MergeCandidateIncident {
  id: string;
  incident_code: string;
  status: 'triaged' | 'dispatched' | 'en_route' | 'handed_over';
  crash_lat: number;
  crash_lng: number;
  created_at: string;
  avpu: AvpuState;
  bleeding: BleedingState;
  airway: AirwayState;
  mechanism: CrashMechanism;
  triage_level: TriageLevel;
  triage_score: number;
  report_count?: number;
  escalation_log?: EscalationEntry[];
}

export interface DuplicateMatchResult {
  candidate: MergeCandidateIncident;
  distanceMeters: number;
  ageMinutes: number;
}

/**
 * Finds the closest open incident within <= 300 m and <= 10 min of the incoming report.
 */
export function findDuplicateIncident(params: {
  crashLat: number;
  crashLng: number;
  reportedAtMs: number;
  candidates: MergeCandidateIncident[];
  maxDistanceMeters?: number;
  maxWindowMinutes?: number;
}): DuplicateMatchResult | null {
  const {
    crashLat,
    crashLng,
    reportedAtMs,
    candidates,
    maxDistanceMeters = DUPLICATE_MERGE_CONFIG.maxDistanceMeters,
    maxWindowMinutes = DUPLICATE_MERGE_CONFIG.maxWindowMinutes,
  } = params;

  const openSet = new Set<string>(DUPLICATE_MERGE_CONFIG.openStatuses);
  let best: DuplicateMatchResult | null = null;

  for (const candidate of candidates) {
    if (!openSet.has(candidate.status)) continue;

    const createdMs = new Date(candidate.created_at).getTime();
    if (!Number.isFinite(createdMs)) continue;

    const ageMinutes = (reportedAtMs - createdMs) / 60000;
    // Allow minor clock skew (-1 min) while enforcing <= maxWindowMinutes
    if (ageMinutes < -1 || ageMinutes > maxWindowMinutes) continue;

    const distanceMeters = Math.round(
      haversineKm(crashLat, crashLng, candidate.crash_lat, candidate.crash_lng) * 1000
    );
    if (distanceMeters > maxDistanceMeters) continue;

    if (
      !best ||
      distanceMeters < best.distanceMeters ||
      (distanceMeters === best.distanceMeters && ageMinutes < best.ageMinutes)
    ) {
      best = {
        candidate,
        distanceMeters,
        ageMinutes: Math.max(0, Math.round(ageMinutes * 10) / 10),
      };
    }
  }

  return best;
}

export interface WorstCaseMergeResult {
  mergedInput: TriageInput;
  previousTriage: TriageResult;
  mergedTriage: TriageResult;
  escalated: boolean;
  scoreIncreased: boolean;
  escalationEntry: EscalationEntry | null;
}

/**
 * Combines an existing incident's triage inputs with a new bystander/SMS report
 * by taking the worst-case physiological indicator on every axis (never downgrades).
 */
export function mergeWorstCaseTriage(params: {
  existing: TriageInput;
  incoming: TriageInput;
  reportCode: string;
  atIso?: string;
}): WorstCaseMergeResult {
  const { existing, incoming, reportCode, atIso = new Date().toISOString() } = params;

  const mergedInput: TriageInput = {
    avpu: AVPU_RANK[incoming.avpu] > AVPU_RANK[existing.avpu] ? incoming.avpu : existing.avpu,
    bleeding:
      BLEEDING_RANK[incoming.bleeding] > BLEEDING_RANK[existing.bleeding]
        ? incoming.bleeding
        : existing.bleeding,
    airway:
      AIRWAY_RANK[incoming.airway] > AIRWAY_RANK[existing.airway]
        ? incoming.airway
        : existing.airway,
    mechanism:
      MECHANISM_RANK[incoming.mechanism] > MECHANISM_RANK[existing.mechanism]
        ? incoming.mechanism
        : existing.mechanism,
  };

  const previousTriage = evaluateTriage(existing);
  const mergedTriage = evaluateTriage(mergedInput);

  const escalated =
    LEVEL_SEVERITY_RANK[mergedTriage.level] > LEVEL_SEVERITY_RANK[previousTriage.level];
  const scoreIncreased = mergedTriage.score > previousTriage.score;

  const changedFields: string[] = [];
  if (mergedInput.avpu !== existing.avpu) changedFields.push(`AVPU ${existing.avpu}->${mergedInput.avpu}`);
  if (mergedInput.bleeding !== existing.bleeding)
    changedFields.push(`Bleeding ${existing.bleeding}->${mergedInput.bleeding}`);
  if (mergedInput.airway !== existing.airway)
    changedFields.push(`Airway ${existing.airway}->${mergedInput.airway}`);
  if (mergedInput.mechanism !== existing.mechanism)
    changedFields.push(`Mechanism ${existing.mechanism}->${mergedInput.mechanism}`);

  const escalationEntry: EscalationEntry | null = escalated
    ? {
        at: atIso,
        report_code: reportCode,
        from_level: previousTriage.level,
        to_level: mergedTriage.level,
        reason: `Worst-case merge (${changedFields.join(', ') || 'combined severity'}) raised score ${previousTriage.score}->${mergedTriage.score}`,
      }
    : null;

  return {
    mergedInput,
    previousTriage,
    mergedTriage,
    escalated,
    scoreIncreased,
    escalationEntry,
  };
}
