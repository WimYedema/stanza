---
keimeno-format: 1
title: "Numbered heading levels need not look different"
type: "adr"
decided: "2026-12-10"
items:
  - "B-336"
  - "B-342"
number: "0131"
packages:
  - "core"
  - "project"
refines:
  - "0130"
status: "Accepted"
summary: "`headings-alike` does not warn when both levels are numbered; the default stylesheet numbers every heading level and stops making them smaller below level 4."
topic: "Stylesheet and pages"
---

<!-- keimeno: #8tsf3w1y1e -->
# Numbered heading levels need not look different

Refines ADR 0130 (checks of how a stylesheet looks), after its first run on the stylesheets of the repository. Decided with the product owner on 2026-12-10.

<!-- keimeno: #j0hwcchev5 -->
## Context

ADR 0130 warns when two heading levels next to each other look alike (`headings-alike`). In every stylesheet of the repository it found `heading-5` and `heading-6` to be copies of `heading-4`, and the fix it asked for, a size 1 pt smaller at each level, made `heading-6` 9 or 10 pt, smaller than the body text.

Documents that nest deeply do not tell their levels apart by size. Standards and specifications give the top one or two levels a size of their own, and every level below is the same bold heading: the clause number, such as 4.2.3.1.1, shows the depth. Legal texts number and indent. Book styles change one cue per level and make the lowest levels run-in. There are only a few sizes between body text and a title, and they run out by the fourth level.

<!-- keimeno: #5na2634h65 -->
## Decision

- `headings-alike` does not warn when both levels are numbered (`numbered`, ADR 0011): the number tells them apart. It still warns of two unnumbered levels, or a numbered and an unnumbered one, that look alike. Its message offers numbering as a fix besides another look.
- `heading-like-body` is unchanged: a numbered heading must still stand out from the text around it.
- The default stylesheet numbers every heading level. `heading-4` to `heading-6` have the size of `heading-3`; `heading-4` is italic and the levels below it look like it. The test fixture and the examples that number their headings (`corporate-report`, `technical-note`) do the same.

<!-- keimeno: #fgvzqmazem -->
## Consequences

- A stylesheet in the style of a standard passes the checks without a suppression.
- A new project numbers its headings to level 6; one that wants fewer sets `numbered: false` on a level, and then gets the warning until that level looks different.
- Stylesheets without numbered headings still need another cue below level 3: italic, weight, colour, or a suppression with a reason. Run-in headings (near B-345) and small capitals (B-348) would add cues.

<!-- keimeno: #p08qh4102d -->
## Alternatives considered

- **Check only levels 1 to 4.** It would hide the problem in the documents that go deeper, where telling levels apart matters most.
- **Smaller sizes at each level,** as ADR 0130 asked. Below level 4 the text gets smaller than the body.
