---
keimeno-format: 1
title: "Collapsed sections in the editor"
type: "adr"
decided: "2026-12-09"
items:
  - "B-328"
number: "0125"
packages:
  - "editor"
  - "vscode"
refines:
  - "0105"
status: "Accepted"
summary: "A section can be collapsed under its heading in the editor; a view only, never in the file or the DOCX."
topic: "Editor"
---

<!-- keimeno: #xhqf5v9s12 -->
# Collapsed sections in the editor

Backlog item 328, from GitHub issue 39, asked for by the product owner instead of an outline mode (2026-12-07), who accepted this ADR on 2026-12-09 with the proposals of its three open points. Refines ADR 0105 (the layout of the document editor).

<!-- keimeno: #ep2f930e56 -->
## Context

In a long document the author wants to see its structure and work in one part. Search in the editor is the find widget of VS Code, which searches the page and tells the editor nothing.

<!-- keimeno: #5wqz1ecd1n -->
## Decision

- **A section is a heading and what follows it,** up to the next heading of the same or a higher level. Collapsing it hides all but its heading.
- **A control in the margin** before each heading: ▾ on hover, ▸ always while collapsed. The heading then ends with a muted count, "· 12 blocks".
- **A view only.** Nothing goes into the file or the DOCX; numbers, references and checks do not change.
- **It opens again** when the cursor goes into it, from the keys, Go to heading, a followed reference or a problem, and when VS Code's find matches text in it. For find, the hidden blocks get `hidden="until-found"`, which Chromium's find can match and open.
- **Keyed by heading ID,** so a collapsed section stays collapsed while the document is edited around it.
- **Keys of VS Code's folding,** in the Stanza editor: Ctrl+Shift+[ and Ctrl+Shift+] for the section at the cursor, Ctrl+K Ctrl+0 to collapse all, Ctrl+K Ctrl+J to expand all; the same as commands of the command palette.
- **Kept like the zoom** (ADR 0106), in the state of the editor's page: while the document is open and over a restart of VS Code, for each person on their own machine.
- **If VS Code's find does not match `hidden="until-found"`** in a webview, which is tested first, find is left as it is, and the control's tooltip and Expand all say that collapsed text is not searched.

<!-- keimeno: #1fkbs3xrnr -->
## Consequences

- A long document can be read as its headings and opened a part at a time.
- Hidden content is still in the editor, so typing, undo and checks act on the whole document.
