import { describe, expect, it } from 'vitest';
import { evaluateTriage } from '../src/lib/triageEngine';
import { rankHospitalsForCrash } from '../src/lib/routingEngine';
import { decodeSmsPayload, encodeSmsPayload } from '../src/lib/smsPayload';
import { MemoryStorage, OfflineIncidentQueue } from '../src/lib/offlineQueue';
import { SEED_HOSPITALS } from '../supabase/seed';
import type { HospitalRecord, OfflineIncidentPayload } from '../src/types';

describe('Triage Engine (Deterministic Rules)', () => {
  it('1. classifies A + NONE + CLEAR + LOW_SPEED_FALL as L3 (score 0)', () => {
    const res = evaluateTriage({
      avpu: 'A',
      bleeding: 'NONE',
      airway: 'CLEAR',
      mechanism: 'LOW_SPEED_FALL',
    });
    expect(res.level).toBe('L3');
    expect(res.requiredTraumaLevel).toBe(3);
    expect(res.score).toBe(0);
    expect(res.redFlagsTriggered).toHaveLength(0);
  });

  it('2. classifies A + NONE + CLEAR + TWO_WHEELER_MODERATE as L3 (score 1)', () => {
    const res = evaluateTriage({
      avpu: 'A',
      bleeding: 'NONE',
      airway: 'CLEAR',
      mechanism: 'TWO_WHEELER_MODERATE',
    });
    expect(res.level).toBe('L3');
    expect(res.score).toBe(1);
  });

  it('3. classifies V + NONE + CLEAR + TWO_WHEELER_MODERATE as L2 (score 3)', () => {
    const res = evaluateTriage({
      avpu: 'V',
      bleeding: 'NONE',
      airway: 'CLEAR',
      mechanism: 'TWO_WHEELER_MODERATE',
    });
    expect(res.level).toBe('L2');
    expect(res.requiredTraumaLevel).toBe(2);
    expect(res.score).toBe(3);
  });

  it('4. classifies CONTROLLED bleeding + HIGH_SPEED_COLLISION as L2 (score 4)', () => {
    const res = evaluateTriage({
      avpu: 'A',
      bleeding: 'CONTROLLED',
      airway: 'CLEAR',
      mechanism: 'HIGH_SPEED_COLLISION',
    });
    expect(res.level).toBe('L2');
    expect(res.score).toBe(4);
  });

  it('5. classifies EJECTION_OR_ROLLOVER alone as L2 (score 3)', () => {
    const res = evaluateTriage({
      avpu: 'A',
      bleeding: 'NONE',
      airway: 'CLEAR',
      mechanism: 'EJECTION_OR_ROLLOVER',
    });
    expect(res.level).toBe('L2');
    expect(res.score).toBe(3);
  });

  it('6. triggers immediate L1 red flag for AVPU = P', () => {
    const res = evaluateTriage({
      avpu: 'P',
      bleeding: 'NONE',
      airway: 'CLEAR',
      mechanism: 'LOW_SPEED_FALL',
    });
    expect(res.level).toBe('L1');
    expect(res.redFlagsTriggered.length).toBe(1);
  });

  it('7. triggers immediate L1 red flag for AVPU = U', () => {
    const res = evaluateTriage({
      avpu: 'U',
      bleeding: 'NONE',
      airway: 'CLEAR',
      mechanism: 'LOW_SPEED_FALL',
    });
    expect(res.level).toBe('L1');
    expect(res.redFlagsTriggered.length).toBe(1);
  });

  it('8. triggers immediate L1 red flag for SEVERE_UNCONTROLLED bleeding', () => {
    const res = evaluateTriage({
      avpu: 'A',
      bleeding: 'SEVERE_UNCONTROLLED',
      airway: 'CLEAR',
      mechanism: 'LOW_SPEED_FALL',
    });
    expect(res.level).toBe('L1');
    expect(res.redFlagsTriggered[0]).toContain('Severe / uncontrolled hemorrhage');
  });

  it('9. triggers immediate L1 red flag for COMPROMISED airway', () => {
    const res = evaluateTriage({
      avpu: 'A',
      bleeding: 'NONE',
      airway: 'COMPROMISED',
      mechanism: 'LOW_SPEED_FALL',
    });
    expect(res.level).toBe('L1');
    expect(res.redFlagsTriggered[0]).toContain('Compromised');
  });

  it('10. triggers immediate L1 red flag for OBSTRUCTED airway', () => {
    const res = evaluateTriage({
      avpu: 'A',
      bleeding: 'NONE',
      airway: 'OBSTRUCTED',
      mechanism: 'LOW_SPEED_FALL',
    });
    expect(res.level).toBe('L1');
    expect(res.redFlagsTriggered[0]).toContain('Obstructed');
  });

  it('11. escalates to L1 via additive score >= 6 (PEDESTRIAN_STRUCK + V + CONTROLLED) with zero red flags', () => {
    const res = evaluateTriage({
      avpu: 'V',
      bleeding: 'CONTROLLED',
      airway: 'CLEAR',
      mechanism: 'PEDESTRIAN_STRUCK',
    });
    expect(res.score).toBe(7);
    expect(res.redFlagsTriggered).toHaveLength(0);
    expect(res.level).toBe('L1');
  });
});

describe('Routing Engine (ETDC, Ties, Edge Cases, Fallback)', () => {
  it('12. routes L1 trauma at Avalahalli past nearest L3 clinic to L1 Sparsh Yelahanka (avoided transfer)', () => {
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

    expect(decision.routeSource).toBe('PRECOMPUTED_CORRIDOR');
    expect(decision.nearestHospital.hospital.code).toBe('HOSP-YEL-NAVACHETHANA');
    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-NH44-SPARSH-YEL');
    expect(decision.avoidedTransfer).toBe(true);
    expect(decision.etdcSavedMin).toBeGreaterThan(0);
  });

  it('13. routes L3 minor injury at Avalahalli to nearest local L3 hospital without unnecessary bypass', () => {
    const decision = rankHospitalsForCrash({
      crashLat: 13.1365,
      crashLng: 77.5646,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'A',
        bleeding: 'NONE',
        airway: 'CLEAR',
        mechanism: 'LOW_SPEED_FALL',
      },
      hospitals: SEED_HOSPITALS,
    });

    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-YEL-NAVACHETHANA');
    expect(decision.recommendedHospital.capabilityMatch).toBe(true);
    expect(decision.avoidedTransfer).toBe(false);
  });

  it('14. breaks exact ETDC ties deterministically (trauma level -> ETA -> ER load -> code)', () => {
    const baseHospital: HospitalRecord = {
      code: 'HOSP-B',
      name: 'Hospital B',
      corridor: 'NH-44',
      address: 'Test',
      lat: 13.3,
      lng: 77.7,
      coord_verified: false,
      is_simulated_status: true,
      sim_trauma_level: 1,
      sim_pm_rahat_status: 'DESIGNATED',
      sim_er_load_pct: 50,
      sim_icu_beds_available: 4,
      sim_capabilities: { ct_scan: true, neurosurgery: true, blood_bank: true, ot_24x7: true },
    };
    const twinA: HospitalRecord = { ...baseHospital, code: 'HOSP-A', name: 'Hospital A' };

    const decision = rankHospitalsForCrash({
      crashLat: 13.35,
      crashLng: 77.7,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'U',
        bleeding: 'NONE',
        airway: 'CLEAR',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: [baseHospital, twinA],
    });

    expect(decision.rankedHospitals[0].etdcMin).toBe(decision.rankedHospitals[1].etdcMin);
    expect(decision.recommendedHospital.hospital.code).toBe('HOSP-A');
  });

  it('15. handles all hospitals full (100% load, 0 ICU) gracefully with overload warning', () => {
    const allFull = SEED_HOSPITALS.map((h) => ({
      ...h,
      sim_er_load_pct: 100,
      sim_icu_beds_available: 0,
    }));

    const decision = rankHospitalsForCrash({
      crashLat: 13.106,
      crashLng: 77.604,
      trafficRegime: 'MODERATE',
      triageInput: {
        avpu: 'U',
        bleeding: 'SEVERE_UNCONTROLLED',
        airway: 'CLEAR',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: allFull,
    });

    expect(decision.recommendedHospital).toBeDefined();
    expect(decision.warnings.some((w) => w.startsWith('ALL_HOSPITALS_OVERLOADED'))).toBe(true);
  });

  it('16. handles no L1 hospital available for L1 patient by picking best L2 and emitting warning', () => {
    const noL1Hospitals = SEED_HOSPITALS.filter((h) => h.sim_trauma_level > 1);

    const decision = rankHospitalsForCrash({
      crashLat: 13.1365,
      crashLng: 77.5646,
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'U',
        bleeding: 'SEVERE_UNCONTROLLED',
        airway: 'CLEAR',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: noL1Hospitals,
    });

    expect(decision.recommendedHospital.hospital.sim_trauma_level).toBe(2);
    expect(decision.recommendedHospital.capabilityMatch).toBe(false);
    expect(decision.warnings.some((w) => w.startsWith('NO_CAPABLE_HOSPITAL_IN_DATASET'))).toBe(true);
  });

  it('17. switches to Haversine + traffic fallback when crash is outside precomputed zones', () => {
    const decision = rankHospitalsForCrash({
      crashLat: 13.262,
      crashLng: 77.542,
      trafficRegime: 'PEAK_CONGESTION',
      triageInput: {
        avpu: 'P',
        bleeding: 'CONTROLLED',
        airway: 'CLEAR',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      hospitals: SEED_HOSPITALS,
    });

    expect(decision.routeSource).toBe('HAVERSINE_FALLBACK');
    expect(decision.matchedZoneId).toBeNull();
    expect(decision.warnings.some((w) => w.startsWith('HAVERSINE_FALLBACK_ACTIVE'))).toBe(true);
    expect(decision.recommendedHospital.travelEtaMin).toBeGreaterThan(10);
  });
});

describe('SMS Fallback Encoder/Decoder & Offline Queue Idempotency', () => {
  it('18. encodes <=160-char GSM SMS string and round-trip decodes cleanly; rejects malformed strings', () => {
    const encoded = encodeSmsPayload({
      incidentCode: 'GH-2026-0099',
      lat: 13.262,
      lng: 77.542,
      triageLevel: 'L1',
      triageInput: {
        avpu: 'P',
        bleeding: 'SEVERE_UNCONTROLLED',
        airway: 'COMPROMISED',
        mechanism: 'EJECTION_OR_ROLLOVER',
      },
      recommendedHospitalCode: 'HOSP-NH44-SPARSH-YEL',
    });

    expect(encoded.length).toBeLessThanOrEqual(160);

    const decoded = decodeSmsPayload(encoded);
    expect(decoded.version).toBe('GH1');
    expect(decoded.incidentCode).toBe('GH-2026-0099');
    expect(decoded.lat).toBeCloseTo(13.262, 4);
    expect(decoded.lng).toBeCloseTo(77.542, 4);
    expect(decoded.triageLevel).toBe('L1');
    expect(decoded.triageInput).toEqual({
      avpu: 'P',
      bleeding: 'SEVERE_UNCONTROLLED',
      airway: 'COMPROMISED',
      mechanism: 'EJECTION_OR_ROLLOVER',
    });
    expect(decoded.recommendedHospitalCode).toBe('HOSP-NH44-SPARSH-YEL');

    expect(() => decodeSmsPayload('BAD|PAYLOAD')).toThrow();
  });

  it('19. enforces offline queue idempotency before & after flush and retries on transient errors', async () => {
    const queue = new OfflineIncidentQueue(new MemoryStorage());
    const item: OfflineIncidentPayload = {
      clientOfflineId: 'offline-uuid-001',
      createdAt: '2026-12-12T17:00:00.000Z',
      crashLat: 13.262,
      crashLng: 77.542,
      locationLabel: 'SH-9 Rural Stretch',
      trafficRegime: 'FREE_FLOW',
      triageInput: {
        avpu: 'P',
        bleeding: 'CONTROLLED',
        airway: 'CLEAR',
        mechanism: 'HIGH_SPEED_COLLISION',
      },
      smsPayload: 'GH1|GH-2026-0001|13.2620,77.5420|L1|PCC2|HOSP-NH44-SPARSH-YEL',
    };

    expect(queue.enqueue(item)).toEqual({ enqueued: true });
    expect(queue.enqueue(item)).toEqual({ enqueued: false, reason: 'DUPLICATE_PENDING' });
    expect(queue.getPending()).toHaveLength(1);

    const failRes = await queue.flush(async () => {
      throw new Error('Network unreachable');
    });
    expect(failRes).toEqual({ syncedCount: 0, failedCount: 1, remainingCount: 1 });
    expect(queue.getPending()[0].attempts).toBe(1);

    const deliveredIds: string[] = [];
    const okRes = await queue.flush(async (payload) => {
      deliveredIds.push(payload.clientOfflineId);
    });
    expect(okRes).toEqual({ syncedCount: 1, failedCount: 0, remainingCount: 0 });
    expect(deliveredIds).toEqual(['offline-uuid-001']);
    expect(queue.isSynced('offline-uuid-001')).toBe(true);

    expect(queue.enqueue(item)).toEqual({ enqueued: false, reason: 'ALREADY_SYNCED' });
  });
});
