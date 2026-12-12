import { describe, expect, it } from 'vitest';
import {
  findDuplicateIncident,
  mergeWorstCaseTriage,
  type MergeCandidateIncident,
} from '../src/lib/duplicateMerge';
import { SlidingWindowRateLimiter } from '../src/lib/rateLimit';
import { decodeSmsPayload, encodeSmsPayload } from '../src/lib/smsPayload';
import { rankHospitalsForCrash } from '../src/lib/routingEngine';
import { SEED_HOSPITALS } from '../supabase/seed';

const BASE_TIME = Date.parse('2026-12-12T18:00:00.000Z');

function makeCandidate(overrides: Partial<MergeCandidateIncident> = {}): MergeCandidateIncident {
  return {
    id: 'inc-001',
    incident_code: 'GH-26-1001',
    status: 'triaged',
    crash_lat: 13.1365,
    crash_lng: 77.5646,
    created_at: new Date(BASE_TIME).toISOString(),
    avpu: 'A',
    bleeding: 'NONE',
    airway: 'CLEAR',
    mechanism: 'LOW_SPEED_FALL',
    triage_level: 'L3',
    triage_score: 0,
    report_count: 1,
    escalation_log: [],
    ...overrides,
  };
}

describe('Stage 2 — Duplicate-Report Merging & Worst-Case Escalation', () => {
  it('20. merges an incoming report within <=300 m and <=10 min into the closest open incident', () => {
    // ~111 m north of Avalahalli (0.001 deg lat) and 4 minutes later
    const match = findDuplicateIncident({
      crashLat: 13.1375,
      crashLng: 77.5646,
      reportedAtMs: BASE_TIME + 4 * 60_000,
      candidates: [makeCandidate()],
    });

    expect(match).not.toBeNull();
    expect(match!.candidate.id).toBe('inc-001');
    expect(match!.distanceMeters).toBeLessThanOrEqual(300);
    expect(match!.ageMinutes).toBe(4);
  });

  it('21. does NOT merge when distance exceeds 300 m', () => {
    // ~445 m north (0.004 deg lat)
    const match = findDuplicateIncident({
      crashLat: 13.1405,
      crashLng: 77.5646,
      reportedAtMs: BASE_TIME + 2 * 60_000,
      candidates: [makeCandidate()],
    });

    expect(match).toBeNull();
  });

  it('22. does NOT merge when age exceeds 10 minutes', () => {
    const match = findDuplicateIncident({
      crashLat: 13.1365,
      crashLng: 77.5646,
      reportedAtMs: BASE_TIME + 11 * 60_000,
      candidates: [makeCandidate()],
    });

    expect(match).toBeNull();
  });

  it('23. does NOT merge into a handed_over (closed) incident even at 0 m and 1 min', () => {
    const match = findDuplicateIncident({
      crashLat: 13.1365,
      crashLng: 77.5646,
      reportedAtMs: BASE_TIME + 60_000,
      candidates: [makeCandidate({ status: 'handed_over' })],
    });

    expect(match).toBeNull();
  });

  it('24. escalates L3 -> L1 via worst-case merge when Caller 2 reports unconscious + severe bleeding', () => {
    const res = mergeWorstCaseTriage({
      existing: {
        avpu: 'A',
        bleeding: 'NONE',
        airway: 'CLEAR',
        mechanism: 'LOW_SPEED_FALL',
      },
      incoming: {
        avpu: 'U',
        bleeding: 'SEVERE_UNCONTROLLED',
        airway: 'CLEAR',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      reportCode: 'RPT-2002',
    });

    expect(res.previousTriage.level).toBe('L3');
    expect(res.mergedTriage.level).toBe('L1');
    expect(res.escalated).toBe(true);
    expect(res.mergedInput).toEqual({
      avpu: 'U',
      bleeding: 'SEVERE_UNCONTROLLED',
      airway: 'CLEAR',
      mechanism: 'HIGH_SPEED_COLLISION',
    });
    expect(res.escalationEntry).not.toBeNull();
    expect(res.escalationEntry!.from_level).toBe('L3');
    expect(res.escalationEntry!.to_level).toBe('L1');
    expect(res.escalationEntry!.report_code).toBe('RPT-2002');
  });

  it('25. never downgrades an existing L1 incident when a second caller reports milder L3 signs', () => {
    const res = mergeWorstCaseTriage({
      existing: {
        avpu: 'U',
        bleeding: 'SEVERE_UNCONTROLLED',
        airway: 'COMPROMISED',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      incoming: {
        avpu: 'A',
        bleeding: 'NONE',
        airway: 'CLEAR',
        mechanism: 'LOW_SPEED_FALL',
      },
      reportCode: 'RPT-2003',
    });

    expect(res.mergedTriage.level).toBe('L1');
    expect(res.escalated).toBe(false);
    expect(res.escalationEntry).toBeNull();
    expect(res.mergedInput.avpu).toBe('U');
    expect(res.mergedInput.bleeding).toBe('SEVERE_UNCONTROLLED');
    expect(res.mergedInput.airway).toBe('COMPROMISED');
  });

  it('26. combines distinct symptoms across two L2 callers to escalate L2 -> L1 via additive score >= 6', () => {
    // Caller 1: V (+2) + TWO_WHEELER_MODERATE (+1) = score 3 (L2)
    // Caller 2: CONTROLLED (+2) + PEDESTRIAN_STRUCK (+3) = score 5 (L2)
    // Worst-case union: V (+2) + CONTROLLED (+2) + PEDESTRIAN_STRUCK (+3) = score 7 -> L1!
    const res = mergeWorstCaseTriage({
      existing: {
        avpu: 'V',
        bleeding: 'NONE',
        airway: 'CLEAR',
        mechanism: 'TWO_WHEELER_MODERATE',
      },
      incoming: {
        avpu: 'A',
        bleeding: 'CONTROLLED',
        airway: 'CLEAR',
        mechanism: 'PEDESTRIAN_STRUCK',
      },
      reportCode: 'RPT-2004',
    });

    expect(res.previousTriage.level).toBe('L2');
    expect(res.mergedTriage.score).toBe(7);
    expect(res.mergedTriage.level).toBe('L1');
    expect(res.escalated).toBe(true);
  });
});

describe('Stage 2 — 2G SMS Ingest Pipeline & Public Rate Limiter', () => {
  it('27. decodes a rural dead-zone GH1 SMS string and routes via HAVERSINE_FALLBACK to L1 Sparsh', () => {
    const rawSms = encodeSmsPayload({
      incidentCode: 'RURAL-9041',
      lat: 13.262,
      lng: 77.542,
      triageLevel: 'L1',
      triageInput: {
        avpu: 'P',
        bleeding: 'CONTROLLED',
        airway: 'CLEAR',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
    });

    const decoded = decodeSmsPayload(rawSms);
    const decision = rankHospitalsForCrash({
      crashLat: decoded.lat,
      crashLng: decoded.lng,
      triageInput: decoded.triageInput,
      trafficRegime: 'FREE_FLOW',
      hospitals: SEED_HOSPITALS,
    });

    expect(decision.triage.level).toBe('L1');
    expect(decision.routeSource).toBe('HAVERSINE_FALLBACK');
    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-NH44-SPARSH-YEL');
    expect(decision.avoidedTransfer).toBe(true);
  });

  it('28. enforces per-IP sliding-window rate limit and resets after window expiry', () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const t0 = 1_700_000_000_000;

    expect(limiter.check('10.0.0.1', t0).allowed).toBe(true);
    expect(limiter.check('10.0.0.1', t0 + 1000).allowed).toBe(true);
    expect(limiter.check('10.0.0.1', t0 + 2000).allowed).toBe(true);

    const blocked = limiter.check('10.0.0.1', t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // Independent IP is unaffected
    expect(limiter.check('10.0.0.2', t0 + 3000).allowed).toBe(true);

    // After 60s window expires, original IP is allowed again
    expect(limiter.check('10.0.0.1', t0 + 61_000).allowed).toBe(true);
  });
});
