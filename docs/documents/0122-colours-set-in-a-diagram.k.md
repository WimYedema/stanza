---
keimeno-format: 1
title: "Colours set in a diagram"
type: "adr"
decided: "2026-12-07"
items:
  - "B-324"
number: "0122"
packages:
  - "core"
  - "project"
refines:
  - "0104"
status: "Accepted"
summary: "A diagram may set its own colours with `classDef`, `style` and `linkStyle`; the theme, fonts and options still come from the stylesheet."
topic: "Format and domain"
---

<!-- keimeno: #1c9shcy08f -->
# Colours set in a diagram

Backlog item 324, from GitHub issue 35. Refines ADR 0104, which made `style`, `classDef` and `linkStyle` the warning `diagram-direct-style`. The product owner asked on 2026-12-07 to allow custom colours in diagrams, since that is where more than the standard palette is often needed, and accepted it the same day with the proposals of its two open points: colour values in the diagram, no token names, and diagrams only.

<!-- keimeno: #6z3pdds4qx -->
## Context

ADR 0104 takes the look of a diagram from the stylesheet: the font of `body`, and five colour roles under `diagrams.colors` (fill, second fill, border, line, text). A line in the diagram that sets a colour on one node is direct formatting and a warning. The ADR kept it a warning, not an error, because Mermaid has no way to name a token, and refusing it would leave no way to tell kinds of node apart.

In practice a diagram often needs more than five colours. A deployment diagram, for example, sets apart authoring, artifacts, applications, platform and engine with a colour each (issue 36 has one). Those colours mean something in that one diagram only; they are not part of the look of the document. The warning then stays on every such diagram, and an author learns to ignore it, which weakens the other warnings.

The body text, headings, tables and image figures do not have this need: an image figure brings its own colours, and text takes its colour from its style.

<!-- keimeno: #45ca21cdny -->
## Decision

- **A diagram may set its own colours.** `classDef`, `style` and `linkStyle` lines are allowed, with the colour values Mermaid accepts (hex, `rgb()`, CSS names). The warning `diagram-direct-style` goes away.
- **The rest of the look still comes from the stylesheet.** The font, the font size, the theme and the five colour roles of ADR 0104 stay as they are, so a node without a class looks like the rest of the document. A `%%{init: …}%%` directive or `config` in the diagram's front matter stays the error `diagram-config`: they set the font, the theme and the layout, not the colour of a node.
- **Nothing else changes.** The source is already in the hash of the picture (ADR 0104), so a changed colour redraws as any change does. GitHub draws the same colours, since they are ordinary Mermaid.
- **Hex values, not token names.** A colour in a diagram is a value, as Mermaid writes it; Stanza does not look up a token name there. A token name would let a change of the theme recolour the diagram, but GitHub would draw an unknown colour. Token names can come later, if a stylesheet needs to share diagram colours across documents.
- **Diagrams only.** An image figure has its colours in its picture, so there is nothing to allow there. A later figure that is drawn from source (a chart, for example) gets the same rule when it comes.
- **The instructions for agents** (`agent-instructions.ts`) say that a diagram may set colours with `classDef` and `style` when it needs to tell kinds of node apart, and still may not set a theme or configuration.

<!-- keimeno: #ghh5s7a11f -->
## Consequences

- Diagrams can use as many colours as they need, without a warning that is always ignored.
- Two diagrams in one document can use different colours for the same kind of thing, and a change of the theme does not recolour the nodes that set their own. That is the price of colours that the stylesheet does not hold.
- A diagram with dark fills set by hand can be hard to read with the stylesheet's text colour; the author sets `color` in the same `classDef`, as Mermaid allows.

<!-- keimeno: #nt78hfsbzx -->
## Alternatives considered

- **Keep the warning.** It warns on most real diagrams with more than one kind of node, so it is noise.
- **Named diagram classes in the stylesheet** (`diagrams.classes.auth: {fill: …, border: …}`), with `:::auth` in the diagram taking its colours from there. It keeps every colour in the stylesheet, but a class that one diagram needs is then defined far from that diagram, and GitHub draws the nodes without those colours.
- **More colour roles in `diagrams.colors`.** Mermaid's themes have a fixed set of roles, and the colours a diagram needs follow its own content, not roles.
