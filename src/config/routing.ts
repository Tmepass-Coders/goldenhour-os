import type { RoutingConfig } from '../types';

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

  // ASSUMPTION (not clinically validated): Piecewise minutes added for SIMULATED ER load %
  // to approximate ER offload/boarding bottlenecks and trigger diversion near capacity.
  congestionPenaltyMinutes: [
    { maxLoadPct: 59, penaltyMin: 0 },   // ASSUMPTION: Normal load -> no penalty
    { maxLoadPct: 79, penaltyMin: 6 },   // ASSUMPTION: Busy ER -> +6 min penalty
    { maxLoadPct: 94, penaltyMin: 16 },  // ASSUMPTION: Crowded ER -> +16 min penalty
    { maxLoadPct: 100, penaltyMin: 35 }, // ASSUMPTION: Saturated/full ER -> +35 min diversion penalty
  ],

  // ASSUMPTION (not clinically validated): Penalty (minutes) when hospital effective trauma tier
  // is weaker than required triage level (1 = highest capability, 3 = basic stabilization).
  capabilityMismatchPenaltyMin: {
    1: {
      1: 0,  // ASSUMPTION: L1 patient at effective L1 hospital -> match
      2: 24, // ASSUMPTION: L1 patient at effective L2 hospital -> moderate transfer risk penalty
      3: 45, // ASSUMPTION: L1 patient at effective L3 clinic -> severe secondary-transfer penalty
    },
    2: {
      1: 0,  // ASSUMPTION: L2 patient at effective L1 hospital -> match
      2: 0,  // ASSUMPTION: L2 patient at effective L2 hospital -> match
      3: 20, // ASSUMPTION: L2 patient at effective L3 clinic -> likely referral penalty
    },
    3: {
      1: 0,  // ASSUMPTION: L3 patient at L1 hospital -> capable
      2: 0,  // ASSUMPTION: L3 patient at L2 hospital -> capable
      3: 0,  // ASSUMPTION: L3 patient at L3 clinic -> capable (avoids unnecessary bypass)
    },
  },

  // ASSUMPTION (not clinically validated): Extra surcharge (minutes) for L1 trauma when
  // SIMULATED ICU beds available === 0.
  zeroIcuBedsPenaltyForL1Min: 18,

  // ASSUMPTION (not clinically validated): Data-freshness (staleness) penalty based on
  // minutes elapsed since the hospital last confirmed its status in /ops/hospital.
  // Prevents blindly trusting outdated ER load / asset telemetry.
  stalenessPenaltyMinutes: [
    { maxAgeMinutes: 120, penaltyMin: 0, status: 'FRESH' },           // ASSUMPTION: <= 2h -> fresh
    { maxAgeMinutes: 240, penaltyMin: 6, status: 'STALE' },           // ASSUMPTION: 2-4h -> mild penalty
    { maxAgeMinutes: Infinity, penaltyMin: 15, status: 'CRITICAL_STALE' }, // ASSUMPTION: > 4h -> strong penalty + "Call ER to verify"
  ],

  // ASSUMPTION (not clinically validated): Sub-minute tie-breaker for PM-RAHAT Lite vs
  // Designated so cashless L3 Lite clinics are not bypassed for minor injuries when closer,
  // plus a modest +2 min penalty for Non-Designated (out-of-pocket) facilities.
  // PM-RAHAT scheme reference: PIB MoRTH (Aug 12, 2026)
  // https://www.pib.gov.in/PressReleasePage.aspx?PRID=2298285&reg=48&lang=2
  pmRahatPenaltyMin: {
    DESIGNATED: 0,     // ASSUMPTION: Full PM-RAHAT designated facility -> 0 min tie-breaker
    LITE: 0.5,         // ASSUMPTION: PM-RAHAT Lite (cashless stabilization) -> +0.5 min tie-breaker only
    NON_DESIGNATED: 2, // ASSUMPTION: Non-designated (non-cashless) facility -> +2.0 min tie-breaker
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

/**
 * Helper to create a scaled copy of ROUTING_CONFIG for sensitivity analysis (+/- 50%).
 */
export function scalePenaltyWeights(
  base: RoutingConfig,
  factor: number
): RoutingConfig {
  return {
    ...base,
    congestionPenaltyMinutes: base.congestionPenaltyMinutes.map((tier) => ({
      maxLoadPct: tier.maxLoadPct,
      penaltyMin: Number((tier.penaltyMin * factor).toFixed(2)),
    })),
    capabilityMismatchPenaltyMin: {
      1: {
        1: Number((base.capabilityMismatchPenaltyMin[1][1] * factor).toFixed(2)),
        2: Number((base.capabilityMismatchPenaltyMin[1][2] * factor).toFixed(2)),
        3: Number((base.capabilityMismatchPenaltyMin[1][3] * factor).toFixed(2)),
      },
      2: {
        1: Number((base.capabilityMismatchPenaltyMin[2][1] * factor).toFixed(2)),
        2: Number((base.capabilityMismatchPenaltyMin[2][2] * factor).toFixed(2)),
        3: Number((base.capabilityMismatchPenaltyMin[2][3] * factor).toFixed(2)),
      },
      3: {
        1: Number((base.capabilityMismatchPenaltyMin[3][1] * factor).toFixed(2)),
        2: Number((base.capabilityMismatchPenaltyMin[3][2] * factor).toFixed(2)),
        3: Number((base.capabilityMismatchPenaltyMin[3][3] * factor).toFixed(2)),
      },
    },
    zeroIcuBedsPenaltyForL1Min: Number((base.zeroIcuBedsPenaltyForL1Min * factor).toFixed(2)),
    stalenessPenaltyMinutes: base.stalenessPenaltyMinutes.map((tier) => ({
      maxAgeMinutes: tier.maxAgeMinutes,
      penaltyMin: Number((tier.penaltyMin * factor).toFixed(2)),
      status: tier.status,
    })),
    pmRahatPenaltyMin: {
      DESIGNATED: Number((base.pmRahatPenaltyMin.DESIGNATED * factor).toFixed(2)),
      LITE: Number((base.pmRahatPenaltyMin.LITE * factor).toFixed(2)),
      NON_DESIGNATED: Number((base.pmRahatPenaltyMin.NON_DESIGNATED * factor).toFixed(2)),
    },
  };
}
