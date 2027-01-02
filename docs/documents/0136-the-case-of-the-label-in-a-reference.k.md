---
keimeno-format: 1
title: "The case of the label in a reference"
type: "adr"
decided: "2026-12-11"
items:
  - "B-395"
number: "0136"
packages:
  - "core"
  - "format"
  - "editor"
  - "export-docx"
refines:
  - "0102"
  - "0135"
status: "Accepted"
summary: "A reference to a figure or table writes its label in lower case inside a sentence and as the stylesheet writes it at the start of one, unless the stylesheet keeps the label as written."
topic: "Editor"
---

<!-- keimeno: #pypbnvptxp -->
# The case of the label in a reference

Backlog item B-395, found in test T-8 of the acceptance test of 0.6.0. Refines ADR 0102, which draws a reference as the label and number, "Figure 3", and ADR 0135, which turns a typed "figure 3" into such a reference. Decided with the product owner on 2026-12-11.

<!-- keimeno: #hhyb14v6d0 -->
## Context

A reference to a figure or table always shows the label as the stylesheet writes it, "Figure 3", so "as figure 3 shows" becomes "as Figure 3 shows". Style guides differ: some write "figure 3" inside a sentence, others "Figure 3" everywhere, and in German a noun always starts with a capital. A reference to a heading has no such problem, since the author types the word (ADR 0133).

<!-- keimeno: #fpf4jmzwjh -->
## Decision

The case of the label follows the sentence:

- At the start of a sentence, the label is written as the stylesheet writes it: "Figure 3 shows". A sentence starts at the start of a block, or after ".", "?" or "!" and a space.
- Elsewhere it is written in lower case: "as figure 3 shows".

The `captions` section of the stylesheet gets `reference-case`, with the values `sentence` (the default) and `label`. `label` keeps the label as written everywhere, for house styles and languages that want that.

The case is worked out where the text of a reference is computed, from the text before it in the block, so the editor and the DOCX show the same. Nothing changes in the file: the bracket text stays the property's name (ADR 0133).

Considered: keeping the typed word and showing only the number, as for headings (ADR 0133). Not chosen: the label would then no longer come from the stylesheet, and a document whose stylesheet changes language would keep the old word.

<!-- keimeno: #7391bdfz1y -->
## Consequences

- Existing documents show "figure 3" inside a sentence after this change, in the editor and in Word, unless their stylesheet sets `reference-case: label`.
- The caption itself is not changed: it starts a paragraph, so it keeps the label as written.
- The typed-number hint of ADR 0135 keeps matching the label in any case.
