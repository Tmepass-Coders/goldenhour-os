# GoldenHour OS · Verification and Simulation Evaluation

> **Important Disclaimer:** All hospital trauma tiers, PM-RAHAT statuses, ER loads, ICU counts, critical asset toggles, and ETDC penalty weights evaluated below are **SIMULATED engineering assumptions** (not clinically validated protocols or live hospital telemetry). These numbers measure deterministic internal model behavior across reproducible Bengaluru North/Northwest corridor scenarios — they are **not** real-world clinical outcome claims.

---

## 1. Automated Unit Test Verification (`npm test`)

Vitest covers **55 tests** in six suites.

| Test File / Suite | Tests | Verified Behaviors |
| :--- | :---: | :--- |
| `tests/coreEngine.test.ts` — Triage Engine | **11** | L3 baseline (`0`, `1`), L2 scoring (`3`, `4`), immediate L1 red flags (`AVPU=P/U`, severe bleeding, compromised/obstructed airway), additive L1 escalation (`score 7 >= 6`). |
| `tests/coreEngine.test.ts` — Routing Engine | **6** | Avalahalli L1 bypass past L3 clinic (avoided transfer), Avalahalli L3 kept local (zero false bypass), deterministic tie-breaking, all-hospitals-full overload warning, missing-L1 graceful fallback, Haversine fallback outside precomputed zones. |
| `tests/coreEngine.test.ts` — SMS & Offline Queue | **2** | Single-segment `<=160`-char GSM-7 SMS round-trip encode/decode + malformed rejection; offline queue idempotency & retry handling. |
| `tests/stage2.test.ts` — Duplicate Merge, Escalation, SMS Ingest & Rate Limit | **9** | Merge within `<=300 m` & `<=10 min`; non-merge at `>300 m`, `>10 min`, or closed (`handed_over`) incidents; worst-case escalation (`L3 -> L1` and additive `L2 + L2 -> L1`); non-downgrade guarantee (`L1` never downgraded by milder caller); rural 2G SMS decode -> `HAVERSINE_FALLBACK` routing; sliding-window per-IP rate limiter & window reset. |
| `tests/stage3.test.ts` — Staleness, Asset Downgrades, Stabilize-First, Countdown & PRNG | **12** | Staleness tiers (`<=2h: 0m`, `2–4h: +6m`, `>4h: +15m UNVERIFIED`); 5h-stale nearest L1 auto-diversion to fresh L1; Neurosurgery OFF (`L1 -> L2`) diversion; CT Scan OFF (`L1 -> L3`) & 24x7 OT OFF (`L2 -> L3`) downgrades; exact additive sum of explainability components to `etdcMin`; ±50% scaling of staleness weights; ER countdown anchor stability (`dispatched_at` ignoring `updated_at`); Two-Stage Stabilize-First advisory trigger & non-trigger guards; deterministic seeded PRNG (`seed=2027`). |
| `tests/demoBenchmark.test.ts` — Guided Demo and Baseline Comparison | **3** | A single incident ID and an anchored ETA reach the mock ER packet. The closest-capable policy uses road distance and identifies when no tier match exists. |
| `tests/routingSafeguards.test.ts` — L1 Safeguard and Freshness Gate | **6** | Inclusive operational penalty limit, explicit exception, precise age boundaries, exclusion and unverified fallback. |
| `tests/reportReview.test.ts` — Public Intake and Review | **6** | Per-IP HTTP throttling, intake with no hospital routing or ER writes, authenticated dispatch review gate, review-version check, SMS coordinate validation, and exact duplicate boundaries. |

---

## 2. Baseline Scenario Simulation Results (`npm run evaluate`)

### Baseline Assumed Penalty Weights (`src/config/routing.ts`)
* Capability mismatch: `L1->L2: +24m`, `L1->L3: +45m`, `L2->L3: +20m`, `L3->any: 0m`
* ER congestion tiers: `<=59%: 0m`, `60–79%: +6m`, `80–94%: +16m`, `95–100%: +35m`
* Zero ICU beds for L1 trauma: `+18m`
* Data freshness (staleness): `<=2h: 0m (FRESH)`, `2–4h: +6m (STALE)`, `>4h: +15m (UNVERIFIED, call to confirm)`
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

## 3. Penalty sensitivity

The [weights and evidence gaps](docs/weights.md) need clinical calibration. Recommendation changes under plausible parameter variation show which assumptions to test with partner data during shadow mode.

Each cell shows the share and count of recommendations that changed hospital from the unperturbed policy. Each row scales only the named coefficient, except All penalties. Zero-valued coefficients, travel estimates and decision thresholds are fixed.

| Penalty varied | −50% | −25% | +25% | +50% | Any setting |
| :--- | ---: | ---: | ---: | ---: | ---: |
| All penalties | 7.8% (39/500) | 3.8% (19/500) | 4.6% (23/500) | 7.4% (37/500) | 15.2% (76/500) |
| L1 case to L2 facility | 0.4% (2/500) | 0.2% (1/500) | 0.2% (1/500) | 0.4% (2/500) | 0.8% (4/500) |
| L1 case to L3 facility | 1.2% (6/500) | 0.4% (2/500) | 0.4% (2/500) | 0.4% (2/500) | 1.6% (8/500) |
| L2 case to L3 facility | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) |
| PM-RAHAT LITE | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) |
| PM-RAHAT NON_DESIGNATED | 0.2% (1/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.2% (1/500) |
| ER load band through 79% | 4.8% (24/500) | 2.8% (14/500) | 2.6% (13/500) | 4.6% (23/500) | 9.4% (47/500) |
| ER load band through 94% | 2.0% (10/500) | 0.6% (3/500) | 0.2% (1/500) | 0.8% (4/500) | 2.8% (14/500) |
| ER load band through 100% | 1.8% (9/500) | 0.4% (2/500) | 0.8% (4/500) | 1.0% (5/500) | 2.8% (14/500) |
| L1 without a trauma ICU bed | 0.4% (2/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.4% (2/500) |
| Hospital status STALE | 4.2% (21/500) | 3.0% (15/500) | 3.2% (16/500) | 6.6% (33/500) | 10.8% (54/500) |
| Hospital status UNVERIFIED | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) | 0.0% (0/500) |

### Six fixed presets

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
| **S1. Stale Hospital Data (>4h)** | Sparsh 5h stale (`+15m` → `26.0m`) | Aster CMI Hospital (`24.0m`) | Excluded the unverified L1 and recommended a fresh L1 |
| **S2. Neurosurgery Down** | Sparsh `EFF L1->L2` (`+24m` → `35.0m`) | Aster CMI Hospital (`24.0m`) | Auto-diverted to full L1 with Neurosurgery ON |
| **S3. CT Scan Down** | Sparsh `EFF L1->L3` (`+45m` → `56.0m`) | Aster CMI Hospital (`24.0m`) | Auto-diverted to full L1 with CT Scan ON |
| **S4. Duplicate Merge Escalation** | Caller 1 `L3` + Caller 2 `L1` → `L1` (score 12) | Sparsh Hospital Yelahanka (`11.0m`) | Escalated `L3->L1`; avoided L3 transfer (`42.5m` simulated ETDC saved) |

---

## 5. 500-Crash Seeded Monte Carlo Corridor Benchmark — SIMULATION RESULTS (`seed=2027`)

Deterministic mulberry32 PRNG (`seed=2027`, `src/lib/seededRng.ts`) sampling 500 crashes across the Bengaluru North/NW bounding box (`lat 13.02..13.27`, `lng 77.49..77.71`) with randomized triage severity, traffic regime, ER surge spikes, random critical asset outages, and random hospital telemetry staleness (`0..6h`), using assumed penalty weights and SIMULATED hospital states:

| Routing strategy | Trauma-tier match | ER load ≥95% | Mean travel ETA | Secondary-transfer risk | Mean model score under assumed weights (ETDC) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Closest by road distance | 36.0% (180/500) | 10.8% (54/500) | 15.48 min | 64.0% (320/500) | 50.12 min |
| Closest capable by road distance | 99.8% (499/500) | 11.6% (58/500) | 22.35 min | 0.2% (1/500) | 36.88 min |
| Closest capable and available | 99.8% (499/500) | 0.2% (1/500) | 23.37 min | 0.2% (1/500) | 33.62 min |
| GoldenHour OS | 96.8% (484/500) | 1.0% (5/500) | 26.47 min | 3.2% (16/500) | 32.54 min |

The availability baseline requires a matching effective tier, ER load below 95%, and an available trauma ICU bed for L1. Its fallback is closest capable, then closest if no tier matches. Secondary-transfer risk counts effective-tier mismatches. The benchmark compares policies under assumed weights and provides simulation evidence only.

| Benchmark metric | Simulated result |
| :--- | ---: |
| No capable hospital (closest-capable policy fell back to closest) | 0.2% (1/500) |
| Tier mismatch after excluding all matching facilities for unverified status | 2.2% (11/500) |
| No usable status (unverified fallback) | 0.0% (0/500) |
| L1 safeguard exceptions | 0.8% (4/500) |
| No available tier match (availability baseline used its fallback) | 0.4% (2/500) |
| Tier mismatch avoided compared with closest | 61.2% (306/500) |
| Simulated ETDC Saved (Mean / P50 / P90) | 17.58 min / 11.6 min / 51.5 min |
| Stabilize-First Advisory Trigger Rate | 1.6% (8/500) |
| Staleness Diversion Rate (vs Fresh Baseline) | 39.8% (199/500) |
| Saturated / Degraded All-L1 Edge Case Rate | 0.4% (2/500) |

---

## 6. Methodological Notes

1. **L1 safeguard and eligibility.** When the lowest model score belongs to a lower tier, prioritize the lowest-score L1 match within the configurable operational penalty limit. The limit defaults to **45 model minutes**, taken from the existing prototype L1-to-L3 mismatch penalty as an engineering starting point. It is compared against the sum of ER congestion, zero-ICU and age penalties. Travel, the trauma mismatch penalty, and the scheme tie-breaker are excluded from that comparison. If every L1 match exceeds the limit and a lower-tier option leads on score, dispatch sees an explicit exception warning. The [freshness gate](docs/data-freshness.md) excludes unverified claims before applying this rule. This setting needs pilot calibration (see [weights](docs/weights.md)).
2. **Freshness trade-off.** In 2.2% (11/500) of all draws the chosen tier was below the requirement and every tier match had unverified status. The benchmark counts simulated effective tiers as supplied, including for the independent baselines. Eligibility for the app recommendation is a separate check.
3. **Scenarios 1 and 6 show `0.0 min` improvement by design:**
   * **Scenario 1 (NH-44 Hebbal, L2):** Nearest `Manipal Hospital Hebbal` and `Aster CMI Hospital` are both L1-capable PM-RAHAT Designated hospitals tied at `10.7m` ETDC; at `+50%` weights, congestion penalty pushes the choice to less-loaded `Ramaiah Memorial Hospital` (`12.4m`).
   * **Scenario 6 (Avalahalli, L3 minor fall):** Intentionally routes to nearest local L3 `PM-RAHAT Lite` clinic (`Navachethana Hospital`, `8.5m`, `0.0m` bypass) so minor injuries do not crowd tertiary trauma centers.
4. **Clinical calibration required before live use:** All routing weights, Stabilize-First thresholds, and triage point cutoffs must be calibrated against real 108 EMS outcomes during the 30-day shadow-mode pilot before influencing real ambulance dispatch.

## 7. Why the former score-only policy missed the trauma tier

In 50 runs the score-only choice was below tier despite a matching facility. Each run is grouped by its largest adverse score component at the lowest-score tier match relative to the score-only choice. Groups describe simulated score drivers.

| Largest adverse component | All misses | L1 misses |
| :--- | ---: | ---: |
| Longer travel | 49 | 49 |
| Higher ER congestion penalty | 1 | 1 |
