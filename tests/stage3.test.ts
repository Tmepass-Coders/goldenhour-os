import { describe, expect, it } from 'vitest';
import { ROUTING_CONFIG, scalePenaltyWeights } from '../src/config/routing';
import {
  computeEffectiveTraumaLevel,
  computeStalenessPenalty,
  rankHospitalsForCrash,
} from '../src/lib/routingEngine';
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
});
