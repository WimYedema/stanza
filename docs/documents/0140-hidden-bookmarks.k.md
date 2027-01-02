---
keimeno-format: 1
title: "Hidden bookmarks"
type: "adr"
decided: "2026-12-13"
items:
  - "B-398"
number: "0140"
packages:
  - "export-docx"
  - "import-docx"
refines:
  - "0083"
  - "0084"
status: "Accepted"
summary: "A block's bookmark in the DOCX is hidden, `_stanza_<id>`, since Word for desktop removes a visible one when it updates a table of contents; pulling comments reads the old names too."
topic: "DOCX export"
---

<!-- keimeno: #v7vm2f3m4h -->
# Hidden bookmarks

Backlog item B-398. Refines ADR 0083, which names the bookmarks `stanza_<id>`, and ADR 0084, which finds the block of a pulled comment by that bookmark. Decided with the product owner on 2026-12-13, after tests in Word for desktop.

<!-- keimeno: #qw2ammgjvy -->
## Context

Every block with an ID gets a bookmark in the DOCX, and links, the table of contents and links between documents go to it. In Word for desktop, links to headings and figures went to the top of the document while it was protected. Tests by the product owner on 2026-12-13 found why. A build marks a table of contents and a list of figures to be updated when the file opens, so that Word fills in the page numbers. Word then puts its own hidden `_Toc` bookmarks on the headings and captions they list, and removes our visible `stanza_` bookmarks from those paragraphs; a hidden bookmark on the same heading stayed. A document without such a list kept every bookmark, and its links worked. The same loss breaks ADR 0084: a comment on such a block comes back without its block.

A bookmark whose name starts with `_` is hidden: Word does not list it, and writes its own cross-references to such bookmarks (`_Ref…`).

<!-- keimeno: #ee7e6c9ds5 -->
## Decision

A block's bookmark is named `_stanza_<id>`, and a row's `_stanza_<table>_<hash>` (ADR 0121), at most 27 characters of the 40 Word allows. Everything that writes a bookmark or a link to one uses these names: links, references, the table of contents and links to another document.

Pulling comments reads `_stanza_<id>`, `stanza_<id>` and `phrase_<id>`, so a file sent out before this change still comes back with its blocks.

The table of contents and the lists are still updated when the file opens.

<!-- keimeno: #7j2ne6ez0m -->
## Consequences

- Links to headings and figures work in a protected document in Word for desktop, and comments on them keep their block after Word updates the lists.
- A DOCX made before this change keeps the problem until it is built again.
- Word for the web has not been tested with hidden bookmarks: it cannot comment in a protected document, and an unprotected one (`review-protection: none`) goes through it. Word writes `_Ref` and `_Toc` bookmarks itself, so it is expected to keep them; the next acceptance test checks it.
