---
keimeno-format: 1
title: "The terms document"
type: "adr"
decided: "2026-12-18"
items:
  - "B-161"
number: "0159"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0158"
status: "Accepted"
summary: "The list of terms lives in a document of its own, `holds: terms` in its front matter: checked and never built, its table always a `stanza-table`, its rows in the order of the glossary; Define term in any document adds to it, and the first one makes it."
topic: "Format and domain"
---

<!-- keimeno: #ekt5pchsxs -->
# The terms document

Refines ADR 0158, where the first Define term made the list of terms a table at the end of the document in hand. In a project of several documents the terms are shared, so one document owned them all, and Define term in every other document could only open it. Decided with the product owner on 2026-12-18.

<!-- keimeno: #mwgnxxd7xh -->
## Context

ADR 0158 lets the list of terms be any set and names a document of its own only as a choice. Define term then works in one document and falls back in the others. Every new term is also a row at the end of one table, so two branches that each define a term conflict.

<!-- keimeno: #vhbqzw9nw1 -->
## Decision

**The terms document.** By default the list of terms is a document of its own, `terms.stanza.md` next to the first document, with `holds: terms` in its front matter and the table of terms as its content. A document with `holds: terms` is checked, and is never built or listed, as a review document is not (ADR 0084). Its fields that the project requires do not apply.

**Define term** in any document adds the term to that table when the list is there, puts a reference to it at the selection, and opens the terms document at the new term. With no list yet, the first Define term makes the terms document, the record type `term` and `terms: terms` in `stanza.yaml`. A message says what was written, with Undo, which takes back the row, the files it made and the reference. A list in a table of the document in hand works as in ADR 0158; a list in sections or in a data file still only opens.

**Always a `stanza-table`.** The tables of a terms document are written as a `stanza-table` whatever their cells hold (refining ADR 0048 for this document), so the first definition of more than one paragraph does not write every row again.

**Sorted by term.** The rows are kept in the order of the glossary: by the term in English collation, then by key. Define term puts a row in its place, also in a table of the document in hand, and `stanza format` sorts the tables of a terms document. The editor does not sort while the author types. Two branches that add different terms then insert at different places, and Git merges them.

**In the build** a use of a term links to the glossary of its document; with no glossary it is plain text, since the terms document has no DOCX to go to.

<!-- keimeno: #810kxmwctm -->
## Consequences

- `holds` is a name of Stanza's own in the front matter; `terms` is its only value.
- Two terms that sort next to each other still conflict, as two edits of one line do.
- A project that keeps its terms elsewhere keeps working; only the first Define term changes.
