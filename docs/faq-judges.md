# Judges’ FAQ

### Why not just use the closest capable hospital?

It is a strong baseline. In the [500-crash simulation](../evaluation.md), closest-capable selected an ER at **95% or greater load in 11.6%** of cases. GoldenHour OS selected one in **1.0%**. Adding a capacity gate to the closest-capable baseline brought that rate down to **0.2%**, with a **99.8%** tier-match rate. GoldenHour OS had a **96.8%** tier-match rate and the lowest assumed model score. The availability-aware baseline’s independent results are a reason to test both policies with partners.

### How do you handle stale data?

Dispatch shows the age for every hospital. After **120 minutes**, a status requires phone confirmation. After **240 minutes**, its capability claims are unverified and the hospital is excluded while another facility has usable data. If every facility is unverified, the closest fallback is shown with a call-to-confirm advisory. These limits are [configurable prototype assumptions](data-freshness.md).

### What if a bystander report is false?

The dispatcher verifies the observations or dismisses an unassigned case. Intake limits repeated submissions, groups eligible nearby reports, and creates a pending review for both web and SMS. The operator first confirms the report to open routing, then separately authorizes any mock ER handover. See [responsible design](responsible-design.md).

### How would this scale?

A second standalone corridor needs a locally validated anchor-to-hospital time table, a verified registry, role-scoped accounts, and settings calibrated with its dispatch and hospital partners. A shared deployment also needs jurisdiction and incident scoping. See [the corridor onboarding steps](scalability.md) and [proposed adapters](integration-path.md).

### What is the evidence this reduces deaths?

A mortality benefit remains unproven. Simulations measure routing behavior under the stated assumptions. The [shadow-mode plan](../pilot_plan.md#success-metrics) measures transfers, arrival at capable care, handover delay, and dispatcher acceptance without changing real ambulance destinations.
