---
keimeno-format: 1
title: "Design: moving rows and columns"
---

<!-- keimeno: #ck8thbjt5r -->
# Design: moving rows and columns

For backlog item B-462, proposed by the UX designer on 2026-12-24. The product owner agreed to it on the same day, with the three choices at its end, and ADR 0185 records it. It works out what was agreed on 2026-12-23. It builds on ADR 0145 (the column menu), ADR 0166 (Enter and buttons in a table), ADR 0114 (the Data Editor) and ADR 0175 (changing the records of any set).

<!-- keimeno: #537s2s46md -->
## Who and when

An author has a list of actions and wants the urgent ones first, or a table whose last column should come second. Today they cut a row and paste it, and lose their place. Someone else keeps a backlog in sections and wants an item higher in its list.

<!-- keimeno: #m8q1nyb45e -->
## Rows in the document editor

**The handle.** A grip, `⠿`, stands on the left edge of the row under the pointer, and of the row with the cursor. It is in the page, not in the margin, which holds the tag, the hints and the shown keys.

- A click selects the row. Shift and a click selects the rows up to there.
- Dragging moves the row, or all selected rows when it is one of them. A line shows where they land. Escape stops the drag. The page scrolls when the pointer is near its edge.
- Its tooltip: "Drag to move the row (Alt+Up, Alt+Down)".

**The keys.** Alt+Up and Alt+Down move the row with the cursor, or the selected rows, by one. The cursor stays where it was in its cell. A screen reader hears "Row 3 of 8".

**The limits.**

<!-- keimeno: #26j9nq0shg -->
| Where | What happens |
| --- | --- |
| The header row | No handle. A row cannot go above it: "The header row stays first." |
| The first or last row, moved further | Nothing moves, and nothing is said on screen; a screen reader hears "First row" or "Last row". |
| A footer row (ADR 0184) | No handle, and no row goes below it. |
| A group row (ADR 0184) | Moves alone, as any row. The rows under it belong to the group above them then. |
| A form | No handle: its rows are in the order of the type. |
| A view | No handle. Alt+Up says "This table follows its data. Change its order under Sort", with a button that goes there. |
| Another table | A row stays in its own table. |

A move is one step for Undo. In a table of data the rows keep their keys, so references to them still work. A view of the same data without a sort follows the new order.

<!-- keimeno: #gnqhpq22qg -->
## Columns

The column menu gets **Move left** and **Move right**, above the alignments. The width, the alignment and what the column holds move along. The first column has no Move left and the last no Move right. Stanza's own hidden key column is passed over. In a table of data only this table changes: the order of the properties in the type stays.

Dragging a column heading is not in this design.

<!-- keimeno: #nbjg108ysf -->
## Records in the Data Editor

The records of a set get the same handle and the same keys in their list, when the order of the set is the order in its file: rows of a table, records of a data file that Stanza owns, and sections of a document.

- For a section, the whole section moves, with its properties, its text and what is under it.
- A record moves within its document and its group. Moving past the end of a group does nothing, and says "Change its Theme to move it to another group", with the label of the field.
- **A change of the group in the form** moves the record to the end of that group. ADR 0175 refuses it until now. A group without a heading in the document is still refused, with the words it has today.
- While the list is sorted or filtered by hand (B-465) there is no handle, and a line says "Clear the sorting to move records".
- A set of documents has no order of its own, so no handle.

`stanza records set` can then change the group of a record too.

<!-- keimeno: #66htgcmsb1 -->
## Records in the outline

In the project outline of VS Code, a heading of a record can be dragged to another place among the records of its group. It uses the same call. Other headings cannot be dragged yet: moving a chapter is a larger act, and an item of its own if it is wanted.

<!-- keimeno: #3qvdapx4t0 -->
## The files

A move changes only the order of lines in the file. It never changes an ID or a key, and never writes another file.

<!-- keimeno: #50d10q5p0t -->
## The principles

- 5 and 15: the keys are the short way, the handle shows that it can be done.
- 4 and 10: where a row cannot move, the editor says why and what to do.
- 18: one handle, in a table and in the Data Editor.
- 19: "Move left" and "Row 3 of 8" are the author's words.

<!-- keimeno: #d6k347rq03 -->
## Choices for the product owner

1. **Alt+Up and Alt+Down outside a table** do nothing for now. In VS Code they move a line; here they could move a paragraph or a list item. Proposed: tables first, and an item for the rest.
1. **A change of the group in the form moves the record at once**, to the end of the new group, without a question; Undo takes it back. Proposed, since that is what the change means.
1. **Dragging in the outline is for records only.** Proposed, as above.
