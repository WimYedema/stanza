---
stanza-format: 1
title: "A glossary is a list of the project"
type: "adr"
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
status: "Proposed"
summary: "The project names one list as its glossary (`glossary: <set>` in `stanza.yaml`), whose record type has a term, a rich-text definition and other forms; Add to glossary adds a term, and a use of a term is a reference to its record, with its definition on hover."
topic: "Format and domain"
---

<!-- stanza: #vmpda04m47 -->
# A glossary is a list of the project

Backlog item B-161, GitHub issue #44. Builds on the data of ADR 0108 and the references to rows of ADR 0121; it needs no model of its own.

<!-- stanza: #epp3py8zqx -->
## Context

Technical documents define their terms and use them throughout. In Word a glossary is a table typed by hand, and nothing ties a use of a term to its definition. Stanza already has lists of records, tables and sections that hold them, and references to a row.

<!-- stanza: #9dn7vp3d8e -->
## Decision

**The glossary is a list.** `glossary: <set>` in `stanza.yaml` names the list of the project that is its glossary. Its record type has a text field `term` as its key or its title, a `rich-text` field `definition`, and may have a list field `forms` for other forms of the term (plurals, abbreviations). A check says when the named list lacks them. A project has one glossary.

**Add to glossary** on a selection in the editor, and in the menu of a word, adds a record with the selected text as its term to the glossary, where it lives: a new row of its table, or a new section (B-413), and puts the cursor in its definition. With no glossary yet, the first use asks for nothing: it makes a table `Glossary` with the three columns at the end of the document and names it in `stanza.yaml`, as Set column types does (ADR 0145), with Undo.

**A use of a term is a reference** to its record (ADR 0121), so it goes to the definition, and the build makes it a link. Hovering it shows the definition, and the Properties tab shows it with the term. Make reference lists the terms as a group of their own.

**Out of this ADR**: making links of the uses automatically, and the checks of deprecated forms (B-147); an index of the pages where a term is used (after B-377).

<!-- stanza: #94hsx2bmeg -->
## Consequences

- A glossary is printed as any table or sections are, so its look comes from the stylesheet with nothing new.
- A term renamed in the glossary keeps its uses when the key is Stanza's own; with `term` as the key, renaming it renames a key, and its uses must be written again.
- The glossary can live in a document of its own, which the other documents refer to (ADR 0073).
