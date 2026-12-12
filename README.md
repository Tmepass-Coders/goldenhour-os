# GoldenHour OS

> **Working Software Proof of Concept (Theme 3: Emergency Care That Saves Crash Victims)**  
> *Route crash victims to the nearest hospital that can actually treat them, even with no network.*  
> Capability-weighted trauma routing, multilingual bystander reporting (`English` + `ಕನ್ನಡ`), real role-based official workspaces (`108 Dispatch`, `ER Desk`, `Hospital Admin`), offline GSM-7 SMS fallback, and PM-RAHAT-style mock pre-arrival handover built for the **Bengaluru North/Northwest highway corridor** (Avalahalli / Yelahanka / NH-44 / NH-48 / Hebbal / Yeshwanthpur).

> **Mandatory Simulation & Prototype Disclosure:** All hospital trauma levels, PM-RAHAT designation statuses, ER load percentages, ICU bed counts, critical asset toggles, and routing penalty weights in this repository are **SIMULATED engineering assumptions** for prototype demonstration. They do **not** represent any named hospital's real accreditation, clinical capability, live occupancy, or official PM-RAHAT empanelment. The ER handover is a **PM-RAHAT-style mock packet** and is **not** connected to official MoRTH e-DAR, NHA, or 108 EMS systems. Role-based access is implemented for this prototype only, not an official government deployment.

---

## 1. Theme and Problem

* **Selected Theme:** Emergency Care That Saves Crash Victims (Theme 3 — software only, no hardware)
* **Problem Definition:** After a serious road crash in India, bystanders and ambulances routinely rush victims to the geographically closest clinic rather than the nearest *definitive-care* hospital equipped for their injury severity, triggering avoidable inter-hospital transfers that consume the Golden Hour. Once an ambulance reaches a hospital, unstructured verbal arrivals, uncoordinated multi-caller crash reports, stale hospital capacity information, and manual cashless-intake steps add further delay before emergency care begins.

---

## 2. Solution Overview

**GoldenHour OS** separates public crash reporting from authenticated institutional operations across four real-time roles:

1. **Public / Bystander Reporter (`/report`, No Login, Zero PII):** Plain-language emergency reporting in **English** and **Kannada (`ಕನ್ನಡ`)** mapped directly to our deterministic triage engine (`AVPU`, bleeding, airway, crash mechanism). Collects **zero PII** (no name, phone number, Aadhaar, or photo), works offline with an idempotent local queue and copyable `<=160`-character GSM-7 2G SMS backup code, and returns a **token-scoped private receipt** showing only the caller's own report status.
2. **108 Dispatch Console (`/ops/dispatch`, Authenticated `dispatch` Role):** Displays corridor incidents, **spatiotemporal duplicate-report merging** (`<=300 m`, `<=10 min`) with **worst-case severity escalation**, an **Inbound 2G SMS Decoder** modal, an OpenStreetMap corridor map, a **"Why This Hospital?"** ETDC explainability waterfall, and a mandatory **Dispatcher Override Audit Log** when selecting a non-#1 hospital.
3. **Receiving ER Desk (`/ops/er`, Authenticated `er_desk` Role, RLS-Isolated to Own Hospital):** Receives Supabase Realtime pre-arrival notifications strictly scoped to its own `hospital_id`, displaying a live ETA countdown, structured triage card, interactive pre-arrival readiness checklist, and a **PM-RAHAT-style mock packet**.
4. **Hospital Admin (`/ops/hospital`, Authenticated `hospital_admin` Role, RLS-Isolated to Own Hospital):** Self-updates its own `SIMULATED` ER load band, Trauma ICU bed count, and 4 critical asset toggles (`CT Scan`, `Neurosurgery`, `Blood Bank`, `24x7 OT`) with a **"Confirm Status Fresh"** heartbeat that feeds data-freshness staleness penalties in routing.
5. **Evaluator / Judge Demo Access (`/ops/login` & `/`):** One-click sign-in buttons authenticate into three real pre-seeded Supabase Auth demo accounts via a server-only API route (`/api/auth/demo-login`) whose credentials live strictly in server-side environment variables—never in client code or the repository.

---

## 3. How It Works

### System Architecture

```mermaid
flowchart LR
    subgraph Public["Public Portal (No Login, Zero PII, PWA)"]
        REP["/report (EN + ಕನ್ನಡ)\nPlain-Language Triage +\nOffline Queue + 2G SMS Code"]
    end

    subgraph Officials["Officials Portal (Supabase Auth + Middleware + Judge Demo Access)"]
        LOGIN["/ops/login\nEmail/Password + 1-Click Judge Demo"]
        DISP["/ops/dispatch (role: dispatch)\nMap + ETDC Explainability +\n2G SMS Decoder + Override Audit"]
        ER["/ops/er (role: er_desk)\nHospital-Scoped Live ETA +\nPM-RAHAT-Style Mock Packet"]
        HADM["/ops/hospital (role: hospital_admin)\nSelf-Update SIMULATED Load,\nICU, Assets & Freshness Heartbeat"]
    end

    subgraph API["Next.js App Router APIs (Server-Side JWT + Service-Role Writes)"]
        PUB_API["POST /api/public/reports\n(Rate-Limited 10/min + Dup Merge + Escalation)\nGET /api/public/reports/:code?token=..."]
        AUTH_API["POST /api/auth/login | demo-login | logout\nGET /api/auth/me"]
        OPS_API["POST /api/incidents | /api/dispatch | /api/dispatch/sms-ingest\nPATCH /api/handovers/:id | /api/hospitals/:id/load"]
    end

    subgraph Engine["Deterministic Core Engine (src/lib/)"]
        TRI["triageEngine.ts\n(AVPU + Bleeding + Airway + Mechanism)"]
        RTE["routingEngine.ts\n(ETDC + Asset Downgrade + Staleness + Explainability)"]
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
  * Uses precomputed road times across 5 Bengaluru corridor zones (`src/data/corridorRoutes.ts`) with automatic Haversine (`1.32×` circuity, `42 km/h`) + traffic-multiplier fallback outside mapped anchors—zero dependency on public OSRM servers.
  * Self-updated asset toggles dynamically downgrade effective trauma capability (e.g., turning `Neurosurgery` OFF downgrades an L1 facility to effective L2; turning `CT Scan` or `24x7 OT` OFF downgrades to effective L3).
  * Data-freshness penalties (`<=2h: 0m`, `2–4h: +6m`, `>4h: +15m + Call ER to verify`) penalize stale hospital telemetry.
* **Duplicate-Report Merging (`src/lib/duplicateMerge.ts`):** Reports within `<=300 m` and `<=10 min` of an open incident merge into the parent incident using worst-case severity across every triage axis (never downgrading), re-running ETDC routing automatically.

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

Populate `.env.local` (never commit `.env.local`; never prefix server secrets with `NEXT_PUBLIC_`):
```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY

# Server-only Judge Demo Account credentials (also set in Vercel Production & Preview)
DEMO_DISPATCH_EMAIL=demo-dispatch@goldenhour.local
DEMO_DISPATCH_PASSWORD=YOUR_STRONG_PASSWORD_1
DEMO_ER_EMAIL=demo-er-sparsh@goldenhour.local
DEMO_ER_PASSWORD=YOUR_STRONG_PASSWORD_2
DEMO_HOSPITAL_ADMIN_EMAIL=demo-admin-sparsh@goldenhour.local
DEMO_HOSPITAL_ADMIN_PASSWORD=YOUR_STRONG_PASSWORD_3
```

Run SQL migrations in **Supabase → SQL Editor** in order:
1. `supabase/migrations/001_init.sql`
2. `supabase/migrations/002_auth_and_upgrades.sql`
3. `supabase/migrations/003_stage2_public_reports.sql`
4. `supabase/migrations/004_stage3_verify.sql`

Then seed hospitals, seed the 3 demo auth accounts, run tests/evaluation, and start the app:
```powershell
npm run seed
npm run seed:demo
npm test
npm run evaluate
npm run dev
```

Open `http://localhost:3000`. Use `/report` for unauthenticated multilingual bystander reporting, or click any **Evaluator / Judge Demo Access** button to enter the real authenticated `/ops/dispatch`, `/ops/er`, or `/ops/hospital` workspaces.

---

## 5. Data, Components, Sources, and Credits

### Corridor Dataset (`supabase/seed.ts`)
* **12 real hospital names and addresses** along Avalahalli, Yelahanka, NH-44 (Bellary Rd / Hebbal / Devanahalli), Mathikere Link Road, and NH-48 (Chikkabanavara / Yeshwanthpur).
* **Coordinate Flag:** Marked `coord_verified: false` until final rooftop pin check on Google Maps.
* **Simulated Status Flag:** `is_simulated_status: true` is enforced across the database and rendered with a `SIMULATED` badge on every trauma level, PM-RAHAT status, ER load %, ICU count, and asset toggle in the UI.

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
* **Evidence & Reference Data:** PubMed Central peer-reviewed Indian EMS studies (`PMC10692338`, `PMC11006027`), MoRTH/PIB and NMC/MoHFW circulars, Housing.com Avalahalli reference coordinates, and publicly listed Bengaluru hospital names/addresses paired strictly with simulated operational attributes.
* **AI Tool Attribution:** Google Gemini was used as a software engineering collaborator for architecture design, code generation, test scaffolding, Kannada UI phrasing, and documentation drafting. Every file, test, build, and deployment step was run and verified by Team asymptote.

---

## 6. Results and Where It Fails

### Automated Tests & Simulation Summary (See `evaluation.md` for Full Tables)
* **Unit Tests (`npm test`):** **34 / 34 tests passing** across `tests/coreEngine.test.ts` (19 tests), `tests/stage2.test.ts` (9 tests: duplicate merge, boundary checks, worst-case escalation, 2G SMS routing, sliding-window rate limiter), and `tests/stage3.test.ts` (6 tests: staleness tiers, stale-hospital diversion, neurosurgery/CT asset downgrades, additive explainability math, ±50% staleness weight scaling).
* **Baseline Corridor Simulation (`npm run evaluate`, 6 presets, SIMULATED data & assumed weights):**
  * Mean / Median simulated ETDC improvement: **19.45 min / 17.95 min** (ranges `7.75 / 19.45 / 31.38 min` mean across `-50% / baseline / +50%` penalty weights; **5/6** hospital selections remain stable).
  * Capability match rate: **3/6 (Nearest) → 6/6 (Recommended)**; simulated secondary transfers avoided: **3/6**.
  * Scenarios 1 and 6 show **0.0 min** improvement by design (nearest hospital is already clinically adequate and optimal).
* **Stage 3 Stress Tests (SIMULATION RESULTS):** Confirmed automatic diversion from `Sparsh Hospital Yelahanka` (`L1`) to `Aster CMI Hospital` (`L1`, `24.0m`) when Sparsh data becomes 5 hours stale (`26.0m`), when Neurosurgery is toggled OFF (`35.0m`), or when CT Scan is toggled OFF (`56.0m`); and confirmed `L3 -> L1` escalation via duplicate-report merging (`42.5m` simulated ETDC saved).

### Where It Fails (Honest Limitations & Failure Modes)
1. **Stale hospital data:** While Stage 3 adds a `+6m` (`>2h`) and `+15m + Call ER` (`>4h`) staleness penalty, a hospital can still saturate inside a 2-hour window during a mass-casualty event if shift staff do not update `/ops/hospital`.
2. **GPS drift and divided highways:** Browser GNSS under flyovers or weak rural locks can drift, occasionally shifting a crash across a divided highway carriageway or slightly outside the 300 m duplicate-merge radius.
3. **Untrained bystander triage:** Even with plain-language English/Kannada prompts, distressed bystanders can miss internal hemorrhage or overestimate minor bleeding. Duplicate-report worst-case merging mitigates under-triage only when a second observer reports more severe signs.
4. **Static traffic estimates:** Precomputed corridor base times and 3 manual traffic multipliers (`1.0x`, `1.25x`, `1.55x`) plus Haversine fallback (`1.32×`, `42 km/h`) do not reflect live road closures, railway gates, or sudden accident gridlock.
5. **No real e-DAR, NHA, or 108 CAD integration:** The ER handover is a **PM-RAHAT-style mock packet**, not connected to MoRTH e-DAR police verification or NHA claims. The 2G SMS code must be manually copied and texted in this web PoC (no native Android SMS bridge).
6. **In-memory public rate limiter:** `src/lib/rateLimit.ts` throttles bursts per serverless instance (`10 req/min/IP`); a multi-region production rollout would replace it with Redis/edge WAF rate limiting.
7. **Not clinically validated:** Triage thresholds (`L1 >= 6`, `L2 = 3–5`) and all ETDC penalty weights are engineering assumptions requiring trauma-surgeon validation during a shadow-mode pilot.
8. **Simulated hospital statuses (not real accreditation):** Every hospital's trauma tier, PM-RAHAT designation, ER load, ICU count, and asset availability in `supabase/seed.ts` are **SIMULATED** for testing and do not reflect those hospitals' real accreditation or live capacity.

---

## 7. Demo and Pitch Links

* **Live Web App (Vercel):** `TODO: Update with final v2 Vercel URL (v1 live: https://goldenhour-os.vercel.app)`
* **2-Minute Demo Video (Google Drive, viewer access enabled):** `TODO: Paste verified incognito-accessible Google Drive link`
* **Pitch Deck (<=10 slides PDF/PPT, Google Drive):** `TODO: Paste verified incognito-accessible Google Drive link`
* **Idea Submission Document:** `idea_document.md`
* **Full Evaluation Report:** `evaluation.md`
* **Pilot Deployment Plan:** `pilot_plan.md`

---

## 8. Team (asymptote)

* **Chaitanya** (Team Lead, Bengaluru) — System architecture, deterministic triage & ETDC routing engine, Supabase Auth/RLS security model, full-stack Next.js implementation, testing, and deployment.
* `TODO: Teammate 2 Name — Role & Exact Contributions`
