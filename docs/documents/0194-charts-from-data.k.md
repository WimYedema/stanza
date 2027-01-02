---
keimeno-format: 1
title: "Charts from data"
type: "adr"
decided: "2026-12-26"
items:
  - "B-185"
number: "0194"
packages:
  - "core"
  - "format"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0102"
  - "0104"
  - "0111"
status: "Accepted"
summary: "A `stanza-chart` block draws a bar, line or scatter chart from a set of data, as a figure; Apache ECharts draws it without a browser, as SVG with an EMF beside it for Word online."
topic: "Format and domain"
---

<!-- keimeno: #hd3n7c5a0e -->
# Charts from data

B-185. Refines ADR 0111, since a chart is another way to show a set, ADR 0102, since it is a figure, and ADR 0104, which draws its pictures in a browser and keeps them. What was tried is in `spike-findings`, "Charts".

<!-- keimeno: #whyvazs318 -->
## Context

A report often has a few plain charts: costs per quarter, risks per level. Today an author makes one in Excel and pastes a picture, which goes stale. The data is often in the project already, as a set.

Drawing charts well is a lot of work: scales, ticks, legends, labels that collide. So the product owner asked for an existing package (2026-12-26). It has to fit what Stanza is:

- a licence that ADR 0002 allows;
- a build with no browser, since a chart follows its data and a stored picture would be out of date at each change of a record;
- the same bytes for the same data;
- a small download;
- a picture for Word online, which does not show the SVG in a DOCX but the picture beside it.

<!-- keimeno: #cg123hfpex -->
## Decision

**Apache ECharts draws the charts.** It is under Apache-2.0, writes SVG without a page or a browser as a documented use, and is 0.56 MB (0.2 MB compressed) with only the three kinds of chart that Stanza has. It is pinned to an exact version and stays inside a new package, `charts`, which the build and the editor both use. The author never sees its options.

**A chart is a block, and a figure in every other way:** its ID, `alt`, `size`, caption, number and place in the list of figures.

````markdown
<!-- stanza: #c4k8p2m7qa alt="Costs rose each quarter, above plan from Q3." -->
```stanza-chart
data: costs
chart: bar
x: quarter
y: [planned, actual]
```
````

- `chart` is `bar`, `line` or `scatter`. `data`, `filter` and `sort` are as in a view.
- `y` names one or more number fields, a series each. They share one axis, so fields with different units are an error.
- `x` is a choice, text, date or month; for `line` and `scatter` also a number.
- **`y: count`** counts the records per value of `x`. It is the only thing Stanza calculates. Two records with the same `x` in another bar or line chart are an error.
- A record without a value leaves a gap, and the axis of a bar chart starts at zero.

**The stylesheet gives the look:** `charts: { colors: [accent, muted], text: caption }`, with tokens only and greys by default. The series of a line or scatter chart also differ by their markers. A chart has no settings for looks.

**In the DOCX** the SVG is the picture, with an EMF of the same chart beside it, the older drawing format of Windows. Word desktop shows the SVG and Word online the EMF. The product owner saw both on 2026-12-26. ECharts can also draw on a canvas; Stanza gives it one that writes EMF, a small piece of code of our own. It needs no font file and no pixels.

**In the editor** the chart is drawn on the page and changes with its data. The Properties tab has its set, kind, fields and filter, as for a view.

<!-- keimeno: #nceqcaknsa -->
## Consequences

- A chart is current at every build. GitHub shows its YAML.
- Another kind of chart is a choice of what Stanza offers, not a drawing to write.
- A new version of ECharts can change how every chart looks, so it is updated on purpose, as Mermaid is.
- ECharts numbers the names inside an SVG across all charts. Stanza numbers them again per chart, as it does for bookmarks, to keep the bytes the same.
- The width of text is estimated. An EMF places each letter by those widths, so it needs a table of letter widths, or gaps show.

<!-- keimeno: #899mtr5jcr -->
## Alternatives considered

Sizes are minified, then compressed, with what these charts need.

- **Plotly** (MIT, 1.2 MB, 0.4 MB, its basic bundle). It has the most kinds of chart, and its zooming and hovering are its strength, but a DOCX shows neither. It measures its text in a page, so it needs a browser: its own tool for pictures, Kaleido, starts an installed Chrome. In a simulated page the legend was cut off, and the names inside the SVG were different at each run. It could work as Mermaid does, drawn by the editor and stored, but then every change of the data would leave the stored charts out of date.
- **Vega-Lite** (BSD-3-Clause, 0.8 MB, 0.3 MB). It fits too and is the second choice. It is larger, for the same charts.
- **Observable Plot** (ISC, 0.75 MB, 0.25 MB). It needs a simulated page in the build.
- **Chart.js** (MIT). It draws on a canvas only, so there is no SVG.
- **TanStack Charts** (MIT). It first came out in July 2026, too new to build on. It was not tried.
- **Highcharts and ApexCharts.** They have licences of their own, which ADR 0002 does not allow.
- **A PNG beside the SVG,** made by resvg. It works, and its current version has a licence that fits, but the ready-made npm package is an older one under MPL. Stanza would build its own, 1.7 MB, and ship a font. It is the way back if the EMF falls short.
- **Drawing the SVG ourselves,** the first proposal here. No dependency, but each scale, legend and label is ours to get right.
- **A chart of Word itself.** The reader could edit it, but Word would lay it out in its own way, unlike the editor and the PDF.
- **Sums and averages.** Useful, but then a chart shows numbers that are nowhere in the data. A script can write them as data (B-181).
