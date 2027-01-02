---
keimeno-format: 1
title: "Enter and buttons in a table"
type: "adr"
decided: "2026-12-21"
items:
  - "B-459"
number: "0166"
packages:
  - "editor"
  - "vscode"
refines:
  - "0117"
  - "0160"
status: "Accepted"
summary: "A table has + Row, + Column and + Caption under it while the cursor is in it; Enter in a cell goes down a row and makes one at the end; Enter in an empty row leaves the table; an empty row goes when the cursor leaves it."
topic: "Editor"
---

<!-- keimeno: #6wqdynsp6z -->
# Enter and buttons in a table

Backlog item B-459. Refines ADR 0117, under which Enter in an empty cell does nothing, and ADR 0160, under which + Column adds after the cursor. Tables work like lists and the properties of a record: Enter moves on, and the buttons to add come under the list. Worked out with the product owner on 2026-12-21, who asked for "+ Caption" and for empty rows to go, and accepted it on the same day.

<!-- keimeno: #h09jmy43hm -->
## Context

In a table, Enter splits the paragraph of the cell, also in a column of numbers or dates, where a second paragraph means nothing and the author wanted the next row. Enter in an empty cell does nothing, so the keyboard gives no way out of a table. + Row and + Column are in the Table menu of the toolbar only (B-448). The properties of a record have their buttons under them, and Enter there goes to the next line, then after the list (ADR 0148).

<!-- keimeno: #53kkfbsq9c -->
## Decision

- **Buttons.** While the cursor is in a table, three buttons stand under it: "+ Row" (Add a row at the end), "+ Column" (Add a column at the end) and "+ Caption" (Add a caption), the last only when the table has none. "+ Row" writes the next key and puts the cursor in the first cell to fill in (B-393, B-404). "+ Column" on a table of data adds a property, as ADR 0160 says, after the last one. "+ Caption" adds the caption where the stylesheet draws it, and puts the cursor in it. A form shows only "+ Caption" (ADR 0113). The Table menu keeps + Row and + Column after the cursor, and the buttons that delete.
- **Going down.** Enter goes to the same column in the next row; in the last row it adds a row, as "+ Row" does; from the header row it goes to the first body row. In a cell that holds text alone, Enter goes down at once: a column of a table of data whose property is not rich text. In a cell of rich text, Enter starts a new paragraph, and Enter in an empty paragraph removes it and goes down, as Enter in an empty list item leaves the list. The cells of a table without a type are rich text (ADR 0048).
- **Enter in an empty row** removes the row and leaves the table: to the caption when it is drawn below the table, else to the paragraph after the table, made when there is none. A row is empty when no cell holds text the author wrote; a key that Stanza wrote does not count.
- **Enter in an empty caption** removes it: from a caption above, the cursor goes to the first cell; from one below, to the paragraph after the table.
- **An empty row goes** when the cursor leaves it, and Undo brings it back. Not the header row, the only body row, or the rows of a form or a view.
- Tab is unchanged.

<!-- keimeno: #yr83p7g6kh -->
## Consequences

- An author writes a table from the keyboard without the mouse, with no key to learn but Enter: in a table of data, type, Enter, type, and Enter twice to leave; in a plain table one Enter more per cell, as in a list.
- A table with rows to fill in by hand loses them in the editor. That is another purpose: a fill-out area, a cell marked as space to fill in and so not empty, is an item of its own (B-460).
- An existing document with empty rows keeps them until the cursor passes through one.

<!-- keimeno: #pt82c820y6 -->
## Alternatives considered

- **Shift+Enter for a new paragraph in a cell, Enter always down.** A key to learn, and a plain table would lose the paragraphs and lists it can hold unless the author knew it.
- **Enter makes an empty caption on the way out.** The caption of a table is drawn above it by default, so Enter would jump up, and an empty caption would number the table and change every later number while the cursor passed. "+ Caption" adds one when it is wanted.
- **Remove only the empty rows that Enter made.** A table holds data, not space to fill in; an empty row says nothing, and in a table of data it fails its check. Space to fill in by hand gets a way of its own.
