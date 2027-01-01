---
keimeno-format: 1
title: "Properties on a heading"
type: "adr"
decided: "2026-12-24"
items:
  - "B-414"
number: "0177"
packages:
  - "format"
  - "core"
  - "vscode"
refines:
  - "0127"
  - "0167"
  - "0176"
status: "Accepted"
summary: "+ New property on a heading of prose gives it and the headings beside it a property at once, with a record type named after the heading above; Set up properties… asks for the names, types and IDs first."
topic: "VS Code extension"
---

<!-- keimeno: #8zg8hgzzxr -->
# Properties on a heading

B-414, task W-15. Refines ADR 0127, whose Create data set is for a whole document; ADR 0167, for what comes first in the Properties tab of a heading; and ADR 0176, for how an author gets records under one section. The screens and words are in `design-properties-on-a-heading`. The product owner agreed to the design and its three choices on 2026-12-24.

<!-- keimeno: #g8c4zxep7b -->
## Context

ADR 0176 lets one section of a document hold records, but only by writing the annotation by hand. An author who wants to give each requirement a priority does not think of a record type. For a table, the column menu is the way in (ADR 0145). Sections had none.

<!-- keimeno: #70909rghrb -->
## Decision

- **+ New property** is in the First band of the Properties tab, on every heading under another heading that is not the document's title. It asks for a name and a type. The headings beside it, under the same one, become records of a new type at once. The section at the cursor gets the line, with the cursor in it.
- **The type** is named after the heading above, as a table's type after its caption. Its properties are those of the `name: value` lines found under the headings, each type guessed from all its values, and the new one. It is a file in `types/`.
- **IDs** are given only when a heading starts with one. The others then get the next.
- **Set up properties…** shows the same plan with everything to change first, and offers a type of the project that has the properties found. It is under More, and the hint of ADR 0134 opens it, now also in a document with a type.
- **Directly under the title** only Set up properties… is there, since the headings beside one another there are chapters of different kinds. In a document without a type it makes a type for the whole document, as in ADR 0127. The title is the first heading, when it is the only one of level 1.
- **The form says before the click** how many sections change and which file is written. A message says it afterwards, with Undo for both files. Undo keeps what the author wrote since.
- On a section that has properties, + New property is the button of the page (ADR 0148).

<!-- keimeno: #cwfr45cpdq -->
## Consequences

- A section becomes a list by saying one thing about one part of it.
- One click changes how the headings beside it are drawn: they lose their numbers, as every record does (ADR 0126).
- A section that starts with a list of another kind gets its lines reported as wrong. The form names those sections before the click.

<!-- keimeno: #1ak14byhwp -->
## Alternatives considered

- - New property under More: quieter, and found only by who looks for it.
- - New property on chapters too: one click would make a record of Background.
- Asking what each section is called in the short form: a question that the author did not come for.
