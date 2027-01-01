---
keimeno-format: 1
title: "Risk register"
subtitle: "Head office, first quarter of 2027"
---

This register is drawn from data. Its tables are views (ADR 0111): each names a set of records, the fields to show, which records to keep and their order. They are drawn when the document is shown or built, so they are as current as the data. In the editor a view is locked: unlock it to change the records from it (ADR 0191), or change them where they are kept.

The data is kept in three places (ADRs 0108, 0112):

- the risks in `data/risks.yaml`, a file that Stanza owns, writes in its normal form and numbers with `stanza format --assign-ids`;
- the owners in `data/owners.csv`, an export of another tool with `;` between values and `,` for decimals, which Stanza reads and never writes;
- the actions in the table under "Actions" in this document.

<!-- keimeno: #0481nj4f62 -->
# Open risks

The open risks in groups by their impact, the highest first:

<!-- keimeno: #vw4k8p2m7q -->
```keimeno-view
data: risks
fields: [number, title, owner, likelihood, review]
filter: { status: open }
group: -impact
sort: [-likelihood, number]
```

<!-- keimeno: written -->
| Impact | No. | Risk | Owner | Likelihood | Next review |
| --- | --- | --- | --- | --- | --- |
| high | R-001 | The basement floods in heavy rain | Ann Example | medium | 1/3/2027 |
| high | R-002 | The main server fails | Ben Sample | low | 15/1/2027 |
| medium | R-004 | Two of the three accountants leave in the same quarter | Cleo Demo | medium | 1/2/2027 |

<!-- keimeno: .caption -->
The open risks

<!-- keimeno: #3zm53rmewb -->
# One risk in detail

A view with the layout `key-value` shows one record, its fields down the first column:

<!-- keimeno: #vw7c2m9x4a -->
```keimeno-view
data: risks
layout: key-value
fields: [title, owner, likelihood, impact, cost, insured, review, mitigation]
key: 'R-001'
```

<!-- keimeno: written -->
| Risk | The basement floods in heavy rain |
| --- | --- |
| Owner | Ann Example |
| Likelihood | medium |
| Impact | high |
| Cost | 25,000 EUR |
| Insured | Yes |
| Next review | 1/3/2027 |
| Mitigation | Raise the threshold of the basement door and keep sandbags on site. |

<!-- keimeno: .caption -->
Risk R-001

<!-- keimeno: #zvsm9r9nkv -->
# Risks dealt with

<!-- keimeno: #vw2q9x4zbk -->
```keimeno-view
data: risks
fields: [number, title, status]
filter: { status: [mitigated, closed] }
sort: [number]
```

<!-- keimeno: written -->
| No. | Risk | Status |
| --- | --- | --- |
| R-003 | The supplier of the desks goes out of business | mitigated |

<!-- keimeno: #rnfm58tge4 -->
# Owners

The budgets come from the CSV file, written there as `12000,50`; the view writes them as the stylesheet says, with the unit and the two decimals that `keimeno.yaml` gives the field.

<!-- keimeno: #vw5m7r3t8h -->
```keimeno-view
data: owners
sort: [name]
```

<!-- keimeno: written -->
| Name | Team | Budget (EUR) |
| --- | --- | --- |
| Ann Example | Facilities | 12,000.50 |
| Ben Sample | IT | 8,000.00 |
| Cleo Demo | Finance |  |

<!-- keimeno: #s8mph444c1 -->
# Actions

The actions are kept in this table. Its rows are records of the type `action`, and each names the risk it is for.

<!-- keimeno: #ac7k2m9x4b type="action" set="actions" -->
| No. | Action | Risk | Due | Done |
| --- | --- | --- | --- | --- |
| A-01 | Raise the threshold of the basement door | R-001 | 2027-02-15 | no |
| A-02 | Test the takeover by the second server | R-002 | 2027-01-31 | yes |
| A-03 | Write down the closing of the books | R-004 | 2027-03-31 | no |

Action [A-02](#ac7k2m9x4b/A-02) is done: the second server took over in the test. A reference to a row names the table and the key of the row.

The actions still to do, by due date:

<!-- keimeno: #vw8h3j6n2p -->
```keimeno-view
data: actions
fields: [due, title, risk]
filter: { done: false }
sort: [due]
```

<!-- keimeno: written -->
| Due | Action | Risk |
| --- | --- | --- |
| 15/2/2027 | Raise the threshold of the basement door | The basement floods in heavy rain |
| 31/3/2027 | Write down the closing of the books | Two of the three accountants leave in the same quarter |
