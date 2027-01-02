---
keimeno-format: 1
title: "Word cross-references become references"
type: "adr"
decided: "2027-01-02"
items:
  - "B-353"
number: "0220"
packages:
  - "import-docx"
  - "project"
refines:
  - "0043"
  - "0045"
status: "Accepted"
summary: "The Word import makes a cross-reference to a heading or to the caption of a table a reference, and puts the caption in the table."
topic: "Word import"
---

<!-- keimeno: #jxna7sc9jx -->
# Word cross-references become references

B-353. Refines ADR 0043, which keeps a link inside the document as its text, and ADR 0045, by which the importer assigns no IDs.

<!-- keimeno: #pwsm5fs3s4 -->
## Context

Word writes a cross-reference as a field that points at a bookmark. The import kept the text that the field shows, so every reference in a Word document became plain text. Stanza has links to headings (ADR 0068) and references that show a number (ADRs 0102, 0133).

The caption of a table became a paragraph with a typed number, "Table 1: Results", while in Stanza the table holds its caption and gets its number. A number reference needs that caption.

<!-- keimeno: #1krg2h11sm -->
## Decision

- **A reference to a heading** becomes a link with the same text. When the field shows the number of the heading it becomes a number reference, if the project numbers that heading. Otherwise the number stays as the text of the link, and the report says so. A link inside the document to a heading becomes a link too.
- **The caption next to a table goes into the table**, without its label and number. A paragraph is such a caption when a `SEQ` field numbers it and its label names a table, as in "Table" or "Tabel". Between two tables it goes with the side where the other captions of the document are, and above the table when that is not known.
- **A reference that starts with the label and number of that caption**, "Table 1", shows the number that Stanza gives. Text after it stays. A reference to only the text or only the number of the caption becomes a link.
- **All else keeps its text, with a line in the report**: a reference to another paragraph or to the caption of a figure, a page number, and other fields, such as a date.
- **The host gives the importer IDs** for the headings and tables that references lead to, and the stylesheet of the project, which says what is numbered.

<!-- keimeno: #f1x3x8g7rf -->
## Consequences

- The caption of a figure stays a paragraph, since the import puts a placeholder where the image was.
- A table without a header row becomes paragraphs (ADR 0046), and its caption stays one.
- The numbers can differ from those in Word, as Stanza counts only tables with a caption. The references then follow the new numbers.

<!-- keimeno: #eacb3v9wx3 -->
## Alternatives considered

- **Leave the caption a paragraph and make references to it links.** The number would be typed text, wrong after the first change.
- **Always make a heading number a number reference.** Where the project does not number the heading, that is an error in the new document.
