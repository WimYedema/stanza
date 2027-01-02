---
keimeno-format: 1
title: "Space after a table"
type: "adr"
decided: "2026-12-13"
items:
  - "B-389"
number: "0149"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "vscode"
refines:
  - "0012"
  - "0033"
status: "Accepted"
summary: "A table style may set `space-after`, the space under a table and its caption below; Word gets it as the space before the paragraph after the table."
topic: "Stylesheet and pages"
---

<!-- keimeno: #dvzw55qh0t -->
# Space after a table

Backlog item B-389. Refines ADR 0012, which writes tables to Word, and ADR 0033, the list of style properties: a table had no space of its own. Decided with the product owner on 2026-12-13.

<!-- keimeno: #2qgw73z3ab -->
## Context

Text typed after a table sat right under it, in the editor and in Word alike. A table has no space before or after it in either: the gap under it is the space before of the next paragraph, which is 0 for `body` in most stylesheets, since they space paragraphs with space after. Giving `body` space before would change the space between every two paragraphs. An empty paragraph after each table would add content that a reviewer can type into.

<!-- keimeno: #qycyhm0kt2 -->
## Decision

A table style may set `space-after`, in points, as a paragraph style does. A style based on it inherits it.

The space comes under the table, or under its caption when the caption is below it, so that a caption stays with its table.

The editor draws it as the bottom margin of the table, or of the caption below it.

Word has no space after a table. A build writes it as the space before of the paragraph that follows the table, or its caption below: the larger of that space and the space before that the paragraph's own style gives, so that a heading after a table keeps its own space. It is the only spacing a build writes on a paragraph itself, and it comes from a named style.

The default stylesheet and the example projects give their table styles the space after of their `body`, 6 points in most.

<!-- keimeno: #asta4pr9sp -->
## Consequences

- Text after a table no longer touches it, in the editor and in Word, in a stylesheet that sets the property.
- In Word the space is a property of the paragraph after the table: moving that paragraph in Word keeps it.
- The editor lets margins overlap, and Word adds the space after of one paragraph to the space before of the next; under a caption the two can differ, as they do between paragraphs.
