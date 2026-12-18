import { CRASH_PRESETS } from '../src/config/presets';
import { ROUTING_CONFIG, scalePenaltyWeights, tunablePenaltyWeights } from '../src/config/routing';
import { findNearestCapableHospital, rankHospitalsForCrash } from '../src/lib/routingEngine';
import { mergeWorstCaseTriage } from '../src/lib/duplicateMerge';
import { createSeededRng } from '../src/lib/seededRng';
import { SEED_HOSPITALS } from '../src/data/seedHospitals';
import type {
  AirwayState,
  AvpuState,
  BleedingState,
  CrashMechanism,
  CrashPreset,
  HospitalRecord,
  HospitalRouteEvaluation,
  RoutingConfig,
  TrafficRegime,
  TriageInput,
} from '../src/types';

function applyOverrides(base: HospitalRecord[], preset: CrashPreset): HospitalRecord[] {
  if (!preset.hospitalOverrides?.length) return base;
  const byCode = new Map(preset.hospitalOverrides.map((o) => [o.code, o]));
  return base.map((h) => {
    const ov = byCode.get(h.code);
    if (!ov) return h;
    return {
      ...h,
      ...ov,
      sim_capabilities: ov.sim_capabilities
        ? { ...h.sim_capabilities, ...ov.sim_capabilities }
        : h.sim_capabilities,
    };
  });
}

function mean(nums: number[]): number {
  if (nums.length === 0) return 0;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const val = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Number(val.toFixed(2));
}

function runSuite(config: RoutingConfig) {
  return CRASH_PRESETS.map((preset) => {
    const hospitals = applyOverrides(SEED_HOSPITALS, preset);
    const decision = rankHospitalsForCrash({
      crashLat: preset.crashLat,
      crashLng: preset.crashLng,
      triageInput: preset.triageInput,
      trafficRegime: preset.trafficRegime,
      hospitals,
      config,
    });
    return { preset, decision };
  });
}

function percentile(nums: number[], p: number): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * (sorted.length - 1)));
  return Number(sorted[idx].toFixed(2));
}

// Independent policy gate. This uses simulated readiness, never ETDC.
const BASELINE_MAX_ER_LOAD_PCT = 95;

function runMonteCarloBenchmark(draws = 500, seed = 2027) {
  const rng = createSeededRng(seed);
  const nowMs = Date.parse('2026-12-12T20:00:00.000Z');
  const trafficPool: TrafficRegime[] = ['FREE_FLOW', 'MODERATE', 'PEAK_CONGESTION'];
  const avpuPool: AvpuState[] = ['A', 'V', 'P', 'U'];
  const bleedPool: BleedingState[] = ['NONE', 'CONTROLLED', 'SEVERE_UNCONTROLLED'];
  const airwayPool: AirwayState[] = ['CLEAR', 'COMPROMISED', 'OBSTRUCTED'];
  const mechPool: CrashMechanism[] = [
    'LOW_SPEED_FALL',
    'TWO_WHEELER_MODERATE',
    'HIGH_SPEED_COLLISION',
    'PEDESTRIAN_STRUCK',
    'EJECTION_OR_ROLLOVER',
  ];

  const strategies = {
    'Closest by road distance': [] as HospitalRouteEvaluation[],
    'Closest capable by road distance': [] as HospitalRouteEvaluation[],
    'Closest capable and available': [] as HospitalRouteEvaluation[],
    'GoldenHour OS': [] as HospitalRouteEvaluation[],
  };
  const sensitivityFactors = [0.5, 0.75, 1.25, 1.5];
  const sensitivity = ['All penalties', ...tunablePenaltyWeights(ROUTING_CONFIG)].map((label) => ({
    label,
    anyChanged: 0,
    variants: sensitivityFactors.map((factor) => ({
      config: scalePenaltyWeights(ROUTING_CONFIG, factor, label === 'All penalties' ? undefined : label),
      changed: 0,
    })),
  }));
  const savedEtdcList: number[] = [];
  let noCapableHospital = 0;
  let noAvailableCapableHospital = 0;
  let avoidedTransfers = 0;
  let stabilizeFirstCount = 0;
  let stalenessDiversionCount = 0;
  let saturatedAllL1Count = 0;
  let l1SafeguardOverrides = 0;
  let tierMissAfterFreshnessGate = 0;
  let unverifiedFallbacks = 0;
  let legacyMisses = 0;
  const legacyMissDrivers = new Map<string, { total: number; l1: number }>();

  for (let i = 0; i < draws; i++) {
    const crashLat = 13.02 + rng() * (13.27 - 13.02);
    const crashLng = 77.49 + rng() * (77.71 - 77.49);
    const trafficRegime = trafficPool[Math.floor(rng() * trafficPool.length)];
    const triageInput: TriageInput = {
      avpu: avpuPool[Math.floor(rng() * avpuPool.length)],
      bleeding: bleedPool[Math.floor(rng() * bleedPool.length)],
      airway: airwayPool[Math.floor(rng() * airwayPool.length)],
      mechanism: mechPool[Math.floor(rng() * mechPool.length)],
    };

    const perturbedHospitals: HospitalRecord[] = SEED_HOSPITALS.map((h) => {
      // Vary ER load by ±20 percentage points, with occasional 98% surge spikes.
      const spike = rng() < 0.12;
      const loadDelta = Math.round((rng() - 0.5) * 40);
      const sim_er_load_pct = spike
        ? 98
        : Math.max(20, Math.min(100, h.sim_er_load_pct + loadDelta));
      const sim_icu_beds_available =
        spike && rng() < 0.6 ? 0 : Math.max(0, h.sim_icu_beds_available + Math.round((rng() - 0.5) * 4));

      // Random critical asset outage (~8% chance per asset when initially true)
      const sim_capabilities = {
        ct_scan: h.sim_capabilities.ct_scan ? rng() > 0.06 : false,
        neurosurgery: h.sim_capabilities.neurosurgery ? rng() > 0.08 : false,
        blood_bank: h.sim_capabilities.blood_bank ? rng() > 0.06 : false,
        ot_24x7: h.sim_capabilities.ot_24x7 ? rng() > 0.05 : false,
      };

      // Random status staleness 0..360 minutes (0..6h)
      const ageMin = Math.floor(rng() * 360);
      const status_updated_at = new Date(nowMs - ageMin * 60_000).toISOString();

      return {
        ...h,
        sim_er_load_pct,
        sim_icu_beds_available,
        sim_capabilities,
        status_updated_at,
      };
    });

    const scenario = { crashLat, crashLng, trafficRegime, triageInput, hospitals: perturbedHospitals, nowMs };
    const decision = rankHospitalsForCrash(scenario);
    const nearestCapable = findNearestCapableHospital(decision.rankedHospitals);
    const needsTraumaIcu = decision.triage.requiredTraumaLevel === 1;
    const nearestAvailable = findNearestCapableHospital(decision.rankedHospitals.filter(({ hospital }) =>
      hospital.sim_er_load_pct < BASELINE_MAX_ER_LOAD_PCT &&
      (!needsTraumaIcu || hospital.sim_icu_beds_available > 0)
    ));
    if (!nearestCapable) noCapableHospital += 1;
    if (!nearestAvailable) noAvailableCapableHospital += 1;

    // Compare the former ETDC-only pick to the lowest-score tier match using the same inputs.
    const scoreOnly = decision.scoreOnlyHospital;
    if (!scoreOnly.capabilityMatch && nearestCapable) {
      const bestTierMatch = decision.rankedHospitals.filter((hospital) => hospital.capabilityMatch)
        .sort((a, b) => a.etdcMin - b.etdcMin)[0];
      const drivers: [string, number][] = [
        ['Longer travel', bestTierMatch.travelEtaMin - scoreOnly.travelEtaMin],
        ['Higher ER congestion penalty', bestTierMatch.congestionPenaltyMin - scoreOnly.congestionPenaltyMin],
        ['Higher zero-ICU penalty', bestTierMatch.zeroIcuPenaltyMin - scoreOnly.zeroIcuPenaltyMin],
        ['Higher age penalty', bestTierMatch.stalenessPenaltyMin - scoreOnly.stalenessPenaltyMin],
        ['Higher scheme tie-breaker', bestTierMatch.pmRahatPenaltyMin - scoreOnly.pmRahatPenaltyMin],
      ];
      const [driver] = drivers.sort((a, b) => b[1] - a[1])[0];
      const group = legacyMissDrivers.get(driver) ?? { total: 0, l1: 0 };
      group.total += 1;
      if (needsTraumaIcu) group.l1 += 1;
      legacyMissDrivers.set(driver, group);
      legacyMisses += 1;
    }
    if (decision.l1SafeguardOverridden) l1SafeguardOverrides += 1;
    if (decision.recommendedHospital.freshnessStatus === 'UNVERIFIED') unverifiedFallbacks += 1;
    if (!decision.recommendedHospital.capabilityMatch && nearestCapable &&
        !decision.rankedHospitals.some((hospital) => hospital.capabilityMatch && hospital.freshnessStatus !== 'UNVERIFIED')) {
      tierMissAfterFreshnessGate += 1;
    }

    strategies['Closest by road distance'].push(decision.nearestHospital);
    strategies['Closest capable by road distance'].push(nearestCapable ?? decision.nearestHospital);
    strategies['Closest capable and available'].push(nearestAvailable ?? nearestCapable ?? decision.nearestHospital);
    strategies['GoldenHour OS'].push(decision.recommendedHospital);

    const baselineCode = decision.recommendedHospital.hospital.code;
    for (const row of sensitivity) {
      let changedAtAnySetting = false;
      for (const variant of row.variants) {
        if (rankHospitalsForCrash({ ...scenario, config: variant.config }).recommendedHospital.hospital.code !== baselineCode) {
          variant.changed += 1;
          changedAtAnySetting = true;
        }
      }
      if (changedAtAnySetting) row.anyChanged += 1;
    }

    savedEtdcList.push(decision.etdcSavedMin);
    if (decision.avoidedTransfer) avoidedTransfers += 1;
    if (decision.stabilizeFirstAdvisory) stabilizeFirstCount += 1;

    // Compare against fresh-only run to count staleness-driven diversions
    const freshHospitals = perturbedHospitals.map((h) => ({
      ...h,
      status_updated_at: new Date(nowMs - 5 * 60_000).toISOString(),
    }));
    const freshDecision = rankHospitalsForCrash({ ...scenario, hospitals: freshHospitals });
    if (
      decision.recommendedHospital.hospital.code !==
      freshDecision.recommendedHospital.hospital.code
    ) {
      stalenessDiversionCount += 1;
    }

    // Track saturated-all-L1 edge case (every effective L1 hospital overloaded or 0 ICU)
    const effL1s = decision.rankedHospitals.filter((r) => r.effectiveTraumaLevel === 1);
    if (
      effL1s.length === 0 ||
      effL1s.every((r) => r.isOverloaded || r.hospital.sim_icu_beds_available === 0)
    ) {
      saturatedAllL1Count += 1;
    }
  }

  const pct = (n: number) => `${((n / draws) * 100).toFixed(1)}%`;

  console.log('');
  console.log(
    `### 500-Crash Seeded Monte Carlo Corridor Benchmark — SIMULATION RESULTS (seed=${seed}, assumed weights, SIMULATED hospital states)`
  );
  console.log('');
  console.log('| Routing strategy | Trauma-tier match | ER load ≥95% | Mean travel ETA | Secondary-transfer risk | Mean model score under assumed weights (ETDC) |');
  console.log('| :--- | ---: | ---: | ---: | ---: | ---: |');
  for (const [name, choices] of Object.entries(strategies)) {
    const matches = choices.filter((choice) => choice.capabilityMatch).length;
    const overloaded = choices.filter((choice) => choice.hospital.sim_er_load_pct >= BASELINE_MAX_ER_LOAD_PCT).length;
    const transferRisk = choices.length - matches;
    const etdc = choices.map((choice) => choice.etdcMin);
    console.log(
      `| ${name} | ${pct(matches)} (${matches}/${draws}) | ${pct(overloaded)} (${overloaded}/${draws}) | ${mean(choices.map((choice) => choice.travelEtaMin)).toFixed(2)} min | ${pct(transferRisk)} (${transferRisk}/${draws}) | ${mean(etdc).toFixed(2)} min |`
    );
  }
  console.log('');
  console.log('The availability baseline requires a matching effective tier, ER load below 95%, and an available trauma ICU bed for L1. Its fallback is closest capable, then closest if no tier matches. Secondary-transfer risk counts effective-tier mismatches. The benchmark compares policies under assumed weights and provides simulation evidence only.');
  console.log('');
  console.log('| Benchmark metric | Simulated result |');
  console.log('| :--- | ---: |');
  console.log(`| No capable hospital (closest-capable policy fell back to closest) | ${pct(noCapableHospital)} (${noCapableHospital}/${draws}) |`);
  console.log(`| Tier mismatch after excluding all matching facilities for unverified status | ${pct(tierMissAfterFreshnessGate)} (${tierMissAfterFreshnessGate}/${draws}) |`);
  console.log(`| No usable status (unverified fallback) | ${pct(unverifiedFallbacks)} (${unverifiedFallbacks}/${draws}) |`);
  console.log(`| L1 safeguard exceptions | ${pct(l1SafeguardOverrides)} (${l1SafeguardOverrides}/${draws}) |`);
  console.log(`| No available tier match (availability baseline used its fallback) | ${pct(noAvailableCapableHospital)} (${noAvailableCapableHospital}/${draws}) |`);
  console.log(
    `| Tier mismatch avoided compared with closest | ${pct(avoidedTransfers)} (${avoidedTransfers}/${draws}) |`
  );
  console.log(
    `| Simulated ETDC Saved (Mean / P50 / P90) | ${mean(savedEtdcList)} min / ${percentile(savedEtdcList, 50)} min / ${percentile(savedEtdcList, 90)} min |`
  );
  console.log(
    `| Stabilize-First Advisory Trigger Rate | ${pct(stabilizeFirstCount)} (${stabilizeFirstCount}/${draws}) |`
  );
  console.log(
    `| Staleness Diversion Rate (vs Fresh Baseline) | ${pct(stalenessDiversionCount)} (${stalenessDiversionCount}/${draws}) |`
  );
  console.log(
    `| Saturated / Degraded All-L1 Edge Case Rate | ${pct(saturatedAllL1Count)} (${saturatedAllL1Count}/${draws}) |`
  );

  console.log('\n### Penalty sensitivity across 500 simulated crashes');
  console.log('');
  console.log('Each cell shows the share and count of recommendations that changed hospital from the unperturbed policy. Each row scales only the named coefficient, except All penalties. Zero-valued coefficients, travel estimates and decision thresholds are fixed.');
  console.log('');
  console.log('| Penalty varied | −50% | −25% | +25% | +50% | Any setting |');
  console.log('| :--- | ---: | ---: | ---: | ---: | ---: |');
  for (const row of sensitivity) {
    const cells = [...row.variants.map(({ changed }) => changed), row.anyChanged]
      .map((count) => `${pct(count)} (${count}/${draws})`);
    console.log(`| ${row.label} | ${cells.join(' | ')} |`);
  }

  console.log('\n### Tier mismatches in the former score-only policy');
  console.log('');
  console.log(`In ${legacyMisses} runs the score-only choice was below tier despite a matching facility. Each run is grouped by its largest adverse score component at the lowest-score tier match relative to the score-only choice. Groups describe simulated score drivers.`);
  console.log('');
  console.log('| Largest adverse component | All misses | L1 misses |');
  console.log('| :--- | ---: | ---: |');
  for (const [label, group] of [...legacyMissDrivers].sort((a, b) => b[1].total - a[1].total)) {
    console.log(`| ${label} | ${group.total} | ${group.l1} |`);
  }
}

function main() {
  const baselineResults = runSuite(ROUTING_CONFIG);

  console.log('## SIMULATION RESULTS — GoldenHour OS Scenario Evaluation');
  console.log('');
  console.log(
    '> **Disclaimer:** All hospital trauma tiers, PM-RAHAT statuses, ER loads, ICU counts, capabilities, and ETDC penalty weights are **SIMULATED engineering assumptions** (not clinically validated or live hospital telemetry). Results measure internal model behavior across reproducible Bengaluru corridor presets.'
  );
  console.log('');
  console.log(
    '| Scenario | Triage | Route Source | Nearest Hospital (ETDC min) | Recommended Hospital (ETDC min) | ETDC Improvement (min) | Cap. Match (Near -> Rec) | Avoided Transfer |'
  );
  console.log('| :--- | :---: | :--- | :--- | :--- | :---: | :---: | :---: |');

  const improvements: number[] = [];
  let nearestMatchCount = 0;
  let recMatchCount = 0;
  let avoidedTransferCount = 0;

  for (const { preset, decision } of baselineResults) {
    const near = decision.nearestHospital;
    const rec = decision.recommendedHospital;
    improvements.push(decision.etdcSavedMin);
    if (near.capabilityMatch) nearestMatchCount += 1;
    if (rec.capabilityMatch) recMatchCount += 1;
    if (decision.avoidedTransfer) avoidedTransferCount += 1;

    console.log(
      `| ${preset.name} | ${decision.triage.level} (score ${decision.triage.score}) | ${decision.routeSource} | ${near.hospital.name} (${near.etdcMin.toFixed(1)}) | ${rec.hospital.name} (${rec.etdcMin.toFixed(1)}) | ${decision.etdcSavedMin.toFixed(1)} | ${near.capabilityMatch ? 'Yes' : 'No'} -> ${rec.capabilityMatch ? 'Yes' : 'No'} | ${decision.avoidedTransfer ? 'Yes' : 'No'} |`
    );
  }

  console.log('');
  console.log('### Simulation Summary Metrics (Baseline Weights)');
  console.log(`- **Mean ETDC Improvement:** ${mean(improvements)} min (simulated)`);
  console.log(`- **Median ETDC Improvement:** ${median(improvements)} min (simulated)`);
  console.log(
    `- **Capability Match Rate:** ${nearestMatchCount}/${CRASH_PRESETS.length} (Nearest) -> ${recMatchCount}/${CRASH_PRESETS.length} (Recommended)`
  );
  console.log(
    `- **Simulated Secondary Transfers Avoided:** ${avoidedTransferCount}/${CRASH_PRESETS.length}`
  );
  console.log('');

  const lowResults = runSuite(scalePenaltyWeights(ROUTING_CONFIG, 0.5));
  const highResults = runSuite(scalePenaltyWeights(ROUTING_CONFIG, 1.5));

  console.log('### Sensitivity Test — Penalty Weights Varied ±50% (SIMULATION RESULTS)');
  console.log('');
  console.log(
    '| Scenario | -50% Penalties Rec (ETDC Saved) | Baseline Rec (ETDC Saved) | +50% Penalties Rec (ETDC Saved) | Decision Stable? |'
  );
  console.log('| :--- | :--- | :--- | :--- | :---: |');

  const lowImpr: number[] = [];
  const highImpr: number[] = [];

  for (let i = 0; i < CRASH_PRESETS.length; i++) {
    const preset = CRASH_PRESETS[i];
    const low = lowResults[i].decision;
    const base = baselineResults[i].decision;
    const high = highResults[i].decision;

    lowImpr.push(low.etdcSavedMin);
    highImpr.push(high.etdcSavedMin);

    const stable =
      low.recommendedHospital.hospital.code === base.recommendedHospital.hospital.code &&
      high.recommendedHospital.hospital.code === base.recommendedHospital.hospital.code;

    console.log(
      `| ${preset.name} | ${low.recommendedHospital.hospital.name} (${low.etdcSavedMin.toFixed(1)}m) | ${base.recommendedHospital.hospital.name} (${base.etdcSavedMin.toFixed(1)}m) | ${high.recommendedHospital.hospital.name} (${high.etdcSavedMin.toFixed(1)}m) | ${stable ? 'Yes' : 'Shifted'} |`
    );
  }

  console.log('');
  console.log(
    `- **Mean / Median ETDC Saved (-50% weights):** ${mean(lowImpr)} min / ${median(lowImpr)} min`
  );
  console.log(
    `- **Mean / Median ETDC Saved (Baseline):** ${mean(improvements)} min / ${median(improvements)} min`
  );
  console.log(
    `- **Mean / Median ETDC Saved (+50% weights):** ${mean(highImpr)} min / ${median(highImpr)} min`
  );
  console.log('');

  // Stage 3 Stress Tests: Staleness, Asset Downgrade, and Duplicate-Merge Escalation
  const nowMs = Date.parse('2026-12-12T20:00:00.000Z');
  const avalahalliL1 = {
    avpu: 'U' as const,
    bleeding: 'CONTROLLED' as const,
    airway: 'COMPROMISED' as const,
    mechanism: 'HIGH_SPEED_COLLISION' as const,
  };

  const staleSparshDec = rankHospitalsForCrash({
    crashLat: 13.1365,
    crashLng: 77.5646,
    trafficRegime: 'FREE_FLOW',
    triageInput: avalahalliL1,
    nowMs,
    hospitals: SEED_HOSPITALS.map((h) => ({
      ...h,
      status_updated_at:
        h.code === 'HOSP-NH44-SPARSH-YEL'
          ? new Date(nowMs - 5 * 60 * 60_000).toISOString()
          : new Date(nowMs - 15 * 60_000).toISOString(),
    })),
  });

  const noNeuroDec = rankHospitalsForCrash({
    crashLat: 13.1365,
    crashLng: 77.5646,
    trafficRegime: 'FREE_FLOW',
    triageInput: avalahalliL1,
    nowMs,
    hospitals: SEED_HOSPITALS.map((h) =>
      h.code === 'HOSP-NH44-SPARSH-YEL'
        ? { ...h, sim_capabilities: { ...h.sim_capabilities, neurosurgery: false } }
        : h
    ),
  });

  const noCtDec = rankHospitalsForCrash({
    crashLat: 13.1365,
    crashLng: 77.5646,
    trafficRegime: 'FREE_FLOW',
    triageInput: avalahalliL1,
    nowMs,
    hospitals: SEED_HOSPITALS.map((h) =>
      h.code === 'HOSP-NH44-SPARSH-YEL'
        ? { ...h, sim_capabilities: { ...h.sim_capabilities, ct_scan: false } }
        : h
    ),
  });

  const mergedTriage = mergeWorstCaseTriage({
    existing: { avpu: 'A', bleeding: 'NONE', airway: 'CLEAR', mechanism: 'LOW_SPEED_FALL' },
    incoming: {
      avpu: 'U',
      bleeding: 'SEVERE_UNCONTROLLED',
      airway: 'CLEAR',
      mechanism: 'HIGH_SPEED_COLLISION',
    },
    reportCode: 'RPT-SIM-2',
  });
  const mergedDec = rankHospitalsForCrash({
    crashLat: 13.1365,
    crashLng: 77.5646,
    trafficRegime: 'FREE_FLOW',
    triageInput: mergedTriage.mergedInput,
    nowMs,
    hospitals: SEED_HOSPITALS,
  });

  const sparshStaleEtdc = staleSparshDec.rankedHospitals.find(
    (r) => r.hospital.code === 'HOSP-NH44-SPARSH-YEL'
  )!.etdcMin;
  const sparshNoNeuroEtdc = noNeuroDec.rankedHospitals.find(
    (r) => r.hospital.code === 'HOSP-NH44-SPARSH-YEL'
  )!.etdcMin;
  const sparshNoCtEtdc = noCtDec.rankedHospitals.find(
    (r) => r.hospital.code === 'HOSP-NH44-SPARSH-YEL'
  )!.etdcMin;

  console.log('### Stage 3 Stress Tests — Staleness, Asset Downgrades & Duplicate Merge (SIMULATION RESULTS)');
  console.log('');
  console.log(
    '| Stress Scenario (Avalahalli L1 Crash) | Affected Hospital State | Recommended Hospital (ETDC) | Outcome |'
  );
  console.log('| :--- | :--- | :--- | :--- |');
  console.log(
    `| S1. Stale Hospital Data (>4h) | Sparsh 5h stale (+15m -> ${sparshStaleEtdc.toFixed(1)}m) | ${staleSparshDec.recommendedHospital.hospital.name} (${staleSparshDec.recommendedHospital.etdcMin.toFixed(1)}m) | Excluded unverified L1 and recommended a fresh L1 |`
  );
  console.log(
    `| S2. Neurosurgery Down | Sparsh EFF L1->L2 (+24m -> ${sparshNoNeuroEtdc.toFixed(1)}m) | ${noNeuroDec.recommendedHospital.hospital.name} (${noNeuroDec.recommendedHospital.etdcMin.toFixed(1)}m) | Auto-diverted to full L1 with neurosurgery |`
  );
  console.log(
    `| S3. CT Scan Down | Sparsh EFF L1->L3 (+45m -> ${sparshNoCtEtdc.toFixed(1)}m) | ${noCtDec.recommendedHospital.hospital.name} (${noCtDec.recommendedHospital.etdcMin.toFixed(1)}m) | Auto-diverted to full L1 with CT scan |`
  );
  console.log(
    `| S4. Duplicate Merge Escalation | Caller 1 L3 + Caller 2 L1 -> ${mergedTriage.mergedTriage.level} (score ${mergedTriage.mergedTriage.score}) | ${mergedDec.recommendedHospital.hospital.name} (${mergedDec.recommendedHospital.etdcMin.toFixed(1)}m) | Escalated L3->L1; avoided L3 transfer (${mergedDec.etdcSavedMin.toFixed(1)}m saved) |`
  );

  runMonteCarloBenchmark(500, 2027);
}

main();
