---
stanza-format: 1
title: "Moving a heading or a list item a level"
type: "adr"
items:
  - "327"
number: "0124"
packages:
  - "editor"
refines:
  - "0023"
status: "Proposed"
summary: "A command `move-level` moves a heading with its section, or a list item with its nested items, one level out or in."
topic: "Editor"
---

<!-- stanza: #b7s1rzr221 -->
# Moving a heading or a list item a level

Backlog item 327, from GitHub issue 39. Refines ADR 0023 (the commands of the editor). The product owner asked on 2026-12-07 for promote and demote with the subsections, the same keys for nested lists, and no outline mode. PR 50 builds it and waits for this ADR.

<!-- stanza: #v9hf2atx83 -->
## Context

Changing the level of a heading now changes that heading only (`set-heading`), so moving a chapter one level means changing each heading under it by hand. Tab and Shift+Tab move a list item with the items nested in it, but they are list keys only.

<!-- stanza: #8h2e5nbep3 -->
## Decision

- **A command `move-level { direction: out | in }`.** In a heading it moves the heading and every heading of its section, up to the next heading of the same or a higher level, one level. In a list item it moves the item with its nested items, as `lift-list-item` and `sink-list-item` do. One step of the history.
- **The same rules as `set-heading`:** a heading is at most one level deeper than the heading before it, so the first heading under another cannot go deeper; a level 1 heading cannot go up; no heading goes past level 6. A named style stays, since no style is tied to a level.
- **Keys: Alt+Shift+Left and Right,** as in Word. Tab and Shift+Tab stay as they are.

<!-- stanza: #xe3bsywpdj -->
## Open points

1. **The keys on macOS.** Option+Shift+Arrow selects by word there. Proposal: Control+Shift+Left and Right, as Word for Mac uses.
1. **Going out at the outer level of a list.** Shift+Tab then turns the item into a paragraph. Proposal: `move-level` refuses, so that the keys never take an item out of its list.
1. **Buttons.** Proposal: none for now; the keys only, and Outdent and Indent stay list buttons.

<!-- stanza: #ghyx1khb17 -->
## Consequences

- A chapter moves with one key, and the depth rule holds after every move.
- Whether VS Code lets Alt+Shift+Arrow through to the webview on every platform is to be checked in the editor.
