---
keimeno-format: 3
title: "Word check of release 0.8.0"
---

Every look that is new in 0.8.0 is in this one document. Each section says what to look at, with a letter for each question. An answer such as "1a yes, 1b no" is enough.

<!-- keimeno: #e92rer975c -->
# Group rows and a footer row

<!-- keimeno: #8ngd0n3gk5 align="- right" group-rows footer-row -->
| Item | Cost |
| --- | --- |
| Pumps |  |
| Pump for the north station | 1200 |
| Pump for the south station | 950 |
| Pipes |  |
| Pipe of 40 metres | 310 |
| Total | 2460 |

- 1a: "Pumps" and "Pipes" each go across the whole table, bold on light blue.
- 1b: "Total" is bold on light grey, as the header row is.
- 1c: The costs are aligned right.

<!-- keimeno: #jm1xknha8e -->
# Values with a color, and units

<!-- keimeno: #pm4k8s2x7q type="pump" set="pumps" -->
| No. | Pump | Station | Power | Price | Status |
| --- | --- | --- | --- | --- | --- |
| P-01 | Inlet pump | North | 12.57 | 1200 | running |
| P-02 | Drain pump | South | 8 | 950.5 | broken |
| P-03 | Spare pump | North | 110.4 | 2310 | worn |

- 2a: The three values of Status are green, red and yellow, and no other cell is colored.
- 2b: The decimal marks of Power are in one line, and so are those of Price.
- 2c: The headers say "Power (kW)" and "Price (EUR)", and Price has two decimals in every row.

<!-- keimeno: #91q8qk634h -->
# The same pumps in groups

```keimeno-view
data: pumps
fields: [number, title, power]
group: station
```

<!-- keimeno: written -->
| Station | No. | Pump | Power (kW) |
| --- | --- | --- | --- |
| North | [P-01](#pm4k8s2x7q/P-01) | Inlet pump | 12.57 |
| North | [P-03](#pm4k8s2x7q/P-03) | Spare pump | 110.4 |
| South | [P-02](#pm4k8s2x7q/P-02) | Drain pump | 8 |

```keimeno-view
data: pumps
fields: [number, title, power]
group: { by: station, as: cells }
```

<!-- keimeno: written -->
| Station | No. | Pump | Power (kW) |
| --- | --- | --- | --- |
| North | [P-01](#pm4k8s2x7q/P-01) | Inlet pump | 12.57 |
| North | [P-03](#pm4k8s2x7q/P-03) | Spare pump | 110.4 |
| South | [P-02](#pm4k8s2x7q/P-02) | Drain pump | 8 |

- 3a: The first table has a row "North" and a row "South" across the table.
- 3b: The second table has a first column with one merged cell for North, beside two rows, and one for South.

<!-- keimeno: #04pkcwyjkv -->
# One pump, with its labels

```keimeno-view
data: pumps
layout: key-value
key: 'P-02'
```

<!-- keimeno: written -->
| No. | [P-02](#pm4k8s2x7q/P-02) |
| --- | --- |
| Pump | Drain pump |
| Station | South |
| Power | 8 kW |
| Price | 950.50 EUR |
| Status | broken |

- 4a: The column of the labels is narrow, just wide enough for the longest label.
- 4b: The power reads "8 kW", and the value of Status is red.

<!-- keimeno: #gm91zkzgq3 records="check" set="checks" -->
# Properties as lines

- 5a: Under each of the two headings below, Owner and Status are lines and not a table, with their values in one column.
- 5b: The lines stand close together, with some space before the text under them.

<!-- keimeno: #57hb1a3nxr -->
## C-1: The seal of the drain pump

- owner: Ann Example
- status: broken

The seal leaks when the pump starts.

<!-- keimeno: #qydq11w2gx -->
## C-2: The bearing of the spare pump

- owner: Ben Sample
- status: worn

The bearing runs warm after an hour.

<!-- keimeno: #9js27pb25m -->
# Bold words at the start

<!-- keimeno: .list-terms -->
- **Inlet.** Where the water comes in.
- **Outlet.** Where the water goes out, **never** closed while the pump runs.
- 6a: "Inlet." and "Outlet." are bold and blue; "never" is bold and black.

<!-- keimeno: #xsddt1cjx6 -->
# Capitals

<!-- keimeno: .capitals -->
Keep the valve closed.

<!-- keimeno: .small-capitals -->
Keep the valve closed.

- 7a: The first line is in capitals, the second in small capitals.
- 7b: Give both lines the style Normal: they read "Keep the valve closed.", with one capital. Undo it with Ctrl+Z. (Pasted as text only they are in capitals, which is how Word copies them.)

<!-- keimeno: #7ntteneade -->
# Lines that stand together

<!-- keimeno: .address -->
Example Water Board

<!-- keimeno: .address -->
1 Sample Street

<!-- keimeno: .address -->
Exampletown

- 8a: The three lines of the address stand close together, with space after the last.

<!-- keimeno: #yy15kjpgrq -->
# References that show a value

The drain pump is ![status](keimeno:field:status:pm4k8s2x7q/P-02), and it stands in the station ![station](keimeno:field:station:pm4k8s2x7q/P-02). This document is called ![title](keimeno:title).

- 9a: The text above says "broken", "South" and "Word check of release 0.8.0".
- 9b: Ctrl+click on "broken" goes to the row of the drain pump.

<!-- keimeno: #me99f6btfn .chapter -->
# A chapter on a new page

- 10a: This heading is at the top of a page.
- 10b: Word opened the file without offering to repair it.
