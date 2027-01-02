---
keimeno-format: 1
title: "Column alignment in tables"
type: "adr"
decided: "2026-12-17"
items:
  - "B-204"
number: "0154"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0048"
  - "0001"
status: "Accepted"
summary: "A table's column alignment is `align=\"…\"` in its annotation, one of `left`, `center`, `right` or `-` per column, in both forms of a table; the alignment markers of a pipe table are read into it; a column of a number field is right-aligned unless `align` says otherwise."
topic: "Format and domain"
---

<!-- keimeno: #g9jmbf3mn2 -->
# Column alignment in tables

Backlog item B-204. Refines ADR 0048, which keeps what is about the table as a whole in its annotation, and ADR 0001, which reports the alignment markers of a pipe table as not supported. Decided with the product owner on 2026-12-17.

<!-- keimeno: #y7ay1pnbpx -->
## Context

Numbers read best aligned right, and a column of short codes reads best centred, but a table has no alignment: the parser reports the markers of a GitHub pipe table (`---:`) with the warning `table-alignment-unsupported` and drops them. Alignment per cell would be direct formatting, which Stanza does not have.

<!-- keimeno: #8jm1zw5wqw -->
## Decision

**`align` in the annotation**, next to `widths`: one word per column, `left`, `center`, `right`, or `-` for the alignment of the paragraph style. `<!-- stanza: #t3k9x2m7qa align="- right right" -->`. It is about the table as a whole, so it works in both forms of ADR 0048 and does not change when the form does. A count of words that is not the count of columns is an error, as for `widths`.

**The markers of a pipe table** (`:---`, `---:`, `:---:`) are read into `align`, so a table pasted from GitHub keeps its alignment, and `stanza format` writes them as `align` with plain `---` markers. One place holds it, so the form stays canonical. The warning `table-alignment-unsupported` goes.

**Typed tables**: a column of a number field is right-aligned when `align` does not name it, so a table of data needs no `align` for its numbers. B-431 may refine this for numbers with units.

**Out**: the browser CSS gives each cell of the column `text-align`; the exporter sets the alignment of each paragraph of the cells, in one place. The header row follows its column. The column menu of ADR 0145 gets Align left, centre and right, which write `align`.

<!-- keimeno: #94cxedq1yz -->
## Consequences

- A pipe table with markers changes once, at its next format, from markers to the annotation.
- On GitHub, a formatted table shows no alignment, since GitHub does not read the annotation. That is the cost of one place for it; the alternative, the markers for pipe tables and `align` only for the other form, would keep GitHub's view and give two ways to write one thing.
- Justified text in a cell is not offered: it is a paragraph style's choice.
