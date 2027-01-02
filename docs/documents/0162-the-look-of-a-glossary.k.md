---
keimeno-format: 1
title: "The look of a glossary"
type: "adr"
decided: "2026-12-20"
items:
  - "B-451"
number: "0162"
packages:
  - "core"
  - "editor"
  - "project"
refines:
  - "0158"
status: "Accepted"
summary: "A glossary with no table style of its own takes the table style `glossary` when the stylesheet has one, else `table`; its terms are strong. The default stylesheet has a `glossary` style with no lines."
topic: "Format and domain"
---

<!-- keimeno: #tsnsw5sw9q -->
# The look of a glossary

Refines ADR 0158, which drew a glossary in its table style and so, without one, as a plain table. The acceptance test of 0.7.0 (T-25) found that it did not look like a glossary.

<!-- keimeno: #ggr9wbpswx -->
## Context

ADR 0158 says the look of a glossary comes from its table style and the stylesheet, with nothing new. A glossary inserted from Contents ▸ Glossary has no style, so it took `table`: a grid with a shaded header row, and the terms in plain text. A table style has no way to set the first column apart.

<!-- keimeno: #n8yqvnjs5r -->
## Decision

- A glossary with a table style of its own keeps it. Without one it takes the table style `glossary` when the stylesheet declares it, else `table`. The editor, the build and the list of where styles are used all choose it so.
- The term of each row is strong, as `**term**` is: drawn in the strong character style of the cell's paragraph style.
- The default stylesheet, and so a new project, has a table style `glossary`: no lines, the header row in bold with no shading, the cells in `table-cell`. The definition is beside the term.

<!-- keimeno: #wzypgx6k2d -->
## Consequences

- A glossary looks like one without the author choosing a style. A stylesheet gives every glossary another look by changing `glossary`, and one glossary by giving it a style.
- `glossary` is a name the model knows, but not a reserved one: a stylesheet without it is valid.
- The term is always strong; a stylesheet that wants it plain changes the strong style of the cell style.
- No change to the format of the stylesheet or of the document.
