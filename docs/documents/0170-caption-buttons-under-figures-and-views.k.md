---
keimeno-format: 1
title: "Caption buttons under figures and views"
type: "adr"
decided: "2026-12-23"
items:
  - "B-461"
number: "0170"
packages:
  - "editor"
  - "vscode"
refines:
  - "0166"
  - "0167"
status: "Accepted"
summary: "A selected figure or view without a caption has + Caption under it, as a table has, and the Caption section of a table, a figure and a view is under More in the Properties tab."
topic: "Editor"
---

<!-- keimeno: #tah9rvc173 -->
# Caption buttons under figures and views

Refines ADR 0166, which puts "+ Caption" under a table only, and ADR 0167, whose design puts Caption in the First band for a figure, a view and a table without a type. The product owner asked on pull request #145 that the three kinds be the same.

<!-- keimeno: #pthfmw4sba -->
## Context

A table, a figure and a view each take a caption that numbers them and puts them in a list. After B-459, a table adds one from the button under it, and a figure or a view only from the Properties tab or the Insert menu. One kind of thing should have one way in (principle 18). With the button under the block, the tab's Caption section repeats the same action, further from the block (principles 1 and 5).

<!-- keimeno: #6wgbr4m6vv -->
## Decision

- A figure or a view at the top level, selected and without a caption, has **+ Caption** under it, in the look and with the title of the table's: "Add a caption". It adds the caption where the stylesheet draws captions of its kind and puts the cursor in it, as Insert caption does.
- A figure or a view with a caption has no button, as a table with one has none.
- In the Properties tab, the **Caption** section of a table, a figure and a view is under More, for every table. It still says what a caption does and goes to the caption.

<!-- keimeno: #7g2hcfxdkc -->
## Consequences

- The three kinds add a caption the same way, next to the block.
- Enter in an empty caption removes it only for a table (ADR 0166). A figure's or a view's empty caption stays until it is deleted, as before.
