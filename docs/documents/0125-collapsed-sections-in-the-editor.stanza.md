---
stanza-format: 1
title: "Collapsed sections in the editor"
type: "adr"
items:
  - "328"
number: "0125"
packages:
  - "editor"
  - "vscode"
refines:
  - "0105"
status: "Proposed"
summary: "A section can be collapsed under its heading in the editor; a view only, never in the file or the DOCX."
topic: "Editor"
---

<!-- stanza: #xhqf5v9s12 -->
# Collapsed sections in the editor

Backlog item 328, from GitHub issue 39, asked for by the product owner instead of an outline mode (2026-12-07). Refines ADR 0105 (the layout of the document editor).

<!-- stanza: #ep2f930e56 -->
## Context

In a long document the author wants to see its structure and work in one part. Search in the editor is the find widget of VS Code, which searches the page and tells the editor nothing.

<!-- stanza: #5wqz1ecd1n -->
## Decision

- **A section is a heading and what follows it,** up to the next heading of the same or a higher level. Collapsing it hides all but its heading.
- **A control in the margin** before each heading: ▾ on hover, ▸ always while collapsed. The heading then ends with a muted count, "· 12 blocks".
- **A view only.** Nothing goes into the file or the DOCX; numbers, references and checks do not change.
- **It opens again** when the cursor goes into it, from the keys, Go to heading, a followed reference or a problem, and when VS Code's find matches text in it. For find, the hidden blocks get `hidden="until-found"`, which Chromium's find can match and open.
- **Keyed by heading ID,** so a collapsed section stays collapsed while the document is edited around it.

<!-- stanza: #h2zp5kyra8 -->
## Open points

1. **Keys.** Proposal: those of VS Code's folding, for the Stanza editor: Ctrl+Shift+[ and Ctrl+Shift+] for the section at the cursor, Ctrl+K Ctrl+0 to collapse all, Ctrl+K Ctrl+J to expand all; and the same three as commands of the command palette.
1. **Kept how long.** Proposal: like the zoom (ADR 0106), in the state of the editor's page, so it lasts while the document is open and over a restart of VS Code, for each person on their own machine.
1. **If find cannot open it.** Whether VS Code's find matches `hidden="until-found"` in a webview is tested first. If it does not, collapsed text cannot be found. Proposal: then the find widget is left as it is, and the control's tooltip and the command Expand all say that collapsed text is not searched.

<!-- stanza: #1fkbs3xrnr -->
## Consequences

- A long document can be read as its headings and opened a part at a time.
- Hidden content is still in the editor, so typing, undo and checks act on the whole document.
