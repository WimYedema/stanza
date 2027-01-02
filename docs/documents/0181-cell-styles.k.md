---
keimeno-format: 1
title: "Cell styles for the values of a choice"
type: "adr"
decided: "2026-12-24"
items:
  - "B-99"
number: "0181"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0108"
  - "0111"
status: "Accepted"
summary: "The stylesheet has `cell-styles`, a background and a character style; a choice field names one per value under `styles`, and each cell with that value is drawn in it, in tables, views and properties."
topic: "Stylesheet and pages"
---

<!-- keimeno: #y1pdw37p4d -->
# Cell styles for the values of a choice

B-99. Refines ADR 0108, whose choice fields have values without a look, and ADR 0111, whose views draw them as text.

<!-- keimeno: #s4xmf5wrdq -->
## Context

In a risk register a reader looks for the red cells first. An author of Word colours them by hand, and forgets one when the value changes. Stanza has no colour for a cell at all. The product owner decided on 2026-12-23 that a cell style belongs to a value of a choice field first, and that matching on the text of plain tables comes after it.

<!-- keimeno: #0vpdra10kc -->
## Decision

**The stylesheet says how it looks.** `cell-styles` are named styles, as the others are:

```yaml
cell-styles:
  alarm: { background: red-light, text: strong-text }
  settled: { background: green-light }
```

Each may have a `label`, `based-on`, a `background`, which is a color token, and `text`, a character style. Nothing else: borders and padding are those of the table.

**The record type says what it means.** A choice field names the cell style of a value under `styles`:

```yaml
impact:
  type: choice
  values: [low, medium, high]
  styles: { high: alarm, low: settled }
```

- A cell whose value is `high` is drawn in `alarm`, wherever the field is: a table of data, a view, a form, and the properties under a heading. Only the cell of the value, not its row or its label.
- It is worked out when the document is shown or built. The file keeps the plain text.
- A value without a style is drawn as now, and is not reported: most values need none.
- A field with multiple values is not styled, since one cell then holds several.
- Where properties are drawn as lines (ADR 0180), the value gets the character style and no background.
- The background goes over that of the header column and banded rows. In Word it is the shading of the cell.
- A cell style that the stylesheet does not have is an error in the type, and so is a value that the field does not have.

**Where it is edited.** The data editor has a cell style beside each value of a choice, drawn as it looks. The style editor shows Cell styles as a family of their own.

The stylesheet of a new project has three: `positive`, `attention` and `critical`, with colors that keep the contrast of the text.

<!-- keimeno: #6m0qhxhfvk -->
## Consequences

- The value is always there as text, so nothing depends on the color alone.
- Renaming a value in the data editor takes its style along.
- Matching on the text of a plain table can later name the same cell styles.

<!-- keimeno: #hbdqtc0stp -->
## Alternatives considered

- **Colors in the record type.** Shorter, but a look would then be outside the stylesheet, and a second stylesheet could not change it.
- **The stylesheet names the values**, as `risk.impact.high`. The type would stay without a look, but the stylesheet would then depend on the data of one project and could not be shared.
- **A character style per value only.** No new kind of style, but the color of a whole cell is what people look for.
- **A color for the row.** Asked for less often, and unclear when two fields of a row have a style.
