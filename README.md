# GoldenHour OS

**Road Safety Innovation Challenge 2027 · IIT Madras**

**Theme 3 · Emergency Care that Saves Crash Victims**

GoldenHour OS is a road-crash response prototype for the Bengaluru North and Northwest highway corridor. It connects a bystander’s report to a dispatcher’s hospital decision and gives the receiving emergency department an estimated arrival time and a structured handover before the ambulance arrives.

A trip to the closest facility can turn into a second transfer if the first hospital lacks the resources the patient needs. GoldenHour OS compares road travel time with simulated trauma capability, ER load, ICU availability, and data freshness so dispatchers can see the trade-offs before choosing a hospital.

[Run the guided demo locally](#run-locally) · [See the benchmark](#simulation-results) · [Judges’ FAQ](docs/faq-judges.md) · [Hosted prototype](https://goldenhour-os.vercel.app/)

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
    A["Bystander report<br/>Four observations and a confirmed location"]
    B["Report intake<br/>Rate limit web submissions and merge eligible duplicates"]
    Q["Dispatcher review<br/>Confirm or dismiss an unassigned report"]
    C["Hospital options<br/>Dispatcher chooses a destination"]
    D["Receiving ER<br/>Countdown, checklist, mock handover"]
    E["Hospital admin<br/>ER load, ICU beds, trauma resources"]
    F["On-device queue or manual 2G SMS"]
    A --> B --> Q -->|"Confirm report"| C -->|"Authorize dispatch"| D
    E --> C
    A -->|"Data unavailable"| F
    F -->|"Sync online or enter SMS in dispatch"| B
```

| Workspace | What it does |
| --- | --- |
| [Public reporter](src/app/report/page.tsx) · `/report` | Supports English, Kannada, and Hindi. Begins with four unanswered injury questions. The reporter chooses GPS or a corridor landmark and confirms the location before the app can submit, queue, or generate a backup code. No account, name, phone number, or photo is requested. |
| [Dispatch](src/app/ops/dispatch/page.tsx) · `/ops/dispatch` | Reviews incoming web and SMS reports, then compares hospital options for confirmed incidents. Shows score components and status age, and records the reason for an override. Includes six crash presets and a 2G SMS decoder. |
| [ER desk](src/app/ops/er/page.tsx) · `/ops/er` | Shows hospital-scoped handovers, an ETA anchored to dispatch time, the readiness checklist, and a PM-RAHAT-style **mock** packet. |
| [Hospital admin](src/app/ops/hospital/page.tsx) · `/ops/hospital` | Updates simulated ER load, trauma ICU bed counts, CT, neurosurgery, blood bank, and operating theatre availability. The dispatcher sees status freshness and capability changes. |

### How the scoring works

**Effective Time to Definitive Care (ETDC)** is a model score expressed in minutes.

```text
ETDC = travel ETA + ER congestion + trauma capability gap
       + no trauma ICU beds for L1 + stale status + PM-RAHAT tie-breaker
```

Travel estimates use a [corridor road-time table](src/data/corridorRoutes.ts) and a straight-line distance fallback adjusted for road distance and traffic. The [triage rules](src/config/triage.ts) assign an L1, L2, or L3 requirement from the four reported observations. The [routing engine](src/lib/routingEngine.ts) can downgrade a facility’s simulated effective trauma tier when critical resources are unavailable. See the [weight assumptions and evidence gaps](docs/weights.md).

- **Status freshness.** Dispatch can see the age of every status. After 120 minutes, the interface asks the dispatcher to confirm it by phone. After 240 minutes, the engine treats the status as unverified and excludes the facility while any hospital has usable status. If every facility is unverified, it shows the closest option with a call-to-confirm warning. [Freshness rules](docs/data-freshness.md)
- **L1 safeguard.** When the score favours a lower tier, the engine prefers an eligible L1 facility within the configured ER load, zero-ICU, and status-age penalty ceiling. The default ceiling is 45 model minutes. If every eligible L1 facility exceeds it and a lower tier leads on score, dispatch sees an explicit exception warning. [Simulation evaluation](evaluation.md#6-methodological-notes)

### Offline intake and dispatcher review

Once the public screens are cached, a bystander can save a report on the device and sync it when data returns. They can also copy a one-segment GSM-7 code for manual entry in the dispatch workspace. The intake API groups eligible reports within 300 metres and 10 minutes of an open case and keeps the most severe observations across the reports. A token-scoped receipt tracks the submission.

Web and SMS intake both enter the review queue. The dispatcher checks the location and observations, then confirms the report to open hospital routing. An unassigned report can be dismissed. After choosing a destination, the dispatcher authorizes the mock handover separately. If a dispatcher overrides the recommendation, the assignment, handover and recorded reason are saved together. [Responsible design](docs/responsible-design.md)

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

The earlier score-only policy matched the required trauma tier in **89.8%** of these same simulations. The L1 safeguard raised that to **99.6%** before the hard freshness gate. With both safeguards, the match rate was **96.8%**. In 11 of 500 runs, the recommendation was below tier and all matching facilities had unverified status. The full evaluation also measures how individual and combined weight changes affect the recommended hospital. [Benchmark and sensitivity analysis](evaluation.md)

These figures describe simulated decisions under assumed weights. The pilot will measure outcomes using actual dispatch and hospital records.

## Run locally

Use Node.js 20 or later. After installing dependencies, start the credential-free guided demo with one command.

```sh
npm ci
npm run demo
```

Open `http://localhost:3000/demo`. The landing page and guided walkthrough work without Supabase credentials.

### Enable the server-backed workspaces

1. Create a Supabase project and copy [`.env.example`](.env.example) to `.env.local`. Fill in the Supabase and demo account values. Keep the service-role key and demo passwords server-side.
2. In the Supabase SQL Editor, apply [migrations `001` through `006`](supabase/migrations) in order. Existing installations that already ran `001` through `005` need [`006_dispatch_review.sql`](supabase/migrations/006_dispatch_review.sql) for the review queue and transactional handover.
3. Seed the corridor hospitals and demo accounts, then start or restart the app.

```sh
npm run seed
npm run seed:demo
npm run dev
```

Open `/ops/login` and choose the Dispatch, Sparsh ER Desk, or Sparsh Hospital Admin demo account. The full workspaces use Supabase Auth and Realtime. Database row-level security limits ER and hospital-admin access to their facility. To try the review workflow, submit a fictional report at `/report`, select it in Dispatch, and choose **Confirm report and show routing**. The destination receives a mock handover only after you confirm dispatch.

### Verify the project

The verification suite covers **55 tests**. [GitHub Actions](.github/workflows/verify.yml) runs dependency installation, tests, and the production build on pushes and pull requests using Node.js 22.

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

Ask a dispatcher or ER staff member to review the mock packet for missing information and unclear labels. Record observations with fictional data. The [90-day pilot plan](pilot_plan.md#success-metrics) specifies how to measure secondary transfers, time to definitive care, ER handover delay, and dispatcher acceptance in shadow mode. Numeric targets are TBD with clinical partners.

## Project and credits

- [Idea submission and background evidence](idea_document.md)
- [Full simulation and test report](evaluation.md) · [Weight assumptions](docs/weights.md)
- [Responsible design and dispatcher review](docs/responsible-design.md) · [Hospital status freshness](docs/data-freshness.md)
- [Pitch deck script](pitch_deck_content.md)
- [Judges’ FAQ](docs/faq-judges.md) · [Two-minute demo video script](docs/demo-video-script.md)
- [Proposed integration](docs/integration-path.md) · [Corridor onboarding](docs/scalability.md)
- Built with Next.js, React, TypeScript, Tailwind CSS, Supabase and Vitest. Maps use Leaflet and © OpenStreetMap contributors.
- Google Gemini assisted the original development. Codex assisted the redesign, guided demo, and submission upgrades.
- Team **asymptote** · **Chaitanya** led architecture and the core engines. **Aditya Thakur** worked on frontend UX, QA, multilingual reporting, corridor data, and the demo.

The repository’s original code and documentation use the [MIT License](LICENSE).
