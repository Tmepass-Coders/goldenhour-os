# Proposed 108 and hospital integration

GoldenHour OS currently runs as a standalone prototype with simulated hospital data and mock handovers. Partner approvals, data agreements, interface access, and the handover transport described below are **proposed**. The [pilot plan](../pilot_plan.md) starts with shadow mode.

```mermaid
flowchart LR
    CAD["108 dispatch system"]
    ADAPTER["Proposed adapter<br/>read-only event feed in shadow mode"]
    GH["GoldenHour OS<br/>recommendation and explanation"]
    HUMAN["Dispatcher<br/>records a shadow decision"]
    ER["Hospital ER system<br/>authorized pre-arrival inbox"]
    FEED["Hospital status<br/>confirmed assets, capacity and timestamp"]
    MAP["Routing provider<br/>corridor travel estimates"]
    CAD --> ADAPTER --> GH
    FEED --> GH
    MAP --> GH
    GH --> HUMAN
    HUMAN -.->|"Proposed later phase: approved handover only"| ER
    ER -.->|"Proposed acknowledgement"| ADAPTER
```

| Party | Proposed inputs and agreements | How to verify before connecting |
| --- | --- | --- |
| 108 dispatch operator | Approve the shadow-mode scope, assign operator roles and provide a de-identified event feed. Agree on incident IDs, timestamps, escalation and what happens when the adapter is unavailable. | Replay approved test cases and reconcile timestamps. Confirm that shadow recommendations and handovers cannot change a live dispatch. |
| Hospitals and district partners | Verify ambulance entrances, capability tiers, critical resources and contact numbers. Assign staff to confirm capacity and establish an approved handover recipient and acknowledgement method. | Have each ER confirm a test handover and validate a capability or capacity update. Review how stale status is handled. |
| Map or routing provider | Supply road distance and travel-time estimates for corridor anchors and hospital entrances. Agree on access, licensing, offline use and how to handle closures and missing routes. | Validate route direction and travel times against agreed corridor trips. Check uncovered routes and record when the local fallback was used. |

In shadow mode, log recommendations and the dispatcher’s assessment without writing to the operator’s dispatch system or notifying the receiving ER. Any later live trial needs approvals and test credentials for both sides, with a verified recipient and dispatcher confirmation for each handover.

`TODO(source)` · Add the dispatch operator’s approved event interface and data-sharing agreement.

`TODO(source)` · Add partner-approved hospital status and handover schemas, including acknowledgement.

`TODO(source)` · Add the routing provider’s agreed dataset or API specification, license, and coverage documentation.
