---
keimeno-format: 1
title: "A place to write beside every block"
type: "adr"
decided: "2026-12-26"
items:
  - "B-497"
number: "0198"
packages:
  - "editor"
refines:
  - "0137"
status: "Accepted"
summary: "The cursor can stand before, after and between blocks of every kind, and typing or Enter there makes a paragraph; a new kind of block has this without being named, and one test over the schema holds it."
topic: "Editor"
---

<!-- keimeno: #3m71hps0qr -->
# A place to write beside every block

Backlog item B-497. Refines ADR 0137, whose schema holds a caption next to its block. The product owner asked for it on 2026-12-26, after the acceptance test of 0.7.0 found the same fault for a third kind of block, and accepted it on the same day.

<!-- keimeno: #r90qfwtjy7 -->
## Context

Where two blocks meet, or a block starts or ends the document, there may be no paragraph to put the cursor in. The editor then shows a cursor between the blocks, and typing there starts a paragraph. It did so only beside the kinds of block that were named for it: tables (B-440), figures, and then notes (B-478). Before a table with its caption above it, before a list, and before or after a code block, the cursor could not stand, so an author could not write there. Each new kind of block could bring the fault back.

<!-- keimeno: #8e49gtczcz -->
## Decision

- **Every block has a place beside it.** The cursor can stand before, after and between the blocks of a document, with the arrow keys, and typing or Enter there makes a paragraph. The exceptions are the paragraph and the heading, where Enter at either end already makes one.
- **The rule names the exceptions, not the blocks.** The editor takes the blocks from its schema, so a new kind of block has its places from the start.
- **A block and its caption are one.** The place is before a caption drawn above its block, and never between the two.
- **Enter at the start of a caption above its block** makes a paragraph before it, and the cursor stays in the caption, as at the start of a heading. Elsewhere in a caption, Enter ends it, as before.
- **One test holds it.** It takes the kinds of block from the schema and tries the start and the end of the document and every pair of blocks, from the keyboard. It fails when a kind of block has no sample.

<!-- keimeno: #p4fpzbjv0x -->
## Consequences

- A new kind of block costs one sample in the test, and no tests of its own for this.
- Between two such blocks, as a list and a code block, an arrow key stops once more than before.
- The file does not change: the place is only a cursor, and a paragraph exists once it is made.
- The test has no layout. Up, Down and the mouse stay a step of the acceptance test.
- Down from the last row of a table goes to the text of the next block, as before; the place between them is reached with Right, or with Up from the block after.

<!-- keimeno: #rxt72c9kxc -->
## Alternatives considered

- **Name each block that needs it**, as before. It was forgotten three times.
- **An empty paragraph always kept at the start and the end.** The file has no empty paragraphs (ADR 0117), so the editor would show what the file does not hold, and it does not help between two blocks.
- **A button to add a paragraph beside a block.** One more control for what the arrow keys and Enter do everywhere else.
