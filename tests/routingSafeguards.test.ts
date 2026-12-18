import { describe, expect, it } from 'vitest';
import { AVALAHALLI_DEMO_PRESET } from '../src/config/presets';
import { ROUTING_CONFIG, scalePenaltyWeights } from '../src/config/routing';
import { SEED_HOSPITALS } from '../src/data/seedHospitals';
import { computeStalenessPenalty, rankHospitalsForCrash } from '../src/lib/routingEngine';

const closest = SEED_HOSPITALS.find(({ code }) => code === 'HOSP-YEL-NAVACHETHANA')!;
const capable = SEED_HOSPITALS.find(({ code }) => code === 'HOSP-NH44-SPARSH-YEL')!;

describe('L1 recommendation safeguard', () => {
  it('prefers an L1 match at the exact operational penalty limit', () => {
    const decision = rankHospitalsForCrash({
      ...AVALAHALLI_DEMO_PRESET,
      hospitals: [closest, { ...capable, sim_er_load_pct: 100, sim_icu_beds_available: 0 }],
      config: { ...ROUTING_CONFIG, l1MaxOperationalPenaltyMinutes: 53 },
    });
    expect(decision.scoreOnlyHospital.hospital.code).toBe(closest.code);
    expect(decision.recommendedHospital.hospital.code).toBe(capable.code);
    expect(decision.rankedHospitals[0]).toBe(decision.recommendedHospital);
    expect(decision.l1SafeguardOverridden).toBe(false);
    expect(decision.traumaTierWarning).toBeNull();
  });

  it('flags the exception if every L1 match exceeds the configured penalty limit', () => {
    const decision = rankHospitalsForCrash({
      ...AVALAHALLI_DEMO_PRESET,
      hospitals: [closest, { ...capable, sim_er_load_pct: 100, sim_icu_beds_available: 0 }],
    });
    expect(decision.recommendedHospital.hospital.code).toBe(closest.code);
    expect(decision.l1SafeguardOverridden).toBe(true);
    expect(decision.traumaTierWarning).toContain('Recommended hospital is below required trauma tier:');
    expect(decision.warnings).toContain(decision.traumaTierWarning);
    expect(decision.stabilizeFirstAdvisory).toBeNull();
  });

  it('distinguishes a missing tier from a penalty exception', () => {
    const decision = rankHospitalsForCrash({ ...AVALAHALLI_DEMO_PRESET, hospitals: [closest] });
    expect(decision.l1SafeguardOverridden).toBe(false);
    expect(decision.traumaTierWarning).toContain('no eligible simulated L1 match');
  });
});

describe('Hospital freshness eligibility', () => {
  const nowMs = Date.parse('2026-12-12T20:00:00Z');
  const statusAt = (minutes: number) => new Date(nowMs - minutes * 60_000).toISOString();

  it('uses the configured thresholds at precise boundaries', () => {
    const status = (age: number) => computeStalenessPenalty(statusAt(age), nowMs).freshnessStatus;
    expect(status(120)).toBe('FRESH');
    expect(status(120 + 1 / 60)).toBe('STALE');
    expect(status(240)).toBe('STALE');
    expect(status(240 + 1 / 60)).toBe('UNVERIFIED');
    expect(computeStalenessPenalty(undefined, nowMs)).toMatchObject({
      freshnessStatus: 'UNVERIFIED', statusAgeMinutes: null,
    });
  });

  it('excludes a lower-scoring unverified facility while a usable candidate exists', () => {
    const other = SEED_HOSPITALS.find(({ code }) => code === 'HOSP-NH44-ASTER-CMI')!;
    const config = scalePenaltyWeights(ROUTING_CONFIG, 0);
    const decision = rankHospitalsForCrash({
      ...AVALAHALLI_DEMO_PRESET, config, nowMs,
      hospitals: [{ ...capable, status_updated_at: statusAt(241) }, { ...other, status_updated_at: statusAt(121) }],
    });
    expect(decision.scoreOnlyHospital.hospital.code).toBe(capable.code);
    expect(decision.recommendedHospital.hospital.code).toBe(other.code);
    expect(decision.warnings).toContainEqual(expect.stringMatching(/Confirm Aster CMI Hospital's status by phone/));
  });

  it('uses the nearest fallback with a phone advisory when every claim is unverified', () => {
    const decision = rankHospitalsForCrash({
      ...AVALAHALLI_DEMO_PRESET, nowMs,
      hospitals: [{ ...capable, status_updated_at: statusAt(300) }, { ...closest, id: 'missing-heartbeat' }],
    });
    expect(decision.recommendedHospital.hospital.code).toBe(closest.code);
    expect(decision.avoidedTransfer).toBe(false);
    expect(decision.warnings).toContainEqual(expect.stringMatching(/UNVERIFIED_FALLBACK: Call to confirm/));
  });
});
