import { describe, expect, it } from 'vitest';
import { AVALAHALLI_DEMO_PRESET } from '../src/config/presets';
import { ROUTING_CONFIG } from '../src/config/routing';
import { SEED_HOSPITALS } from '../src/data/seedHospitals';
import { rankHospitalsForCrash } from '../src/lib/routingEngine';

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
