---
keimeno-format: 1
title: "Empty paragraphs and breaks on paste"
type: "adr"
decided: "2026-12-10"
items:
  - "B-329"
number: "0129"
packages:
  - "editor"
refines:
  - "0023"
  - "0117"
status: "Accepted"
summary: "Paste treats empty paragraphs as Word import does: a run between two body paragraphs becomes one break, others are dropped; a pasted break or `hr` stays a break."
topic: "Editor"
---

<!-- keimeno: #rjzzkjk6ep -->
# Empty paragraphs and breaks on paste

Backlog item B-329, proposed on 2026-12-09 after a look at research on how people use word processors, and decided with the product owner on 2026-12-10. Refines ADR 0023 (the cleaning of pasted HTML), which says nothing of empty paragraphs or breaks, and ADR 0117 (breaks), whose rule for Word import paste now follows.

<!-- keimeno: #254kbhp2g7 -->
## Context

Word authors press Enter for space. Word writes an empty paragraph to the clipboard as `<p class=MsoNormal><o:p>&nbsp;</o:p></p>`, and Google Docs as `<p><br></p>`. The cleaner of ADR 0023 keeps them as paragraphs of one space, so a paste shows lines that the file drops (ADR 0117). Word import already turns a run of empty paragraphs between two paragraphs of the body into one break, and drops the others.

The cleaner also unwraps an `hr` to nothing, and turns a break that the editor itself copied (`div[data-stanza-break]`) into an empty paragraph. So a break that is copied and pasted is lost, although ADR 0117 says a break is copied as a block.

<!-- keimeno: #3kz30nsws9 -->
## Decision

- A pasted paragraph that holds only white space, non-breaking spaces and line breaks is **empty**.
- A run of empty paragraphs between two paragraphs of the body, at the top level of the paste, becomes **one break**, as in Word import. A notice says so: "Empty paragraphs between two paragraphs became a break; remove those that were only space."
- An empty paragraph anywhere else is **dropped**: at the start or end of the paste, next to a heading, a list, a table or a code block, in a list item, and in a cell.
- Spaces and tabs at the start of a pasted paragraph are dropped. A first-line indent belongs to the style.
- An `hr`, and a break copied from the editor, are kept as a **break**. In a table cell, where a break is not allowed (ADR 0117), they are dropped.

<!-- keimeno: #9x95z3663p -->
## Consequences

- Paste and Word import agree on empty paragraphs, and the page matches the file after a paste.
- A break survives copy and paste, inside the editor and from a web page.
- A paste from Word that used empty paragraphs for space gets breaks, which the person removes where they were only space; the notice and the checks of ADR 0117 show them.

<!-- keimeno: #pc470acj07 -->
## Alternatives considered

- **Drop every run on paste.** A paste from Word may hold many runs, but a real break between two parts would be lost, and paste and import would disagree.
