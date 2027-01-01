---
keimeno-format: 1
title: "Checks of how a stylesheet looks"
type: "adr"
decided: "2026-12-10"
items:
  - "B-336"
  - "B-337"
  - "B-338"
  - "B-339"
  - "B-341"
number: "0130"
packages:
  - "core"
  - "format"
refines:
  - "0006"
  - "0110"
status: "Accepted"
summary: "Warnings about how a stylesheet looks, as checks of ADR 0110, each at the property to set; a style suppresses one with `suppress` and a reason."
topic: "Stylesheet and pages"
---

<!-- keimeno: #ccqa17t9gp -->
# Checks of how a stylesheet looks

Backlog items B-336 and B-337, proposed on 2026-12-09 after a look at research on how people use word processors, and put first by the product owner on 2026-12-10. Sets the frame for B-338, B-339 and B-341 too. Refines ADR 0006 (the typed stylesheet) and ADR 0110 (checks, the baseline and suppressions).

<!-- keimeno: #74csqq8qp0 -->
## Context

Authors press Enter for space, make text bold where a heading belongs, and insert page breaks by hand when the styles do not do what they want. A stylesheet can invite that: body paragraphs with no space between them, a heading that looks like body text, two heading levels that cannot be told apart. Today the stylesheet is checked only for whether it can be read and built.

These checks are about taste as much as rules. A house style may want what a check warns of, so each one must be easy to keep quiet for one style, with a reason, and not only for the whole project.

<!-- keimeno: #mh2vt6gc0j -->
## Decision

<!-- keimeno: #bpkxrwq4ds -->
### Checks of ADR 0110

Each is a check of ADR 0110 with the default level `warning`: it never stops a build, and a project can set its level in `stanza.yaml`. Its path is the property to set, such as `paragraph-styles.heading-2.size`, so that the style editor shows it there. Its message says what is expected; the author may set anything else.

<!-- keimeno: #kc0hps815d -->
### What a style is for

A paragraph style is for what the reserved style it is based on is for, the nearest first: `heading-1` to `heading-6`, `code`, `list-bulleted` and `list-numbered`, else `body`. A style used as the cell style of a table style, in a header or footer, or on a cover is left out of the checks of running text.

Two styles **look alike** when their resolved text has the same font, colour, bold, italic and underline, and sizes less than 1 pt apart.

<!-- keimeno: #jww6zxgt50 -->
### The checks

<!-- keimeno: #3k3ze3nhw5 -->
| Code | Item | When |
| --- | --- | --- |
| `paragraphs-not-separated` | B-336 | A style of running text with no space before or after and no first-line indent. |
| `heading-like-body` | B-336 | A heading style that looks like `body`. |
| `headings-alike` | B-336 | Two heading levels next to each other that look alike. |
| `variant-invisible` | B-336 | A `strong` or `emphasis` variant that changes nothing visible in its style. |
| `header-row-like-rows` | B-336 | A table style whose header row has no background and looks like its cells. |
| `list-levels-alike` | B-336 | A list style with no left indent, so its nested levels line up. |
| `code-not-monospace` | B-336 | A code style whose first font is not in the table of monospace fonts. |
| `heading-space-reversed` | B-337 | A heading style with more space after than before. |
| `heading-not-kept` | B-337 | A heading style without `keep-with-next`. |
| `page-break-before-style` | B-337 | `page-break-before` on a style that is not for `heading-1`. |

B-338 (readability), B-339 (fonts) and B-341 (duplicates and unused styles) add their codes in the same way, at `warning`.

<!-- keimeno: #nxv161yz0j -->
### Suppressing one on a style

A style suppresses a check with `suppress`, a map of codes to reasons, as a block does in its annotation (ADR 0110):

```yaml
heading-5:
  based-on: heading-4
  suppress:
    headings-alike: 'Level 5 is a run-in heading; its place tells it apart.'
```

It is not inherited by the styles based on it. A reason cannot be empty, and one that suppresses nothing is a warning, as for blocks. The baseline matches the diagnostics of a stylesheet by count, as other diagnostics without a block.

<!-- keimeno: #atch4xag58 -->
## Consequences

- A stylesheet that invites the habits says so where it is edited, with the property to change.
- A house style keeps its choices with a reason next to the style, in Git.
- The default stylesheet and the examples get warnings; B-342 fixes or suppresses them.
- Every style kind gets the key `suppress`.

<!-- keimeno: #5rkgkk3kz5 -->
## Alternatives considered

- **Suppressions only in the baseline.** It matches the diagnostics of a stylesheet by count, so a reason could not name the style it is about.
- **Errors.** These are about taste; a build must not stop for one.
- **Checking documents for the habits** (empty paragraphs, bold lines). That is the work of the hints of B-330; these checks look at the styles that cause them.
