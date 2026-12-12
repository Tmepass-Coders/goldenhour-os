import { describe, expect, it } from 'vitest';
import { ROUTING_CONFIG, scalePenaltyWeights } from '../src/config/routing';
import {
  computeEffectiveTraumaLevel,
  computeStalenessPenalty,
  rankHospitalsForCrash,
} from '../src/lib/routingEngine';
import {
  formatCountdown,
  getHandoverArrivalEpochMs,
  getHandoverSecondsRemaining,
} from '../src/lib/handoverCountdown';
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

  it('34. scales stalenessPenaltyMinutes proportionally in scalePenaltyWeights (+/- 50%)', () => {
    const half = scalePenaltyWeights(ROUTING_CONFIG, 0.5);
    const high = scalePenaltyWeights(ROUTING_CONFIG, 1.5);

    expect(half.stalenessPenaltyMinutes.map((t) => t.penaltyMin)).toEqual([0, 3, 7.5]);
    expect(high.stalenessPenaltyMinutes.map((t) => t.penaltyMin)).toEqual([0, 9, 22.5]);
  });

  it('35. anchors ER handover countdown to dispatched_at/created_at and ignores updated_at mutations', () => {
    const dispatchedAt = '2026-12-12T20:00:00.000Z';
    const createdAt = '2026-12-12T19:59:00.000Z';
    const checkNowMs = Date.parse('2026-12-12T20:03:00.000Z'); // 3 min after dispatch

    const baseHandover = {
      created_at: createdAt,
      eta_minutes: 11,
      mock_packet_payload: {
        dispatched_at: dispatchedAt,
      } as unknown as import('../src/types/db').MockHandoverPacket,
    };

    const arrivalBefore = getHandoverArrivalEpochMs(baseHandover);
    const remainingBefore = getHandoverSecondsRemaining(baseHandover, checkNowMs);
    expect(remainingBefore).toBe(8 * 60); // 11m - 3m = 8m (08:00)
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

  it('36. enforces effectiveTraumaLevel consistency on downgraded L1 and L2 hospitals', () => {
    const sparshL1 = SEED_HOSPITALS.find((h) => h.code === 'HOSP-NH44-SPARSH-YEL')!;
    const manipalL2 = SEED_HOSPITALS.find((h) => h.code === 'HOSP-NH44-MANIPAL-YEL')!;

    // L1 missing Blood Bank -> effective L2
    const l1NoBlood = computeEffectiveTraumaLevel({
      ...sparshL1,
      sim_capabilities: { ...sparshL1.sim_capabilities, blood_bank: false },
    });
    expect(l1NoBlood.effectiveTraumaLevel).toBe(2);
    expect(l1NoBlood.capabilityDowngraded).toBe(true);
    expect(l1NoBlood.missingCriticalAssets).toEqual(['Blood Bank']);

    // L2 missing 24x7 OT -> effective L3
    const l2NoOt = computeEffectiveTraumaLevel({
      ...manipalL2,
      sim_capabilities: { ...manipalL2.sim_capabilities, ot_24x7: false },
    });
    expect(l2NoOt.effectiveTraumaLevel).toBe(3);
    expect(l2NoOt.capabilityDowngraded).toBe(true);
    expect(l2NoOt.missingCriticalAssets).toEqual(['24x7 OT']);

    // L2 with CT + 24x7 OT intact -> stays L2 (not downgraded)
    const l2Intact = computeEffectiveTraumaLevel(manipalL2);
    expect(l2Intact.effectiveTraumaLevel).toBe(2);
    expect(l2Intact.capabilityDowngraded).toBe(false);
    expect(l2Intact.missingCriticalAssets).toEqual([]);
  });
});
