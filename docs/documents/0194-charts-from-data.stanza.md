---
stanza-format: 1
title: "Charts from data"
type: "adr"
items:
  - "B-185"
number: "0194"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0002"
  - "0102"
  - "0111"
status: "Proposed"
summary: "A `stanza-chart` block draws a bar, line or scatter chart from a set of data, as a figure; Stanza draws the SVG itself, the same in the editor and in every output."
topic: "Format and domain"
---

<!-- stanza: #hd3n7c5a0e -->
# Charts from data

B-185. Refines ADR 0111, since a chart is another way to show a set, ADR 0102, since it is a figure, and ADR 0002, for the licence of a font. What was tried is in `spike-findings`, "A chart in Word".

<!-- stanza: #whyvazs318 -->
## Context

A report often has a few plain charts: costs per quarter, risks per level. Today an author makes one in Excel and pastes a picture, which goes stale. The data is often in the project already, as a set.

ADR 0104 stores the pictures of Mermaid, since only a browser can draw them. A chart follows its data, so a stored picture would be out of date at each change of a record. It has to be drawn at build time, with no browser.

<!-- stanza: #rrdm0cg059 -->
## Decision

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

**The stylesheet gives the look:** `charts: { colors: [accent, muted], text: caption }`, with tokens only and greys by default. Series also differ by pattern or marker, so a chart can be read without colour. A chart has no settings for looks.

**Stanza draws the SVG itself,** in `core`, as a pure function with rounded coordinates, so the same data gives the same bytes. It uses rectangles, lines, circles and text. The width of text is estimated, as for covers (ADR 0099). Bars lie on their side when their labels do not fit below them.

**In the DOCX** the SVG is the picture, with a PNG of the same chart beside it, as a diagram has (ADR 0104). Word desktop shows the SVG, and Word online shows the PNG. Stanza draws the PNG too, from the same shapes, at three times the size. No browser is needed. Its text is in one font that ships with Stanza, so that every machine gives the same bytes. In Word online the text of a chart can therefore be in another font than the document.

**In the editor** the chart is drawn on the page and changes with its data. The Properties tab has its set, kind, fields and filter, as for a view.

<!-- stanza: #3j9qxz88qf -->
## Consequences

- A chart is current at every build. GitHub shows its YAML.
- Stanza gets a small drawer of pixels of its own, a reader of font files and a font. Free fonts mostly have the SIL Open Font License, which ADR 0002 does not name. This ADR allows it, for fonts only.
- Characters that the font does not have are missing in the PNG. A check says so.
- Every kind of chart is code of our own, so the list stays short.

<!-- stanza: #6ec1tq134w -->
## Alternatives considered

- **A chart library, such as Vega-Lite.** Many kinds of chart, but a large dependency with a language of its own, and it needs the size of text from a browser or a canvas.
- **One fixed PNG that asks for a newer Word.** The first idea here. Readers in Word online would see only that, as the product owner found on 2026-12-26.
- **A library that makes the PNG from the SVG.** The usual one, resvg, has the MPL licence in its npm version, which ADR 0002 does not allow, and it needs a font too.
- **An EMF beside the SVG,** the older drawing format of Windows. It is sharp at every size and needs no font or drawer of pixels. It replaces the PNG if Word online shows it well, which is still to be seen.
- **A chart of Word itself.** The reader could edit it, but Word would lay it out in its own way, unlike the editor and the PDF.
- **Sums and averages.** Useful, but then a chart shows numbers that are nowhere in the data. A script can write them as data (B-181).
