# GoldenHour OS · Verification and Simulation Evaluation

> **Important Disclaimer:** All hospital trauma tiers, PM-RAHAT statuses, ER loads, ICU counts, critical asset toggles, and ETDC penalty weights evaluated below are **SIMULATED engineering assumptions** (not clinically validated protocols or live hospital telemetry). These numbers measure deterministic internal model behavior across reproducible Bengaluru North/Northwest corridor scenarios — they are **not** real-world clinical outcome claims.

---

## 1. Automated Unit Test Verification (`npm test`)

Vitest covers **42 tests** in four suites.

| Test File / Suite | Tests | Verified Behaviors |
| :--- | :---: | :--- |
| `tests/coreEngine.test.ts` — Triage Engine | **11** | L3 baseline (`0`, `1`), L2 scoring (`3`, `4`), immediate L1 red flags (`AVPU=P/U`, severe bleeding, compromised/obstructed airway), additive L1 escalation (`score 7 >= 6`). |
| `tests/coreEngine.test.ts` — Routing Engine | **6** | Avalahalli L1 bypass past L3 clinic (avoided transfer), Avalahalli L3 kept local (zero false bypass), deterministic tie-breaking, all-hospitals-full overload warning, missing-L1 graceful fallback, Haversine fallback outside precomputed zones. |
| `tests/coreEngine.test.ts` — SMS & Offline Queue | **2** | Single-segment `<=160`-char GSM-7 SMS round-trip encode/decode + malformed rejection; offline queue idempotency & retry handling. |
| `tests/stage2.test.ts` — Duplicate Merge, Escalation, SMS Ingest & Rate Limit | **9** | Merge within `<=300 m` & `<=10 min`; non-merge at `>300 m`, `>10 min`, or closed (`handed_over`) incidents; worst-case escalation (`L3 -> L1` and additive `L2 + L2 -> L1`); non-downgrade guarantee (`L1` never downgraded by milder caller); rural 2G SMS decode -> `HAVERSINE_FALLBACK` routing; sliding-window per-IP rate limiter & window reset. |
| `tests/stage3.test.ts` — Staleness, Asset Downgrades, Stabilize-First, Countdown & PRNG | **11** | Staleness tiers (`<=2h: 0m`, `2–4h: +6m`, `>4h: +15m CRITICAL_STALE`); 5h-stale nearest L1 auto-diversion to fresh L1; Neurosurgery OFF (`L1 -> L2`) diversion; CT Scan OFF (`L1 -> L3`) & 24x7 OT OFF (`L2 -> L3`) downgrades; exact additive sum of explainability components to `etdcMin`; ±50% scaling of staleness weights; ER countdown anchor stability (`dispatched_at` ignoring `updated_at`); Two-Stage Stabilize-First advisory trigger & non-trigger guards; deterministic seeded PRNG (`seed=2027`). |
| `tests/demoBenchmark.test.ts` — Guided Demo and Baseline Comparison | **3** | A single incident ID and an anchored ETA reach the mock ER packet. The closest-capable policy uses road distance and identifies when no tier match exists. |

---

## 2. Baseline Scenario Simulation Results (`npm run evaluate`)

### Baseline Assumed Penalty Weights (`src/config/routing.ts`)
* Capability mismatch: `L1->L2: +24m`, `L1->L3: +45m`, `L2->L3: +20m`, `L3->any: 0m`
* ER congestion tiers: `<=59%: 0m`, `60–79%: +6m`, `80–94%: +16m`, `95–100%: +35m`
* Zero ICU beds for L1 trauma: `+18m`
* Data freshness (staleness): `<=2h: 0m (FRESH)`, `2–4h: +6m (STALE)`, `>4h: +15m (CRITICAL_STALE — Call ER)`
* PM-RAHAT tie-breaker: `DESIGNATED: 0m`, `LITE: +0.5m`, `NON_DESIGNATED: +2.0m`
* Two-Stage Stabilize-First thresholds: L1 travel `>20m` with immediate airway obstruction / severe uncontrolled bleeding + non-overloaded stabilization hospital `<=8m`

| Scenario | Triage | Route Source | Nearest Hospital (ETDC min) | Recommended Hospital (ETDC min) | ETDC Improvement (min) | Cap. Match (Near -> Rec) | Avoided Transfer |
| :--- | :---: | :--- | :--- | :--- | :---: | :---: | :---: |
| 1. Urban Rush Hour (NH-44 Hebbal) | L2 (score 5) | `PRECOMPUTED_CORRIDOR` | Manipal Hospital Hebbal (10.7) | Aster CMI Hospital (10.7) | 0.0 | Yes -> Yes | No |
| 2. Rural Dead Zone (Doddaballapur Rd — Offline + Fallback) | L1 (score 8) | `HAVERSINE_FALLBACK` | Akash Super Speciality Hospital (57.0) | Sparsh Hospital Yelahanka (35.1) | 21.9 | No -> Yes | Yes |
| 3. L1 Head Injury (Avalahalli — Avoids L3 Transfer) | L1 (score 13) | `PRECOMPUTED_CORRIDOR` | Navachethana Hospital (53.5) | Sparsh Hospital Yelahanka (11.0) | 42.5 | No -> Yes | Yes |
| 4. Nearest L1 Hospital Full (NH-44 Kogilu Cross Diversion) | L1 (score 9) | `PRECOMPUTED_CORRIDOR` | Sparsh Hospital Yelahanka (56.8) | Aster CMI Hospital (18.5) | 38.3 | Yes -> Yes | No |
| 5. Pedestrian Struck (NH-48 Chikkabanavara — Additive L1) | L1 (score 7) | `PRECOMPUTED_CORRIDOR` | Sapthagiri Hospital (27.8) | Fortis Hospital Yeshwanthpur (13.8) | 14.0 | No -> Yes | Yes |
| 6. Low-Severity L3 Fall (Avalahalli — Local Stabilization) | L3 (score 0) | `PRECOMPUTED_CORRIDOR` | Navachethana Hospital (8.5) | Navachethana Hospital (8.5) | 0.0 | Yes -> Yes | No |

### Simulation Summary Metrics (Baseline Weights)
* **Capability Match Rate:** `3/6 (Nearest) -> 6/6 (Recommended)`
* **Simulated Secondary Transfers Avoided:** `3/6`
* **Mean ETDC Improvement:** `19.45 min` (simulated, weight-dependent)
* **Median ETDC Improvement:** `17.95 min` (simulated, weight-dependent)

---

## 3. Sensitivity Test — Penalty Weights Varied ±50% (SIMULATION RESULTS)

| Scenario | -50% Penalties Rec (ETDC Saved) | Baseline Rec (ETDC Saved) | +50% Penalties Rec (ETDC Saved) | Decision Stable? |
| :--- | :--- | :--- | :--- | :---: |
| 1. Urban Rush Hour (NH-44 Hebbal) | Aster CMI Hospital (0.0m) | Aster CMI Hospital (0.0m) | Ramaiah Memorial Hospital (1.3m) | Shifted |
| 2. Rural Dead Zone (Doddaballapur Rd — Offline + Fallback) | Sparsh Hospital Yelahanka (9.9m) | Sparsh Hospital Yelahanka (21.9m) | Sparsh Hospital Yelahanka (33.9m) | Yes |
| 3. L1 Head Injury (Avalahalli — Avoids L3 Transfer) | Sparsh Hospital Yelahanka (19.8m) | Sparsh Hospital Yelahanka (42.5m) | Sparsh Hospital Yelahanka (65.3m) | Yes |
| 4. Nearest L1 Hospital Full (NH-44 Kogilu Cross Diversion) | Aster CMI Hospital (14.8m) | Aster CMI Hospital (38.3m) | Aster CMI Hospital (61.8m) | Yes |
| 5. Pedestrian Struck (NH-48 Chikkabanavara — Additive L1) | Fortis Hospital Yeshwanthpur (2.0m) | Fortis Hospital Yeshwanthpur (14.0m) | Fortis Hospital Yeshwanthpur (26.0m) | Yes |
| 6. Low-Severity L3 Fall (Avalahalli — Local Stabilization) | Navachethana Hospital (0.0m) | Navachethana Hospital (0.0m) | Navachethana Hospital (0.0m) | Yes |

* **Mean / Median ETDC Saved (-50% weights):** `7.75 min` / `5.95 min`
* **Mean / Median ETDC Saved (Baseline weights):** `19.45 min` / `17.95 min`
* **Mean / Median ETDC Saved (+50% weights):** `31.38 min` / `29.95 min`

---

## 4. Stage 3 Stress Tests — Staleness, Asset Downgrades & Duplicate Merge (SIMULATION RESULTS)

Evaluated on the Avalahalli L1 head-injury crash (`13.1365, 77.5646`, `FREE_FLOW`), where baseline recommendation is `Sparsh Hospital Yelahanka` (`11.0m` ETDC):

| Stress Scenario (Avalahalli L1 Crash) | Affected Hospital State | Recommended Hospital (ETDC) | Outcome |
| :--- | :--- | :--- | :--- |
| **S1. Stale Hospital Data (>4h)** | Sparsh 5h stale (`+15m` → `26.0m`) | Aster CMI Hospital (`24.0m`) | Auto-diverted from stale L1 to fresh L1 + `CALL ER` warning |
| **S2. Neurosurgery Down** | Sparsh `EFF L1->L2` (`+24m` → `35.0m`) | Aster CMI Hospital (`24.0m`) | Auto-diverted to full L1 with Neurosurgery ON |
| **S3. CT Scan Down** | Sparsh `EFF L1->L3` (`+45m` → `56.0m`) | Aster CMI Hospital (`24.0m`) | Auto-diverted to full L1 with CT Scan ON |
| **S4. Duplicate Merge Escalation** | Caller 1 `L3` + Caller 2 `L1` → `L1` (score 12) | Sparsh Hospital Yelahanka (`11.0m`) | Escalated `L3->L1`; avoided L3 transfer (`42.5m` simulated ETDC saved) |

---

## 5. 500-Crash Seeded Monte Carlo Corridor Benchmark — SIMULATION RESULTS (`seed=2027`)

Deterministic mulberry32 PRNG (`seed=2027`, `src/lib/seededRng.ts`) sampling 500 crashes across the Bengaluru North/NW bounding box (`lat 13.02..13.27`, `lng 77.49..77.71`) with randomized triage severity, traffic regime, ER surge spikes, random critical asset outages, and random hospital telemetry staleness (`0..6h`), using assumed penalty weights and SIMULATED hospital states:

| Routing strategy | Capability match | Mean travel ETA | Mean model ETDC | Median model ETDC | ER load ≥95% |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Closest by road distance | 36.0% (180/500) | 15.48 min | 50.12 min | 47.60 min | 10.8% (54/500) |
| Closest capable by road distance | 99.8% (499/500) | 22.35 min | 36.88 min | 33.00 min | 11.6% (58/500) |
| GoldenHour OS | 89.8% (449/500) | 21.37 min | 29.82 min | 28.70 min | 0.4% (2/500) |

The closest-capable policy selects by effective trauma tier and road distance, with a closest-hospital fallback when no capable facility exists. All policies are scored with the same ETDC model, which GoldenHour OS optimizes directly.

| Benchmark metric | Simulated result |
| :--- | ---: |
| No capable hospital (closest-capable policy fell back to closest) | 0.2% (1/500) |
| GoldenHour OS choice changed at −50% penalty weights | 22.0% (110/500) |
| GoldenHour OS choice changed at +50% penalty weights | 13.0% (65/500) |
| GoldenHour OS choice changed at either weight setting | 33.8% (169/500) |
| Secondary Transfers Avoided | 53.8% (269/500) |
| Simulated ETDC Saved (Mean / P50 / P90) | 20.3 min / 13.2 min / 52 min |
| Stabilize-First Advisory Trigger Rate | 1.0% (5/500) |
| Staleness Diversion Rate (vs Fresh Baseline) | 25.8% (129/500) |
| Saturated / Degraded All-L1 Edge Case Rate | 0.4% (2/500) |

Closest-capable matched the required effective trauma tier in 499 runs. GoldenHour OS matched in 449, which means it chose a lower-tier facility in 50 runs where a matching facility existed. It selected fewer overloaded ERs and achieved the lowest mean ETDC under the assumed model. The transfer-avoidance row counts cases where GoldenHour OS matched the trauma tier and the closest hospital did not. It is a capability-based proxy for avoiding a transfer.

---

## 6. Honest Methodological Notes

1. **Structural behavior vs weight-dependent minutes:** Scaling all penalty weights by `-50% / baseline / +50%` shifts mean simulated ETDC improvement across `7.75 / 19.45 / 31.38 min`. The stronger engineering validation is **structural reliability**: **5 of 6** individual preset recommendations remain identical across the tested range. Across 500 randomized crashes, **169 of 500** GoldenHour OS decisions change at one or both ends of that range.
2. **Scenarios 1 and 6 show `0.0 min` improvement by design:**
   * **Scenario 1 (NH-44 Hebbal, L2):** Nearest `Manipal Hospital Hebbal` and `Aster CMI Hospital` are both L1-capable PM-RAHAT Designated hospitals tied at `10.7m` ETDC; at `+50%` weights, congestion penalty pushes the choice to less-loaded `Ramaiah Memorial Hospital` (`12.4m`).
   * **Scenario 6 (Avalahalli, L3 minor fall):** Intentionally routes to nearest local L3 `PM-RAHAT Lite` clinic (`Navachethana Hospital`, `8.5m`, `0.0m` bypass) so minor injuries do not crowd tertiary trauma centers.
3. **Clinical calibration required before live use:** All routing weights, Stabilize-First thresholds, and triage point cutoffs must be calibrated against real 108 EMS outcomes during the 30-day shadow-mode pilot before influencing real ambulance dispatch.
