---
keimeno-format: 1
title: "Typed numbers and keys become references"
type: "adr"
decided: "2026-12-10"
items:
  - "B-352"
number: "0135"
packages:
  - "core"
  - "editor"
  - "vscode"
refines:
  - "0132"
  - "0133"
  - "0121"
status: "Accepted"
summary: "Typed \"figure 3\", \"section 2.3\" or a key get a hint per match that makes a reference; a typed number with no target is a warning."
topic: "Editor"
---

<!-- keimeno: #k66bfx8t0h -->
# Typed numbers and keys become references

Backlog item B-352. Refines ADR 0132, which gives a block one hint, ADR 0133, which names the words for headings, and ADR 0121, which makes references to rows. Decided with the product owner on 2026-12-10.

<!-- keimeno: #a5dgqt1vex -->
## Context

Authors type "figure 3", "section 2.3" or "TB3" as text, as they do in Word. The text goes stale when the numbering changes and links nowhere in the DOCX. Item 352 also asked for a check at the level `info`, which ADR 0132 has since ruled out for hints.

<!-- keimeno: #bcfat0bdnd -->
## Decision

<!-- keimeno: #v9h2k4m7qa -->
### What matches

- A caption label of the stylesheet, a space and a number: "figure 3", "Table 2" (ADR 0102), in any case.
- The word for chapters or sections and a heading number: "chapter 4", "section 2.3" (ADR 0133).
- A word that is the key of a row of a typed table, or of a record in a section, of this document, with its case as written, and only of letters, an optional hyphen and digits: "TB3", "R-12", "B-158" (ADR 0126). Keys of other documents come with a later item.

Text in a code mark, a link or a reference is not looked at.

<!-- keimeno: #r3w8n5c1tb -->
### The hint

Each match whose number or key names one target gets its own hint, "Make reference". It is underlined faintly in the text. The margin button of ADR 0132 stays one per block; for a block with several hints its menu lists them, each with its own conversion and Dismiss. `Ctrl+.` in a match opens that hint. A dismissal is kept by the kind, the block and the matched text.

The conversion is that of the picker of item 220: a figure or table reference takes the place of "figure 3", since it shows "Figure 3"; for a heading only the number is replaced and the word stays (ADR 0133); a key becomes a reference with the key as its text, `[TB3](#<table id>/TB3)` for a row (ADR 0121), or to the heading of the record.

<!-- keimeno: #p6x1d8f3jw -->
### A number with no target

A typed label or word and a number that names no target, "figure 7" in a document of five figures, is the warning `typed-reference-no-target`: the text is already wrong. Followed by "of", as in "figure 3 of the design notes", it is taken to be about another document and not reported. A document with no numbered targets of the kind, such as an ADR that writes about figures, is taken to be writing about them, and nothing is reported (product owner). A warning that is right on purpose is suppressed with a reason (ADR 0110). There is no check for a typed reference that does match.

<!-- keimeno: #zc5marz991 -->
## Consequences

- Typed and pasted references become live ones in one step each.
- The CLI and an agent see only the numbers that are wrong; the matches are listed in the Hints tab of B-354.
- A key such as "low" never matches, since keys must hold a digit.

<!-- keimeno: #e2q7b4n9vs -->
## Alternatives considered

- **One hint per block, converting every match.** Fewer buttons, but a match the author meant as text could not be kept while the others convert (product owner).
- **An `info` check for every match.** The Problems tab would fill with things that are not problems (ADR 0132).
