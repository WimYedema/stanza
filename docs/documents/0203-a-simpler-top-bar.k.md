---
keimeno-format: 1
title: "A simpler top bar"
type: "adr"
decided: "2026-12-27"
items:
  - "B-521"
number: "0203"
packages:
  - "editor"
  - "vscode"
refines:
  - "0029"
  - "0105"
  - "0200"
status: "Accepted"
summary: "The top bar has one insert group, with the menus Table, Figure and Other; the lists are icons, Code block is in the block list, and the Style editor and Data editor are in the More menu."
topic: "Editor"
---

<!-- keimeno: #jm992pp64r -->
# A simpler top bar

Refines ADR 0105, whose bar holds the insert group and the two editors as buttons, ADR 0029, whose block list has no code block, and ADR 0200, for its normal buttons. Decided with the product owner on 2026-12-27 from two mock-ups.

<!-- keimeno: #7mtt05thmv -->
## Context

In a wide editor the bar has 21 controls of one weight, eight of which insert something. In an editor of 750 px those eight are all in one menu, Table and Figure too. A figure is an image or a diagram, and will be a chart as well, each with a button of its own.

<!-- keimeno: #nytzymnnf2 -->
## Decision

From left to right:

- **The block list**, with Code block after the headings, since it is a kind of block. Paragraph makes a paragraph of it again.
- **B, I, code and Link**, as they were.
- **The four list buttons**, as icons. Their names are in the tooltip and for a screen reader.
- **Insert:**, the name of a group with three menus. **Table** has an empty table and the lists of the project. **Figure** has Image… and Diagram…, and later a chart. **Other** has Note, Break, the kinds of contents, and the forms. New Risk, or what the records of the section are called, stays a button after them.
- **Export DOCX** at the right, and **⋯**, which always has the Style editor and the Data editor.

**When the bar is narrow,** Export DOCX folds first, then the insert group into one menu, Insert, with the same entries under the same names, then the lists.

**From the keyboard** Tab stops at the bar once, on the control that had the focus last. Left and Right go along what can be used, and Home and End go to the ends. Up and Down stay with the block list, and Down opens a menu.

The buttons for a table, figure, diagram or view (ADR 0200) do not change. Image… and Diagram… always insert; a selected figure is changed with its own buttons.

<!-- keimeno: #xj8bqm2vsq -->
## Consequences

- The bar has 14 controls, in a little over half the width.
- A figure, note or break is one click further away, and so are the two editors.
- Left and Right no longer change the block list while it is closed.

<!-- keimeno: #1f7cgeg9f9 -->
## Alternatives considered

- **One Insert menu with everything.** The shortest bar, with as many clicks, but the list is long, and Table and Figure are out of sight.
- **Insert as a third menu beside Table and Figure.** They insert too, so the name says too little.
