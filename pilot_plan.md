# GoldenHour OS — 90-Day Corridor Pilot Deployment Plan

> **Scope Note:** GoldenHour OS is currently a working software Proof of Concept using **SIMULATED** hospital statuses and a **PM-RAHAT-style mock packet**. No live patient routing should occur until clinical validation, hospital capability verification, and institutional authorization are completed under Phase 0 below.

---

## 1. Who Deploys & Governance Roles

| Stakeholder | Concrete Role in Pilot |
| :--- | :--- |
| **State 108 EMS Operator** (e.g., Karnataka 108 / Arogya Kavacha operator) | Sponsors EMT and dispatcher participation; provides anonymized dispatch timestamps for shadow-mode comparison. |
| **District Health Office (Bengaluru Urban / Rural)** | Audits and certifies actual hospital trauma capabilities (`L1/L2/L3`, CT, neurosurgery, blood bank, 24×7 OT) and verifies official PM-RAHAT Designated/Lite status, replacing all `SIMULATED` PoC flags. |
| **10–15 Corridor Hospitals** (Avalahalli / Yelahanka / NH-44 / NH-48) | Designate one ER nursing/desk lead per shift to maintain live ER capacity bands and acknowledge incoming pre-arrival alerts. |
| **Clinical Advisory Panel** (2–3 Emergency Medicine / Trauma Surgeons) | Reviews deterministic triage rules (`AVPU`, bleeding, airway, mechanism) and calibrates ETDC congestion/capability weights before any live advisory routing. |
| **Technical Team (GoldenHour OS)** | Maintains cloud deployment, RBAC authentication, audit logging, SMS gateway integration, and weekly KPI reports. |

---

## 2. Pilot Scope & Phased Rollout (90 Days)

* **Geographic Corridor:** ~35 km Bengaluru North/Northwest highway triangle covering Avalahalli, Yelahanka, NH-44 (Hebbal–Devanahalli), and NH-48 (Yeshwanthpur–Chikkabanavara / SH-9 rural edge).
* **Phase 0 — Verification & Shadow Mode (Days 1–30):**
  * Verify exact ambulance-bay GPS pins (`coord_verified: true`) and actual capabilities for all participating hospitals.
  * Replace the demo 1-click role switcher with role-based authentication (RBAC) for EMTs, 108 Dispatchers, and Hospital ER Desks.
  * Run in **shadow mode**: EMTs/dispatchers log cases in parallel without changing real routing decisions. Compare GoldenHour OS recommendations against actual hospital outcomes and secondary transfers; adjust weights with the Clinical Advisory Panel.
* **Phase 1 — Live Advisory & Pre-Arrival Handover (Days 31–90):**
  * 108 Dispatch sees live ETDC recommendations as decision support (human dispatcher always retains final override authority).
  * Receiving ERs receive live ETA countdowns, triage cards, readiness checklists, and structured pre-arrival packets (kept explicitly labeled as pre-arrival intake packets until authorized e-DAR/NHA integration is granted).
* **Exit Criteria for District Expansion:** Clinician-audited triage concordance meets panel threshold, hospital ER status update compliance stays high across shifts, and corridor metrics demonstrate measurable reduction in avoidable inter-hospital transfers and ER handover times (`t5`).

---

## Success metrics

Set thresholds with partners before reviewing the shadow-mode results. Record one de-identified row per eligible incident and link 108 dispatch events to the first hospital and any transfer. Report the denominator, missing timestamps, and the number of cases without an eligible recommendation.

| Metric | Shadow-mode measurement | Target |
| --- | --- | --- |
| Secondary-transfer rate | Share of eligible L1/L2 crash patients transferred to a second hospital within six hours of first arrival. Use linked receiving-facility and transfer logs. Compare cases where the shadow recommendation agrees with actual routing against cases where it differs, with severity and corridor segment reported. | target: TBD with clinical partners |
| Time to definitive care | Median elapsed minutes from the first logged dispatch alert to arrival at the first facility later confirmed by the clinical review to have been equipped for the case. Use actual arrival timestamps. Report simulated travel and score estimates separately. | target: TBD with clinical partners |
| ER handover delay | Median elapsed minutes from ambulance bay arrival to documented receipt of clinical handover by ER staff. Use paired timestamps from dispatch and the receiving ER. | target: TBD with clinical partners |
| Dispatcher recommendation acceptance | Share of reviewed shadow recommendations that the dispatcher records as “would accept.” Capture reasons for a different choice and count cases with no usable recommendation separately. Dispatchers record this assessment after the actual destination has been logged. | target: TBD with clinical partners |

Shadow mode measures existing outcomes and recommendations under observation. A later authorized pilot would be required to estimate the effect of using GoldenHour OS on transfers or time to care.

---

## 3. Rough Pilot Cost Estimate (Engineering Budget — Not a Vendor Quote)

Because GoldenHour OS is **100% software-only** (PWA on existing EMT Android phones and ER desktop browsers), there is **zero hardware BOM**.

| Cost Category | Rough Estimate (INR) | Basis / Assumption |
| :--- | :--- | :--- |
| **Cloud Hosting & Managed Postgres/Realtime** (3 months) | ₹12,000 – ₹18,000 | Standard production serverless hosting (Vercel Pro + Supabase Pro tier equivalents). |
| **Transactional SMS Gateway & DLT Setup** (3 months) | ₹8,000 – ₹15,000 | TRAI DLT entity/template registration + fallback SMS gateway for rural dead-zone testing. |
| **Hospital Verification & On-Site Onboarding** | ₹1,00,000 – ₹1,75,000 | Field verification of 12–15 hospitals, shift-lead training sessions, printed ER desk SOP cards. |
| **Clinical Calibration & Security Audit** | ₹1,50,000 – ₹2,50,000 | Clinical protocol review honoraria + web security / RBAC / penetration check before live advisory. |
| **Engineering Maintenance & Pilot Evaluation** | ₹1,00,000 – ₹1,50,000 | Monitoring, bug fixes, shadow-mode data analysis, and final pilot evaluation report. |
| **Estimated 90-Day Single-Corridor Pilot Total** | **₹3.7 – ₹6.1 lakh** | Software-only estimate; excludes existing government 108 salaries and ambulances. |

---

## 4. Data Hospitals Must Update (Minimal Burden Protocol)

To avoid stale-data failures without overburdening ER staff, participating hospitals update only **four status groups** in the mobile or desktop panel. Partners will agree a confirmation cadence during shadow mode, and staff should record material capacity changes:

1. **ER Load Band:** `Normal (<60%)`, `Busy (60–79%)`, `Crowded (80–94%)`, or `Divert / Full (95–100%)`.
2. **Available Trauma ICU / Ventilator Beds:** Integer count (`0`, `1`, `2+`).
3. **Critical Asset Status:** CT, neurosurgery, blood bank and operating theatre availability.
4. **Status age:** The prototype marks status stale after 120 minutes and unverified after 240 minutes. Dispatch sees the age and a phone-confirmation advisory. The [freshness rules](docs/data-freshness.md) need field validation.

*(Static fields—hospital coordinates, verified trauma tier, and official PM-RAHAT Designated/Lite status—are updated only by the District Health Office, not individual shift staff.)*

---

## 5. Privacy, Consent, and Data Security

* **Strict Data Minimization (No PII Required for Routing):** Triage and routing require **zero personal identifiers**—no victim name, Aadhaar number, phone number, or facial photo is collected at the crash scene. Only an anonymized incident code (`GH-YYYY-XXXX`), crash GPS, timestamp, and 4 physiological triage indicators (`AVPU`, bleeding, airway, mechanism) are transmitted.
* **Emergency Consent Framework:** Under Indian health-data privacy norms (including the Digital Personal Data Protection Act, 2023 emergency medical-care provisions), life-saving emergency response is processed strictly for immediate medical care, with retrospective notice/patient-rights handling managed by the receiving hospital once stabilized.
* **Access Control & Transport Security:**
  * Replace the PoC's open demo switcher with authenticated, least-privilege **RBAC** (`EMT`, `108_DISPATCH`, `ER_DESK`, `DISTRICT_ADMIN`).
  * Hospital ER desks can view **only** handovers explicitly dispatched to their own `hospital_id` (enforced via PostgreSQL Row-Level Security).
  * Enforce HTTPS/TLS 1.3 in transit, encryption at rest, immutable audit logs of every dispatch override and status change, and **data residency in India** (Mumbai cloud region for database and serverless runtime).
* **SMS Fallback Privacy:** Because standard GSM SMS is unencrypted, the fallback payload (`GH1|<incidentCode>|<lat>,<lng>|<level>|<4-char-flags>|<hospitalCode>`) intentionally contains **zero PII**, transmitting only operational coordinates and coded severity flags.
* **Retention & e-DAR Boundary:** Operational telemetry is purged or anonymized after the 90-day pilot audit window. No data is pushed to external MoRTH e-DAR or NHA PM-RAHAT endpoints until formal institutional API credentials, data-sharing MoUs, and compliance sign-offs are in place.