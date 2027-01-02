---
keimeno-format: 1
title: "Define term in place"
type: "adr"
decided: "2026-12-20"
items:
  - "B-450"
number: "0163"
packages:
  - "project"
  - "vscode"
refines:
  - "0159"
status: "Accepted"
summary: "Define term asks for a short definition in a field under the term, adds the term with it to the terms document, and leaves the author in the document; a use of a term says its definition on hover before the hint to follow it."
topic: "Format and domain"
---

<!-- keimeno: #411fqmk5he -->
# Define term in place

Refines ADR 0159, where Define term added the term to the terms document and opened that document at it, to write the definition there. The acceptance test of 0.7.0 (T-24, T-25) found that this takes the author out of the text they are writing.

<!-- keimeno: #hxvcammks8 -->
## Context

An author defines a term while writing. Opening the terms document breaks that, and the definition is often one short sentence. The hover of a use of a term was also meant to say its definition (ADR 0158), but the hint to follow the link replaced it, so the definition was only in the Properties tab.

<!-- keimeno: #f5yhc7ewb6 -->
## Decision

- Define term, for a list in the terms document or for none yet, opens a small field under the selected term: "Define weir", with room for a short definition on one line. Enter adds the term with that definition to the terms document, or makes that document with it, and makes the selection a reference to it. Escape gives the term up and changes nothing.
- The definition is plain text; it may be left empty. Rich text and a longer definition are written in the terms document, as before.
- The terms document is not opened. The message that says what was added offers Undo, as before, and Open, which shows the term in the terms document.
- A list of terms in a table of the document in hand keeps its way of ADR 0158: a new row, with the cursor in its definition.
- On hover, a use of a term says the term and its definition, and then the hint to follow it with Ctrl+click.

<!-- keimeno: #dhmn6f8zj5 -->
## Consequences

- The author defines a term and goes on writing. The terms document changes on disk and is saved, as before.
- The message `add-term` from the webview gets an optional `definition`.
- No change to the format of documents or of the terms document.
