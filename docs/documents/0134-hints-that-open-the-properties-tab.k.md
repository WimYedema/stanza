---
keimeno-format: 1
title: "Hints that open the Properties tab"
type: "adr"
decided: "2026-12-10"
items:
  - "B-360"
number: "0134"
packages:
  - "core"
  - "editor"
  - "vscode"
refines:
  - "0132"
  - "0127"
status: "Accepted"
summary: "A hint whose conversion writes `stanza.yaml` (Create records, Add field) opens the Properties tab at that action instead of converting; the author confirms there."
topic: "Editor"
---

<!-- keimeno: #vrhaqdtt0w -->
# Hints that open the Properties tab

Backlog item B-360. Refines ADR 0132, where using a hint is one step that one Undo takes back, and ADR 0127, whose Create data set and Add field are in the Properties tab. Decided with the product owner on 2026-12-10.

<!-- keimeno: #h6eyrfsdg2 -->
## Context

Authors make records by hand before they know Stanza has them: a heading "B-1: First item", or `name: value` lists under headings. Create data set and Add field (ADR 0127) turn them into records, but only an author who looks in the Properties tab finds them. Both write `stanza.yaml`, ask for something (a name and a key prefix, or the type of a field) and say what they will change. One Undo does not take them back, and Add field is never done on its own, so that a typo does not become a field.

<!-- keimeno: #mh2z5j004k -->
## Decision

<!-- keimeno: #9n3qv7ckxz -->
### A hint that opens

A hint's conversion may be to **open the Properties tab** at an action, in place of changing the document. Its menu item says so ("Create records…"), and using it selects the block, shows the inspector at the Properties tab and puts the focus on the action, with its defaults filled in and its line on what it changes. Nothing is written until the author uses the action there. Dismissal, the margin button and which blocks get a hint stay as ADR 0132 has them.

<!-- keimeno: #5kq8c0vw2m -->
### The record hints

The detectors are in `core`, and read the blocks, whether the document has a type, and the field names of its record type when it has records:

- **Create records**, in a document without a type: on a heading that starts with a key of the form of ADR 0126 ("B-1: First item"), or on a heading of a level where two or more headings are each followed by a list of `name: value` lines only. One hint per level, on the first such heading that was touched, or whose list was. It opens Create data set.
- **Add field**, in a document with records: on the list of fields of a record that has a line naming no field of its type ("Add field size", or "Add fields" for more than one). It opens the record's part of the Properties tab, where each such line has its type and Add field.

<!-- keimeno: #djhxp22cbj -->
## Consequences

- An author who writes records by hand is shown the way to records when they do it.
- A hint is still never in a build, a check or the file; the line that names no field stays a warning of the checks as well.
- A later hint whose conversion needs input or writes outside the document can open the Properties tab the same way.
