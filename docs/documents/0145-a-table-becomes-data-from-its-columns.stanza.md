---
stanza-format: 1
title: "A table becomes data from its columns"
type: "adr"
items:
  - "B-411"
  - "B-412"
  - "B-430"
number: "0145"
packages:
  - "core"
  - "format"
  - "editor"
  - "vscode"
refines:
  - "0108"
  - "0127"
  - "0134"
status: "Proposed"
summary: "The column menu of a plain table makes it a table of a record type with defaults, or Create data set with questions; Stanza's own key column is hidden in the editor and the DOCX."
topic: "VS Code extension"
---

<!-- stanza: #0m2w39e0ay -->
# A table becomes data from its columns

Backlog items B-411, B-412 and B-430, GitHub issue #67, for release 0.7.0. Refines ADR 0108 (record types, typed tables and Stanza's own keys), ADR 0127 (Create data set, on headings only) and ADR 0134 (hints that open the Properties tab). The product owner set the aim on 2026-12-16: authors use data sets without needing to know it. The product owner chose on 2026-12-16 that the own key moves to the last column, that "Show keys" is per person, drawn in the margin, and that the guess of a choice depends on the size of the table.

<!-- stanza: #1bvrccmn9n -->
## Context

A table becomes a table of a record type only by hand: a record type in `stanza.yaml` whose labels are the headers, `type="…"` in the table's annotation, and an entry of the catalogue. Most tables have no column an author thinks of as a key. A type without a key field gets Stanza's own key, a column `key` that `stanza format --assign-ids` fills with a random value in front of the others (ADR 0108); in the editor, + Row leaves it empty, and the column shows in the editor and in the DOCX.

<!-- stanza: #q7pfsqnwzp -->
## Decision

<!-- stanza: #ekck44bk3v -->
### The column menu

- Each header cell of a table without a type has a menu with what a column can hold: "Values: text", number, date, month, yes or no, a choice of…, a list, a reference to…, and "Required".
- The first choice in it makes the table a table of a record type, at once and without questions:
  - a record type, named after the table's caption, else the heading above it, made unique with a number;
  - a field per column, its name from the header in lowercase words joined by hyphens, its label the header as written, and its type the guess of each column from all its values, as Add field guesses from one (ADR 0127), with a choice when the table has at least four rows, at most half as many different values as rows, and at most twelve of them; the column chosen gets the type chosen;
  - the first column as the key when its values are all there, all different and of the form of a key (ADR 0126), else no key field, so the table gets Stanza's own key;
  - the set `{ source: '<document>#<table id>' }`, and `type="…"` in the table's annotation.
- A line under the table says what was written to `stanza.yaml` and that it was saved, with Undo, which takes back both the table's annotation and the change of `stanza.yaml`. `stanza.yaml` is written as ADR 0127 has it.
- Create data set (ADR 0127) is offered in the Properties tab of a table without a type too, with the name, the fields and the key to change before anything is written, and with the record type whose labels the headers are, when there is one, in place of a new one.
- Both are offered in any document, also one that has a type, since a table's type travels in its annotation.

<!-- stanza: #pn70m9z00v -->
### The hint

A table without a type, with a header row and three or more rows, that is no form and not in a cover, gets the hint "Make data…" (ADR 0132), which opens Create data set in the Properties tab (ADR 0134).

<!-- stanza: #2yj2ynp784 -->
### Stanza's own key is hidden

- The editor and the DOCX do not show the column `key` of Stanza's own key. "Show keys", in the column menu, draws the key of each row in the left margin beside it, as the editor draws the style tags of blocks there (ADR 0105), so that it reads as no part of the document. It is kept per person and changes nothing in the file.
- - Row writes a new own key into the row, as `--assign-ids` does, and a pasted row whose own key the table already has gets a new one.
- `stanza format` writes the column last, not first: a reader of the file or of GitHub tells rows apart by the first column, which should be the author's, and the author's columns stay where they were written.
- The Record section of the Properties tab shows the key, and the list of `@` names a row by its first column that is shown.
- A key field of the type, such as `R-12`, is shown as before: it is a value the author writes and reads.

<!-- stanza: #593309s64s -->
## Consequences

- A table becomes data by saying what a column holds, which is what an author wants from it anyway.
- Most tables made data get Stanza's own key, which no one sees; references to their rows (ADR 0121) work as before.
- Tables of types without a key field that already have the column `key` in front get it moved to the end by `stanza format`, once.

<!-- stanza: #2gr8s8n589 -->
## Alternatives considered

- **Create data set only,** with questions. It asks for a decision the author did not come for; it stays for those who want it.
- **A `hidden` setting on a key field,** so a sequence key can be hidden. Stanza's own key covers the tables with no key of their own; a key the author writes is one they want to see.
- **A key column made by the conversion,** `R-1` to `R-n`. It adds a column the author did not ask for.

<!-- stanza: #jbkf8rrz59 -->
## Open point for the product owner

1. The guess of a choice: at least four rows, at most half as many different values as rows, and at most twelve values? A wrong guess is one choice in the column menu to put right. Proposed: yes.
