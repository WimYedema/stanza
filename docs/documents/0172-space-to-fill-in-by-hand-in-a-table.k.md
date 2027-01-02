---
keimeno-format: 1
title: "Space to fill in by hand, in a table"
type: "adr"
decided: "2026-12-23"
items:
  - "B-460"
number: "0172"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0154"
  - "0166"
status: "Accepted"
summary: "A column of a table can be space to fill in by hand, fill=\"by-hand\" for it in its annotation, as align is: its empty body cells are kept, pass the checks, are drawn as a light area and are as tall as the table style's fill-height in the DOCX."
topic: "Format and domain"
---

<!-- keimeno: #xtvwtyyn89 -->
# Space to fill in by hand, in a table

B-460. Refines ADR 0154, whose `align` is the model for a setting per column, and ADR 0166, under which an empty row goes when the cursor leaves it.

<!-- keimeno: #gx14rdyp4g -->
## Context

A sign-off table has columns that are meant to stay empty in the file: Signature, Date, Initials. People write them on paper. Under ADR 0166 a row with only those columns empty is kept, but a row left wholly blank for a name written by hand goes, and an empty required field fails its check. In the DOCX the empty cells are one line high, too low to sign in. Where a cell is to be filled in is meaning, not looks, so the file has to say it; how tall it is drawn is looks, so the stylesheet says that.

<!-- keimeno: #q7r8cs61we -->
## Decision

- **`fill` in the annotation**, next to `align`: one word per column, `by-hand` for a column to fill in by hand or `-` for one that is not. `<!-- stanza: #t3k9x2m7qa fill="- - by-hand by-hand" -->`. A count of words that is not the count of columns is an error, as for `align`, and so is a word that is not `by-hand` or `-`. Other words are left for later ways of filling a cell. A word per column, not the numbers of the columns, so that the file reads like `align` and a column moved in the editor takes its word with it. It works in both forms of a table (ADR 0048).
- **What it means.** An empty body cell of such a column is space to fill in. It is not empty for ADR 0166: a row whose empty cells are all space to fill in, with at least one of them, is kept, and Enter in it goes down a row as in a row with text. The header row is never space to fill in. A cell of the column that holds text is an ordinary cell.
- **Typed tables.** A column to fill in needs no field of the record type and is not part of the records. When it does name a field, that field's required check passes on an empty cell.
- **Looks.** The table style gets `fill-height`, in points, the least height of a body row that has space to fill in; 28 when it is not set. The DOCX gives such rows that height (at least). The editor and the browser CSS draw a cell to fill in as a light area with no text in it, and the row at that height.
- **The column menu** (ADR 0145) gets "Space to fill in", checked or not, which writes `fill`. Its tooltip: "Leave the empty cells of this column to be filled in by hand, as for a signature."
- Stanza does not draw a line to sign on or any other mark in the cell; a table style that wants one draws it with its borders.

<!-- keimeno: #n8drb9whk5 -->
## Consequences

- A sign-off table is written once, with its blank rows, and keeps them.
- The look of the space is one number in the stylesheet, so all such tables of a project are alike.
- A whole row to fill in, such as a list of attendees, is a table whose columns are all `by-hand`.
- Out of scope: a single cell to fill in, in a column that is not. B-99, cell styles chosen by content, may cover it later.
