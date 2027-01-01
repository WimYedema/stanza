---
keimeno-format: 1
title: "Typing on a selected figure"
type: "adr"
decided: "2026-12-12"
items:
  - "B-399"
number: "0138"
packages:
  - "editor"
refines:
  - "0137"
status: "Accepted"
summary: "Text typed on a selected figure, view or break goes into a new paragraph before it, and before a caption drawn above it; the block stays."
topic: "Editor"
---

<!-- keimeno: #r2n9zrtr7s -->
# Typing on a selected figure

Backlog item B-399. Refines ADR 0137, under which typing on a selected figure with a caption does nothing. Decided with the product owner on 2026-12-12.

<!-- keimeno: #ckdf4tz8g7 -->
## Context

A figure is selected as a whole, by a click or by the arrow keys. Typed text then replaced it, so one key could take a figure away; with a caption, the schema of ADR 0137 refuses the edit and nothing happens, which looks like a fault.

<!-- keimeno: #2q6hh2c7m3 -->
## Decision

Text typed on a selected block that holds no text of its own, a figure, a view, a table of contents or a break, goes into a new paragraph before the block, and the cursor goes after the text. When the block has a caption drawn above it, the paragraph goes before the caption. The block stays.

Enter on such a block already puts a new paragraph after it and its caption (B-385), so the two keys give the place before and the place after.

A selected table is held as its cells, and typing there still goes into them.

<!-- keimeno: #wh5v4tc5by -->
## Consequences

- No key takes a figure away but Delete, Backspace and cut.
- Paste on a selected figure is not changed.
