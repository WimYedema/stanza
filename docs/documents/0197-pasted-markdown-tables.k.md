---
keimeno-format: 1
title: "Pasted Markdown tables"
type: "adr"
decided: "2026-12-26"
items:
  - "B-487"
number: "0197"
packages:
  - "editor"
refines:
  - "0023"
  - "0154"
status: "Accepted"
summary: "Pasted lines that are one Markdown table become a table with the alignment of its markers; pasted as plain text they stay lines, and no other Markdown is read."
topic: "Editor"
---

<!-- keimeno: #89zh2vk05q -->
# Pasted Markdown tables

B-487. Refines ADR 0023, where each line of pasted plain text becomes a paragraph, and ADR 0154, which reads the markers of a pipe table from a file only.

<!-- keimeno: #zjtt72abpb -->
## Context

An author copies a table from a README, a chat or the file of another document, and gets a row of paragraphs with pipes in them. There is no way to make a table of these but to type it again. The three parts of a pipe table, a header row, a row of markers and rows, are not something people write for another reason, so the editor can be sure of what is meant.

<!-- keimeno: #ajnz1s1p6d -->
## Decision

- **A table at once.** Pasted lines that are one pipe table become a table, with the alignment of the markers in `align`. There is no question, hint or message: the author sees the table, and one Undo takes the paste back.
- **The whole paste is the table.** Empty lines around it do not count. With other text above or below it, or with a second table, all lines stay text.
- **No text is lost.** A short row gets empty cells. A row with more cells than the header, which GitHub cuts off, makes the lines stay text.
- **Only the table is read.** `**bold**` in a cell stays as it was typed, as in other pasted plain text. `\|` is a pipe in a cell.
- **From VS Code too**, which copies lines with their colors. Lines copied inside the Stanza editor stay lines.
- **Where a table can stand.** In a cell, a caption, code or a field of a record the lines are pasted as text, as before.
- **Paste as plain text**, Ctrl+Shift+V, keeps the lines.

<!-- keimeno: #2mp5kywm0j -->
## Consequences

- An author who wants to show how a pipe table is written pastes it in a code block, or as plain text.
- The editor has a small reader of pipe rows of its own, since it does not depend on `format`.

<!-- keimeno: #3qfjtx359y -->
## Alternatives considered

- **A hint "Make table"** (ADR 0132), as for pasted list markers. Safer where the meaning is in doubt, but here it is not, and it costs a click each time.
- **Read all pasted Markdown.** A larger change: text such as `*` or `#` at the start of a line often means nothing.
