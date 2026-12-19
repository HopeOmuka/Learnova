# Learnova vs EDF - evaluation summary

Generated: 2026-11-20T08:00:00.000Z
Randomised replications: 40

## Fixed scenarios

| Scenario | Learnova on-time | EDF on-time | Learnova dep. violations | EDF dep. violations |
|---|---|---|---|---|
| Normal workload | 100.0% | 100.0% | 0 | 0 |
| Deadline congestion | 66.7% | 66.7% | 0 | 0 |
| Dependency bottleneck | 75.0% | 50.0% | 0 | 0 |
| Limited availability | 0.0% | 0.0% | 0 | 0 |
| Unexpected change | 100.0% | 100.0% | 0 | 0 |
| Large workload | 100.0% | 100.0% | 0 | 0 |

## Paired comparison across all runs

| Measure | Learnova | EDF | Difference | p-value | Better |
|---|---|---|---|---|---|
| On-time rate | 0.9348 | 0.9269 | 0.0079 | 0.3366 | learnova |
| Weighted tardiness (hours) | 1.2614 | 1.2727 | -0.0113 | 0.9394 | learnova |
| Scenarios whose first recommendation was blocked | 0 | 0.4773 | -0.4773 | 0 | learnova |
| Dependency violations in schedule | 0 | 0 | 0 | 1 | tie |
| Daily workload spread (SD) | 1.2458 | 1.2437 | 0.0021 | 0.7231 | edf |
| Analysis latency (ms) | 3.2768 | 2.8261 | 0.4507 | 0.4967 | edf |

## Closed-loop term simulation

| Blocked-pick cost | Learnova on-time | EDF on-time | p | Learnova blocked | EDF blocked | p |
|---|---|---|---|---|---|---|
| 0 min | 89.0% | 90.2% | 0.0023 | 0.0% | 5.1% | 0 |
| 30 min | 89.0% | 88.4% | 0.214 | 0.0% | 5.7% | 0 |
| 60 min | 89.0% | 87.4% | 0.0733 | 0.0% | 5.9% | 0 |

## Uncertainty calibration (forecast vs harsher reality)

Brier score: 0.035 over 61 forecasts (forecast sigma 0.35, realized sigma 0.8).

- 0.0-0.2: predicted 0, observed 0 (n=0)
- 0.2-0.4: predicted 0, observed 0 (n=0)
- 0.4-0.6: predicted 0.5438, observed 1 (n=6)
- 0.6-0.8: predicted 0.7071, observed 1 (n=7)
- 0.8-1.0: predicted 0.9479, observed 1 (n=48)

## Weight sensitivity

| Profile | On-time | Blocked first | Tardiness |
|---|---|---|---|
| Urgency-heavy | 72.9% | 0.0% | 5.9167 |
| Balanced (default) | 72.9% | 0.0% | 6 |
| Workload-heavy | 72.9% | 0.0% | 5.7708 |
| Dependency-heavy | 74.5% | 0.0% | 5.9375 |
| Deadline-only (EDF) | 73.4% | 0.0% | 5.875 |

## Scalability (median latency)

| Tasks | Learnova (ms) | EDF (ms) |
|---|---|---|
| 10 | 3.33 | 3.59 |
| 20 | 4.6 | 3.98 |
| 40 | 6.9 | 7.28 |
| 80 | 17.25 | 14.37 |
| 160 | 44.97 | 39.84 |

## Notes

- Synthetic in-process evaluation of the prioritisation rule, not a claim of real-world academic improvement.
- Both conditions share the same dependency-aware, deadline-aware scheduler and the same study availability; only the priority rule differs.
- EDF is modelled with urgency weighting only, so it ranks by earliest own deadline and ignores workload, dependencies and bottlenecks.
- On-time means the task was fully scheduled before its own deadline under the stated availability assumptions.
- Randomised scenarios use a fixed seed base so the experiment is reproducible.
- Closed-loop runs pool 3 term seeds x 12 simulated students over 35 days; the only difference between the policies is the ranking rule.
- The blocked-pick cost is an assumption, not a measurement; the three runs show how the conclusion depends on it.
- Calibration forecasts use effort sigma 0.35 but outcomes are generated with sigma 0.8 and 30% lost availability, so a good score is evidence of robustness to a wrong model, not of a perfect model.
