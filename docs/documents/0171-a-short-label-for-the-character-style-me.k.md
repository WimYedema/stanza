---
keimeno-format: 1
title: "A short label for the Character style menu"
type: "adr"
decided: "2026-12-23"
items:
  - "B-461"
number: "0171"
packages:
  - "vscode"
refines:
  - "0167"
status: "Accepted"
summary: "The Character style menu of the top bar shows Aa ▾, with the name Character style for a screen reader and in its tooltip."
topic: "Editor"
---

<!-- keimeno: #682v6a0hxx -->
# A short label for the Character style menu

Refines ADR 0167, which names the menu "Character style ▾" in the top bar. The product owner asked on pull request #146 for a shorter one.

<!-- keimeno: #h6fza9x20e -->
## Context

The top bar is short of room: it folds groups into ⋯ when the window is narrow, and "Character style ▾" is as wide as three buttons. The marks beside it already have short forms, B, I and \</>, with their full names for a screen reader. A bare ▾ gives no clue what it opens, and reads as part of the button before it, Link.

<!-- keimeno: #4d0tfhcg53 -->
## Decision

- The menu shows **Aa ▾**. Aa is the common sign for text styles in editors.
- Its accessible name is "Character style", and its tooltip "Character style: apply one to the selection".
- The menu's entries, the commands of ADR 0168 and the Properties tab keep the words "character style".

<!-- keimeno: #mbxw7abf0j -->
## Consequences

- The menu takes the room of one button, so the marks fold into ⋯ later.
- An author who does not know Aa learns it from the tooltip, as with B and I.
