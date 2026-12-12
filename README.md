# GoldenHour OS

> **Working Software Proof of Concept (Theme 3: Emergency Care After Crashes)**  
> Capability-weighted trauma routing, deterministic pre-hospital triage, offline SMS fallback, and PM-RAHAT-style mock pre-arrival handover built for the Bengaluru North/Northwest highway corridor (Avalahalli / Yelahanka / NH-44 / NH-48).

> **Mandatory Simulation & Prototype Disclosure:** All hospital trauma levels, PM-RAHAT designation statuses, ER load percentages, ICU bed counts, and routing penalty weights in this repository are **SIMULATED engineering assumptions** for prototype demonstration. They do **not** represent any named hospital's real accreditation, clinical capability, live occupancy, or official PM-RAHAT empanelment. The ER handover is a **PM-RAHAT-style mock packet** and is **not** integrated with official MoRTH e-DAR, NHA, or 108 EMS systems.

---

## 1. Theme and Problem

* **Selected Theme:** Emergency Care After Crashes
* **Problem Definition:** After a serious road crash in India, ambulances and bystanders routinely transport victims to the geographically closest clinic rather than the nearest *definitive-care* hospital equipped for their injury severity, triggering avoidable inter-hospital transfers that consume the Golden Hour. Once an ambulance does reach a receiving hospital, unstructured verbal handovers and manual cashless-eligibility intake add further delay before emergency treatment begins.

---

## 2. Solution Overview

**GoldenHour OS** is a mobile-first, three-role web application that coordinates post-crash care across a highway corridor in real time:

1. **EMT Triage (`1. EMT Triage`):** A 15-second, 1-tap deterministic triage form (AVPU consciousness, bleeding, airway, crash mechanism) that classifies injuries into `L1` (Major Trauma), `L2` (Moderate), or `L3` (Stabilization) without relying on an LLM for medical decisions. Includes offline local queuing and a single-segment (<160-character) GSM-7 SMS fallback encoder/decoder for low-signal highway stretches.
2. **108 Dispatch Console (`2. 108 Dispatch`):** Compares the geographically nearest hospital against the lowest **Effective Time to Definitive Care (ETDC)** hospital on an OpenStreetMap corridor map, incorporating simulated trauma tier, simulated ER congestion, simulated ICU availability, and simulated PM-RAHAT status. Includes live ER load sliders to demonstrate real-time ambulance diversion.
3. **Receiving ER Desk (`3. ER Desk`):** Receives instant Supabase Realtime pre-arrival notifications with a live ETA countdown, structured triage card, interactive pre-arrival readiness checklist, and a **PM-RAHAT-style mock packet** pre-populated with crash GPS, timestamp, and triage summary.

**Intended Users (Pilot Target):** 108 ambulance EMTs, district 108 dispatch operators, and receiving Emergency Room intake desks along Indian national and state highway corridors.

---

## 3. How It Works

### System Architecture

```mermaid
flowchart LR
    subgraph Clients["Three-Role Web UI (Next.js App Router + PWA on Vercel)"]
        EMT["1. EMT Triage\n(1-Tap Rules + Offline Queue\n+ GSM-7 SMS Fallback)"]
        DISP["2. 108 Dispatch Console\n(Leaflet/OSM Map + ETDC Rank\n+ Simulated ER Load Sliders)"]
        ER["3. Receiving ER Desk\n(Live ETA Countdown + Checklist\n+ PM-RAHAT-Style Mock Packet)"]
    end

    subgraph Server["Serverless API Routes (Service-Role Key Server-Side Only)"]
        API_INC["POST /api/incidents\n(Idempotent via client_offline_id)"]
        API_DSP["POST /api/dispatch\n(Confirm Route + Create Mock Packet)"]
        API_HND["PATCH /api/handovers/:id\n(ER Ack + Checklist State)"]
        API_LOD["PATCH /api/hospitals/:id/load\n(Simulated ER Load & ICU Controls)"]
    end

    subgraph Engine["Deterministic Core Engine (src/lib/)"]
        TRIAGE["triageEngine.ts\n(AVPU + Bleeding + Airway + Mechanism)"]
        ROUTE["routingEngine.ts\n(Precomputed Corridor + Haversine Fallback)"]
        SMS["smsPayload.ts\n(<=160-char Encode / Decode)"]
        QUEUE["offlineQueue.ts\n(Idempotent localStorage Queue)"]
    end

    subgraph DB["Supabase (PostgreSQL + RLS + Realtime)"]
        T_HOSP[("hospitals\n(12 Real Locations,\nSIMULATED Statuses)")]
        T_INC[("incidents\n(Triage + Routing Snapshot)")]
        T_HND[("handovers\n(PM-RAHAT-Style Mock Packet)")]
    end

    EMT -->|"Online POST"| API_INC
    EMT -.->|"Offline Dead Zone"| QUEUE
    QUEUE -.->|"Reconnect Auto-Flush"| API_INC
    EMT -.->|"No Data 2G Fallback"| SMS

    DISP --> API_DSP
    DISP --> API_LOD
    ER --> API_HND

    API_INC --> TRIAGE
    API_INC --> ROUTE
    API_INC --> SMS
    API_DSP --> ROUTE

    API_INC --> T_INC
    API_DSP --> T_INC
    API_DSP --> T_HND
    API_HND --> T_HND
    API_LOD --> T_HOSP

    T_HOSP -.->|"RLS Read-Only + Realtime"| Clients
    T_INC -.->|"RLS Read-Only + Realtime"| Clients
    T_HND -.->|"RLS Read-Only + Realtime"| Clients
```

### Core Algorithmic Logic

* **Deterministic Triage (`src/config/triage.ts`, `src/lib/triageEngine.ts`):** Immediate `L1` red-flag overrides trigger for `AVPU = P/U`, `SEVERE_UNCONTROLLED` bleeding, or `COMPROMISED/OBSTRUCTED` airway. Otherwise, additive points classify `>= 6` as `L1`, `3–5` as `L2`, and `0–2` as `L3`.
* **Effective Time to Definitive Care (`src/config/routing.ts`, `src/lib/routingEngine.ts`):**
  $$\text{ETDC}(h, t) = \text{ETA}_{\text{travel}}(h) + P_{\text{congestion}}(h) + P_{\text{capability}}(h, t) + P_{\text{zero-ICU}}(h, t) + P_{\text{PM-RAHAT}}(h)$$
  * Uses precomputed road distances/base times across 5 Bengaluru corridor zones (`src/data/corridorRoutes.ts`) and automatically falls back to Haversine distance × `1.32` circuity factor at `42 km/h` (scaled by `FREE_FLOW` 1.0×, `MODERATE` 1.25×, or `PEAK_CONGESTION` 1.55×) when a crash occurs outside precomputed anchors—zero dependency on public OSRM servers.
  * All penalty weights are explicit, transparent engineering assumptions stored in `src/config/routing.ts` (see `evaluation.md` for ±50% sensitivity testing).
* **Security & Sync:** Row-Level Security (`supabase/migrations/001_init.sql`) restricts browser `anon` keys to `SELECT` only (enabling Supabase Realtime across all three views). All mutations run inside Next.js server routes using `SUPABASE_SERVICE_ROLE_KEY`.

---

## 4. Setup and Run

### Prerequisites
* Node.js 20+ and npm
* A free [Supabase](https://supabase.com) project (for live database + Realtime)

### Local Setup
```bash
# 1. Install dependencies
npm install

# 2. Create environment file
cp .env.example .env.local
```

Populate `.env.local`:
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
```

```bash
# 3. Initialize database schema, RLS policies, and Realtime publication
# Copy and run supabase/migrations/001_init.sql in the Supabase SQL Editor.

# 4. Seed the 12 Bengaluru corridor hospitals (with SIMULATED operational fields)
npm run seed

# 5. Run all 19 unit tests and the 6-preset simulation evaluation
npm test
npm run evaluate

# 6. Start the development server
npm run dev
```

Open `http://localhost:3000`. Use the top-bar **Role Switcher** (`1. EMT Triage` / `2. 108 Dispatch` / `3. ER Desk`) and the **Simulate Highway Crash** dropdown (6 presets) to test the full workflow without signing in.

---

## 5. Data, Components, Sources, and Credits

### Corridor Dataset (`supabase/seed.ts`)
* **12 real hospital names and street addresses** spanning Avalahalli, Yelahanka, NH-44 (Bellary Road / Hebbal / Devanahalli), Mathikere Link Road, and NH-48 (Chikkabanavara / Yeshwanthpur).
* **Coordinate Flag:** Rows are marked `coord_verified: false` to transparently flag approximate corridor coordinates prior to field rooftop pin verification.
* **Simulated Status Flag:** `is_simulated_status: true` is enforced across the database and rendered with a `SIMULATED` badge on every trauma level, PM-RAHAT status, ER load %, and ICU bed value in the UI.

### Verified Evidence Sources Table

| Claim | Verified Value | Named Source | URL |
| :--- | :--- | :--- | :--- |
| **PM-RAHAT scheme launch, cashless cap & uptake** | Launched nationwide **13 Feb 2026** under Sec. 162, Motor Vehicles Act 1988; up to **₹1.5 lakh** per victim for max **7 days** on any road category; **22,481 victims** benefitted across 34 States/UTs as of 31 July 2026; life-threatening stabilization covered up to **48 hours** or police rejection on e-DAR (whichever is earlier). | Press Information Bureau (MoRTH, Aug 12, 2026) | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2298285&reg=48&lang=2 |
| **PM-RAHAT hospital categories** | Defines **PM-RAHAT Designated** (AB PM-JAY empanelled + PM-RAHAT Only) and **PM-RAHAT Lite** (stabilization + referral) hospital tiers. | National Medical Commission / MoHFW Circular (Nov 16, 2026) | https://nmc.org.in/whats-new/download/1886 |
| **Indian 108 EMS travel & ER handover delays** | Maharashtra MEMS 108 study reported mean scene-to-hospital travel time (`t4`) of **39.41 min** (up to **77 min** in Raigad) and mean ER handover time (`t5`) of **10.85 min** (up to **26–30 min** in Raigad). | *Examining district-level disparity and determinants of timeliness of emergency care* (PMC, Dec 2023) | https://pmc.ncbi.nlm.nih.gov/articles/PMC10692338/ |
| **Indian inter-hospital trauma referrals** | Tertiary Indian trauma study found **83%** of trauma patients were referred from other health centers (**77%** RTAs); median injury-to-hospital reporting time was **250 min** (median transport **90 min**). | *Prehospital care and interfacility transfer of trauma patients* (PMC, Mar 2024) | https://pmc.ncbi.nlm.nih.gov/articles/PMC11006027/ |
| **Avalahalli corridor anchor coordinates** | Avalahalli, Bengaluru reference point at **13.1365° N, 77.5646° E**. | Housing.com (Avalahalli Pin Code 560049) | https://housing.com/pin-code/avalahalli-bangalore-pin-code-560049 |

### Credits (Libraries, Datasets, and AI Tools)
* **Web Framework & Language:** Next.js (`15.x`), React (`19`), TypeScript (`5.7`), Tailwind CSS (`3.4`), PostCSS, Autoprefixer, Lucide React (`lucide-react`).
* **Database, Realtime & Hosting:** Supabase (`@supabase/supabase-js`, PostgreSQL, Row-Level Security, Realtime), Vercel.
* **Mapping & Geodata:** Leaflet (`1.9.4`), OpenStreetMap tile contributors (`© OpenStreetMap contributors`, ODbL).
* **Testing & Tooling:** Vitest (`2.1`), `tsx`, `dotenv`.
* **Evidence & Reference Datasets:** Public peer-reviewed EMS studies hosted on PubMed Central (`PMC10692338`, `PMC11006027`), official MoRTH/PIB and NMC/MoHFW circulars, Housing.com Avalahalli reference coordinates, and publicly listed Bengaluru hospital names/addresses (paired strictly with simulated operational attributes).
* **AI Tool Attribution:** Google Gemini was used as an engineering collaborator for architecture planning, code generation, unit test scaffolding, and documentation drafting. All code, tests, routing weights, and source verifications were executed, audited, and validated by the team.

---

## 6. Results and Where It Fails

### Automated Tests & Simulation Summary
* **Unit Tests (`npm test`):** **19 / 19 passed** (`1.08s`, `tests/coreEngine.test.ts`), covering all 11 deterministic triage rules (L1 red flags, additive L1 escalation, L2, L3), L1 transfer avoidance, L3 local stabilization without unnecessary bypass, deterministic ETDC tie-breaking, all-hospitals-full overload handling, missing-L1 graceful degradation, Haversine fallback outside corridor zones, GSM-7 SMS encode/decode round-trip, and offline queue idempotency.
* **Scenario Evaluation (`npm run evaluate`, see `evaluation.md` for full output):**
  * Across 6 simulated Bengaluru corridor presets (baseline assumed penalty weights): **Mean simulated ETDC improvement = 19.45 min**, **Median = 17.95 min**, **Capability Match Rate = 3/6 (Nearest) → 6/6 (Recommended)**, **Simulated Secondary Transfers Avoided = 3/6**.
  * Sensitivity test varying all penalty weights by **±50%**: Mean simulated ETDC saved ranges from **7.75 min (-50%)** to **19.45 min (baseline)** to **31.38 min (+50%)**, with **5/6** hospital recommendations remaining identical across the entire range.

### Where It Fails (Honest Limitations & Failure Modes)
1. **Stale hospital data:** Real-time ER occupancy and ICU bed counts decay quickly during mass-casualty events or shift changes. If an ER desk stops updating its status, the routing engine can route ambulances toward a newly saturated hospital.
2. **GPS drift and urban canyons:** Browser geolocation under flyovers, dense foliage, or poor rural GNSS locks can drift by tens to hundreds of meters, shifting zone matching or misplacing a highway crash on the wrong side of a divided carriageway.
3. **Untrained bystander triage:** While the 1-tap AVPU/bleeding/airway UI is built for speed, panicked or untrained bystanders may misclassify internal bleeding or compromised airways, causing under-triage (`L1` logged as `L3`) or over-triage.
4. **Static traffic estimates:** The prototype uses precomputed base times and three manual traffic multipliers (`1.0x`, `1.25x`, `1.55x`) plus a straight-line Haversine circuity fallback (`1.32×`, `42 km/h`). It does not account for live road closures, railway crossings, waterlogging, or sudden accident-induced gridlock.
5. **No real e-DAR or 108 integration:** The ER handover is a **PM-RAHAT-style mock packet**; it does not authenticate with MoRTH's e-DAR police verification portal, NHA cashless claim APIs, or state 108 CAD dispatch servers. Similarly, the SMS fallback string must be manually copied and sent over native SMS in this web PoC.
6. **Not clinically validated:** The triage score thresholds (`L1 >= 6`, `L2 = 3–5`) and ETDC penalty weights (`+24/+45 min` capability mismatch, `+6/+16/+35 min` congestion) are prototype engineering assumptions—not peer-reviewed or regulator-approved clinical protocols.
7. **Simulated hospital statuses (not real accreditation):** Every hospital's trauma level (`L1/L2/L3`), PM-RAHAT status (`DESIGNATED/LITE/NON_DESIGNATED`), ER load, ICU count, and surgical/CT capability flags in `supabase/seed.ts` are **SIMULATED** for testing and do not reflect the actual NABH/trauma accreditation or live capabilities of those Bengaluru hospitals.

---

## 7. Demo and Pitch Links

* **Live Web App (Vercel):** `TODO: Paste deployed Vercel URL`
* **2-Minute Demo Video (Google Drive, view access enabled):** `TODO: Paste Google Drive demo video link`
* **Pitch Deck (<=10 slides PDF/PPT, Google Drive):** `TODO: Paste Google Drive pitch deck link`
* **Idea Submission Document:** `idea_document.md`
* **Full Simulation Evaluation Report:** `evaluation.md`
* **Pilot Deployment Plan:** `pilot_plan.md`

---

## 8. Team

* `TODO: Member 1 Name — Role & Exact Contributions (e.g., Core Triage/Routing Engine, Supabase Schema, Testing)`
* `TODO: Member 2 Name — Role & Exact Contributions (if applicable)`