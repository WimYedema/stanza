---
keimeno-format: 1
title: "Width of the label column"
type: "adr"
decided: "2026-12-24"
items:
  - "B-236"
number: "0182"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0012"
  - "0089"
  - "0113"
  - "0118"
status: "Accepted"
summary: "A table style may set `label-width`, the width of the label column of a table of labels and values: `auto`, the default, from the longest label, or a percentage or points."
topic: "Stylesheet and pages"
---

<!-- keimeno: #4vv01svfjs -->
# Width of the label column

B-236. Refines ADR 0012 (table styles), ADR 0089 (cover tables), ADR 0113 (forms) and ADR 0118 (properties under a heading), which say nothing about the width of the labels.

<!-- keimeno: #xt1dkmzvpw -->
## Context

Stanza draws four tables of labels and values: a form, a key-value view, the properties under a heading, and a table on a cover or in a title block. In the DOCX each splits its two columns evenly. Labels are short and values are long, so half the labels' side is empty and the values wrap. On a cover, where rows have a fixed height, a value that wraps can be cut off. The editor draws the labels of properties at 30%, so there it also differs from the DOCX.

<!-- keimeno: #fdnfytjm75 -->
## Decision

**A table style may set `label-width`**, for every table of labels and values in that style:

```yaml
table-styles:
  table: { label-width: auto }
  cover-facts: { label-width: 90 }
```

- `auto` fits the longest label. It is the default, also for a stylesheet without the property.
- A percentage, such as `25%`, is a share of the table. A number is points.
- It has no effect on other tables.

**How `auto` is worked out.** The number of characters of the longest label, times 0.55 of its font size, plus the cell padding. The result is at least 15% and at most 40% of the table; a longer label wraps. It is an estimate, as in ADR 0099: no font is measured, so the editor and the DOCX agree and the output stays the same everywhere.

**Which labels count.** For the properties under headings, all labels of the record type, so that every record has the same width. For the other tables, the labels in the table.

**A form with `widths` in its annotation** (ADR 0048) keeps them.

The style editor shows it in the panel of a table style as "Label column", with Automatic, Percent and Points.

<!-- keimeno: #tdjpp8yr8e -->
## Consequences

- Documents with these tables look different after an update, without a change to a file. This is meant: the even split was never chosen.
- An estimate can be too wide for narrow letters. A stylesheet that needs an exact width sets one.
- The warning for cover text that does not fit (ADR 0099) uses the real width of the values, so it is right more often.

<!-- keimeno: #vrb1x74dha -->
## Alternatives considered

- **Leave the width to Word**, which fits columns to their content. The editor cannot show it, and Word, LibreOffice and Word online each do it differently.
- **Keep the even split as the default.** No document would change, but every author would have to find the property first.
- **A width per table in the document.** The `widths` of an annotation can do that for one form already; this is about all of them at once.
