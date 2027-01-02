---
keimeno-format: 1
title: "A plain break that every font draws"
type: "adr"
decided: "2026-12-12"
items:
  - "B-403"
number: "0139"
packages:
  - "core"
refines:
  - "0117"
status: "Accepted"
summary: "The built-in break style draws * * * instead of ⁂, since Word draws ⁂ as another sign in fonts that lack it."
topic: "Editor"
---

<!-- keimeno: #n9pexs8tsv -->
# A plain break that every font draws

Backlog item B-403. Refines ADR 0117, which gives the built-in break style the text ⁂. Decided with the product owner on 2026-12-12, after test T-6 of the second acceptance test of 0.6.0.

<!-- keimeno: #55x0ahvgkt -->
## Context

ADR 0117 draws ⁂ (U+2042, the asterism) in the built-in break style, so that a break is seen as a thing of its own. Many body fonts, Segoe UI among them, have no glyph for it. The editor shows it anyway, since the browser takes it from another font, but Word drew another sign in its place, a letter with marks above it. A stylesheet cannot know which fonts a reader has, and the build never fetches one.

<!-- keimeno: #r5r08fn3dm -->
## Decision

The built-in break style draws `* * *`: three asterisks with a space between them, centred in an empty line of the body style, as before. Every font has the asterisk. The rest of ADR 0117 stands: a project that wants ⁂, a rule or space alone declares its own `break` style.

The editor's own marks of a break, the tag `⁂ break` in the margin and the button "⁂ Break", stay: the browser always finds a font for them, and they are not written into the document.

<!-- keimeno: #msy4ksbrv6 -->
## Consequences

- A document whose stylesheet declares no `break` style shows `* * *` in the editor and in Word, where it showed ⁂.
- A stylesheet that wrote out the built-in style, as the Style editor does on its first change, keeps the text it wrote.
