# Idea Submission — GoldenHour OS
**Capability-Weighted Trauma Routing, Offline SMS Fallback, and Pre-Arrival Handover Coordination**

---

### 1. Theme
**Emergency Care After Crashes** (Theme 3)

---

### 2. Problem Definition
After a severe road crash in India, ambulances and bystanders routinely rush victims to the geographically closest hospital rather than the nearest *trauma-capable* hospital, triggering avoidable inter-hospital transfers that burn critical Golden Hour minutes. Once an ambulance does reach a hospital, blind verbal arrivals and manual cashless-eligibility intake add further handover delays before definitive surgical or critical care begins.

---

### 3. Road Users and Place
* **Who gets hurt:** Primarily two-wheeler riders, pedestrians, and highway vehicle occupants involved in moderate-to-high-energy collisions (in an Indian tertiary trauma referral study, **77%** of trauma admissions were road traffic accidents).
* **Where:** Peri-urban and rural highway corridors surrounding Indian cities—modeled in our working PoC on the **Bengaluru North/Northwest corridor** connecting Avalahalli, Yelahanka, NH-44 (Bellary Road / Airport Highway), and NH-48 (Tumakuru Road), plus adjacent low-signal state highway stretches (e.g., Doddaballapur Road).
* **When:** Both peak-hour urban arterial congestion (where travel and ER loads spike simultaneously) and off-peak high-speed highway stretches or rural dead zones where mobile broadband drops out.

---

### 4. Proposed Solution
**GoldenHour OS** is a pure-software, mobile-first web platform that links **EMT Triage**, **108 Dispatch**, and the **Receiving ER Desk** in real time:
1. **15-Second Deterministic Triage:** EMTs tap four objective indicators—Consciousness (`AVPU`), Bleeding severity, Airway status, and Crash Mechanism—to classify the casualty into `L1` (Major Trauma), `L2` (Moderate), or `L3` (Stabilization) using transparent rule-based logic with zero LLM hallucination risk.
2. **Capability-Weighted Routing (ETDC):** Instead of routing by shortest road distance, the engine ranks hospitals by **Effective Time to Definitive Care (ETDC)**—combining precomputed corridor travel times (with an automatic Haversine + circuity + traffic-multiplier fallback outside mapped zones), ER congestion, trauma capability match, ICU availability, and a sub-minute PM-RAHAT cashless tie-breaker.
3. **Offline & 2G Resilience:** As a Progressive Web App (PWA), triage works offline, stores cases in an idempotent local sync queue, and outputs a compact (`<=160`-character) GSM-7 SMS fallback string that encodes GPS, triage level, flags, and recommended hospital for 2G dead zones.
4. **Pre-Arrival Handover & PM-RAHAT-Style Mock Packet:** The moment dispatch confirms a hospital, Supabase Realtime pushes an incoming patient alert, live ETA countdown, interactive ER readiness checklist, and a structured **PM-RAHAT-style mock packet** (crash GPS, timestamp, triage summary) to the receiving ER screen.

---

### 5. Novelty
Most post-crash apps stop at an SOS panic button or a "nearest hospital on Google Maps" lookup—both of which worsen secondary transfers when a severe trauma patient is taken to an under-equipped local clinic. GoldenHour OS introduces four practical differentiators in a single lightweight stack:
* **Definitive-Care Routing vs. Nearest-Distance Routing:** Explicitly penalizes capability mismatches for `L1/L2` injuries while keeping `L3` minor falls at local clinics to avoid clogging tertiary trauma bays.
* **Hallucination-Free Clinical Determinism:** Uses auditable, unit-tested triage rules (`19/19` tests passing) rather than black-box AI predictions for life-critical severity classification.
* **Zero-Dependency Rural Resilience:** Operates without paid routing APIs or fragile public OSRM servers (precomputed corridor lookup + local Haversine fallback) and degrades cleanly to an idempotent offline queue plus a decodable single-SMS payload.
* **PM-RAHAT-Aligned Pre-Arrival Intake:** Structures pre-arrival handover around India's 2026 **PM-RAHAT** cashless trauma workflow (demonstrated as a clearly labeled **PM-RAHAT-style mock packet** ready for future authorized e-DAR/NHA integration).

---

### 6. Road Safety Impact
* **Target Outcome:** Reduce time to definitive trauma care and lower preventable post-crash mortality and disability by eliminating wrong-hospital first stops and preparing the receiving ER before the ambulance arrives.
* **How We Measure It (Pilot KPIs):**
  1. **Inter-Hospital Transfer (IHT) Rate:** Percentage of `L1/L2` crash victims transferred to a second hospital within 6 hours of initial arrival (target: measurable reduction vs. corridor historical baseline).
  2. **Time to Definitive Care (Crash-to-First-Capable-ER):** Median minutes from dispatch alert to arrival at a trauma-matched hospital.
  3. **ER Handover Delay (`t5`):** Median minutes from ambulance bay arrival to clinical handover completion and intake registration (comparing pre-alerted cases vs. unannounced arrivals).
  4. **Over-Triage / Under-Triage Audit Rate:** Retrospective trauma-surgeon audit of deterministic triage level against actual hospital disposition (`L1/L2/L3`).

---

### 7. Evidence
GoldenHour OS targets documented bottlenecks in Indian post-crash emergency care:
* **High Secondary-Transfer Burden:** A tertiary Indian trauma center study (*Prehospital care and interfacility transfer of trauma patients*, PMC, March 2024; `https://pmc.ncbi.nlm.nih.gov/articles/PMC11006027/`) found that **83%** of trauma patients were referred from other health centers (**77%** were road traffic accidents), with a median injury-to-hospital reporting time of **250 minutes** (median transport time **90 minutes**).
* **Long Transport and ER Handover Delays:** A district-level study of Maharashtra's 108 EMS (*Examining district-level disparity and determinants of timeliness of emergency care*, PMC, December 2023; `https://pmc.ncbi.nlm.nih.gov/articles/PMC10692338/`) recorded an average scene-to-hospital travel time (`t4`) of **39.41 minutes** (reaching **77 minutes** in Raigad) and an average ER handover time (`t5`) of **10.85 minutes** (reaching **26–30 minutes** in Raigad).
* **National Policy Alignment (PM-RAHAT):** On **13 February 2026**, MoRTH launched the **PM-RAHAT** scheme nationwide under Section 162 of the Motor Vehicles Act, 1988, providing up to **₹1.5 lakh** in cashless treatment per road accident victim for up to **7 days** on any road category; **22,481 victims** benefitted across 34 States/UTs as of 31 July 2026, with life-threatening stabilization covered up to **48 hours** or police rejection on e-DAR (PIB MoRTH, Aug 12, 2026; `https://www.pib.gov.in/PressReleasePage.aspx?PRID=2298285&reg=48&lang=2`). An NMC/MoHFW circular (Nov 16, 2026; `https://nmc.org.in/whats-new/download/1886`) formally distinguishes **PM-RAHAT Designated** and **PM-RAHAT Lite** (stabilization + referral) hospital tiers—underscoring the need for capability-aware routing.
* **Prototype Simulation Verification:** In our 6-scenario Bengaluru corridor simulation (using explicitly **SIMULATED** hospital statuses and assumed penalty weights), capability match improved from **3/6** (nearest distance) to **6/6** (recommended), avoiding **3/6** simulated secondary transfers with a mean simulated ETDC reduction of **19.45 minutes** (`7.75 min` at `-50%` weights; `31.38 min` at `+50%` weights; 5/6 decisions stable across ±50% weight variation).

---

### 8. Feasibility
* **Who Deploys It:** State 108 EMS operators (e.g., Karnataka Health Department / 108 Arogya Kavacha operator) in partnership with a district health authority and 10–15 empanelled corridor hospitals, beginning with a 90-day **shadow-mode pilot** along the Avalahalli / Yelahanka / NH-44 / NH-48 stretch before any live dispatch cutover.
* **Why Adoption Is Realistic:** Zero custom vehicle hardware, zero app-store friction (browser PWA runs on any existing Android smartphone used by EMTs or ER desks), and minimal hospital effort (a 30-second ER load/ICU update per shift or when capacity changes).
* **Rough Pilot Cost (Engineering Estimate — Not a Vendor Quote):**
  * Cloud hosting & Realtime DB (Vercel Pro + Supabase Pro): **~₹4,000–₹6,000 / month**
  * SMS fallback gateway (DLT-registered transactional SMS): **~₹2,000–₹4,000 / month**
  * 90-day single-corridor shadow pilot (clinical weight calibration, 12-hospital onboarding, EMT training, security/privacy audit): **~₹3.5–₹6.0 lakh one-time** (software-only; zero hardware BOM).