# GoldenHour OS — Verification & Simulation Evaluation Report

> **Important Disclaimer:** All hospital trauma levels, PM-RAHAT statuses, ER load percentages, ICU counts, and ETDC penalty weights evaluated below are **SIMULATED engineering assumptions** (not clinically validated protocols or live hospital telemetry). These numbers measure deterministic internal model behavior across 6 reproducible Bengaluru North/Northwest corridor presets—they are **not** clinical outcome claims.

---

## 1. Automated Unit Test Verification (`npm test`)

Executed via Vitest (`v2.1.9`) on `tests/coreEngine.test.ts`: **19 / 19 tests passed** (`1.08s` total duration).

| Suite | Tests Passed | Verified Behaviors |
| :--- | :---: | :--- |
| **Triage Engine (Deterministic Rules)** | **11 / 11** | L3 baseline (`0`, `1`), L2 scoring (`3`, `4`), immediate L1 red flags (`AVPU=P`, `AVPU=U`, `SEVERE_UNCONTROLLED` bleeding, `COMPROMISED` airway, `OBSTRUCTED` airway), and additive L1 escalation (`score 7 >= 6` with zero red flags). |
| **Routing Engine (ETDC, Ties, Edge Cases, Fallback)** | **6 / 6** | L1 bypass past nearest L3 clinic at Avalahalli (avoided transfer), L3 minor injury kept local without unnecessary bypass, deterministic tie-breaking (`ETDC -> trauma level -> ETA -> ER load -> code`), graceful degradation when all 12 hospitals are at 100% load / 0 ICU, missing-L1 warning fallback to best L2, and automatic Haversine + traffic fallback outside precomputed corridor anchors. |
| **SMS Fallback & Offline Queue** | **2 / 2** | Single-segment `<=160`-char GSM-7 SMS encode/decode round-trip + malformed payload rejection; offline queue idempotency before/after flush and retry tracking on network failure. |

---

## 2. Scenario Simulation Results (`npm run evaluate`)

### Baseline Assumed Penalty Weights (`src/config/routing.ts`)
* Capability mismatch: `L1->L2: +24m`, `L1->L3: +45m`, `L2->L3: +20m`, `L3->any: 0m`
* ER congestion tiers: `<=59%: 0m`, `60–79%: +6m`, `80–94%: +16m`, `95–100%: +35m`
* Zero ICU beds for L1 trauma: `+18m`
* PM-RAHAT tie-breaker: `DESIGNATED: 0m`, `LITE: +0.5m`, `NON_DESIGNATED: +2.0m`

| Scenario | Triage | Route Source | Nearest Hospital (ETDC min) | Recommended Hospital (ETDC min) | ETDC Improvement (min) | Cap. Match (Near -> Rec) | Avoided Transfer |
| :--- | :---: | :--- | :--- | :--- | :---: | :---: | :---: |
| 1. Urban Rush Hour (NH-44 Hebbal) | L2 (score 5) | `PRECOMPUTED_CORRIDOR` | Manipal Hospital Hebbal (10.7) | Aster CMI Hospital (10.7) | 0.0 | Yes -> Yes | No |
| 2. Rural Dead Zone (Doddaballapur Rd — Offline + Fallback) | L1 (score 8) | `HAVERSINE_FALLBACK` | Akash Super Speciality Hospital (57.0) | Sparsh Hospital Yelahanka (35.1) | 21.9 | No -> Yes | Yes |
| 3. L1 Head Injury (Avalahalli — Avoids L3 Transfer) | L1 (score 13) | `PRECOMPUTED_CORRIDOR` | Navachethana Hospital (53.5) | Sparsh Hospital Yelahanka (11.0) | 42.5 | No -> Yes | Yes |
| 4. Nearest L1 Hospital Full (NH-44 Kogilu Cross Diversion) | L1 (score 9) | `PRECOMPUTED_CORRIDOR` | Sparsh Hospital Yelahanka (56.8) | Aster CMI Hospital (18.5) | 38.3 | Yes -> Yes | No |
| 5. Pedestrian Struck (NH-48 Chikkabanavara — Additive L1) | L1 (score 7) | `PRECOMPUTED_CORRIDOR` | Sapthagiri Hospital (27.8) | Fortis Hospital Yeshwanthpur (13.8) | 14.0 | No -> Yes | Yes |
| 6. Low-Severity L3 Fall (Avalahalli — Local Stabilization) | L3 (score 0) | `PRECOMPUTED_CORRIDOR` | Navachethana Hospital (8.5) | Navachethana Hospital (8.5) | 0.0 | Yes -> Yes | No |

### Simulation Summary Metrics (Baseline Weights)
* **Mean ETDC Improvement:** `19.45 min` (simulated)
* **Median ETDC Improvement:** `17.95 min` (simulated)
* **Capability Match Rate:** `3/6 (Nearest) -> 6/6 (Recommended)`
* **Simulated Secondary Transfers Avoided:** `3/6`

---

## 3. Sensitivity Test — Penalty Weights Varied ±50% (SIMULATION RESULTS)

To test whether hospital selections are artifacts of cherry-picked weights, every penalty parameter (`congestion`, `capabilityMismatch`, `zeroIcu`, and `pmRahat`) was scaled uniformly by `0.5×` (`-50%`) and `1.5×` (`+50%`).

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

## 4. Honest Methodological Notes

1. **Simulated ETDC gains depend directly on assumed penalty weights:** Because `ETDC` is an additive composite of road travel time plus assumed delay penalties, halving or increasing the penalty weights scales the headline "minutes saved" linearly (mean `7.75 min` at `-50%`, `19.45 min` at baseline, `31.38 min` at `+50%`). The more meaningful engineering signal is **decision stability**: in **5 of 6 scenarios**, the exact same hospital is recommended across a 3× span of penalty magnitudes (`0.5×` to `1.5×`).
2. **Scenarios 1 and 6 show `0.0 min` improvement by design:**
   * **Scenario 1 (Urban Rush Hour, NH-44 Hebbal, L2):** Both nearest `Manipal Hospital Hebbal` (`70%` load) and `Aster CMI Hospital` (`62%` load) are L1-capable, PM-RAHAT Designated, and sit in the same `60–79%` congestion tier (`10.7 min` ETDC tie; tie-breaker selects the less-loaded hospital, Aster CMI). At `+50%` weights, the `60–79%` congestion penalty rises from `+6m` to `+9m`, shifting the recommendation to `Ramaiah Memorial Hospital` (`58%` load, `0m` congestion penalty, `12.4m` vs `13.7m`), illustrating a real trade-off between travel distance and ER boarding delay that a clinical pilot must calibrate with real hospital data.
   * **Scenario 6 (Low-Severity L3 Fall, Avalahalli, score 0):** The engine intentionally routes to the nearest L3 `PM-RAHAT Lite` hospital (`Navachethana Hospital`, `8.5m`) with `0.0 min` bypass. Showing zero bypass on minor injuries is a safety feature—it prevents over-triaging minor falls into scarce Level 1/2 trauma bays.
3. **Runtime Verification:** Local Next.js server (`next dev`) verified end-to-end live flow (`GET / 200`, `POST /api/incidents 201`) against Supabase with Realtime enabled across all 3 role views.