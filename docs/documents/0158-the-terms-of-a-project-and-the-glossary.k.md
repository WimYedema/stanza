---
keimeno-format: 1
title: "The terms of a project, and the glossary of a document"
type: "adr"
decided: "2026-12-17"
items:
  - "B-161"
number: "0158"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
  - "vscode"
  - "export-docx"
refines:
  - "0108"
  - "0121"
status: "Accepted"
summary: "The project names one list as its terms (`terms: <set>` in `stanza.yaml`): a term, a rich-text definition and other forms; Define term adds one, and a use of a term is a reference to it; Contents ▸ Glossary draws the terms a document uses, with their definitions."
topic: "Format and domain"
---

<!-- keimeno: #vmpda04m47 -->
# The terms of a project, and the glossary of a document

Backlog item B-161, GitHub issue #44. Builds on the data of ADR 0108 and the references to rows of ADR 0121; it needs no model of its own. Decided with the product owner on 2026-12-17, who asked for a glossary per document of the terms it uses.

<!-- keimeno: #epp3py8zqx -->
## Context

Technical documents define their terms and use them throughout. In Word a glossary is a table typed by hand, and nothing ties a use of a term to its definition. Stanza already has lists of records, tables and sections that hold them, and references to a row.

<!-- keimeno: #9dn7vp3d8e -->
## Decision

**The terms are a list.** `terms: <set>` in `stanza.yaml` names the list of the project that holds its terms. Its record type has a text field `term` as its key or its title, a `rich-text` field `definition`, and may have a list field `forms` for other forms of the term (plurals, abbreviations). A check says when the named list lacks them. A project has one list of terms.

**Define term** on a selection in the editor, and in the menu of a word, adds a record with the selected text as its term to that list, where it lives: a new row of its table, or a new section (B-413), and puts the cursor in its definition. With no list yet, the first use asks for nothing: it makes a table `Terms` with the three columns at the end of the document and names it in `stanza.yaml`, as Set column types does (ADR 0145), with Undo.

**A use of a term is a reference** to its record (ADR 0121), so it goes to the definition. Hovering it shows the definition, and the Properties tab shows it with the term. Make reference lists the terms as a group of their own.

**The glossary of a document** is the block that Contents ▸ Glossary inserts, a `stanza-toc` with `of: terms`, as the lists of figures and tables are. It is drawn as a table of two columns, term and definition, in the order of the alphabet, with the terms the document refers to, in its text, tables and captions, each once. It is computed in the editor and the build, so it is never out of date. Each term in it has a bookmark, so in a document with a glossary its uses link to the glossary, in Word too, and elsewhere to the list of terms. A term that only a definition uses is not in it. In the editor a glossary with no terms says "No terms are used yet"; the build leaves it out.

**Out of this ADR**: making links of the uses automatically, and the checks of deprecated forms (B-147); an index of the pages where a term is used (after B-377).

<!-- keimeno: #94hsx2bmeg -->
## Consequences

- "Glossary" is the author's word for what a document prints; the project's list is its terms, so the two are not confused.
- The glossary's look comes from its table style and the stylesheet, with nothing new.
- A term renamed in the list keeps its uses when the key is Stanza's own; with `term` as the key, renaming it renames a key, and its uses must be written again.
- The list of terms can live in a document of its own, which the other documents refer to (ADR 0073).
