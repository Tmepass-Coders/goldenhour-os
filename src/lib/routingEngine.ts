import { ROUTING_CONFIG } from '../config/routing';
import { CORRIDOR_ZONES, type CorridorZone } from '../data/corridorRoutes';
import { evaluateTriage } from './triageEngine';
import type {
  HospitalRecord,
  HospitalRouteEvaluation,
  RoutingConfig,
  RoutingDecision,
  TrafficRegime,
  TriageInput,
} from '../types';

const EARTH_RADIUS_KM = 6371;

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function matchCorridorZone(
  crashLat: number,
  crashLng: number,
  config: RoutingConfig = ROUTING_CONFIG
): CorridorZone | null {
  let bestZone: CorridorZone | null = null;
  let bestDist = Infinity;

  for (const zone of CORRIDOR_ZONES) {
    const d = haversineKm(crashLat, crashLng, zone.anchorLat, zone.anchorLng);
    if (d < bestDist) {
      bestDist = d;
      bestZone = zone;
    }
  }

  return bestZone && bestDist <= config.precomputedZoneMatchRadiusKm ? bestZone : null;
}

function getCongestionPenalty(loadPct: number, config: RoutingConfig): number {
  const clamped = Math.max(0, Math.min(100, loadPct));
  for (const tier of config.congestionPenaltyMinutes) {
    if (clamped <= tier.maxLoadPct) {
      return tier.penaltyMin;
    }
  }
  return config.congestionPenaltyMinutes[config.congestionPenaltyMinutes.length - 1].penaltyMin;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function rankHospitalsForCrash(params: {
  crashLat: number;
  crashLng: number;
  triageInput: TriageInput;
  hospitals: HospitalRecord[];
  trafficRegime?: TrafficRegime;
  config?: RoutingConfig;
}): RoutingDecision {
  const {
    crashLat,
    crashLng,
    triageInput,
    hospitals,
    trafficRegime = 'MODERATE',
    config = ROUTING_CONFIG,
  } = params;

  if (hospitals.length === 0) {
    throw new Error('Cannot compute routing decision: hospital list is empty.');
  }

  const triage = evaluateTriage(triageInput);
  const matchedZone = matchCorridorZone(crashLat, crashLng, config);
  const trafficMultiplier = config.trafficMultipliers[trafficRegime];

  const evaluations: HospitalRouteEvaluation[] = hospitals.map((hospital) => {
    const precomputed = matchedZone?.routes[hospital.code];
    let distanceKm: number;
    let travelEtaMin: number;
    let routeSource: HospitalRouteEvaluation['routeSource'];

    if (precomputed) {
      routeSource = 'PRECOMPUTED_CORRIDOR';
      distanceKm = round1(precomputed.roadKm);
      travelEtaMin = round1(
        Math.max(config.fallback.minTravelMinutes, precomputed.baseMinutes * trafficMultiplier)
      );
    } else {
      routeSource = 'HAVERSINE_FALLBACK';
      const straightKm = haversineKm(crashLat, crashLng, hospital.lat, hospital.lng);
      distanceKm = round1(straightKm * config.fallback.roadCircuityFactor);
      const rawMinutes = (distanceKm / config.fallback.avgAmbulanceSpeedKmph) * 60;
      travelEtaMin = round1(
        Math.max(config.fallback.minTravelMinutes, rawMinutes * trafficMultiplier)
      );
    }

    const congestionPenaltyMin = getCongestionPenalty(hospital.sim_er_load_pct, config);
    const capabilityPenaltyMin =
      config.capabilityMismatchPenaltyMin[triage.requiredTraumaLevel][hospital.sim_trauma_level];
    const zeroIcuPenaltyMin =
      triage.requiredTraumaLevel === 1 && hospital.sim_icu_beds_available <= 0
        ? config.zeroIcuBedsPenaltyForL1Min
        : 0;
    const pmRahatPenaltyMin = config.pmRahatPenaltyMin[hospital.sim_pm_rahat_status];

    const etdcMin = round1(
      travelEtaMin +
        congestionPenaltyMin +
        capabilityPenaltyMin +
        zeroIcuPenaltyMin +
        pmRahatPenaltyMin
    );

    const capabilityMatch = hospital.sim_trauma_level <= triage.requiredTraumaLevel;
    const isOverloaded = hospital.sim_er_load_pct >= 95;

    return {
      hospital,
      routeSource,
      matchedZoneId: precomputed ? matchedZone!.id : null,
      distanceKm,
      travelEtaMin,
      congestionPenaltyMin,
      capabilityPenaltyMin,
      zeroIcuPenaltyMin,
      pmRahatPenaltyMin,
      etdcMin,
      capabilityMatch,
      isOverloaded,
    };
  });

  // Deterministic nearest hospital ranking (baseline: shortest road distance -> travel ETA -> code)
  const byNearest = [...evaluations].sort((a, b) => {
    if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
    if (a.travelEtaMin !== b.travelEtaMin) return a.travelEtaMin - b.travelEtaMin;
    return a.hospital.code.localeCompare(b.hospital.code);
  });

  // Deterministic ETDC recommendation ranking (ETDC -> better trauma tier -> travel ETA -> ER load -> code)
  const rankedHospitals = [...evaluations].sort((a, b) => {
    if (a.etdcMin !== b.etdcMin) return a.etdcMin - b.etdcMin;
    if (a.hospital.sim_trauma_level !== b.hospital.sim_trauma_level) {
      return a.hospital.sim_trauma_level - b.hospital.sim_trauma_level;
    }
    if (a.travelEtaMin !== b.travelEtaMin) return a.travelEtaMin - b.travelEtaMin;
    if (a.hospital.sim_er_load_pct !== b.hospital.sim_er_load_pct) {
      return a.hospital.sim_er_load_pct - b.hospital.sim_er_load_pct;
    }
    return a.hospital.code.localeCompare(b.hospital.code);
  });

  const nearestHospital = byNearest[0];
  const recommendedHospital = rankedHospitals[0];
  const etdcSavedMin = round1(nearestHospital.etdcMin - recommendedHospital.etdcMin);
  const avoidedTransfer = !nearestHospital.capabilityMatch && recommendedHospital.capabilityMatch;

  const warnings: string[] = [];
  if (rankedHospitals.every((h) => h.isOverloaded)) {
    warnings.push('ALL_HOSPITALS_OVERLOADED: Every hospital in dataset is >=95% ER load.');
  }
  if (!rankedHospitals.some((h) => h.capabilityMatch)) {
    warnings.push(
      `NO_CAPABLE_HOSPITAL_IN_DATASET: No Level ${triage.requiredTraumaLevel} facility available; routed to highest-capability fallback.`
    );
  }
  if (!matchedZone) {
    warnings.push(
      'HAVERSINE_FALLBACK_ACTIVE: Crash outside precomputed corridor anchors; using straight-line circuity estimate.'
    );
  }

  return {
    triage,
    trafficRegime,
    routeSource: matchedZone ? 'PRECOMPUTED_CORRIDOR' : 'HAVERSINE_FALLBACK',
    matchedZoneId: matchedZone?.id ?? null,
    nearestHospital,
    recommendedHospital,
    rankedHospitals,
    etdcSavedMin,
    avoidedTransfer,
    warnings,
  };
}
