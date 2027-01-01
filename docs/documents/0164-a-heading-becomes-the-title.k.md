---
keimeno-format: 1
title: "A heading becomes the title where the template shows none"
type: "adr"
decided: "2026-12-20"
items:
  - "B-454"
number: "0164"
packages:
  - "core"
refines:
  - "0143"
status: "Accepted"
summary: "Where the page template shows no title, a level 1 heading at the top that differs from the document's title is offered as the title too; using it sets the title and keeps the heading."
topic: "VS Code extension"
---

<!-- keimeno: #jw87aj927p -->
# A heading becomes the title where the template shows none

Refines ADR 0143, whose hint "Make this the document's title" is offered only when the document has no title or the same one. The acceptance test of 0.7.0 (T-03) found a case it leaves out.

<!-- keimeno: #fj0jawkjdr -->
## Context

In a document whose page template has neither a title block nor a cover, the level 1 heading at the top is the only title a reader sees. When the front matter holds another title, ADR 0143 offers no hint on the heading, and "Title and properties…" only opens the Properties tab. The header and the properties of the Word file then show a title the page does not.

<!-- keimeno: #jbvrq2nckt -->
## Decision

- Where the page template shows no title, the hint "Make this the document's title" is offered on a typed title (ADR 0143) also when the document's title is another text. Its reason names the current title.
- Using it sets the title to the heading's text and keeps the heading, as for an empty title in such a template.
- "Title and properties…" is not offered on the same block then, as when the title is empty.
- Where the template shows the title, a heading that differs from the title stays the author's and gets no hint, as before.

<!-- keimeno: #5053zad7ej -->
## Consequences

- The title a reader sees on the page and the title of the header and the Word file can be made one with one step.
- An author who means the heading and the title to differ dismisses the hint, as other hints are dismissed.
