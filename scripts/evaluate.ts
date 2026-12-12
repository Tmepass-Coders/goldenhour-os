import { CRASH_PRESETS } from '../src/config/presets';
import { ROUTING_CONFIG, scalePenaltyWeights } from '../src/config/routing';
import { rankHospitalsForCrash } from '../src/lib/routingEngine';
import { SEED_HOSPITALS } from '../supabase/seed';
import type { CrashPreset, HospitalRecord, RoutingConfig } from '../src/types';

function applyOverrides(base: HospitalRecord[], preset: CrashPreset): HospitalRecord[] {
  if (!preset.hospitalOverrides?.length) return base;
  const byCode = new Map(preset.hospitalOverrides.map((o) => [o.code, o]));
  return base.map((h) => {
    const ov = byCode.get(h.code);
    return ov ? { ...h, ...ov } : h;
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

function main() {
  const baselineResults = runSuite(ROUTING_CONFIG);

  console.log('## SIMULATION RESULTS — GoldenHour OS Scenario Evaluation');
  console.log('');
  console.log(
    '> **Disclaimer:** All hospital trauma tiers, PM-RAHAT statuses, ER loads, ICU counts, and ETDC penalty weights are **SIMULATED engineering assumptions** (not clinically validated or live hospital telemetry). Results measure internal model behavior across the 6 Bengaluru corridor presets.'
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
  console.log(`- **Simulated Secondary Transfers Avoided:** ${avoidedTransferCount}/${CRASH_PRESETS.length}`);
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
}

main();
