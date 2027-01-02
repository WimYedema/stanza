---
keimeno-format: 1
title: "+ Column adds a property to the type"
type: "adr"
decided: "2026-12-20"
items:
  - "B-446"
number: "0160"
packages:
  - "editor"
  - "vscode"
refines:
  - "0145"
status: "Accepted"
summary: "+ Column on a table of data adds a property to its type and the column to the table, as one change with Undo; when other tables or sections use the type, a dialog asks first."
topic: "VS Code extension"
---

<!-- keimeno: #pcxf19z6d1 -->
# + Column adds a property to the type

Backlog item B-446, found by T-10 of the acceptance test of 0.7.0. Refines ADR 0145, which makes a table data from its columns but says nothing of a column added later. The product owner asked on 2026-12-20 for a question first when the type has other uses, and accepted this on that day.

<!-- keimeno: #k70mpxwj8x -->
## Context

The columns of a table of data are the properties of its type, by their labels. + Column added a column that the type does not have, so the table had a column that is no property, and the author had no visible way to add one. A type can be shared: other tables, the sections of a document type, or a file of data can have it, and a property added for one table changes them all.

<!-- keimeno: #dbrnqbxzxj -->
## Decision

- The button + Column, on a table with a type, adds a property to the type, "New column" (a number after it when the type has one of that name), as text, not required, after the property of the column at the cursor. The table gets the column there, with the label as its header and empty cells. The property and the column are one change: the message that says what was written offers Undo, which takes back both, as ADR 0145 has it for making a table data.
- When the table is the only use of its type, this happens at once. When other tables, forms, sections or files of data use the type, a dialog says how many and offers "Add to the type" or Cancel.
- The Properties tab of a table of data has + Column too, which adds the column after the last property.
- The author renames the column by its header, and changes what it holds in the column menu, as for any property.
- On a table without a type, + Column adds a column as before. A form keeps its rows and columns (ADR 0113).

<!-- keimeno: #6p64cvxsyx -->
## Consequences

- A table of data never gets a column that is no property by + Column.
- VS Code's own Undo of the document takes back the column only; the property stays in the type, where it does no harm, as a property no row fills.

<!-- keimeno: #stf8thezz4 -->
## Alternatives considered

- **Always ask.** Most typed tables are made from their own columns and are the only use of their type; a question there asks for nothing the author does not know.
- **A column of the table only.** The column would be no property, which the check then reports.
