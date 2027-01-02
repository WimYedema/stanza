---
keimeno-format: 1
title: "Column widths set on the table"
type: "adr"
decided: "2027-01-02"
items:
  - "B-524"
number: "0221"
packages:
  - "editor"
  - "vscode"
refines:
  - "0012"
  - "0048"
  - "0167"
status: "Accepted"
summary: "The editor draws the `widths` of a table; dragging the border between two columns sets them, and the Properties tab has the percentages and the way back to automatic widths."
topic: "Editor"
---

<!-- keimeno: #0aqbwb62f7 -->
# Column widths set on the table

B-524. Refines ADR 0012 and ADR 0048, in which the `widths` of a table can only be written in its annotation, and ADR 0167, whose Properties tab gets a section. The form of `widths` in the file, and what the DOCX makes of it, stay as they are.

<!-- keimeno: #0pja6p92nz -->
## Context

An author who wants a narrow first column has to open the file and write `widths="20 80"`. The editor does not draw the widths either: a table that has them looks in the editor as if it had none, and differs from its DOCX.

<!-- keimeno: #3zgrp5xqtt -->
## Decision

- **The editor draws the widths** as shares of the table, as the DOCX does. A word that is too long for its column makes the column wider, in both.
- **Dragging the border between two columns** sets their widths. The pointer changes at the border and a line shows it, over the whole height of the table. Only the two columns at the border change, in steps of 1%, and a column keeps at least 4%. The table follows while the border moves. Letting go writes the widths, as one step for Undo; Escape leaves them as they were.
- **Column widths** in the Properties tab has a percentage for each column, with at most one decimal. The columns after the one that changes share the rest in the ratio they had, so that numbers given from top to bottom stay. When the last one changes, the columns before it share the rest. A number that leaves another column less than 1% is not taken, and the section says what the column can have.
- **Automatic** is a table without `widths`, as now: the columns fit their text. The section then has Set widths, which keeps the widths the columns have on the page. Automatic widths goes back.
- **The file** gets percentages that add up to 100, such as `widths="25 45 30"`. Weights written by hand, such as `1 2`, stay until the author changes a width.
- **The column of Stanza's own key** (ADR 0145) is not shown, so it has no border and no number. It keeps a weight in the file, which the DOCX leaves out.

The section comes first for a table, and is under More with the cursor in a cell.

<!-- keimeno: #14m3df6ek4 -->
## Consequences

- Tables that have `widths` look different in the editor after an update, and like their DOCX. No file changes.
- From the keyboard, the widths are set in the Properties tab. The border is for the mouse.
- A view has no widths of its own yet, so its borders cannot be dragged.

<!-- keimeno: #dsycxz0pce -->
## Alternatives considered

- **Widths in centimetres or points.** They would change meaning with the page layout, and the table would no longer be as wide as the text.
- **The column resizing of the editor library.** It keeps pixels in each cell, which the format does not have.
- **A width in the column menu.** One column at a time says little, as the others change with it.
