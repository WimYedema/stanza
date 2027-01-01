---
keimeno-format: 1
title: "The ID a diagram is drawn under"
type: "adr"
decided: "2026-12-09"
items:
  - "B-323"
number: "0123"
packages:
  - "core"
  - "cli"
  - "vscode"
refines:
  - "0104"
status: "Accepted"
summary: "Mermaid draws a diagram under `diagram-<id>`, not its block ID, and the prefix is in the hash of its picture."
topic: "Format and domain"
---

<!-- keimeno: #6tjtn0jz05 -->
# The ID a diagram is drawn under

Backlog item 323, done 2026-12-07, from GitHub issue 36. Refines ADR 0104 (the stored picture). Item 323 built this before the ADR was written; the product owner accepted it on 2026-12-09.

<!-- keimeno: #y7bnqcmfm3 -->
## Context

Mermaid draws a diagram under an element ID, which becomes the ID of its SVG, and selects all its CSS by it: `#<id> .cluster rect`. The editor and `stanza diagrams` gave it the block ID. A block ID can start with a digit, and a CSS ID selector cannot, so the browser dropped the CSS. The picture then had black clusters and edge labels, a serif font and text outside its boxes.

<!-- keimeno: #zm94k98mbv -->
## Decision

- **Mermaid draws under `diagram-<id>`,** which always starts with a letter (`mermaidElementId` in `core`), in the editor and in `stanza diagrams`.
- **The prefix is in the hash of a picture** (ADR 0104), with the source, the Mermaid version and the configuration.

<!-- keimeno: #ck9qr7ebyb -->
## Consequences

- Every stored picture was out of date once, a warning, and was drawn again on opening or with `stanza diagrams`. The pictures drawn without their CSS were among them.
- A later change to how a diagram is drawn that does not change the output can leave the hash as it is; one that changes the output changes the hash, so that old pictures are drawn again.
