---
keimeno-format: 1
title: "The editor's schema keeps captions and field names in place"
type: "adr"
decided: "2026-12-12"
items:
  - "B-396"
  - "B-397"
number: "0137"
packages:
  - "editor"
  - "css"
refines:
  - "0102"
  - "0118"
status: "Accepted"
summary: "The schema of the editor lets a caption stand only next to its block and holds the name of a record field as an attribute, so no edit can put text where the document has none."
topic: "Editor"
---

<!-- keimeno: #3d3s9rxrz1 -->
# The editor's schema keeps captions and field names in place

Backlog items B-396 and B-397, after B-385 and B-394 in the acceptance test of 0.6.0. Refines ADR 0102, which holds a caption as a block of its own next to its figure or table, and ADR 0118, which edits the list of fields of a record as a form. Decided with the product owner on 2026-12-12.

<!-- keimeno: #3rdzfs5jzy -->
## Context

The editor's content allowed more than a Stanza document. A caption was a block that belonged to the figure or table next to it, by its position, so an edit could put a paragraph between them. The name of a record field was text hidden behind its label, and a chosen value text hidden behind its control, so the cursor could reach them. Each way in was closed with a guard of its own: a key, a filter of transactions, a move of the cursor. The acceptance test found two more ways in, and paste, drag and undo were never covered.

<!-- keimeno: #20d3fxacyn -->
## Decision

The schema of the editor holds what the document allows, so that ProseMirror refuses the rest for every edit.

- **Captions.** A caption above its block and a caption below it are two node types. The content of the document lets a caption stand only right before or right after a figure, table or view. An edit that would come between them, or leave a caption behind, is not made. The editor never makes up a figure, table or view to fit an edit.
- Delete, Backspace, cut and copy of a selected figure, table or view take its caption along, and so does Delete table.
- **Record fields.** In a document whose type has records, the list of fields under a record's heading is a node of its own, and each line a node with the field's name as an attribute. A typed value is the text of the line; a chosen value, from a list or a check box, is an attribute with no text. A list whose lines are not all `name: value` stays a list, and the checks report it. The editor turns a list into fields and back as headings become records or stop being ones, and when the type's records are known.
- Enter in a field goes to the next field, or after the list. Backspace in an empty field removes its line.

Nothing changes in the file.

Considered: one guard for all hidden text, which keeps the cursor out and refuses changes there. Not chosen: every way of editing would still have to pass through it, and what it missed would be found by the next test. Also considered: a node that wraps a block and its caption. Not chosen: it moves every figure and table a level down, which most of the editor counts on.

<!-- keimeno: #7ce3vp5hyr -->
## Consequences

- The guards of B-385 and B-394 and the filter of field names go; Enter on a selected block still puts its paragraph after the caption, where the schema allows it.
- Typing over a selected figure with a caption does nothing; Delete removes it.
- The top-level index of a block still counts a caption as a node of its own.
