import type { EtdcPenalties, RoutingConfig } from '../types';

/**
 * Routing & ETDC (Effective Time to Definitive Care) configuration.
 *
 * IMPORTANT: Every numerical weight, speed, multiplier, and penalty below is an
 * ENGINEERING ASSUMPTION for prototype simulation — NOT clinically validated.
 *
 * Contextual motivation (NOT direct parameter derivation):
 * - Maharashtra 108 EMS study reported mean scene-to-hospital travel time of 39.41 min
 *   (up to 77 min in Raigad) and mean ER handover delay of 10.85 min (up to 26-30 min).
 *   Source: PMC10692338 (Dec 2023) — https://pmc.ncbi.nlm.nih.gov/articles/PMC10692338/
 * - Tertiary Indian trauma study found 83% of trauma patients were referred from other
 *   facilities (77% RTAs), with median injury-to-reporting time of 250 min.
 *   Source: PMC11006027 (Mar 2024) — https://pmc.ncbi.nlm.nih.gov/articles/PMC11006027/
 */
export const ROUTING_CONFIG: RoutingConfig = {
  fallback: {
    // ASSUMPTION (not clinically validated): Straight-line km to estimated road km multiplier.
    roadCircuityFactor: 1.32,
    // ASSUMPTION (not clinically validated): Blended Bengaluru highway/arterial ambulance speed (km/h).
    avgAmbulanceSpeedKmph: 42,
    // ASSUMPTION (not clinically validated): Minimum travel floor (minutes) for adjacent crashes.
    minTravelMinutes: 3,
  },

  trafficMultipliers: {
    // ASSUMPTION (not clinically validated): Baseline free-flow travel multiplier.
    FREE_FLOW: 1.0,
    // ASSUMPTION (not clinically validated): Moderate daytime traffic multiplier.
    MODERATE: 1.25,
    // ASSUMPTION (not clinically validated): Peak Bengaluru rush-hour traffic multiplier.
    PEAK_CONGESTION: 1.55,
  },

  // Every additive ETDC weight is expressed in model minutes pending pilot calibration.
  penalties: {
    congestionPenaltyMinutes: [
      { maxLoadPct: 59, penaltyMin: 0 }, // Normal simulated ER load, model min.
      { maxLoadPct: 79, penaltyMin: 6 }, // Busy simulated ER load, model min.
      { maxLoadPct: 94, penaltyMin: 16 }, // Crowded simulated ER load, model min.
      { maxLoadPct: 100, penaltyMin: 35 }, // Saturated simulated ER load, model min.
    ],
    capabilityMismatchPenaltyMin: {
      1: {
        1: 0, // L1 case and L1 facility, model min.
        2: 24, // L1 case and L2 facility, model min.
        3: 45, // L1 case and L3 facility, model min.
      },
      2: {
        1: 0, // L2 case and L1 facility, model min.
        2: 0, // L2 case and L2 facility, model min.
        3: 20, // L2 case and L3 facility, model min.
      },
      3: {
        1: 0, // L3 case and L1 facility, model min.
        2: 0, // L3 case and L2 facility, model min.
        3: 0, // L3 case and L3 facility, model min.
      },
    },
    // Model minutes applied when an L1 case has no simulated trauma ICU bed.
    zeroIcuBedsPenaltyForL1Min: 18,
    stalenessPenaltyMinutes: [
      { maxAgeMinutes: 120, penaltyMin: 0, status: 'FRESH' }, // Status up to two hours old, model min.
      { maxAgeMinutes: 240, penaltyMin: 6, status: 'STALE' }, // Status over two and up to four hours old, model min.
      { maxAgeMinutes: Infinity, penaltyMin: 15, status: 'CRITICAL_STALE' }, // Status over four hours old, model min.
    ],
    pmRahatPenaltyMin: {
      DESIGNATED: 0, // Simulated designated status, model min.
      LITE: 0.5, // Simulated stabilization-only scheme status, model min.
      NON_DESIGNATED: 2, // Simulated non-designated status, model min.
    },
  },

  // ASSUMPTION (not clinically validated): Max distance (km) from a precomputed corridor anchor
  // before switching to Haversine + circuity fallback.
  precomputedZoneMatchRadiusKm: 4.0,

  // Prototype allowance in model minutes for ER load, ICU availability and status age
  // combined. Start at the existing L1-to-L3 penalty for simulation; calibrate in shadow mode.
  l1MaxOperationalPenaltyMinutes: 45,

  // ASSUMPTION (not clinically validated): Thresholds for Two-Stage "Stabilize-First" advisory
  // (operationalizing PM-RAHAT Lite stabilization + referral) when an immediately life-threatening
  // airway obstruction or severe uncontrolled hemorrhage occurs far (>20m) from definitive L1 care
  // and a non-overloaded stabilization hospital is reachable within <=8m.
  stabilizeFirst: {
    minL1TravelMinutes: 20,
    maxStabilizationTravelMinutes: 8,
  },
};

const TRAUMA_LEVELS = [1, 2, 3] as const;
const SCHEME_STATUSES = ['DESIGNATED', 'LITE', 'NON_DESIGNATED'] as const;

function mapPenaltyWeights(
  penalties: EtdcPenalties,
  map: (minutes: number, label: string) => number,
): EtdcPenalties {
  const capability = penalties.capabilityMismatchPenaltyMin;
  const mappedCapability = { 1: { ...capability[1] }, 2: { ...capability[2] }, 3: { ...capability[3] } };
  for (const required of TRAUMA_LEVELS) {
    for (const effective of TRAUMA_LEVELS) {
      mappedCapability[required][effective] = map(capability[required][effective], `L${required} case to L${effective} facility`);
    }
  }
  const scheme = { ...penalties.pmRahatPenaltyMin };
  for (const status of SCHEME_STATUSES) {
    scheme[status] = map(scheme[status], `PM-RAHAT ${status}`);
  }

  return {
    congestionPenaltyMinutes: penalties.congestionPenaltyMinutes.map((tier) => ({
      ...tier,
      penaltyMin: map(tier.penaltyMin, `ER load band through ${tier.maxLoadPct}%`),
    })),
    capabilityMismatchPenaltyMin: mappedCapability,
    zeroIcuBedsPenaltyForL1Min: map(penalties.zeroIcuBedsPenaltyForL1Min, 'L1 without a trauma ICU bed'),
    stalenessPenaltyMinutes: penalties.stalenessPenaltyMinutes.map((tier) => ({
      ...tier,
      penaltyMin: map(tier.penaltyMin, `Hospital status ${tier.status}`),
    })),
    pmRahatPenaltyMin: scheme,
  };
}

export function tunablePenaltyWeights(config: RoutingConfig): string[] {
  const labels: string[] = [];
  mapPenaltyWeights(config.penalties, (minutes, label) => {
    if (minutes !== 0) labels.push(label);
    return minutes;
  });
  return labels;
}

export function scalePenaltyWeights(base: RoutingConfig, factor: number, onlyWeight?: string): RoutingConfig {
  return {
    ...base,
    penalties: mapPenaltyWeights(base.penalties, (minutes, label) =>
      onlyWeight && label !== onlyWeight ? minutes : Number((minutes * factor).toFixed(2))
    ),
  };
}
