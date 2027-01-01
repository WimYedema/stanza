---
keimeno-format: 1
title: "One command to apply a style"
type: "adr"
decided: "2026-12-21"
items:
  - "B-461"
  - "B-258"
number: "0168"
packages:
  - "vscode"
refines:
  - "0105"
  - "0167"
status: "Accepted"
summary: "One command, Stanza: Apply Character Style…, lists the character styles and takes a style name as an argument for key bindings; Stanza: Apply Style… does the same for paragraph styles."
topic: "VS Code extension"
---

<!-- keimeno: #khd05007j9 -->
# One command to apply a style

Refines ADR 0105, which gives each paragraph style a Command Palette entry, and ADR 0167, which gives each character style one. Neither can be built. Decided with the product owner on 2026-12-21; this settles B-258.

<!-- keimeno: #jsyn1d0ex3 -->
## Context

The Command Palette of VS Code lists only the commands fixed in the `package.json` of the extension. The styles of a project are known only when its stylesheet is loaded, so they cannot each have an entry (B-258). A command can take an argument, and a key binding in `keybindings.json` can pass one.

<!-- keimeno: #beh8a9qzyr -->
## Decision

- **Stanza: Apply Character Style…** opens a list of the character styles of the stylesheet, by label, and applies the one chosen to the selection, as the Character style menu of the top bar does.
- **Stanza: Apply Style…** does the same for paragraph styles.
- Each takes a style name as its argument. A key binding with `"args": "note"` applies that style with no list. An unknown name shows a message that names it and changes nothing.
- Project styles get no default keys, as in ADR 0105.

<!-- keimeno: #kvwf220ewm -->
## Consequences

- An author can still bind a key to one style, by name, in `keybindings.json`.
- The Command Palette shows two entries, not one per style, so it stays short in a project with many styles.
- The list shows the same labels as the top bar, so the two places use one set of words.
