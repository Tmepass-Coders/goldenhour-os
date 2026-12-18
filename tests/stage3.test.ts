import { describe, expect, it } from 'vitest';
import { ROUTING_CONFIG, scalePenaltyWeights, tunablePenaltyWeights } from '../src/config/routing';
import {
  computeEffectiveTraumaLevel,
  computeStalenessPenalty,
  rankHospitalsForCrash,
} from '../src/lib/routingEngine';
import {
  computeHandoverRemainingSeconds,
  formatCountdown,
  getHandoverArrivalEpochMs,
  getHandoverSecondsRemaining,
} from '../src/lib/handoverCountdown';
import { createSeededRng } from '../src/lib/seededRng';
import { SEED_HOSPITALS } from '../supabase/seed';

const NOW_MS = Date.parse('2026-12-12T20:00:00.000Z');

describe('Stage 3 — Data Freshness (Staleness), Capability Asset Downgrade & Explainability', () => {
  it('29. applies 0m for <=2h FRESH, +6m for 2-4h STALE, and +15m for >4h CRITICAL_STALE', () => {
    const fresh = computeStalenessPenalty(
      new Date(NOW_MS - 30 * 60_000).toISOString(),
      NOW_MS
    );
    expect(fresh.freshnessStatus).toBe('FRESH');
    expect(fresh.stalenessPenaltyMin).toBe(0);

    const stale = computeStalenessPenalty(
      new Date(NOW_MS - 180 * 60_000).toISOString(),
      NOW_MS
    );
    expect(stale.freshnessStatus).toBe('STALE');
    expect(stale.stalenessPenaltyMin).toBe(6);

    const critical = computeStalenessPenalty(
      new Date(NOW_MS - 300 * 60_000).toISOString(),
      NOW_MS
    );
    expect(critical.freshnessStatus).toBe('CRITICAL_STALE');
    expect(critical.stalenessPenaltyMin).toBe(15);
  });

  it('30. diverts Avalahalli L1 crash from 5h-stale Sparsh (+15m) to fresh L1 Aster CMI', () => {
    const hospitalsWithStaleSparsh = SEED_HOSPITALS.map((h) => ({
      ...h,
      status_updated_at:
        h.code === 'HOSP-NH44-SPARSH-YEL'
          ? new Date(NOW_MS - 5 * 60 * 60_000).toISOString()
          : new Date(NOW_MS - 15 * 60_000).toISOString(),
    }));

    const decision = rankHospitalsForCrash({
      crashLat: 13.1365,
      crashLng: 77.5646,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'U',
        bleeding: 'CONTROLLED',
        airway: 'COMPROMISED',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: hospitalsWithStaleSparsh,
      nowMs: NOW_MS,
    });

    const sparshEval = decision.rankedHospitals.find(
      (r) => r.hospital.code === 'HOSP-NH44-SPARSH-YEL'
    )!;
    expect(sparshEval.freshnessStatus).toBe('CRITICAL_STALE');
    expect(sparshEval.stalenessPenaltyMin).toBe(15);
    expect(sparshEval.etdcMin).toBe(26.0);
    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-NH44-ASTER-CMI');
    expect(decision.recommendedHospital.etdcMin).toBe(24.0);
  });

  it('31. downgrades L1 Sparsh to effective L2 when Neurosurgery is toggled OFF and diverts L1 crash to Aster CMI', () => {
    const hospitalsNoNeuro = SEED_HOSPITALS.map((h) =>
      h.code === 'HOSP-NH44-SPARSH-YEL'
        ? { ...h, sim_capabilities: { ...h.sim_capabilities, neurosurgery: false } }
        : h
    );

    const sparsh = hospitalsNoNeuro.find((h) => h.code === 'HOSP-NH44-SPARSH-YEL')!;
    const eff = computeEffectiveTraumaLevel(sparsh);
    expect(eff.effectiveTraumaLevel).toBe(2);
    expect(eff.capabilityDowngraded).toBe(true);
    expect(eff.missingCriticalAssets).toContain('Neurosurgery');

    const decision = rankHospitalsForCrash({
      crashLat: 13.1365,
      crashLng: 77.5646,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'U',
        bleeding: 'CONTROLLED',
        airway: 'COMPROMISED',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: hospitalsNoNeuro,
    });

    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-NH44-ASTER-CMI');
  });

  it('32. downgrades L1 Sparsh to effective L3 when CT Scan is toggled OFF', () => {
    const sparshBase = SEED_HOSPITALS.find((h) => h.code === 'HOSP-NH44-SPARSH-YEL')!;
    const eff = computeEffectiveTraumaLevel({
      ...sparshBase,
      sim_capabilities: { ...sparshBase.sim_capabilities, ct_scan: false },
    });

    expect(eff.effectiveTraumaLevel).toBe(3);
    expect(eff.capabilityDowngraded).toBe(true);
    expect(eff.missingCriticalAssets).toContain('CT Scan');
  });

  it('33. produces exact additive ETDC breakdown components and non-empty explainability summary', () => {
    const decision = rankHospitalsForCrash({
      crashLat: 13.1365,
      crashLng: 77.5646,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'U',
        bleeding: 'CONTROLLED',
        airway: 'COMPROMISED',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: SEED_HOSPITALS,
    });

    for (const item of [decision.nearestHospital, decision.recommendedHospital]) {
      const sum =
        Math.round(
          (item.travelEtaMin +
            item.congestionPenaltyMin +
            item.capabilityPenaltyMin +
            item.zeroIcuPenaltyMin +
            item.stalenessPenaltyMin +
            item.pmRahatPenaltyMin) *
            10
        ) / 10;
      expect(sum).toBe(item.etdcMin);
      expect(item.explanation.length).toBeGreaterThan(5);
    }

    expect(decision.recommendationSummary).toContain('Sparsh Hospital Yelahanka');
    expect(decision.recommendationSummary).toContain('42.5 simulated ETDC min');
  });

  it('scales one nonzero penalty without changing other weights or policy limits', () => {
    const label = 'L1 case to L2 facility';
    expect(tunablePenaltyWeights(ROUTING_CONFIG)).toHaveLength(11);
    const varied = scalePenaltyWeights(ROUTING_CONFIG, 1.25, label);
    expect(varied).toEqual({
      ...ROUTING_CONFIG,
      penalties: {
        ...ROUTING_CONFIG.penalties,
        capabilityMismatchPenaltyMin: {
          ...ROUTING_CONFIG.penalties.capabilityMismatchPenaltyMin,
          1: { ...ROUTING_CONFIG.penalties.capabilityMismatchPenaltyMin[1], 2: 30 },
        },
      },
    });
  });

  it('34. scales stalenessPenaltyMinutes proportionally in scalePenaltyWeights (+/- 50%)', () => {
    const half = scalePenaltyWeights(ROUTING_CONFIG, 0.5);
    const high = scalePenaltyWeights(ROUTING_CONFIG, 1.5);

    expect(half.penalties.stalenessPenaltyMinutes.map((t) => t.penaltyMin)).toEqual([0, 3, 7.5]);
    expect(high.penalties.stalenessPenaltyMinutes.map((t) => t.penaltyMin)).toEqual([0, 9, 22.5]);
  });

  it('35. anchors ER handover countdown to dispatched_at and ignores updated_at mutations', () => {
    const dispatchedAt = '2026-12-12T20:00:00.000Z';
    const createdAt = '2026-12-12T19:59:00.000Z';
    const checkNowMs = Date.parse('2026-12-12T20:03:00.000Z'); // 3 min after dispatch

    expect(computeHandoverRemainingSeconds(dispatchedAt, 11, checkNowMs)).toBe(8 * 60);

    const baseHandover = {
      created_at: createdAt,
      eta_minutes: 11,
      mock_packet_payload: {
        dispatched_at: dispatchedAt,
      } as unknown as import('../src/types/db').MockHandoverPacket,
    };

    const arrivalBefore = getHandoverArrivalEpochMs(baseHandover);
    const remainingBefore = getHandoverSecondsRemaining(baseHandover, checkNowMs);
    expect(remainingBefore).toBe(8 * 60);
    expect(formatCountdown(remainingBefore)).toBe('08:00');

    // Simulate checklist toggle advancing updated_at (must not alter arrival epoch)
    const afterChecklistToggle = {
      ...baseHandover,
      updated_at: '2026-12-12T20:03:00.000Z',
    };
    expect(getHandoverArrivalEpochMs(afterChecklistToggle)).toBe(arrivalBefore);
    expect(getHandoverSecondsRemaining(afterChecklistToggle, checkNowMs)).toBe(8 * 60);

    // Fallback to created_at when dispatched_at is absent on legacy packets
    const legacyHandover = {
      created_at: createdAt,
      eta_minutes: 10,
      mock_packet_payload: {} as unknown as import('../src/types/db').MockHandoverPacket,
    };
    expect(getHandoverSecondsRemaining(legacyHandover, checkNowMs)).toBe(6 * 60);
  });

  it('36. triggers Two-Stage Stabilize-First advisory for OBSTRUCTED airway when L1 travel > 20m and closer stabilization hospital <= 8m exists', () => {
    // Avalahalli crash under FREE_FLOW when closer L1 hospitals are saturated (98% ER),
    // routing L1 definitive care to Fortis Yeshwanthpur (25.0m travel > 20m) while
    // Navachethana Hospital (PM-RAHAT Lite, 8.0m travel <= 8m) is available for Stage 1 stabilization.
    const closerL1Full = new Set([
      'HOSP-NH44-SPARSH-YEL',
      'HOSP-NH44-ASTER-CMI',
      'HOSP-NH44-MANIPAL-HEB',
      'HOSP-LINK-RAMAIAH',
    ]);
    const hospitalsWithCloserL1Full = SEED_HOSPITALS.map((h) =>
      closerL1Full.has(h.code)
        ? { ...h, sim_er_load_pct: 98, sim_icu_beds_available: 0 }
        : h
    );

    const decision = rankHospitalsForCrash({
      crashLat: 13.1365,
      crashLng: 77.5646,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'U',
        bleeding: 'CONTROLLED',
        airway: 'OBSTRUCTED',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: hospitalsWithCloserL1Full,
    });

    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-NH48-FORTIS-YESH');
    expect(decision.recommendedHospital.travelEtaMin).toBeGreaterThan(20);
    expect(decision.stabilizeFirstAdvisory).not.toBeNull();
    expect(decision.stabilizeFirstAdvisory!.stage1Hospital.hospital.code).toBe(
      'HOSP-YEL-NAVACHETHANA'
    );
    expect(decision.stabilizeFirstAdvisory!.stage1Hospital.travelEtaMin).toBeLessThanOrEqual(8);
    expect(decision.stabilizeFirstAdvisory!.stage2Hospital.hospital.code).toBe(
      'HOSP-NH48-FORTIS-YESH'
    );
  });

  it('37. does NOT trigger Stabilize-First advisory for L2/L3 or when L1 travel is already <= 20m', () => {
    // Avalahalli L1 (Sparsh is 11m away <= 20m) -> must NOT trigger
    const closeL1 = rankHospitalsForCrash({
      crashLat: 13.1365,
      crashLng: 77.5646,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'U',
        bleeding: 'SEVERE_UNCONTROLLED',
        airway: 'OBSTRUCTED',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: SEED_HOSPITALS,
    });
    expect(closeL1.recommendedHospital.travelEtaMin).toBeLessThanOrEqual(20);
    expect(closeL1.stabilizeFirstAdvisory).toBeNull();

    // Devanahalli L3 minor crash -> must NOT trigger
    const mildL3 = rankHospitalsForCrash({
      crashLat: 13.218,
      crashLng: 77.705,
      trafficRegime: 'PEAK_CONGESTION',
      triageInput: {
        avpu: 'A',
        bleeding: 'NONE',
        airway: 'CLEAR',
        mechanism: 'LOW_SPEED_FALL',
      },
      hospitals: SEED_HOSPITALS,
    });
    expect(mildL3.stabilizeFirstAdvisory).toBeNull();
  });

  it('38. downgrades L2 hospital to effective L3 when 24x7 OT is toggled OFF', () => {
    const manipalL2 = SEED_HOSPITALS.find((h) => h.code === 'HOSP-NH44-MANIPAL-YEL')!;

    const l2NoOt = computeEffectiveTraumaLevel({
      ...manipalL2,
      sim_capabilities: { ...manipalL2.sim_capabilities, ot_24x7: false },
    });
    expect(l2NoOt.effectiveTraumaLevel).toBe(3);
    expect(l2NoOt.capabilityDowngraded).toBe(true);
    expect(l2NoOt.missingCriticalAssets).toEqual(['24x7 OT']);

    const l2Intact = computeEffectiveTraumaLevel(manipalL2);
    expect(l2Intact.effectiveTraumaLevel).toBe(2);
    expect(l2Intact.capabilityDowngraded).toBe(false);
    expect(l2Intact.missingCriticalAssets).toEqual([]);
  });

  it('39. produces reproducible draws from deterministic seeded PRNG (seed=2027)', () => {
    const rngA = createSeededRng(2027);
    const rngB = createSeededRng(2027);
    const drawsA = Array.from({ length: 10 }, () => rngA());
    const drawsB = Array.from({ length: 10 }, () => rngB());

    expect(drawsA).toEqual(drawsB);
    for (const v of drawsA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
