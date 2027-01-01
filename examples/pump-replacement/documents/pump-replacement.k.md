---
keimeno-format: 2
title: "Pump replacement plan"
---

<!-- keimeno: #eedpbbz3m5 -->
# Why now

The cooling pump in hall 2 is **twelve years old** and lost a fifth of its flow last year. This plan replaces it in one week, in the four steps of ![figure](keimeno:number:rt81s0ddvs). ![Table](keimeno:number:p4v57m6zc3) has the measurements.

> [!IMPORTANT]
> Hall 2 has no cooling on the day of the switch. Plan no test runs on that day.

<!-- keimeno: #rt81s0ddvs alt="Four boxes in a row joined by arrows: order the pump, prepare the foundation, switch over, measure the flow." -->
```mermaid
flowchart LR
  A[Order the pump] --> B[Prepare the foundation]
  B --> C[Switch over]
  C --> D[Measure the flow]
```

<!-- keimeno: .caption -->
The four steps of the replacement

<!-- keimeno: #w37f5rhf2t -->
# Measurements

<!-- keimeno: #p4v57m6zc3 -->
| Month | Flow (m³/h) | Pressure (bar) |
| --- | --- | --- |
| January | 48 | 3.4 |
| June | 43 | 3.1 |
| December | 38 | 2.7 |

<!-- keimeno: .caption -->
Old pump readings

<!-- keimeno: #ykm1sgwvf4 -->
# Risks

The open risks, by impact. The table is drawn from the project's data.

<!-- keimeno: #vw4k8p2m7r -->
```keimeno-view
data: risks
fields: [number, title, owner, review]
filter: { status: open }
group: -impact
sort: [number]
```

<!-- keimeno: written -->
| Impact | No. | Risk | Owner | Review |
| --- | --- | --- | --- | --- |
| high | R-1 | The new pump arrives late | Ann Example | 1-2-2027 |
| high | R-3 | The spare pump fails during the work | Ann Example | 15-2-2027 |
| medium | R-2 | The old foundation is too small | Ben Sample | 18-1-2027 |

<!-- keimeno: .caption -->
The open risks
