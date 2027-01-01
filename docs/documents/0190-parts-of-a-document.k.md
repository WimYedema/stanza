---
keimeno-format: 1
title: "Parts of a document"
type: "adr"
decided: "2026-12-25"
items:
  - "B-127"
number: "0190"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0011"
  - "0016"
  - "0117"
status: "Accepted"
summary: "The stylesheet names the parts of a document, such as preface, main text and appendices, each with its own heading numbers, page numbers and page template; a break with the name of a part starts it."
topic: "Stylesheet and pages"
---

<!-- keimeno: #xrd0tst87p -->
# Parts of a document

B-127. Refines ADR 0011, which numbers all headings of a document in one way, ADR 0016, where a document has one page template, and ADR 0117, which has breaks. The research is in `spike-findings`, "Parts of a document".

<!-- keimeno: #0zfc88j8q7 -->
## Context

A report often has a preface before its main text and appendices after it. Readers expect appendices to be A, B and C, with A.1 inside them, and long reports number the pages of the preface with i, ii, iii. In Word this takes a second list of heading levels, a section break, and headers that are no longer linked to those before them. In the questions people ask, the same things go wrong: the letter does not carry on into A.1, a figure in an appendix takes the number of the last chapter, and nobody can see where a section starts or what it is linked to.

The other tools that write from text have the author name the part, and derive the rest from the name.

<!-- keimeno: #6wns3h50w7 -->
## Decision

**The stylesheet names the parts.**

```yaml
parts:
  preface: { headings: none, page-numbers: roman }
  main: { page-numbers: restart }
  appendices: { headings: letters, label: Appendix, page-template: appendix }
```

- **`headings`** is how level 1 is numbered: `numbers` (the default), `letters` or `none`. The levels below follow it, `A.1`. The numbers start again in each part. Which heading styles are numbered stays the choice of `numbered` (ADR 0011).
- **`label`** is written before the number of a level 1 heading, "Appendix A", and is a word that a typed reference knows (ADR 0135). A reference shows the number alone, as ADR 0133 has it.
- **`page-numbers`** is `continue` (the default), `restart` or `roman`, which also starts again.
- **`page-template`** gives the part its own margins, header and footer. Left out, it is that of the document.

**A break with the name of a part starts it.** The file has the break that it has today, with the name as its style:

```markdown
<!-- stanza: .appendices -->
***
```

- The text before the first part break is `main`. A document without part breaks is as today, whatever the stylesheet has.
- A part starts on a new page, so a part break draws nothing of its own in the DOCX.
- A part break may stand before a heading, at the start of the document and at the end of a section, where another break is reported and dropped (ADR 0117).
- A name is a part or a break style, not both. A part that comes twice is an error; the order is free.

**In the editor** the Break menu lists the parts under the breaks. A part break is a line across the sheet with the name of the part, as "New page" is (B-419). The path at the top starts with the part.

**Captions and the table of contents follow.** Where captions are numbered per chapter, a figure in appendix A is Figure A.1; otherwise the numbers run on. The table of contents shows the headings of a part with their own numbers.

**In the DOCX** each part is a section of Word.

<!-- keimeno: #th8t0dazqf -->
## Consequences

- An author adds appendices with one break, and turns a chapter into an appendix by moving it below that break.
- The numbers of a document change when a part is put into it. References follow, since they are computed.
- One document still has one cover. A page for a part, such as one that says "Appendices", is left for later: a heading in a style of its own does it for now.
- Parts across the documents of a project are left to the item on numbering across a project.

<!-- keimeno: #wdc4cp4sk5 -->
## Alternatives considered

- **A heading in a style of a part starts it.** The first idea in B-127. The part would hang on one heading, and moving or deleting that heading would change the numbers of all that follows. A preface has no such heading.
- **A setting on each heading, as Asciidoctor and Quarto have.** Each appendix needs it, and one that is forgotten is numbered as a chapter.
- **A document per part.** Quarto has this for books. A report with one page of appendix would be two files.
- **Fixed parts, with no names in the stylesheet.** Fewer choices, but no way to have annexes beside appendices, or the names in another language.
