# Responsible design

**Decision-support prototype.** A dispatcher verifies the report, decides whether to open hospital routing, and authorizes the mock handover separately. Hospital data and routing weights are simulated. The prototype has no live connection to 108 or hospital treatment systems. **In a real emergency, call 108.**

| Concern | How the prototype handles it |
| --- | --- |
| Public and SMS intake | Both channels create a pending review. Intake stores the observations and location, groups eligible nearby reports, and leaves hospital assignment and ER notification to dispatch. A new bystander observation reopens review before further routing. An existing handover stays assigned. |
| False, duplicate or malicious reports | An IP-based rate limiter permits ten public submissions per minute per process. It depends on the deployment supplying a trusted client address. Open reports within 300 m and 10 min can merge. The number of reports and simulated severity are signals for review. A dispatcher can dismiss an unassigned report or leave it pending for additional checks. |
| Personal information | The public form requests no names, phone numbers, photos, identities, or accounts. It records a location or landmark note, coded injury observations, and report timestamps. Precise location and notes can still identify people. Leave personal details out of free-text fields. Client IP is used in memory for rate limiting. Receipt tokens are scoped to one report. |
| Human override and audit | A dispatcher selects the hospital. Choosing a different hospital from the recommendation requires a reason. Assignment, mock handover and override reason are committed together. |
| AI assistance | Google Gemini assisted the original development. Codex assisted the redesign, guided demo and submission upgrades. Runtime triage and routing apply deterministic rules. Project contributors are credited in the [README](../README.md#project-and-credits). |

A field pilot would need partner-agreed verification and escalation procedures, a shared abuse-control layer across server instances, and review of privacy, retention and access with the participating institutions.
