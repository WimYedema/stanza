---
keimeno-format: 1
title: "Sorting and filtering a view by hand"
type: "adr"
decided: "2026-12-26"
items:
  - "B-465"
number: "0195"
packages:
  - "editor"
  - "vscode"
refines:
  - "0111"
status: "Accepted"
summary: "A click on a heading of a view sorts it on the page only, until Save to document writes the order and the filter to the view."
topic: "Editor"
---

<!-- keimeno: #qzp8ms926n -->
# Sorting and filtering a view by hand

B-465. Refines ADR 0111, where a view on the page always has the order and the rows of its definition, and only the Properties tab changes them.

<!-- keimeno: #mcs2k8kxxf -->
## Context

A reader of a table of risks wants to see the high ones first, or only the open ones. Today that is a change of the document, made in a form beside the page. The Data Editor sorts and filters from the headings of its columns. The same should work where the table is.

<!-- keimeno: #yn6edjzfne -->
## Decision

- **Sorting.** A click on a heading of a view sorts the view by that column, a second click turns the order round, and a third takes the column out of the sorting. Shift and a click does so for one more column. The first click starts from the order the view has.
- **Filtering.** `▾` in the heading of a choice or a checkbox opens the same filter as in the Data Editor. Other columns have none, since a view filters on those two kinds only (ADR 0111).
- **Only shown.** The document does not change. A line under the table says "Sorted and filtered here only; the document keeps its own order and rows.", with two buttons: **Save to document** and **Reset**. A build and an export use the document.
- **Save to document** writes `sort` and `filter` of the view, as one step for Undo. The Properties tab still changes them at once.
- **How long.** What is shown by hand stays until Reset, until the definition of the view changes, or until the document closes.
- **Groups** stay as they are: the rows are sorted in each group (ADR 0184). The heading of merged cells does not sort. A key-value view has neither control.
- **From the keyboard** the same is done with Sort and Filter in the Properties tab.

The button is not called "Save to view", as B-465 has it, because the document editor has no word for a view (principle 19 of `ux-principles`).

<!-- keimeno: #64ra5pj69e -->
## Consequences

- An author can look at a table in another order without a change in Git.
- The page can differ from the build for a while, and says so.
- A click on a heading, which only selected the view, now also sorts it.

<!-- keimeno: #e6xevy7e8g -->
## Alternatives considered

- **Write each click to the document at once**, as the Properties tab does. One button fewer, but looking at a table would then change the file.
- **Leave the page as it is, and sort only in the Data Editor.** Nothing to build, but an author has to leave the document to look.
