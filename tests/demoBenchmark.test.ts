import { describe, expect, it } from 'vitest';
import { createDemoHandover, createDemoIncident, DEMO_INCIDENT_CODE, demoDecision } from '../src/app/demo/scenario';
import { AVALAHALLI_DEMO_PRESET, CRASH_PRESETS } from '../src/config/presets';
import { SEED_HOSPITALS } from '../src/data/seedHospitals';
import { getHandoverSecondsRemaining } from '../src/lib/handoverCountdown';
import { findNearestCapableHospital, rankHospitalsForCrash } from '../src/lib/routingEngine';

describe('Guided demo and routing comparison', () => {
  it('carries the Avalahalli incident code and dispatch timestamp into the mock ER packet', () => {
    const incident = createDemoIncident('2026-12-12T20:00:00.000Z');
    const dispatchTime = '2026-12-12T20:01:00.000Z';
    const { hospital, handover } = createDemoHandover(incident, dispatchTime);

    expect(incident.incident_code).toBe(DEMO_INCIDENT_CODE);
    expect(handover.incident_id).toBe(incident.id);
    expect(handover.mock_packet_payload.incident_code).toBe(incident.incident_code);
    expect(handover.mock_packet_payload.receiving_hospital.code).toBe(hospital.code);
    expect(hospital.code).toBe(demoDecision.recommendedHospital.hospital.code);
    expect(handover.mock_packet_payload.triage_summary.level).toBe('L1');
    expect(handover.pre_arrival_checklist.every((item) => !item.done)).toBe(true);
    expect(getHandoverSecondsRemaining(handover, Date.parse(dispatchTime))).toBe(handover.eta_minutes * 60);
  });

  it('selects the closest tier match independently of ETDC order and ER congestion', () => {
    const preset = CRASH_PRESETS.find(({ id }) => id === 'nearest_hospital_full')!;
    const decision = rankHospitalsForCrash({
      ...preset,
      hospitals: SEED_HOSPITALS.map((hospital) =>
        hospital.code === 'HOSP-NH44-SPARSH-YEL'
          ? { ...hospital, sim_er_load_pct: 100, sim_icu_beds_available: 0 }
          : hospital
      ),
    });

    expect(findNearestCapableHospital(decision.rankedHospitals)?.hospital.code).toBe('HOSP-NH44-SPARSH-YEL');
    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-NH44-ASTER-CMI');
  });

  it('exposes the absence of a tier match for the closest-capable fallback', () => {
    const decision = rankHospitalsForCrash({
      ...AVALAHALLI_DEMO_PRESET,
      hospitals: SEED_HOSPITALS.filter((hospital) => hospital.sim_trauma_level > 1),
    });

    expect(findNearestCapableHospital(decision.rankedHospitals)).toBeUndefined();
  });
});
