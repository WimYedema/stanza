---
keimeno-format: 1
title: "Notes and warnings"
type: "adr"
decided: "2026-12-17"
items:
  - "B-420"
number: "0157"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "editor"
  - "vscode"
refines:
  - "0001"
  - "0006"
status: "Accepted"
summary: "A note is written as a GitHub alert (`> [!NOTE]`, TIP, IMPORTANT, WARNING, CAUTION) holding paragraphs and lists; the stylesheet has a frame style per kind with a label; the DOCX form is decided by a spike in Word."
topic: "Format and domain"
---

<!-- keimeno: #q0jzx30n3a -->
# Notes and warnings

Backlog item B-420, GitHub issue #43. Refines ADR 0001, which has no block quotes, and ADR 0006, which left a box around paragraphs for later. Decided with the product owner on 2026-12-17, who asked for a shorter way to type one.

<!-- keimeno: #vd29rx973e -->
## Context

Authors want a paragraph or two set apart in a frame: a note, a tip, a warning. Today they use a table of one cell, which then counts as a table in the list of tables and in references. A block quote is not in the dialect (`blockquote-unsupported`). GitHub writes such a frame as an alert, a block quote whose first line names its kind, and shows it as a note; any other Markdown reader shows a quote.

<!-- keimeno: #awzdgvmtx5 -->
## Decision

**In the file**, a note is a GitHub alert: `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]` or `> [!CAUTION]` on its own line, then paragraphs and lists, each line starting with `>` . It is a block of its own, `note`, with a `kind` and blocks, and it can have an ID and a style in its annotation as other blocks do. It holds no headings, tables, figures or other notes. A block quote without a kind stays unsupported for now; a quote is a different thing from a note, and can come later.

**In the stylesheet**, `note-styles` has one style per kind, named after it (`note`, `tip`, `important`, `warning`, `caution`), each with a `border` (width and color token), a `background` color token, `padding`, the `label` that heads it ("Warning"), the character style of the label, and the paragraph style of its text. A kind with no style is drawn with the style `note`. The default stylesheet has all five.

**In the editor**, Insert has Note, with the kind in the Properties tab. Typing `>` and a space at the start of a paragraph, as `-`  starts a list (ADR 0128), opens a menu of the five kinds under the cursor, Note first: Enter or a click makes the paragraph a note of that kind, as one step that Undo takes back. Escape, or typing on, closes the menu and leaves `>`  as text, so "> 100 users" is not stopped. The file keeps the alert form, so `> [!WARNING]` written by hand or pasted is a note.

**In DOCX**, either a table of one cell in a table style of its own, left out of the list of tables and with its row kept whole, or paragraphs with borders and shading. A spike in Word desktop, Word online and LibreOffice decides which keeps the frame whole across a page break and reads best, before the exporter is built.

<!-- keimeno: #qztkrf5smp -->
## Consequences

- A note is not a table, so it is not numbered, listed or referred to as one.
- On GitHub a note looks like a note; elsewhere it reads as a quote, which is a fair fallback.
- Documents imported from Word keep their one-cell tables; a hint can offer to make one a note (B-416).
