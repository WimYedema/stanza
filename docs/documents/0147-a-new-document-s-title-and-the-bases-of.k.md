---
keimeno-format: 1
title: "A new document's title, and the bases of page styles"
type: "adr"
decided: "2026-12-17"
items:
  - "B-425"
  - "B-429"
number: "0147"
packages:
  - "core"
  - "project"
refines:
  - "0044"
  - "0130"
  - "0144"
status: "Accepted"
summary: "A new document without a type has no title heading when its page template shows the title; the checks of how a stylesheet looks count the styles that page styles are based on as page styles."
topic: "Stylesheet and pages"
---

<!-- keimeno: #44gdf2dthh -->
# A new document's title, and the bases of page styles

Backlog items B-425 and B-429. Refines ADR 0044 (a new document), ADR 0130 (checks of how a stylesheet looks) and ADR 0144 (title matter by default). Found while B-425 was built on 2026-12-16; decided with the product owner on 2026-12-17.

<!-- keimeno: #6fsekw3b9v -->
## Context

A new document without a type starts with its title as a level-1 heading (ADR 0044). With the title block of ADR 0144 the title is printed twice: by the template, then by the heading. And the classic cover of ADR 0100, which the default stylesheet now has, makes a new project warn: its cover uses `cover-title-centre`, which is based on `cover-title`, and `cover-title` is used nowhere on its own, so the checks of ADR 0130 take it for a style of running text.

<!-- keimeno: #j58vg64pqq -->
## Decision

- **A new document's title.** A new document without a type is written without a title heading when the page template it gets, the project's default else `page`, has title matter: a title block or a cover. Its first block is then the paragraph "Start writing here.", with the ID the heading had. Where the template shows no title, the title stays a heading. A new document of a type keeps its title as a heading, as its type's sections expect.
- **The bases of page styles.** A paragraph style that a style of a header, a footer, a cover or a title block is based on is a page style too, for the checks of ADR 0130. The reserved styles (`body`, the headings, `code` and the lists) stay styles of running text, since every style is based on one of them.

<!-- keimeno: #08nw42qsk4 -->
## Consequences

- A new project shows its title once, at the top of the first page, and has no warnings.
- A style used both on a cover and as the base of a style of running text is left out of the checks of running text; that is rare, and the reserved styles are still checked.
