---
keimeno-format: 1
title: "Table of contents entries link to their own bookmark"
type: "adr"
decided: "2026-12-13"
items:
  - "B-398"
number: "0141"
packages:
  - "export-docx"
refines:
  - "0140"
status: "Accepted"
summary: "An entry of a table of contents or a list with page numbers links to a bookmark of its own, `_Toc_<id>`, beside the block's, since Word deletes the bookmarks the entries link to when it updates the list."
topic: "DOCX export"
---

<!-- keimeno: #57g3kx30vs -->
# Table of contents entries link to their own bookmark

Backlog item B-398. Refines ADR 0140, whose account of the cause was wrong: hidden bookmarks did not fix the links. Decided with the product owner on 2026-12-13, after tests in Word for desktop.

<!-- keimeno: #gsshvh5eja -->
## Context

After ADR 0140, links to headings and figures still went to the top of the document in Word for desktop. Probes on 2026-12-13, which opened builds in Word and listed the bookmarks it kept, found the real cause. When Word updates a table of contents or a list of figures, it deletes every bookmark that the old entries link to, hidden or not, and makes its own `_Toc` bookmarks for the new entries. A build links the entries to the block's own bookmark, so the update deletes the bookmark that links, references and pulled comments need.

Protection plays no part: an unprotected file lost the same bookmarks. A bookmark on the same heading that no entry links to is kept, whatever its name. A table kept its bookmark because no list listed it.

<!-- keimeno: #xt8s5anq4k -->
## Decision

A block that a table of contents or a list with page numbers lists gets a second bookmark, `_Toc_<id>`, inside its own, and the entries of that list link to it. Word may delete it when it updates the list; the block's own bookmark stays.

A list without page numbers is plain text that Word does not update, and its entries link to the block's own bookmark, as before.

The names of ADR 0140 stay: `_stanza_<id>` is hidden, so Word's list of bookmarks does not show one for every block, and pulling comments reads every older name.

<!-- keimeno: #02wre67yx9 -->
## Consequences

- Links and references to headings and figures work after Word updates the lists, and comments on them keep their block.
- A heading or caption in a list carries two bookmarks in the file as built.
- A file built before this change keeps the problem until it is built again.
