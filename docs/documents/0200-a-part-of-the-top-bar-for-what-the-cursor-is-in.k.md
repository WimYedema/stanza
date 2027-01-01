---
keimeno-format: 1
title: "A part of the top bar for what the cursor is in"
type: "adr"
decided: "2026-12-26"
items:
  - "B-499"
  - "B-500"
  - "B-501"
number: "0200"
packages:
  - "vscode"
refines:
  - "0105"
status: "Accepted"
summary: "In a table, figure, diagram or view the middle of the top bar shows the buttons of that thing; a switch, Text and Table, goes to the normal buttons and back, and the rest of the bar stays."
topic: "Editor"
---

<!-- keimeno: #5s0x7dh6hj -->
# A part of the top bar for what the cursor is in

B-499, B-500 and B-501. Refines ADR 0105, whose top bar adds the table buttons at the end when the cursor enters a table. Worked out with the product owner on 2026-12-26.

<!-- keimeno: #w0sfarsj5n -->
## Context

With the cursor in a table, seven buttons come into the bar. In an editor of 1,600 px, Reference, Export DOCX and the two editors leave it for the More menu; in one of 740 px the seven are in that menu themselves. Nothing says that the bar now belongs to the table. With a figure or a view selected, most of the bar is disabled and nothing in it is about the figure or the view.

<!-- keimeno: #3sfxgh8ph5 -->
## Decision

**The middle of the bar changes, the ends stay.** The block list and the marks at the left, and the document's buttons at the right, keep their place. The middle is the lists and the insert group, or the buttons of what the cursor is in.

<!-- keimeno: #mee6nbnybz -->
| In | Switch | Buttons |
| --- | --- | --- |
| A table | Text, Table | + Row below, + Column after, Group row, Footer row, − Row, − Column, − Table |
| A figure | Text, Figure | Replace image…, Full width, Half width, Alt text… |
| A diagram | Text, Diagram | Edit diagram…, Full width, Half width, Alt text… |
| A view | Text, Table | Unlock or Lock, Columns…, Filter…, Sort…, Open data |

**A switch says which it is.** It stands after the marks, only while the cursor is in one of the four, with the thing's own name chosen. Text shows the normal buttons, and the name goes back. The switch never moves the cursor; the path bar does that.

**The choice is remembered for each of the four.** After Text in a table, every table opens on Text until Table is chosen. It is kept in the state of the webview, as the inspector's is.

**There are never more than two.** None of the four can stand inside another. A list in a cell, or text selected in one, leaves the table's part as it is. A selection that is not within one table has the normal bar.

**No part of their own:** selected text and lists, which come and go too often and whose buttons are in the normal bar; a form, whose rows are fixed; captions, notes and code blocks, which are text.

**The block list keeps one width** and names what is selected: "Table: default", "Figure", "Table of risks".

**When the bar is narrow,** the document's buttons fold first, as now, and then the middle from its end, into the More menu. The switch never folds.

**From the keyboard** the switch is a group of two choices named "Buttons for", and says which is chosen. The change that follows the cursor is not announced.

<!-- keimeno: #0vqq69871k -->
## Consequences

- Adding and deleting a row stay one click away, also in a narrow editor.
- The middle still changes when the cursor enters a table, but as a whole, and with a name.
- A view is called Table here, as in the path bar, though its buttons differ from a table's.
- Columns…, Filter… and Sort… go to their place in the Properties tab, so there is one form for them.

<!-- keimeno: #j0c7rbcegc -->
## Alternatives considered

- **The table's buttons in the Table menu.** The bar would never change, but the buttons used most in a table would be a click further.
- **A second row under the bar.** Nothing is swapped, but the page moves down when the row comes.
- **A part for every kind of block.** A list has two buttons of its own, and selected text none that the bar lacks; the bar would change all the time.
