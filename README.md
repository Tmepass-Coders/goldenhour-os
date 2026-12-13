# GoldenHour OS

> **Working Software Proof of Concept (Theme 3: Emergency Care That Saves Crash Victims)**  
> *Route road crash victims to the nearest hospital that can actually treat them — even with no network.*  
> Capability-weighted trauma routing, multilingual bystander reporting (`English` · `ಕನ್ನಡ` · `हिन्दी`), real role-based official workspaces (`108 Dispatch`, `ER Desk`, `Hospital Admin`), offline GSM-7 2G SMS fallback, Two-Stage Stabilize-First advisories, and PM-RAHAT-style mock pre-arrival handovers built for the **Bengaluru North/Northwest highway corridor** (Avalahalli / Yelahanka / NH-44 / NH-48 / Hebbal / Yeshwanthpur).

> **Mandatory Simulation & Prototype Disclosure:** All hospital trauma levels, PM-RAHAT designation statuses, ER load percentages, ICU bed counts, critical asset toggles, and routing penalty weights in this repository are **SIMULATED engineering assumptions** for prototype demonstration. They do **not** represent any named hospital's real accreditation, clinical capability, live occupancy, or official PM-RAHAT empanelment. The ER handover is a **PM-RAHAT-style mock packet** and is **not** connected to official MoRTH e-DAR, NHA, or 108 EMS systems. Role-based access is implemented for this prototype only, not an official government deployment.

---

## 1. Theme and Problem

* **Selected Theme:** Emergency Care That Saves Crash Victims (Theme 3 — software only, no hardware)
* **Problem Definition:** After a serious road crash in India, bystanders and ambulances routinely rush victims to the geographically closest clinic rather than the nearest *definitive-care* hospital equipped for their injury severity, triggering avoidable inter-hospital transfers that consume the Golden Hour. Once an ambulance reaches a hospital, unstructured verbal arrivals, uncoordinated multi-caller crash reports, stale hospital capacity information, and manual cashless-intake steps add further delay before emergency care begins.

---

## 2. Solution Overview & Novelty

Rather than generic nearest-hospital mapping, **GoldenHour OS** integrates a **failure-tolerant 5-part operational stack** engineered for Indian highway conditions:

1. **Zero-PII Multilingual Public Reporter (`/report`, No Login, PWA, Night/Low-Glare Mode):** Plain-language 5-tap emergency reporting in **English**, **Kannada (`ಕನ್ನಡ`)**, and **Hindi (`हिन्दी`)** mapped directly to our deterministic triage engine (`AVPU`, bleeding, airway, crash mechanism). Collects **zero PII** (no name, phone number, Aadhaar, or photo), includes a 1-tap **Night / Low-Glare Mode** for unlit highways, queues reports offline with a copyable `<=160`-character GSM-7 2G SMS backup string, and returns an auto-polling **token-scoped private receipt**.
2. **Spatiotemporal Duplicate-Report Merging & Worst-Case Escalation:** Reports arriving within `<=300 m` and `<=10 min` of an open incident automatically merge into the parent incident using worst-case severity across every triage axis (never downgrading) and re-rank hospitals live.
3. **Asset-Downgrade & Data-Freshness-Aware ETDC Routing (`/ops/dispatch`):** Computes Effective Time to Definitive Care across 12 Bengaluru corridor hospitals, dynamically downgrading a hospital's effective trauma tier when `CT Scan`, `Neurosurgery`, `Blood Bank`, or `24x7 OT` is toggled `DOWN`, penalizing stale telemetry (`>2h: +6m`, `>4h: +15m + Call ER`), and surfacing an **Inbound 2G SMS Decoder**, a **"Why This Hospital?"** ETDC breakdown bar, and a mandatory **Dispatcher Override Audit Log**.
4. **Two-Stage "Stabilize-First" Clinical Advisory:** When an immediately life-threatening airway obstruction (`OBSTRUCTED`) or severe uncontrolled hemorrhage (`SEVERE_UNCONTROLLED`) occurs far (`>20 min`) from definitive L1 care and a non-overloaded stabilization hospital is reachable within `<=8 min`, Dispatch displays an amber Two-Stage Advisory operationalizing **PM-RAHAT Lite** rapid stabilization followed by pre-alerted transfer to the L1 center.
5. **Hospital-Scoped ER Desk (`/ops/er`) & Admin Self-Updates (`/ops/hospital`) with Tightened RLS:** PostgreSQL Row-Level Security guarantees zero direct `anon` table access and strictly isolates ER Desk and Hospital Admin sessions to their own `hospital_id`. ER Desk receives a non-resetting live Pre-Arrival ETA countdown, readiness checklist, and **PM-RAHAT-style mock packet**. One-click **Judge Demo Access** signs into 3 real pre-seeded Supabase Auth accounts via a server-only route (`/api/auth/demo-login`) with credentials strictly in server-side env vars.

---

## 3. How It Works

### System Architecture

```mermaid
flowchart LR
    subgraph Public["Public Portal (No Login, Zero PII, PWA + Night Mode)"]
        REP["/report (EN · ಕನ್ನಡ · हिन्दी)\nPlain-Language Triage +\nOffline Queue + 2G SMS Code"]
    end

    subgraph Officials["Officials Portal (Supabase Auth + Middleware + Judge Demo Access)"]
        LOGIN["/ops/login\nEmail/Password + 1-Click Judge Demo"]
        DISP["/ops/dispatch (role: dispatch)\nMap + ETDC Explainability + Stabilize-First +\n2G SMS Decoder + Override Audit"]
        ER["/ops/er (role: er_desk)\nHospital-Scoped Live ETA +\nPM-RAHAT-Style Mock Packet"]
        HADM["/ops/hospital (role: hospital_admin)\nSelf-Update SIMULATED Load,\nICU, Assets & Freshness Heartbeat"]
    end

    subgraph API["Next.js App Router APIs (Server-Side JWT + Service-Role Writes)"]
        PUB_API["POST /api/public/reports\n(Rate-Limited 10/min + Dup Merge + Escalation)\nGET /api/public/reports/:code?token=..."]
        AUTH_API["POST /api/auth/login | demo-login | logout\nGET /api/auth/me (Silent Refresh)"]
        OPS_API["POST /api/incidents | /api/dispatch | /api/dispatch/sms-ingest\nPOST /api/hospitals/reset-demo\nPATCH /api/handovers/:id | /api/hospitals/:id/load"]
    end

    subgraph Engine["Deterministic Core Engine (src/lib/)"]
        TRI["triageEngine.ts\n(AVPU + Bleeding + Airway + Mechanism)"]
        RTE["routingEngine.ts\n(ETDC + Asset Downgrade + Staleness + Stabilize-First)"]
        MRG["duplicateMerge.ts\n(<=300m, <=10m + Worst-Case Escalation)"]
        SMS["smsPayload.ts\n(<=160-char GSM-7 Encode/Decode)"]
    end

    subgraph DB["Supabase (PostgreSQL + Tightened RLS + Realtime)"]
        T_PROF[("official_profiles")]
        T_HOSP[("hospitals\n12 Real Locations,\nSIMULATED Statuses")]
        T_INC[("incidents +\nincident_reports")]
        T_HND[("handovers +\ndispatch_overrides")]
    end

    REP -->|"Public Submit / Scoped Receipt"| PUB_API
    LOGIN --> AUTH_API
    DISP --> OPS_API
    ER --> OPS_API
    HADM --> OPS_API

    PUB_API --> TRI
    PUB_API --> MRG
    PUB_API --> RTE
    OPS_API --> RTE
    OPS_API --> SMS

    PUB_API --> T_INC
    OPS_API --> T_HOSP
    OPS_API --> T_INC
    OPS_API --> T_HND
    AUTH_API --> T_PROF

    T_HOSP -.->|"Authenticated Role-Scoped Realtime (Zero Anon Access)"| Officials
    T_INC -.->|"Dispatch: All | ER: Own Hospital Only"| Officials
    T_HND -.->|"Dispatch: All | ER: Own Hospital Only"| Officials
```

### Core Algorithmic Logic
* **Deterministic Triage (`src/config/triage.ts`, `src/lib/triageEngine.ts`):** Immediate `L1` red flags trigger for `AVPU = P/U`, `SEVERE_UNCONTROLLED` bleeding, or `COMPROMISED/OBSTRUCTED` airway. Otherwise, additive points classify `>= 6` as `L1`, `3–5` as `L2`, and `0–2` as `L3`.
* **Effective Time to Definitive Care (`src/config/routing.ts`, `src/lib/routingEngine.ts`):**
  $$\text{ETDC}(h, t) = \text{ETA}_{\text{travel}}(h) + P_{\text{congestion}}(h) + P_{\text{capability}}(h, t) + P_{\text{zero-ICU}}(h, t) + P_{\text{staleness}}(h) + P_{\text{PM-RAHAT}}(h)$$
  * Uses precomputed road times across 5 Bengaluru corridor zones (`src/data/corridorRoutes.ts`) with automatic Haversine (`1.32×` circuity, `42 km/h`) + traffic-multiplier fallback outside mapped anchors — zero dependency on public OSRM servers.
  * Self-updated asset toggles dynamically downgrade effective trauma capability (L1 missing `Neurosurgery`/`Blood Bank` → L2; L1/L2 missing `CT Scan`/`24x7 OT` → L3).
  * Data-freshness penalties (`<=2h: 0m`, `2–4h: +6m`, `>4h: +15m + Call ER to verify`) prevent blindly trusting stale hospital telemetry.
  * Two-Stage Stabilize-First advisory triggers when `OBSTRUCTED` airway or `SEVERE_UNCONTROLLED` bleeding occurs with L1 travel `>20m` and a non-overloaded stabilization hospital reachable within `<=8m`.

---

## 4. Setup and Run

### Prerequisites
* Node.js 20+ and npm
* A free [Supabase](https://supabase.com) project (PostgreSQL + Auth + Realtime)

### Local Setup (Windows PowerShell — run one command at a time)
```powershell
npm install
copy .env.example .env.local
```

Populate `.env.local` (never commit `.env.local`; quote passwords containing `#` so `dotenv` does not treat `#` as a comment; never prefix server secrets with `NEXT_PUBLIC_`):
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY

# Server-only Judge Demo Account credentials (also set in Vercel Production & Preview)
DEMO_DISPATCH_EMAIL=demo-dispatch@goldenhour.local
DEMO_DISPATCH_PASSWORD="YOUR_STRONG_PASSWORD_1"
DEMO_ER_EMAIL=demo-er-sparsh@goldenhour.local
DEMO_ER_PASSWORD="YOUR_STRONG_PASSWORD_2"
DEMO_HOSPITAL_ADMIN_EMAIL=demo-admin-sparsh@goldenhour.local
DEMO_HOSPITAL_ADMIN_PASSWORD="YOUR_STRONG_PASSWORD_3"
```

Run SQL migrations in **Supabase → SQL Editor** in order:
1. `supabase/migrations/001_init.sql`
2. `supabase/migrations/002_auth_and_upgrades.sql`
3. `supabase/migrations/003_stage2_public_reports.sql`
4. `supabase/migrations/004_stage3_verify.sql`
5. `supabase/migrations/005_add_hindi_language.sql`

Then seed hospitals, seed the 3 demo auth accounts, run tests/evaluation, and start the app:
```powershell
npm run seed
npm run seed:demo
npm test
npm run evaluate
npm run dev
```

Open `http://localhost:3000`. Use `/report` for unauthenticated multilingual bystander reporting (`EN` / `ಕನ್ನಡ` / `हिन्दी`), or click any **Judge Demo Access** button to enter the real authenticated `/ops/dispatch`, `/ops/er`, or `/ops/hospital` workspaces.

---

## 5. Data, Components, Sources, and Credits

### Corridor Dataset (`supabase/seed.ts`)
* **12 real hospital names and addresses** along Avalahalli, Yelahanka, NH-44 (Bellary Rd / Hebbal / Devanahalli), Mathikere Link Road, and NH-48 (Chikkabanavara / Yeshwanthpur).
* **Coordinate Flag:** Marked `coord_verified: false` until final rooftop pin check on Google Maps.
* **Simulated Status Flag:** `is_simulated_status: true` is enforced across the database and disclosed with `SIMULATED` labels across the UI.

### Verified Evidence Sources Table

| Claim | Verified Value | Named Source | URL |
| :--- | :--- | :--- | :--- |
| **PM-RAHAT scheme launch, cashless cap & uptake** | Launched nationwide **13 Feb 2026** under Sec. 162, Motor Vehicles Act 1988; up to **₹1.5 lakh** per victim for max **7 days** on any road category; **22,481 victims** benefitted across 34 States/UTs as of 31 July 2026; life-threatening stabilization covered up to **48 hours** or police rejection on e-DAR (whichever is earlier). | Press Information Bureau (MoRTH, Aug 12, 2026) | https://www.pib.gov.in/PressReleasePage.aspx?PRID=2298285&reg=48&lang=2 |
| **PM-RAHAT hospital categories** | Defines **PM-RAHAT Designated** (AB PM-JAY empanelled + PM-RAHAT Only) and **PM-RAHAT Lite** (stabilization + referral) hospital tiers. | National Medical Commission / MoHFW Circular (Nov 16, 2026) | https://nmc.org.in/whats-new/download/1886 |
| **Indian 108 EMS travel & ER handover delays** | Maharashtra MEMS 108 study reported mean scene-to-hospital travel time (`t4`) of **39.41 min** (up to **77 min** in Raigad) and mean ER handover time (`t5`) of **10.85 min** (up to **26–30 min** in Raigad). | *Examining district-level disparity and determinants of timeliness of emergency care* (PMC, Dec 2023) | https://pmc.ncbi.nlm.nih.gov/articles/PMC10692338/ |
| **Indian inter-hospital trauma referrals** | Tertiary Indian trauma study found **83%** of trauma patients were referred from other health centers (**77%** RTAs); median injury-to-hospital reporting time was **250 min** (median transport **90 min**). | *Prehospital care and interfacility transfer of trauma patients* (PMC, Mar 2024) | https://pmc.ncbi.nlm.nih.gov/articles/PMC11006027/ |
| **Avalahalli corridor anchor coordinates** | Avalahalli, Bengaluru reference point at **13.1365° N, 77.5646° E**. | Housing.com (Avalahalli Pin Code 560049) | https://housing.com/pin-code/avalahalli-bangalore-pin-code-560049 |

### Credits (Libraries, Datasets, and AI Tools)
* **Web Framework & UI:** Next.js (`15.x`), React (`19`), TypeScript (`5.7`), Tailwind CSS (`3.4`), PostCSS, Autoprefixer, Lucide React (`lucide-react`).
* **Database, Auth, Realtime & Hosting:** Supabase (`@supabase/supabase-js`, PostgreSQL, Row-Level Security, Supabase Auth, Realtime), Vercel.
* **Mapping & Geodata:** Leaflet (`1.9.4`), OpenStreetMap tile contributors (`© OpenStreetMap contributors`, ODbL).
* **Testing & Tooling:** Vitest (`2.1`), `tsx`, `dotenv`.
* **AI Tool Attribution:** Team **asymptote** designed the system architecture, deterministic triage & ETDC rules, PostgreSQL RLS security boundaries, bug fixes, and verification suite, with Google Gemini used as a coding and drafting assistant. Every file, test, build, and live deployment was executed and verified by Team asymptote.

---

## 6. Results, Failure Modes & Post-Pilot Operations

### Structural Engineering Verification (See `evaluation.md` for Full Tables)
* **Automated Unit Tests (`npm test`):** **39 / 39 tests passing** across triage rules, ETDC routing, duplicate merge & worst-case escalation, 2G SMS round-trip, sliding-window rate limiting, staleness penalties, L1/L2 asset downgrades, non-resetting ER countdown anchor, Two-Stage Stabilize-First advisory, and deterministic seeded PRNG.
* **Decision Stability & Capability Lift (Baseline 6-Preset Suite, SIMULATED data):**
  * Capability match rate lifts from **3/6 (Nearest) → 6/6 (Recommended)**; **3/6** simulated secondary transfers avoided.
  * **5 / 6** hospital selections remain identical across a `3×` swing (`-50%` to `+50%`) of assumed penalty weights.
  * Secondary weight-dependent metric: Mean / Median simulated ETDC improvement is **19.45 min / 17.95 min** (spanning `7.75 / 19.45 / 31.38 min` mean across `-50% / baseline / +50%` weights; Scenarios 1 & 6 show `0.0 min` by design).
* **500-Crash Seeded Monte Carlo Corridor Benchmark (`seed=2027`, SIMULATED states & assumed weights):**
  * Capability match rate: **36.0% (180/500) → 89.8% (449/500)**; Secondary transfers avoided: **53.8% (269/500)**.
  * Staleness diversion rate (vs fresh baseline): **25.8% (129/500)**; Stabilize-First advisory trigger rate: **1.0% (5/500)**; Saturated/degraded all-L1 edge cases handled gracefully: **0.4% (2/500)**.
  * Simulated ETDC saved (Mean / P50 / P90): **20.3 min / 13.2 min / 52 min**.
* **Security & Offline Proofs:** Zero `anon` direct table access verified under PostgreSQL RLS; single-segment `<=160`-char GSM-7 SMS round-trips offline without network connectivity.

### Where It Fails (Honest Limitations & Field Failure Modes)
1. **At Night:** Low ambient light makes bystander assessment of dark bleeding, subtle airway compromise, or pupil/AVPU changes harder; glare on unlit highways impairs phone usability (partially mitigated by our 1-tap Night/Low-Glare mode on `/report`, not eliminated).
2. **In Rain:** Heavy rain degrades touchscreen responsiveness on wet screens, slows highway ambulance speeds beyond our 3 static traffic multipliers (`1.0x`, `1.25x`, `1.55x`), and causes localized waterlogging/diversions that static corridor ETAs cannot see.
3. **On Rural Roads:** Weak/absent cellular data prevents live submission (mitigated by offline queue + manual 2G SMS copy/paste, since a web PWA cannot auto-send native SMS without an Android wrapper); GNSS drift on rural stretches can shift crashes outside the 300 m duplicate-merge radius, and long distances to L1 centers mean even optimal routing faces high travel times (partially mitigated by the Two-Stage Stabilize-First advisory).
4. **Stale hospital data:** While `+6m` (`>2h`) and `+15m + Call ER` (`>4h`) penalties discourage trusting outdated telemetry, a hospital can still saturate within a 2-hour window during a mass-casualty surge if shift staff do not tap `/ops/hospital`.
5. **Untrained bystander triage:** Distressed bystanders can miss internal hemorrhage or overestimate minor bleeding; worst-case duplicate merging mitigates under-triage only when a second observer reports more severe signs.
6. **No real e-DAR, NHA, or 108 CAD integration:** ER handovers are **PM-RAHAT-style mock packets**, not connected to official e-DAR police verification or NHA claims.
7. **Not clinically validated & simulated hospital data:** Triage thresholds, ETDC weights, and all hospital statuses in `supabase/seed.ts` are **SIMULATED** engineering assumptions requiring trauma-surgeon calibration during a shadow-mode pilot.

### Post-Pilot Operations & Sustaining Hospital Updates
* **3-Second Shift-Handover Heartbeat:** Receiving ER duty nurses tap one load band (`Normal / Busy / Crowded / Full`) and `"Confirm Status Fresh"` at every 8-hour shift change in `/ops/hospital` — zero manual data entry.
* **PM-RAHAT Intake Incentive:** Hospitals that maintain fresh status receive structured pre-arrival triage + cashless-intake packets ahead of ambulance arrival, reducing ER offload chaos and speeding PM-RAHAT reimbursement documentation.
* **District Health Office / ABDM HFR Governance:** Hospital baseline trauma capabilities and official PM-RAHAT Designated / Lite tiers would be synced from the District Health Office and ABDM Health Facility Registry (HFR) rather than self-declared.
* **Automatic 2h / 4h Staleness Fallback:** Any hospital that stops updating automatically incurs a `+6m` (`>2h`) and `+15m + Call ER to verify` (`>4h`) penalty, failing safe to voice confirmation rather than silent misrouting.

---

## 7. Demo and Pitch Links

* **Live Web App (Vercel):** https://goldenhour-os.vercel.app/
* **2-Minute Demo Video (Google Drive, viewer access enabled):** `TODO: Paste verified incognito-accessible Google Drive link`
* **Pitch Deck (<=10 slides PDF/PPT, Google Drive):** `TODO: Paste verified incognito-accessible Google Drive link`
* **Idea Submission Document:** `idea_document.md`
* **Full Evaluation Report:** `evaluation.md`
* **Pilot Deployment Plan:** `pilot_plan.md`

---

## 8. Team (asymptote)

* **Chaitanya** (Team Lead, Bengaluru) — System architecture, deterministic triage & ETDC routing engine, Supabase Auth/RLS security model, full-stack Next.js implementation, testing, and deployment.
* **Aditya Thakur** — Frontend UX/QA, multilingual flow verification, corridor data curation, and pitch/demo production.
