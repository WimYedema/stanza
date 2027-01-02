---
keimeno-format: 1
title: "Moving a heading or a list item a level"
type: "adr"
decided: "2026-12-09"
items:
  - "B-327"
number: "0124"
packages:
  - "editor"
refines:
  - "0023"
status: "Accepted"
summary: "A command `move-level` moves a heading with its section, or a list item with its nested items, one level out or in."
topic: "Editor"
---

<!-- keimeno: #b7s1rzr221 -->
# Moving a heading or a list item a level

Backlog item 327, from GitHub issue 39. Refines ADR 0023 (the commands of the editor). The product owner asked on 2026-12-07 for promote and demote with the subsections, the same keys for nested lists, and no outline mode, and accepted this ADR on 2026-12-09 with the proposals of its three open points. PR 50 builds it.

<!-- keimeno: #v9hf2atx83 -->
## Context

Changing the level of a heading now changes that heading only (`set-heading`), so moving a chapter one level means changing each heading under it by hand. Tab and Shift+Tab move a list item with the items nested in it, but they are list keys only.

<!-- keimeno: #8h2e5nbep3 -->
## Decision

- **A command `move-level { direction: out | in }`.** In a heading it moves the heading and every heading of its section, up to the next heading of the same or a higher level, one level. In a list item it moves the item with its nested items, as `lift-list-item` and `sink-list-item` do. One step of the history.
- **The same rules as `set-heading`:** a heading is at most one level deeper than the heading before it, so the first heading under another cannot go deeper; a level 1 heading cannot go up; no heading goes past level 6. A named style stays, since no style is tied to a level.
- **Keys: Alt+Shift+Left and Right,** as in Word; **Control+Shift+Left and Right on macOS,** as in Word for Mac, since Option+Shift+Arrow selects by word there. Tab and Shift+Tab stay as they are.
- **Not out of a list.** At the outer level of a list, going out is refused, so these keys never take an item out of its list; Shift+Tab still turns it into a paragraph.
- **No buttons for now.** The keys only; Outdent and Indent stay list buttons.

<!-- keimeno: #ghyx1khb17 -->
## Consequences

- A chapter moves with one key, and the depth rule holds after every move.
- Whether VS Code lets Alt+Shift+Arrow through to the webview on every platform is to be checked in the editor.
