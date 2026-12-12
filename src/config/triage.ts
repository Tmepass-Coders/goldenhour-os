import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  TriageLevel,
  TraumaLevelNum,
} from '../types';

export interface TriageRuleEntry {
  points: number;
  redFlagL1: boolean;
  reason: string;
}

/**
 * Deterministic pre-hospital triage rules table (AVPU + Bleeding + Airway + Mechanism).
 *
 * IMPORTANT: Point weights and thresholds are simplified prototype engineering rules
 * designed for deterministic, hallucination-free triage demonstration — NOT a certified
 * clinical triage protocol.
 */
export const TRIAGE_RULES = {
  avpu: {
    A: { points: 0, redFlagL1: false, reason: 'AVPU: Alert' },
    V: { points: 2, redFlagL1: false, reason: 'AVPU: Responds to Voice (+2)' },
    P: { points: 4, redFlagL1: true, reason: 'RED FLAG — AVPU: Responds only to Pain (L1 override)' },
    U: { points: 5, redFlagL1: true, reason: 'RED FLAG — AVPU: Unresponsive (L1 override)' },
  } satisfies Record<AvpuState, TriageRuleEntry>,

  bleeding: {
    NONE: { points: 0, redFlagL1: false, reason: 'Bleeding: None' },
    CONTROLLED: { points: 2, redFlagL1: false, reason: 'Bleeding: Controlled external (+2)' },
    SEVERE_UNCONTROLLED: {
      points: 5,
      redFlagL1: true,
      reason: 'RED FLAG — Bleeding: Severe / uncontrolled hemorrhage (L1 override)',
    },
  } satisfies Record<BleedingState, TriageRuleEntry>,

  airway: {
    CLEAR: { points: 0, redFlagL1: false, reason: 'Airway: Clear' },
    COMPROMISED: {
      points: 4,
      redFlagL1: true,
      reason: 'RED FLAG — Airway: Compromised / labored breathing (L1 override)',
    },
    OBSTRUCTED: {
      points: 5,
      redFlagL1: true,
      reason: 'RED FLAG — Airway: Obstructed / apneic (L1 override)',
    },
  } satisfies Record<AirwayState, TriageRuleEntry>,

  mechanism: {
    LOW_SPEED_FALL: { points: 0, redFlagL1: false, reason: 'Mechanism: Low-speed fall (+0)' },
    TWO_WHEELER_MODERATE: {
      points: 1,
      redFlagL1: false,
      reason: 'Mechanism: Moderate two-wheeler crash (+1)',
    },
    HIGH_SPEED_COLLISION: {
      points: 2,
      redFlagL1: false,
      reason: 'Mechanism: High-speed highway collision (+2)',
    },
    PEDESTRIAN_STRUCK: {
      points: 3,
      redFlagL1: false,
      reason: 'Mechanism: Pedestrian struck by motor vehicle (+3)',
    },
    EJECTION_OR_ROLLOVER: {
      points: 3,
      redFlagL1: false,
      reason: 'Mechanism: Vehicle ejection or rollover (+3)',
    },
  } satisfies Record<CrashMechanism, TriageRuleEntry>,

  thresholds: {
    l1MinScore: 6, // Total score >= 6 -> L1 even without a single red flag
    l2MinScore: 3, // Total score 3..5 -> L2
  },
} as const;

export const TRIAGE_TO_TRAUMA_LEVEL: Record<TriageLevel, TraumaLevelNum> = {
  L1: 1,
  L2: 2,
  L3: 3,
};
