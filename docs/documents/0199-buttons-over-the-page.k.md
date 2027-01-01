---
keimeno-format: 1
title: "Buttons over the page"
type: "adr"
decided: "2026-12-26"
items:
  - "B-498"
number: "0199"
packages:
  - "editor"
  - "vscode"
refines:
  - "0166"
  - "0170"
status: "Accepted"
summary: "The buttons that add a row, a column or a caption stand at the edges of the table, view or figure, over the page, so that nothing moves when the cursor goes in or out."
topic: "Editor"
---

<!-- keimeno: #cammgr00m1 -->
# Buttons over the page

B-498. Refines ADR 0166, which puts + Row, + Column and + Caption under a table, and ADR 0170, which puts + Caption under a figure and a view. What the buttons do, and when they show, stays as it is.

<!-- keimeno: #ma5q96f6y8 -->
## Context

The buttons take a line of the page while the cursor is in the table. All that follows moves down by 22 px, and back up when the cursor leaves. The move comes between pressing the mouse button and releasing it, so a click can land on something else: with the cursor in a table, a click on one row of a view further down chose the row below it.

The product owner asked on 2026-12-26 whether the buttons should be to the side, and agreed to this place for them on the same day.

<!-- keimeno: #d6fkqqtc5r -->
## Decision

**The buttons take no space.** They are drawn over the page, and no text moves when they come or go.

- **+ Row** is a small round **+** in the left margin, on the bottom edge of the table. Its title stays "Add a row at the end".
- **+ Column** is the same **+** just outside the right edge of the table, beside the header row. Its title stays as ADR 0166 and ADR 0160 have it.
- **+ Caption** keeps its words, and is above the top right corner of a table, a view and a figure alike. In a locked view it is to the left of Unlock; in an unlocked one, in the bar that holds Lock.

**The same from the keyboard.** The buttons are in the tab order after the block, in the order row, column, caption, and a screen reader reads their titles, as now.

**In a narrow window** the right margin can be out of sight, and + Column with it. The top bar still adds a column.

<!-- keimeno: #jp2ese20nn -->
## Consequences

- A click lands where the author aimed, and the page on screen has the height it has without the cursor.
- The buttons for a row and a column are a **+** without a word. Its place says what it adds, and its title says it in words.
- The button for a caption can cover the end of a full line above the block, while the block has the cursor and no caption. Unlock does so now.
- The buttons under the properties of a section (ADR 0148) stay in the text. There can be many of them, each with the name of a property, so they do not fit at an edge.

<!-- keimeno: #a65qebqv0v -->
## Alternatives considered

- **All three in the right margin.** One place, but out of sight in a narrow window.
- **Always keep a line free under a table.** Nothing moves, but the page then shows a space that the document does not have.
- **Under the table, over the text that follows.** The buttons would cover the line that the author may want to click.
