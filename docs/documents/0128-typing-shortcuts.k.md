---
keimeno-format: 1
title: "Typing shortcuts"
type: "adr"
decided: "2026-12-10"
items:
  - "B-332"
  - "B-350"
number: "0128"
packages:
  - "editor"
refines:
  - "0023"
status: "Accepted"
summary: "Typed Markdown characters become lists, headings, code blocks, breaks and marks as they are typed; Backspace straight after takes it back."
topic: "Editor"
---

<!-- keimeno: #3rezmmgzyd -->
# Typing shortcuts

Backlog items B-332 and B-350, proposed on 2026-12-09 after a look at research on how people use word processors, and accepted by the product owner on 2026-12-10. Refines ADR 0023 (editor commands and keys), which has no typing shortcuts. Builds on ADR 0117 (breaks).

<!-- keimeno: #w5ewph5a8e -->
## Context

Authors type `-`  to start a list and `1.`  to start a numbered one, as Word converts them. In the editor these stay text, so the page shows a dash that no list style draws. An author who knows Markdown types `##`  and `**` and gets the characters. The toolbar does what they want, but the typed characters are what they reach for.

<!-- keimeno: #wbz4g7gtbr -->
## Decision

<!-- keimeno: #c4wq1fzk7n -->
### What converts

At the start of a paragraph, on the space after the marker:

- `-`, `*` or `•` makes an item of a bulleted list; `1.` or `1)` an item of a numbered list. In a list item, the marker at the start of an empty item changes the kind of the list.
- `#` to `######` makes a heading of that level, at the top level only.

On Enter, in a paragraph that holds only the characters:

- three backticks, with an optional language after them, make a code block;
- `***` or `---` makes a break (ADR 0117), where a break can stand.

In text, on the closing characters: `**text**` makes strong, `*text*` or `_text_` emphasis, and `` `text` `` code. An opening `_` or `*` must follow a space, punctuation or the start of the block, and the text must not start or end with a space, so `snake_case` and `2 * 3 * 4` stay text.

Nothing converts in a code block or in a heading, except marks in a heading. A list marker converts in a table cell, since a cell holds lists (ADR 0048).

<!-- keimeno: #j9g5bvmfsy -->
### Through the commands

Each conversion deletes the typed characters and runs the command of ADR 0023 (`toggle-list`, `set-heading`, `toggle-code-block`, `insert-break`, `toggle-mark`) as one step. A command that is refused, such as a mark the style does not allow, leaves the typed characters, and the notice of ADR 0023 says why. So the shortcuts and the toolbar always agree.

<!-- keimeno: #r2c6ehw4z8 -->
### Taking it back

Backspace straight after a conversion, with no other change between, puts back the typed characters, including the space or the closing characters, as text. Undo, which is in the host (ADR 0022), does the same: the editor sends the typed characters and the conversion to the host as two edits, so Undo takes back only the conversion.

Only typing converts. Paste, drag and drop and composed input (an input method) do not; pasted list markers are B-351.

<!-- keimeno: #qazz5ag90p -->
## Consequences

- The editor gets input rules, from `@tiptap/pm/inputrules`, which the editor already depends on. No dependency is added.
- An author who knows Markdown types what they know, and one who does not gets what Word gives.
- A dash or a hash at the start of a paragraph needs Backspace once to stay text.

<!-- keimeno: #2kzv8p7qhx -->
## Alternatives considered

- **A setting to turn them off,** as Word has. Backspace takes back each one, and a setting is one more thing to explain. It can come later if authors ask.
- **A hint instead of a conversion** (B-330). The result is certain here, so a hint would only add a click.
- **More shortcuts,** such as `>` for a quote or `[ ]` for a task. The model has neither block.
