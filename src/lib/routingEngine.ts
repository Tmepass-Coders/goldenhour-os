import { ROUTING_CONFIG } from '../config/routing';
import { CORRIDOR_ZONES, type CorridorZone } from '../data/corridorRoutes';
import { evaluateTriage } from './triageEngine';
import type {
  FreshnessStatus,
  HospitalRecord,
  HospitalRouteEvaluation,
  RoutingConfig,
  RoutingDecision,
  StabilizeFirstAdvisory,
  TrafficRegime,
  TraumaLevelNum,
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

/**
 * Computes effective trauma capability from the hospital's SIMULATED base tier
 * and self-updated critical asset toggles (CT Scan, Neurosurgery, Blood Bank, 24x7 OT).
 * - L1 requires CT + Neurosurgery + Blood Bank + 24x7 OT.
 * - L2 requires CT + 24x7 OT.
 */
export function computeEffectiveTraumaLevel(hospital: HospitalRecord): {
  effectiveTraumaLevel: TraumaLevelNum;
  capabilityDowngraded: boolean;
  missingCriticalAssets: string[];
} {
  const caps = hospital.sim_capabilities;
  const missing: string[] = [];

  if (hospital.sim_trauma_level === 1) {
    if (!caps.ct_scan) missing.push('CT Scan');
    if (!caps.ot_24x7) missing.push('24x7 OT');
    if (!caps.neurosurgery) missing.push('Neurosurgery');
    if (!caps.blood_bank) missing.push('Blood Bank');

    if (!caps.ct_scan || !caps.ot_24x7) {
      return { effectiveTraumaLevel: 3, capabilityDowngraded: true, missingCriticalAssets: missing };
    }
    if (!caps.neurosurgery || !caps.blood_bank) {
      return { effectiveTraumaLevel: 2, capabilityDowngraded: true, missingCriticalAssets: missing };
    }
    return { effectiveTraumaLevel: 1, capabilityDowngraded: false, missingCriticalAssets: [] };
  }

  if (hospital.sim_trauma_level === 2) {
    if (!caps.ct_scan) missing.push('CT Scan');
    if (!caps.ot_24x7) missing.push('24x7 OT');
    if (!caps.ct_scan || !caps.ot_24x7) {
      return { effectiveTraumaLevel: 3, capabilityDowngraded: true, missingCriticalAssets: missing };
    }
    return { effectiveTraumaLevel: 2, capabilityDowngraded: false, missingCriticalAssets: [] };
  }

  return { effectiveTraumaLevel: 3, capabilityDowngraded: false, missingCriticalAssets: [] };
}

/** Compute model penalty and verification status from the reported timestamp. */
export function computeStalenessPenalty(
  statusUpdatedAt: string | undefined,
  nowMs: number,
  config: RoutingConfig = ROUTING_CONFIG
): {
  statusAgeMinutes: number | null;
  freshnessStatus: FreshnessStatus;
  stalenessPenaltyMin: number;
} {
  const tiers = config.penalties.stalenessPenaltyMinutes;
  const ageMs = nowMs - (statusUpdatedAt ? Date.parse(statusUpdatedAt) : Number.NaN);
  const ageKnown = Number.isFinite(ageMs) && ageMs >= 0;
  const last = tiers[tiers.length - 1];
  const tier = (ageKnown ? tiers.find(({ maxAgeMinutes }) => ageMs <= maxAgeMinutes * 60_000) : undefined) ?? last;
  return {
    statusAgeMinutes: ageKnown ? Math.floor(ageMs / 60_000) : null,
    freshnessStatus: tier.status,
    stalenessPenaltyMin: tier.penaltyMin,
  };
}

function getCongestionPenalty(loadPct: number, config: RoutingConfig): number {
  const clamped = Math.max(0, Math.min(100, loadPct));
  for (const tier of config.penalties.congestionPenaltyMinutes) {
    if (clamped <= tier.maxLoadPct) {
      return tier.penaltyMin;
    }
  }
  return config.penalties.congestionPenaltyMinutes[config.penalties.congestionPenaltyMinutes.length - 1].penaltyMin;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildHospitalExplanation(ev: {
  hospital: HospitalRecord;
  travelEtaMin: number;
  congestionPenaltyMin: number;
  capabilityPenaltyMin: number;
  zeroIcuPenaltyMin: number;
  stalenessPenaltyMin: number;
  pmRahatPenaltyMin: number;
  effectiveTraumaLevel: TraumaLevelNum;
  capabilityDowngraded: boolean;
  missingCriticalAssets: string[];
  freshnessStatus: FreshnessStatus;
  statusAgeMinutes: number | null;
}): string {
  const parts: string[] = [`${ev.travelEtaMin.toFixed(1)}m travel`];
  if (ev.congestionPenaltyMin > 0) {
    parts.push(`+${ev.congestionPenaltyMin}m SIM ER load (${ev.hospital.sim_er_load_pct}%)`);
  }
  if (ev.capabilityPenaltyMin > 0) {
    const downNote = ev.capabilityDowngraded
      ? ` [downgraded from L${ev.hospital.sim_trauma_level} due to missing ${ev.missingCriticalAssets.join(', ')}]`
      : '';
    parts.push(`+${ev.capabilityPenaltyMin}m SIM L${ev.effectiveTraumaLevel} capability mismatch${downNote}`);
  }
  if (ev.zeroIcuPenaltyMin > 0) {
    parts.push(`+${ev.zeroIcuPenaltyMin}m SIM 0 ICU beds`);
  }
  if (ev.freshnessStatus !== 'FRESH') {
    const age = ev.statusAgeMinutes === null ? 'age unknown' : `${ev.statusAgeMinutes}m old`;
    parts.push(`+${ev.stalenessPenaltyMin}m ${ev.freshnessStatus.toLowerCase()} status (${age}, confirm by phone)`);
  }
  if (ev.pmRahatPenaltyMin > 0) {
    parts.push(`+${ev.pmRahatPenaltyMin}m SIM PM-RAHAT (${ev.hospital.sim_pm_rahat_status})`);
  }
  return parts.join(' ');
}

function buildRecommendationSummary(
  nearest: HospitalRouteEvaluation,
  recommended: HospitalRouteEvaluation,
  etdcSavedMin: number,
  requiredLevel: TraumaLevelNum
): string {
  if (nearest.hospital.code === recommended.hospital.code) {
    return `${recommended.hospital.name} is both the nearest hospital (${recommended.distanceKm} km, ${recommended.travelEtaMin.toFixed(1)}m travel) and lowest simulated ETDC (${recommended.etdcMin.toFixed(1)}m) for L${requiredLevel} care — no bypass needed.`;
  }

  const extraTravel = round1(recommended.travelEtaMin - nearest.travelEtaMin);
  const travelPhrase =
    extraTravel > 0
      ? `Adds ${extraTravel.toFixed(1)}m road travel`
      : extraTravel < 0
        ? `Saves ${Math.abs(extraTravel).toFixed(1)}m road travel`
        : 'Matches nearest travel time';

  const reasons: string[] = [];
  if (nearest.capabilityPenaltyMin > recommended.capabilityPenaltyMin) {
    const down = nearest.capabilityDowngraded
      ? ` (SIM L${nearest.hospital.sim_trauma_level} downgraded to L${nearest.effectiveTraumaLevel}: missing ${nearest.missingCriticalAssets.join(', ')})`
      : ` (SIM L${nearest.effectiveTraumaLevel} vs required L${requiredLevel})`;
    reasons.push(`avoids capability mismatch${down} (+${nearest.capabilityPenaltyMin}m penalty)`);
  }
  if (nearest.congestionPenaltyMin > recommended.congestionPenaltyMin) {
    reasons.push(
      `avoids SIM ER congestion at ${nearest.hospital.name} (${nearest.hospital.sim_er_load_pct}%, +${nearest.congestionPenaltyMin}m)`
    );
  }
  if (nearest.zeroIcuPenaltyMin > recommended.zeroIcuPenaltyMin) {
    reasons.push(`avoids SIM 0 ICU beds (+${nearest.zeroIcuPenaltyMin}m)`);
  }
  if (nearest.stalenessPenaltyMin > recommended.stalenessPenaltyMin) {
    reasons.push(
      `avoids stale status at ${nearest.hospital.name} (+${nearest.stalenessPenaltyMin}m; call ER to verify)`
    );
  }

  const reasonClause =
    reasons.length > 0
      ? reasons.join(' and ')
      : `selects lower simulated ER load (${recommended.hospital.sim_er_load_pct}% vs ${nearest.hospital.sim_er_load_pct}%)`;

  if (etdcSavedMin > 0) {
    return `${travelPhrase} to ${recommended.hospital.name} because it ${reasonClause} — saving ${etdcSavedMin.toFixed(1)} simulated ETDC min.`;
  }
  return `${travelPhrase} to ${recommended.hospital.name} because it ${reasonClause} (tied ETDC at ${recommended.etdcMin.toFixed(1)}m).`;
}

function compareHospitalDistance(a: HospitalRouteEvaluation, b: HospitalRouteEvaluation): number {
  return a.distanceKm - b.distanceKm ||
    a.travelEtaMin - b.travelEtaMin ||
    a.hospital.code.localeCompare(b.hospital.code);
}

export function findNearestCapableHospital(
  hospitals: HospitalRouteEvaluation[]
): HospitalRouteEvaluation | undefined {
  return hospitals.filter((hospital) => hospital.capabilityMatch).sort(compareHospitalDistance)[0];
}

export function rankHospitalsForCrash(params: {
  crashLat: number;
  crashLng: number;
  triageInput: TriageInput;
  hospitals: HospitalRecord[];
  trafficRegime?: TrafficRegime;
  config?: RoutingConfig;
  nowMs?: number;
}): RoutingDecision {
  const {
    crashLat,
    crashLng,
    triageInput,
    hospitals,
    trafficRegime = 'MODERATE',
    config = ROUTING_CONFIG,
    nowMs = Date.now(),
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

    const { effectiveTraumaLevel, capabilityDowngraded, missingCriticalAssets } =
      computeEffectiveTraumaLevel(hospital);
    const { statusAgeMinutes, freshnessStatus, stalenessPenaltyMin } = computeStalenessPenalty(
      // Bundled synthetic hospitals have no database id or heartbeat.
      hospital.status_updated_at ?? (hospital.id ? undefined : new Date(nowMs).toISOString()),
      nowMs,
      config
    );

    const congestionPenaltyMin = getCongestionPenalty(hospital.sim_er_load_pct, config);
    const capabilityPenaltyMin =
      config.penalties.capabilityMismatchPenaltyMin[triage.requiredTraumaLevel][effectiveTraumaLevel];
    const zeroIcuPenaltyMin =
      triage.requiredTraumaLevel === 1 && hospital.sim_icu_beds_available <= 0
        ? config.penalties.zeroIcuBedsPenaltyForL1Min
        : 0;
    const pmRahatPenaltyMin = config.penalties.pmRahatPenaltyMin[hospital.sim_pm_rahat_status];

    const etdcMin = round1(
      travelEtaMin +
        congestionPenaltyMin +
        capabilityPenaltyMin +
        zeroIcuPenaltyMin +
        stalenessPenaltyMin +
        pmRahatPenaltyMin
    );

    const capabilityMatch = effectiveTraumaLevel <= triage.requiredTraumaLevel;
    const isOverloaded = hospital.sim_er_load_pct >= 95;
    const explanation = buildHospitalExplanation({
      hospital,
      travelEtaMin,
      congestionPenaltyMin,
      capabilityPenaltyMin,
      zeroIcuPenaltyMin,
      stalenessPenaltyMin,
      pmRahatPenaltyMin,
      effectiveTraumaLevel,
      capabilityDowngraded,
      missingCriticalAssets,
      freshnessStatus,
      statusAgeMinutes,
    });

    return {
      hospital,
      routeSource,
      matchedZoneId: precomputed ? matchedZone!.id : null,
      distanceKm,
      travelEtaMin,
      congestionPenaltyMin,
      capabilityPenaltyMin,
      zeroIcuPenaltyMin,
      stalenessPenaltyMin,
      pmRahatPenaltyMin,
      etdcMin,
      effectiveTraumaLevel,
      capabilityDowngraded,
      missingCriticalAssets,
      statusAgeMinutes,
      freshnessStatus,
      capabilityMatch,
      isOverloaded,
      explanation,
    };
  });

  // Deterministic nearest hospital ranking (baseline: shortest road distance -> travel ETA -> code)
  const byNearest = [...evaluations].sort(compareHospitalDistance);

  // Deterministic ETDC recommendation ranking (ETDC -> better effective trauma tier -> travel ETA -> ER load -> code)
  const rankedHospitals = [...evaluations].sort((a, b) => {
    if (a.etdcMin !== b.etdcMin) return a.etdcMin - b.etdcMin;
    if (a.effectiveTraumaLevel !== b.effectiveTraumaLevel) {
      return a.effectiveTraumaLevel - b.effectiveTraumaLevel;
    }
    if (a.travelEtaMin !== b.travelEtaMin) return a.travelEtaMin - b.travelEtaMin;
    if (a.hospital.sim_er_load_pct !== b.hospital.sim_er_load_pct) {
      return a.hospital.sim_er_load_pct - b.hospital.sim_er_load_pct;
    }
    return a.hospital.code.localeCompare(b.hospital.code);
  });

  const nearestHospital = byNearest[0];
  const scoreOnlyHospital = rankedHospitals[0];
  const verifiedHospitals = rankedHospitals.filter((hospital) => hospital.freshnessStatus !== 'UNVERIFIED');
  const leadingEligible = verifiedHospitals[0] ?? nearestHospital;
  const tierMatches = verifiedHospitals.filter((hospital) => hospital.capabilityMatch);
  const operationalPenalty = (hospital: HospitalRouteEvaluation) =>
    hospital.congestionPenaltyMin + hospital.zeroIcuPenaltyMin + hospital.stalenessPenaltyMin;
  const needsL1Safeguard = triage.requiredTraumaLevel === 1 && !leadingEligible.capabilityMatch;
  const eligibleL1 = needsL1Safeguard
    ? tierMatches.find((hospital) => operationalPenalty(hospital) <= config.l1MaxOperationalPenaltyMinutes)
    : undefined;
  const recommendedHospital = eligibleL1 ?? leadingEligible;
  const l1SafeguardOverridden = needsL1Safeguard && tierMatches.length > 0 && !eligibleL1;
  let traumaTierWarning: string | null = null;
  if (!recommendedHospital.capabilityMatch) {
    const reason = l1SafeguardOverridden
      ? `every simulated L1 match exceeds the ${config.l1MaxOperationalPenaltyMinutes}-minute combined ER load, ICU and status-age penalty limit`
      : tierMatches.length === 0
        ? `no eligible simulated L${triage.requiredTraumaLevel} match with usable status is available in the corridor`
        : 'the model score favours a lower-tier facility';
    traumaTierWarning = `Recommended hospital is below required trauma tier: ${reason}. Dispatcher review required.`;
  }
  const recommendationOrder = [
    recommendedHospital,
    ...verifiedHospitals.filter((hospital) => hospital !== recommendedHospital),
    ...rankedHospitals.filter((hospital) => hospital.freshnessStatus === 'UNVERIFIED' && hospital !== recommendedHospital),
  ];
  const etdcSavedMin = round1(nearestHospital.etdcMin - recommendedHospital.etdcMin);
  const avoidedTransfer = !nearestHospital.capabilityMatch && recommendedHospital.capabilityMatch &&
    recommendedHospital.freshnessStatus !== 'UNVERIFIED';
  const recommendationSummary = verifiedHospitals.length === 0
    ? `No hospital has usable status. ${nearestHospital.hospital.name} is the closest fallback. Call to confirm its capability and availability.`
    : eligibleL1
      ? `The L1 safeguard prioritises the simulated trauma tier at ${eligibleL1.hospital.name}. Its model score is ${eligibleL1.etdcMin.toFixed(1)} min, compared with ${leadingEligible.etdcMin.toFixed(1)} min at ${leadingEligible.hospital.name}.`
      : leadingEligible !== scoreOnlyHospital
        ? `${leadingEligible.hospital.name} leads among facilities with usable status. ${scoreOnlyHospital.hospital.name} is unverified and excluded from automatic ranking.`
        : buildRecommendationSummary(nearestHospital, recommendedHospital, etdcSavedMin, triage.requiredTraumaLevel);

  // Two-Stage "Stabilize-First" Clinical Advisory (operationalizing PM-RAHAT Lite + referral):
  // Triggered when immediate airway obstruction or severe uncontrolled hemorrhage occurs with
  // L1 definitive-care travel > 20m AND a non-overloaded stabilization facility is within <= 8m.
  let stabilizeFirstAdvisory: StabilizeFirstAdvisory | null = null;
  const hasImmediateLifeThreat =
    triageInput.airway === 'OBSTRUCTED' ||
    triageInput.bleeding === 'SEVERE_UNCONTROLLED';

  if (
    hasImmediateLifeThreat &&
    recommendedHospital.capabilityMatch &&
    recommendedHospital.freshnessStatus !== 'UNVERIFIED' &&
    recommendedHospital.travelEtaMin > config.stabilizeFirst.minL1TravelMinutes
  ) {
    const stage1Candidates = evaluations
      .filter(
        (ev) =>
          ev.travelEtaMin <= config.stabilizeFirst.maxStabilizationTravelMinutes &&
          !ev.isOverloaded &&
          ev.freshnessStatus !== 'UNVERIFIED' &&
          ev.hospital.code !== recommendedHospital.hospital.code
      )
      .sort((a, b) => {
        if (a.travelEtaMin !== b.travelEtaMin) return a.travelEtaMin - b.travelEtaMin;
        if (a.effectiveTraumaLevel !== b.effectiveTraumaLevel) {
          return a.effectiveTraumaLevel - b.effectiveTraumaLevel;
        }
        return a.hospital.code.localeCompare(b.hospital.code);
      });

    if (stage1Candidates.length > 0) {
      const stage1Hospital = stage1Candidates[0];
      const threatLabel =
        triageInput.airway === 'OBSTRUCTED' &&
        triageInput.bleeding === 'SEVERE_UNCONTROLLED'
          ? 'obstructed airway and severe uncontrolled hemorrhage'
          : triageInput.airway === 'OBSTRUCTED'
            ? 'obstructed airway'
            : 'severe uncontrolled hemorrhage';

      stabilizeFirstAdvisory = {
        stage1Hospital,
        stage2Hospital: recommendedHospital,
        reason: `Immediate ${threatLabel} with ${recommendedHospital.travelEtaMin.toFixed(1)}m travel to L1 ${recommendedHospital.hospital.name}. Consider Stage 1 rapid stabilization at ${stage1Hospital.hospital.name} (${stage1Hospital.travelEtaMin.toFixed(1)}m, SIM ${stage1Hospital.hospital.sim_pm_rahat_status}) followed by pre-alerted Stage 2 transfer to ${recommendedHospital.hospital.name}.`,
      };
    }
  }

  const warnings: string[] = [];
  if (rankedHospitals.every((h) => h.isOverloaded)) {
    warnings.push('ALL_HOSPITALS_OVERLOADED: Every hospital in dataset is >=95% ER load.');
  }
  if (!rankedHospitals.some((h) => h.capabilityMatch)) {
    warnings.push(
      `NO_CAPABLE_HOSPITAL_IN_DATASET: No effective Level ${triage.requiredTraumaLevel} facility available in the candidate list.`
    );
  }
  if (traumaTierWarning) warnings.push(traumaTierWarning);
  if (!matchedZone) {
    warnings.push(
      'HAVERSINE_FALLBACK_ACTIVE: Crash outside precomputed corridor anchors; using straight-line circuity estimate.'
    );
  }
  if (recommendedHospital.freshnessStatus === 'UNVERIFIED') {
    warnings.push(`UNVERIFIED_FALLBACK: Call to confirm ${recommendedHospital.hospital.name}'s trauma capability and capacity before using this option.`);
  } else if (recommendedHospital.freshnessStatus === 'STALE') {
    warnings.push(`STALE_RECOMMENDATION: Confirm ${recommendedHospital.hospital.name}'s status by phone.`);
  }
  if (nearestHospital !== recommendedHospital && nearestHospital.freshnessStatus === 'UNVERIFIED') {
    warnings.push(`UNVERIFIED_NEAREST: ${nearestHospital.hospital.name} has unverified status. Confirm by phone before considering it.`);
  }

  return {
    triage,
    trafficRegime,
    routeSource: matchedZone ? 'PRECOMPUTED_CORRIDOR' : 'HAVERSINE_FALLBACK',
    matchedZoneId: matchedZone?.id ?? null,
    nearestHospital,
    recommendedHospital,
    scoreOnlyHospital,
    l1SafeguardOverridden,
    traumaTierWarning,
    rankedHospitals: recommendationOrder,
    etdcSavedMin,
    avoidedTransfer,
    recommendationSummary,
    stabilizeFirstAdvisory,
    warnings,
  };
}
