---
keimeno-format: 1
title: "The cursor stays while typing"
type: "adr"
decided: "2026-12-27"
items:
  - "B-509"
  - "B-513"
number: "0202"
packages:
  - "editor"
  - "vscode"
refines:
  - "0056"
  - "0120"
status: "Accepted"
summary: "A text from outside moves the cursor to the change, except while the author is typing and when a save writes the rows of views; then the cursor stays in its text."
topic: "VS Code extension"
---

<!-- keimeno: #pm2pksxzc6 -->
# The cursor stays while typing

B-509 and B-513. Refines ADR 0056, whose cursor goes to every change from outside, and ADR 0120, whose rows of views are written with a save.

<!-- keimeno: #5t3bt8fx6j -->
## Context

ADR 0056 puts the cursor where a text from outside changed, so that an Undo shows what it did. In two cases that takes the author away from where they type:

- **A save writes the rows of a view.** The author pressed Ctrl+S in the middle of a sentence, and the cursor went to the view. What they typed next was ignored.
- **The file changes outside just after a key.** The letters that the page had not sent yet were dropped, and the rest of the word went to the place of the change.

<!-- keimeno: #dw52kx2z0e -->
## Decision

- **The cursor stays in its text,** also when that text moves up or down in the document, in two cases: when the rows of views are written with a save, and when a text from outside comes in while typing is still to be sent.
- **That typing is kept.** It is joined with the text from outside, line by line. When both changed the same lines, or lines beside each other, the text from outside wins, as before.
- **The rows that a save writes are not marked as changed,** since Stanza wrote them (ADR 0062).
- **Undo and Redo first send the typing,** so it is a step of its own. The cursor still goes to what they changed.
- Every other change from outside moves the cursor to it, as in ADR 0056.

<!-- keimeno: #k3vwd09kr3 -->
## Consequences

- Typing goes on through a save and through a change by another tool.
- The page does not scroll to a change that comes in while the author types. The mark of ADR 0062 shows it.
- Nothing changes in the files.
