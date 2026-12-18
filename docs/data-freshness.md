# Hospital status freshness

Dispatch shows the age of every hospital’s simulated status. The clock uses the timestamp recorded with the hospital status, rather than the time the dispatch page fetched it. The limits live in the [routing configuration](../src/config/routing.ts).

| Reported status age | Dispatch label | Automatic recommendation |
| --- | --- | --- |
| Up to 120 minutes | Fresh, with age | Eligible for ranking. |
| Over 120 and up to 240 minutes | Stale: confirm by phone | Eligible with the age penalty. Confirm the facility’s status before acting. |
| Over 240 minutes, missing, malformed or in the future | Unverified: call to confirm | Excluded while another hospital has usable status. If every facility is unverified, show the closest as a fallback and explicitly ask the dispatcher to call to confirm its capability and capacity. |

The two boundaries use elapsed time before rounding age for display. The bundled demo uses a local synthetic snapshot independent of live hospital heartbeats. If a dispatcher chooses a different facility, the existing override workflow records the reason.

## Proposed hospital workflow

Offer a single **Confirm Status Fresh** action and keep the last confirmation visible. Ask a designated shift owner to verify ER load, ICU beds, and critical resources at handover and after material changes. In shadow mode, compare the recorded age with real availability and measure how often staff can sustain updates and how often dispatchers need a phone call.

`TODO(source)` · Obtain a partner-approved status confirmation and escalation procedure. Validate the 120- and 240-minute engineering limits and the shift-owner workflow with actual update logs and dispatcher feedback.
