# GoldenHour OS — 10-Slide Pitch Deck Script & Visual Plan

---

### Slide 1: Novelty — Stop Routing Severe Trauma to the "Nearest" Clinic
* **Exact Text:**
  * **Headline:** Routing by *Definitive Care*, Not Nearest Distance.
  * **What's New:** GoldenHour OS replaces generic SOS/nearest-clinic routing with a **deterministic, capability-weighted trauma routing engine** paired with offline GSM-7 SMS fallback and a **PM-RAHAT-style mock pre-arrival handover**.
  * **Why It Matters:**
    * **Deterministic prototype rules:** Four reported observations map to a simulated `L1/L2/L3` requirement. The rules need clinical calibration.
    * **Zero OSRM / 4G Single Point of Failure:** Precomputed corridor routes + local Haversine fallback + idempotent offline queue + `<160`-char SMS payload.
    * **Built for 2026 Indian Policy:** Models PM-RAHAT Designated vs. Lite tiers (simulated in PoC) so major trauma reaches capable care while minor falls stay local.
* **Screenshot to Place:** Split-view hero screenshot of the **108 Dispatch Console** showing Preset 3 (*L1 Head Injury at Avalahalli*): Red dashed line to `Navachethana Hospital` (`Capability Mismatch`) vs. Green solid line to `Sparsh Hospital Yelahanka` (`Recommended Definitive Care`, `-42.5m` simulated ETDC gain, with `SIMULATED` badges clearly visible).

---

### Slide 2: The Problem & Verified Evidence
* **Exact Text:**
  * **Headline:** Wrong-Hospital Stops & Blind ER Handovers Burn the Golden Hour
  * **Background research cited in the idea submission:**
    * **83%** of trauma patients at a tertiary Indian center were referred from other health centers (**77%** RTAs); median injury-to-reporting time was **250 min** (*PMC11006027*, 2024).
    * Mean 108 EMS travel time (`t4`) was **39.41 min** (up to **77 min**) and mean ER handover delay (`t5`) was **10.85 min** (up to **26–30 min**) (*PMC10692338*, 2023).
    * **PM-RAHAT (Feb 2026):** Guarantees up to **₹1.5 lakh / 7 days** cashless trauma care (**22,481 victims** benefitted by July 2026; *PIB MoRTH*), separating **Designated** vs. **Lite** hospitals (*NMC/MoHFW*, Nov 2026).
  * **The Gap:** EMTs, 108 dispatchers, and ER desks lack a unified, offline-resilient coordination layer that matches injury severity to hospital capability before wheels roll.
* **Screenshot to Place:** Clean high-contrast stat callout graphic (using only the 3 cited figures above with source URLs in the footer) alongside a small crop of the Bengaluru North/NW corridor map (`Avalahalli / NH-44 / NH-48`).

---

### Slide 3: The Solution — 3 Roles, One Realtime Loop
* **Exact Text:**
  * **Headline:** GoldenHour OS: Bystander Report → Dispatcher Review → Receiving ER
  * **1. Bystander Reporter (Mobile PWA):** Four answers, confirmed location, offline queue, and copyable SMS code.
  * **2. 108 Dispatch Console:** Verify the report before opening routing. Side-by-side *Nearest Baseline* vs. *Recommended Definitive Care* on OpenStreetMap, plus live ER load sliders triggering instant diversion.
  * **3. Receiving ER Desk:** Live ETA countdown, patient triage card, interactive pre-arrival readiness checklist, and **PM-RAHAT-style mock packet**.
* **Screenshot to Place:** Three side-by-side UI thumbnails (`EmtView`, `DispatchView`, `ErDeskView`) with arrows showing live Supabase Realtime sync across the three screens.

---

### Slide 4: How It Works — Deterministic Engine & Architecture
* **Exact Text:**
  * **Headline:** Auditable Rules + Serverless Realtime Architecture
  * **Triage Logic:** Red-flag `L1` overrides (`AVPU P/U`, severe bleeding, compromised/obstructed airway) + additive score (`>=6` L1, `3–5` L2, `0–2` L3).
  * **Routing Formula (ETDC):**
    `ETDC = Travel ETA + ER Congestion Penalty + Capability Mismatch Penalty + Zero-ICU Penalty + PM-RAHAT Tie-Breaker`
  * **Resilience & Security:**
    * Precomputed 5-zone corridor table + automatic Haversine/circuity fallback outside zones.
    * Next.js App Router on Vercel + Supabase Postgres/Realtime; Anonymous users report through the app API. Scoped Supabase roles control authenticated workspace access. `client_offline_id` supports retry deduplication.
* **Screenshot to Place:** The Mermaid architecture diagram rendered cleanly from `README.md` + a close-up of the EMT Deterministic Triage Output panel showing red-flag reasons.

---

### Slide 5: Current Stage — Working Full-Stack Proof of Concept
* **Exact Text:**
  * **Headline:** Deployed Software PoC — Live, Tested, and Reproducible
  * **What Works Today:**
    * Full 3-role web app deployed on Vercel with Supabase Realtime sync and PWA service worker (`public/sw.js`).
    * **12 real Bengaluru corridor hospitals** seeded (`Avalahalli / Yelahanka / NH-44 / NH-48`) with explicitly labeled **SIMULATED** trauma/ER/PM-RAHAT states.
    * **6 one-click "Simulate Highway Crash" presets** (urban rush hour, rural dead zone offline, L1 head injury, nearest L1 full diversion, additive L1 pedestrian struck, minor L3 local fall).
    * **55 Vitest tests passing** (`npm test`) and reproducible evaluation script (`npm run evaluate`).
* **Screenshot to Place:** Terminal screenshot showing `55 passed` in Vitest alongside the browser **TopBar** open to the 6-preset *Simulate Highway Crash* menu.

---

### Slide 6: Simulation Results & Honest Limits
* **Exact Text:**
  * **Headline:** Verified Simulation Behavior — Plus Where It Fails
  * **Simulation Results (6 Presets, SIMULATED Hospital Data & Assumed Weights):**
    * Capability match: **3/6 (Nearest) → 6/6 (Recommended)**; **3/6** simulated secondary transfers avoided.
    * Mean simulated ETDC saved: **19.45 min** baseline (`7.75 min` at `-50%` weights; `31.38 min` at `+50%` weights); **5/6** hospital recommendations remain stable across ±50% weight variation.
    * In the 500-crash benchmark, closest-capable-and-available reached **99.8%** tier match and **0.2%** ER load at or above 95%. GoldenHour OS reached **96.8%** and **1.0%**, respectively, with the lowest ETDC model score under assumed weights. See the [benchmark](evaluation.md).
    * Scenarios 1 & 6 show **0.0 min** bypass *by design* (adequate local care prevents over-triage).
  * **Where It Fails Today:** Stale hospital load feeds, GPS drift, untrained bystander inputs, static traffic multipliers, no real e-DAR/108 integration, unvalidated clinical weights, and simulated hospital statuses (not real accreditation).
* **Screenshot to Place:** Clean table screenshot of `npm run evaluate` output + screenshot of **Preset 2 (Rural Dead Zone)** in `EmtView` showing `SIMULATED OFFLINE`, pending offline queue, and the `<160`-char copyable SMS payload.

---

### Slide 7: Road Safety Impact — Measurable Golden Hour KPIs
* **Exact Text:**
  * **Headline:** Targeting Two Quantified Post-Crash Bottlenecks
  * **Impact Pathway:**
    1. **Right Hospital First:** Eliminates avoidable `L1/L2` stops at stabilization-only clinics → directly attacks the **83%** referral burden (*PMC11006027*).
    2. **Pre-Alerted ER Readiness:** Live ETA + trauma bay/blood bank/CT checklist + structured mock intake packet → directly attacks the **10.85–30 min** ER handover delay (*PMC10692338*).
  * **Pilot Measurement Plan:** Track corridor Inter-Hospital Transfer rate (6-hr window), median Crash-to-Definitive-ER time, median ER Handover time (`t5`), and retrospective trauma-surgeon triage accuracy audit.
* **Screenshot to Place:** Screenshot of **ErDeskView** showing the Live Pre-Arrival ETA countdown, Incoming Patient Triage Card, checked-off Pre-Arrival Readiness Checklist, and the amber-badged **PM-RAHAT-Style Pre-Arrival Mock Packet**.

---

### Slide 8: Feasibility & Adoption — 90-Day Corridor Shadow Pilot
* **Exact Text:**
  * **Headline:** Low-Friction Adoption Starting With a Shadow-Mode Pilot
  * **Who Deploys:** State 108 EMS operator + District Health Authority + 10–15 corridor hospitals along NH-44/NH-48 (Bengaluru North/NW).
  * **Proposed Phased Rollout:**
    * **Days 1–30 (Shadow Mode):** Runs alongside existing 108 CAD without altering real ambulance routing; clinical board validates triage thresholds and calibrates ETDC weights on real outcomes.
    * **Days 31–90 (Live Advisory):** EMTs and dispatchers receive live recommendations; ER desks update 3 simple fields per shift (ER load band, ICU availability, CT/neuro status).
  * **Estimated 90-Day Pilot Budget (Rough Estimate):** ~₹3.5–₹6.0 lakh one-time setup/clinical validation + ~₹6k–₹10k/month cloud & SMS gateway (zero hardware BOM).
* **Screenshot to Place:** Screenshot of **DispatchView ER Load Sliders** showing a hospital dragged to `100%` load triggering live diversion to `Aster CMI Hospital` (with `ALL LOADS SIMULATED` badge visible).

---

### Slide 9: Scalability & Cost
* **Exact Text:**
  * **Headline:** Pure-Software Economics Built to Scale Beyond One Corridor
  * **Corridor-by-Corridor Onboarding:** Expanding to a new highway or district requires a verified hospital registry, validated route tables, updated role and corridor settings, and partner agreements.
  * **Low Marginal Cost:** Runs on serverless web infrastructure (Next.js/Vercel + Postgres/Supabase) and existing EMT Android phones via PWA, keeping per-district cloud + SMS operating costs low enough for state health budgets.
  * **Interoperability Path:** Open JSON handover schema designed to map cleanly onto authorized state 108 CAD, ABDM/HFR hospital registries, and MoRTH e-DAR APIs once government sandbox access is granted.
* **Screenshot to Place:** Side-by-side comparison visual: Left = `src/config/routing.ts` (configurable weights) & `supabase/seed.ts` (corridor registry); Right = map view showing multi-corridor coverage (`NH-44`, `NH-48`, `Yelahanka`, `Link Road`).

---

### Slide 10: Team & Next-Step Roadmap
* **Exact Text:**
  * **Headline:** Team & Path From PoC to Corridor Pilot
  * **Team:**
    * `TODO: Member 1 Name — Role & Key Skills`
    * `TODO: Member 2 Name — Role & Key Skills (if applicable)`
  * **Next 6-Month Roadmap:**
    1. **Month 1:** Verify rooftop GPS pins (`coord_verified: true`), replace simulated statuses with verified corridor hospital capability audit, and form clinical advisory review.
    2. **Months 2–3:** Execute 90-day shadow-mode pilot with 108 EMS & 10–15 Bengaluru North/NW hospitals; calibrate triage & ETDC weights on real data.
    3. **Months 4–6:** Apply for MoRTH e-DAR / NHA PM-RAHAT sandbox integration and build native Android SMS/offline bridge for 2G rural corridors.
  * **Support Needed:** Institutional introductions to state 108 EMS leadership, trauma-care clinicians for protocol validation, and government API sandbox access.
  * **Live Links:** Vercel Demo (`TODO`) | GitHub/Drive Repo (`TODO`) | 2-Min Demo Video (`TODO`)
* **Screenshot to Place:** Clean QR code pointing to the live deployed Vercel URL (no login required) alongside a crisp 3-phase timeline graphic.