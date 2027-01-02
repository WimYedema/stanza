---
keimeno-format: 1
title: "A new page starts a new sheet"
type: "adr"
items:
  - "B-546"
number: "0223"
packages:
  - "editor"
  - "vscode"
refines:
  - "0028"
  - "0058"
status: "Proposed"
summary: "Where a style starts a new page, the editor draws the end of one sheet and the start of the next, with footer and header; a page number shows only when it is certain."
topic: "Editor"
---

<!-- keimeno: #gzyegas0ed -->
# A new page starts a new sheet

B-546. Refines ADR 0028, whose text is one sheet, and ADR 0058, whose question of where Word breaks the pages by itself stays open (B-173). Replaces the line "New page" of B-419.

<!-- keimeno: #m0dyycxbzt -->
## Context

A style can start a new page, usually that of a chapter. The editor draws a line there. The product owner expected what the cover already has: the bottom of one sheet, a gap, and the top of the next, with page numbers that follow.

A trial in the document editor showed that this can be done in the one text field. The arrow keys, Shift and the arrow keys, typing and copying all went over the gap as if it was not there. A click on the empty part of a sheet went to the chapter after it.

<!-- keimeno: #0cfds8jf15 -->
## Decision

- **Where:** at each block that has the line now. The first block has none, unless a title block stands before it.
- **The sheet** is as high as the page, also when a chapter has only a few lines, as in Word. While a chapter still fits its sheet, the sheets below stay in place during typing.
- **A chapter of more than one page** stays one long sheet, with one footer at its end, as now. Where Word breaks it is not drawn.
- **Header and footer** are on each sheet. `section` shows the chapter of that sheet, and not the first one of the document.
- **Page numbers** show when they are certain. Other ones are "?", with the dotted line of now and the hint "Word decides this number: it depends on how the text before it fills the pages." In the footer of a sheet this also covers the sheet itself. The total shows when all sheets are certain.
- **Certain** means that the text takes at most two thirds of the sheet, so that it is one page in Word too. The editor draws lines up to a fifth lower than Word does (ADR 0058, B-171). A picture or diagram that is not drawn yet makes its sheet uncertain.
- **Collapsed sections:** the break after a collapsed section stays the line of B-419, so that Collapse All still gives a short list of chapters. A number after one is "?".
- **The mouse:** a click on the empty part of a sheet puts the cursor at the end of the text above it, and a click in the top margin at the start of the text below. A click on the gap does nothing.
- **A screen reader** hears "New page" as a separator. The repeated headers and footers are left out, and Tab does not stop there.

It is a view. No file changes, and the DOCX stays as it is.

<!-- keimeno: #0jdk4578k6 -->
## Consequences

- Documents with short chapters get longer on the screen. The path bar and Collapse All are the quick ways through them.
- In a report with long chapters most numbers are "?". When the editor draws lines as high as Word does (B-171, B-172), the limit of two thirds can go up.
- The marks in the margin, such as those of comments, move when a sheet above them changes its height.
- A list item whose style starts a new page still shows nothing.

<!-- keimeno: #eqjeh3zpnw -->
## Alternatives considered

- **Sheets cut off under the text.** Shorter, but the footer would stand where it never is in Word.
- **Approximate numbers, such as "about 7".** In the trial of ADR 0058 one document got the right number of pages with 91% of its blocks on the right one, and the other got 42 pages for 40. It needs the page model of B-173, and can be added later in the place of "?".
- **The label of now, often "1".** On several sheets it reads as a page number, and a wrong one.
- **A page break put in by hand.** Where a page starts is for the styles (ADR 0117).
