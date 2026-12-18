# ETDC weights and calibration

The [routing configuration](../src/config/routing.ts) holds every additive ETDC coefficient. All values below are **prototype assumptions in model minutes pending clinical calibration**. The hospital inputs are simulated. The rationale describes what the model represents.

| Weight | Value (model min) | Rationale | Reference for the team |
| --- | ---: | --- | --- |
| ER congestion, normal ≤59%, busy 60–79%, crowded 80–94%, saturated ≥95% | 0 / 6 / 16 / 35 | Represent delays associated with crowding and ambulance offload. | `TODO(source)` · Link corridor ER occupancy and offload-time data by load band. |
| L1 case sent to effective L2 / L3 | 24 / 45 | Represent added coordination or onward transfer when a facility lacks the required simulated capability. | `TODO(source)` · Link trauma referral and interfacility transfer timing by capability tier. |
| L2 case sent to effective L3 | 20 | Represent increased transfer risk at a basic facility for an L2 case. | `TODO(source)` · Link a partner-approved L2 referral protocol and observed transfer times. |
| All matching tier combinations | 0 | A tier match adds no capability-gap cost. | `TODO(source)` · Link the clinical panel’s signed capability-to-triage mapping. |
| No trauma ICU bed for L1 | 18 | Represent the capacity gap when an L1 case arrives and no simulated bed is available. | `TODO(source)` · Link partner ICU availability and transfer or admission-delay data. |
| Hospital status fresh / stale / unverified | 0 / 6 / 15 | Represent uncertainty in older status entries. The hard freshness gate controls eligibility independently of this weight. | `TODO(source)` · Link hospital status logs and the partner-approved verification cadence. |
| Simulated PM-RAHAT designated / lite / non-designated | 0 / 0.5 / 2 | Provide a small scheme-related tie-breaker in the model. | `TODO(source)` · Link verified scheme information and partner intake-time data for this rationale. |
| L1 safeguard operational penalty ceiling | 45 | Reuses the existing L1-to-L3 model penalty as an initial engineering setting. This policy threshold is separate from the ETDC sum. | `TODO(source)` · Link a clinician- and dispatcher-approved exception protocol supported by shadow-mode case review. |

The score adds each penalty to the travel ETA, whose units are estimated road minutes. Zero weights stay zero in percentage tests. Run `npm run evaluate` for the same 500 scenarios with each nonzero coefficient varied individually and all coefficients varied together at −50%, −25%, +25%, and +50%. Read the [measured sensitivity](../evaluation.md#3-penalty-sensitivity) as a calibration question for the shadow-mode pilot.
