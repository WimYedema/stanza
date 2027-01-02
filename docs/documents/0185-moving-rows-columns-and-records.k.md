---
keimeno-format: 1
title: "Moving rows, columns and records"
type: "adr"
decided: "2026-12-24"
items:
  - "B-462"
number: "0185"
packages:
  - "editor"
  - "project"
  - "cli"
  - "vscode"
refines:
  - "0114"
  - "0145"
  - "0166"
  - "0175"
status: "Accepted"
summary: "Rows move by a handle and Alt+Up and Alt+Down, columns by Move left and Move right in their menu; records in sections move in the Data Editor and the outline, and a change of the group of a record moves it."
topic: "Editor"
---

<!-- keimeno: #379k7r4n5d -->
# Moving rows, columns and records

B-462. Refines ADR 0145, whose column menu gets two actions; ADR 0166, whose keys in a table get two more; ADR 0114, whose list of records gets an order that can be changed; and ADR 0175, which refuses a change of the group of a record. The screens and words are in `design-moving-rows-and-columns`. The product owner agreed to the design and its three choices on 2026-12-24.

<!-- keimeno: #38e3jxq3zj -->
## Context

To put a row higher, an author cuts it and pastes it, and loses the place. The records of a backlog in sections can only be moved as text.

<!-- keimeno: #tbr4tz30gc -->
## Decision

- **Rows** of a table in the document editor have a handle at their left edge, to select and drag them, and Alt+Up and Alt+Down. Selected rows move together. The header row and a footer row stay where they are. A form has no handle, and a view says that its order comes from Sort.
- **Columns** have Move left and Move right in the column menu. The type of a table of data does not change.
- **Records** move in the list of the Data Editor by the same handle and keys, when the order of the set is that of its file: rows of a table, an owned data file, and sections. A section moves whole, within its document and group.
- **A change of the group moves the record** to the end of the new group, at once. A group without a heading in the document is still refused. `stanza records set` does the same.
- **In the outline** the heading of a record can be dragged among the records of its group. Other headings cannot.
- **One call of `project`**, `moveRecord`, beside `changeRecord` and `addRecord`. It takes the set, the record and the record it goes before, or none for the end, and answers as they do.
- A move changes only the order of lines in one file, never an ID or a key.

<!-- keimeno: #gtmrk6z3bx -->
## Consequences

- References to a row or a record still work after a move, since they go by its key.
- A view without a sort shows the new order.
- Alt+Up and Alt+Down do nothing outside a table for now.

<!-- keimeno: #q0z7830tnr -->
## Alternatives considered

- **Dragging the heading of a column.** More to build, and the menu does it; maybe later.
- **Ask before a change of the group moves the record.** The move is what the change means, and Undo takes it back.
- **Drag any heading in the outline.** Moving a chapter is a larger act, and an item of its own.
