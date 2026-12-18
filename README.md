# GoldenHour OS

**Theme 3 · Emergency Care that Saves Crash Victims**

GoldenHour OS is a road-crash response prototype for the Bengaluru North and Northwest highway corridor. It connects a bystander’s report to a dispatcher’s hospital decision and gives the receiving emergency department an estimated arrival time and a structured handover before the ambulance arrives.

A trip to the closest facility can turn into a second transfer if the first hospital lacks the resources the patient needs. GoldenHour OS compares road travel time with simulated trauma capability, ER load, ICU availability, and data freshness so dispatchers can see the trade-offs before choosing a hospital.

[Open the hosted prototype](https://goldenhour-os.vercel.app/) · [Run locally](#run-locally) · [See the benchmark](#simulation-results)

> **Prototype.** Hospital capabilities, occupancy, ICU availability, PM-RAHAT designations, and routing weights are simulated. Hospital coordinates are approximate. The app has no connection to official emergency dispatch, e-DAR, or NHA systems. **In a real emergency, call 108.**

## Guided demo

From the home page, choose **Run guided demo**, or open `/demo`. The walkthrough uses the Avalahalli preset, runs within the browser, and requires no Supabase setup or sign-in. One incident ID, `GH-DEMO-001`, follows the case through all three stages.

1. **Bystander report.** Review the prefilled crash observations and location, then submit the sample report.
2. **108 Dispatch.** Compare the closest facility with the recommendation. In this preset, Navachethana Hospital has an 8.0-minute travel estimate and a 53.5-minute model score. Sparsh Hospital Yelahanka has an 11.0-minute travel estimate and an 11.0-minute model score. The difference comes mostly from the simulated trauma capability gap.
3. **Receiving ER.** Send the mock handover and see the ambulance countdown, injury summary, and readiness checklist. Check a task, acknowledge the notification, or mark the simulated handover complete. **Restart demo** clears the scenario.

![The guided dispatch stage compares the closest facility and the recommended hospital with a breakdown of each routing score.](docs/images/guided-dispatch.webp)

## How it works

```mermaid
flowchart LR
    A["Bystander<br/>Four observations + confirmed location"]
    B["Public report API<br/>Rate limit, merge duplicates, queue for review"]
    C["Dispatch<br/>Confirm the report, then compare hospital estimates"]
    D["Receiving ER<br/>Countdown, checklist, mock handover"]
    E["Hospital admin<br/>ER load, ICU beds, trauma resources"]
    F["On-device queue<br/>Retry on reconnect or copy the SMS code"]
    A --> B --> C --> D
    E --> C
    A -->|"Weak or unavailable data"| F
    F -->|"Sync when online"| B
    F -->|"Manual SMS code entry"| B
```

| Workspace | What it does |
| --- | --- |
| [Public reporter](src/app/report/page.tsx) · `/report` | Supports English, Kannada, and Hindi. Begins with four unanswered injury questions. The reporter chooses GPS or a corridor landmark and confirms the location before the app can submit, queue, or generate a backup code. No account, name, phone number, or photo is requested. |
| [Dispatch](src/app/ops/dispatch/page.tsx) · `/ops/dispatch` | Shows incident priority, compares the nearest and recommended hospitals, explains penalties, and allows a dispatcher to override the recommendation with a recorded reason. Includes six crash presets and a 2G SMS decoder. |
| [ER desk](src/app/ops/er/page.tsx) · `/ops/er` | Shows hospital-scoped handovers, an ETA anchored to dispatch time, the readiness checklist, and a PM-RAHAT-style **mock** packet. |
| [Hospital admin](src/app/ops/hospital/page.tsx) · `/ops/hospital` | Updates simulated ER load, trauma ICU bed counts, CT, neurosurgery, blood bank, and operating theatre availability. The dispatcher sees status freshness and capability changes. |

### How the scoring works

**Effective Time to Definitive Care (ETDC)** is a model score expressed in minutes.

```text
ETDC = travel ETA + ER congestion + trauma capability gap
       + no trauma ICU beds for L1 + stale status + PM-RAHAT tie-breaker
```

Travel estimates use a [corridor road-time table](src/data/corridorRoutes.ts) and a straight-line distance fallback adjusted for road distance and traffic. The [triage rules](src/config/triage.ts) assign an L1, L2, or L3 requirement from the four reported observations. The [routing engine](src/lib/routingEngine.ts) can downgrade an effective trauma tier when a critical resource is unavailable. Dispatch flags stale hospital status and [excludes unverified claims](docs/data-freshness.md) when a facility with usable data is available. An L1 safeguard prioritizes eligible tier matches and warns dispatch when a lower-tier recommendation is shown. A dispatcher can see each score component and a prototype stabilize-first advisory when the scenario triggers one.

After the app has cached its public screens, the reporter can open on a weak or absent data connection. A confirmed report can be stored on the device for later sync or copied as a one-segment GSM-7 code for manual entry in the dispatch demo. The backend checks whether repeat reports fall within 300 metres and 10 minutes of an open case, then merges eligible reports and keeps the highest severity observed. A token-scoped receipt tracks the submitted report. Web and SMS reports require dispatcher confirmation before hospital routing. A separate dispatch action sends the assigned ER a mock handover.

## Simulation results

The benchmark runs the same **500 seeded Bengaluru corridor crashes** through four policies under identical simulated traffic, hospital loads, resource outages, and status ages.

| Routing strategy | Trauma-tier match | ER load ≥95% | Mean travel ETA | Secondary-transfer risk | Mean model score under assumed weights (ETDC) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Closest by road distance | 36.0% (180/500) | 10.8% (54/500) | 15.48 min | 64.0% (320/500) | 50.12 min |
| Closest capable by road distance | 99.8% (499/500) | 11.6% (58/500) | 22.35 min | 0.2% (1/500) | 36.88 min |
| Closest capable and available | 99.8% (499/500) | 0.2% (1/500) | 23.37 min | 0.2% (1/500) | 33.62 min |
| GoldenHour OS | 96.8% (484/500) | 1.0% (5/500) | 26.47 min | 3.2% (16/500) | 32.54 min |

```mermaid
xychart-beta
    title "Mean ETDC model score under assumed weights"
    x-axis ["Closest", "Closest capable", "Capable + available", "GoldenHour OS"]
    y-axis "Model ETDC (minutes)" 0 --> 60
    bar [50.12, 36.88, 33.62, 32.54]
```

The closest-capable and available baseline requires the simulated effective trauma tier, ER load below 95%, and a trauma ICU bed for L1 cases. If none qualifies, it falls back to the closest tier match and then to the closest hospital. Secondary-transfer risk counts tier mismatches and serves as a proxy.

This benchmark compares policies under assumed weights. Its results are simulations. See the [full evaluation](evaluation.md) for crash scenarios, sensitivity analysis, and stress cases.

## Run locally

Use Node.js 20 or later. After installing dependencies, start the credential-free guided demo with one command.

```sh
npm ci
npm run demo
```

Open `http://localhost:3000/demo`. The landing page and guided walkthrough work without Supabase credentials.

### Enable the server-backed workspaces

1. Create a Supabase project and copy [`.env.example`](.env.example) to `.env.local`. Fill in the Supabase and demo account values. Keep the service-role key and demo passwords server-side.
2. In the Supabase SQL Editor, run the files in [`supabase/migrations`](supabase/migrations) in numeric order from `001` through `006`.
3. Seed the corridor hospitals and demo accounts, then start or restart the app.

```sh
npm run seed
npm run seed:demo
npm run dev
```

Open `/ops/login` and choose the Dispatch, Sparsh ER Desk, or Sparsh Hospital Admin demo account. The full workspaces use Supabase Auth and Realtime. Database row-level security limits ER and hospital-admin access to their facility. Public reports go through the app API.

### Verify the project

```sh
npm test
npm run evaluate
npm run build
```

| Area | Source |
| --- | --- |
| Guided scenario and sample hospital registry | [`src/app/demo`](src/app/demo) · [`src/data/seedHospitals.ts`](src/data/seedHospitals.ts) |
| Deterministic rules, routing, duplicate reports, and SMS | [`src/lib`](src/lib) · [`src/config`](src/config) |
| Role-scoped workspaces and API routes | [`src/app/ops`](src/app/ops) · [`src/app/api`](src/app/api) |
| Database policies and seeding | [`supabase`](supabase) |
| Reproducible comparisons | [`scripts/evaluate.ts`](scripts/evaluate.ts) · [`tests`](tests) |

## Known limitations

- **Simulated hospital data.** Capability, bed counts, ER load, and scheme designations are fixtures. Hospital coordinates are approximate.
- **Assumed weights.** Triage and dispatch rules need calibration with clinical and dispatch partners.
- **One corridor.** The route-time table covers the Bengaluru prototype corridor. Uncovered routes use an approximate distance-based fallback.
- **Prototype integration.** Dispatch and ER actions produce mock handovers. The app has no live 108 or hospital system integration. In a real emergency, call 108.
- **Model results only.** Simulations compare policies under stated assumptions. Real transfer rates, time to definitive care, handover delays, and mortality effects still require field evaluation.

## Usability review and pilot

Use a phone for the reporting task and a desktop browser for the dispatch and ER tasks. Give participants a fictional scenario and ask them to work aloud.

| Task | What to record |
| --- | --- |
| Submit a report with four answers and a GPS or landmark confirmation. | Completion time, skipped steps, location errors, and requests for help. |
| Run the guided dispatch stage and explain the hospital choice. | Whether the participant can distinguish travel ETA, trauma capability, and the model’s ETDC estimate. |
| Prepare the receiving ER for the simulated arrival. | Whether the participant finds the ETA, checks a readiness item, and acknowledges or completes the handover. |

Ask a dispatcher or ER staff member to review the mock packet for missing information and unclear labels. Record observations with fictional data. See the [90-day pilot plan](pilot_plan.md) for hospital verification, clinical calibration, and shadow-mode measurement.

## Project and credits

- [Idea submission and background evidence](idea_document.md)
- [Full simulation and test report](evaluation.md)
- [Responsible design and dispatcher review](docs/responsible-design.md)
- [Pitch deck script](pitch_deck_content.md)
- [Judges’ FAQ](docs/faq-judges.md) · [Two-minute demo video script](docs/demo-video-script.md)
- [Proposed integration](docs/integration-path.md) · [Corridor onboarding](docs/scalability.md)
- Built with Next.js, React, TypeScript, Tailwind CSS, Supabase and Vitest. Maps use Leaflet and © OpenStreetMap contributors.
- Google Gemini assisted the original development. Codex assisted the redesign and guided demo.
- Team **asymptote** · **Chaitanya** led architecture and the core engines. **Aditya Thakur** worked on frontend UX, QA, multilingual reporting, corridor data, and the demo.

The repository’s original code and documentation use the [MIT License](LICENSE).
