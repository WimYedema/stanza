---
keimeno-format: 1
title: "The style editor shows first what an author decides"
type: "adr"
decided: "2026-12-17"
items:
  - "B-343"
number: "0155"
packages:
  - "vscode"
refines:
  - "0038"
status: "Accepted"
summary: "The style editor shows first, for each family of styles, the properties an author is expected to decide, and puts the rest under More, which opens by itself when one of them is set."
topic: "VS Code extension"
---

<!-- keimeno: #cgx6ms06b8 -->
# The style editor shows first what an author decides

Backlog item B-343. Refines ADR 0038, which groups the properties of a paragraph style by family and shows all of them. Decided with the product owner on 2026-12-17.

<!-- keimeno: #tdxvwjkavv -->
## Context

Every property of a style is shown in its group (ADR 0038): a body paragraph shows Page break before, Keep together and Background as plainly as its font and size. B-343 was proposed after a look at research on how people use word processors: most people change a handful of properties, such as the font, size, spacing and alignment, and a long list of controls makes those few harder to find. Some properties belong to one kind of style: Page break before is normal on a level-1 heading and rare elsewhere.

<!-- keimeno: #gnm7r7mt8h -->
## Decision

Each family shows first the properties its authors decide, and puts the others under **More**, at the end of the panel. Every property stays settable, and nothing changes in the file.

<!-- keimeno: #m7bdn7160f -->
| Family | Shown first | Under More |
| --- | --- | --- |
| Paragraphs | font, size, bold, italic, color, space before, space after, line spacing, alignment | underline, highlight, indents, keep with next, keep together, page break before, background, numbered |
| Headings | font, size, bold, color, space before, space after, keep with next, numbered; page break before on `heading-1` | italic, underline, highlight, line spacing, alignment, indents, keep together, background; page break before on the other levels |
| Lists | left indent, first-line indent, space before, space after | the text properties, line spacing, alignment, flow, background, numbered |
| Character styles | bold, italic, color, font | size, underline, highlight |

A property under More that the style sets, or that it inherits from a style it is based on with a value other than the default, is shown first too, so a choice made once is never hidden. **More** says how many properties it holds, and stays open for the rest of the session once opened. Tables, breaks, pages and the theme keep their panels.

<!-- keimeno: #3cc6jhgt21 -->
## Consequences

- The table above is one list in `groups.ts`, which a test checks against `PARAGRAPH_PROPERTIES`, so a new property is never missing from the panel.
- A stylesheet imported from Word (ADR 0047) sets many properties, so More opens for most of its styles; that is right, since they are set.
- The table is a first guess, and is meant to change with what authors ask for.
