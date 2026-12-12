import { TRIAGE_RULES, TRIAGE_TO_TRAUMA_LEVEL } from '../config/triage';
import type { TriageInput, TriageLevel, TriageResult } from '../types';

export function evaluateTriage(input: TriageInput): TriageResult {
  const avpuRule = TRIAGE_RULES.avpu[input.avpu];
  const bleedingRule = TRIAGE_RULES.bleeding[input.bleeding];
  const airwayRule = TRIAGE_RULES.airway[input.airway];
  const mechanismRule = TRIAGE_RULES.mechanism[input.mechanism];

  const entries = [avpuRule, bleedingRule, airwayRule, mechanismRule];
  const score = entries.reduce((sum, entry) => sum + entry.points, 0);
  const redFlagsTriggered = entries.filter((e) => e.redFlagL1).map((e) => e.reason);
  const reasons = entries.map((e) => e.reason);

  let level: TriageLevel;
  if (redFlagsTriggered.length > 0 || score >= TRIAGE_RULES.thresholds.l1MinScore) {
    level = 'L1';
    if (redFlagsTriggered.length === 0) {
      reasons.push(
        `Additive score ${score} >= ${TRIAGE_RULES.thresholds.l1MinScore} -> escalated to L1 Major Trauma`
      );
    }
  } else if (score >= TRIAGE_RULES.thresholds.l2MinScore) {
    level = 'L2';
  } else {
    level = 'L3';
  }

  return {
    level,
    requiredTraumaLevel: TRIAGE_TO_TRAUMA_LEVEL[level],
    score,
    redFlagsTriggered,
    reasons,
  };
}
