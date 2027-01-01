---
keimeno-format: 1
title: "Author comments"
type: "adr"
decided: "2026-12-26"
items:
  - "B-197"
number: "0192"
packages:
  - "core"
  - "format"
  - "editor"
  - "vscode"
refines:
  - "0001"
  - "0105"
status: "Accepted"
summary: "An ordinary HTML comment before a block is an author comment: kept in the file, shown in the margin of the editor, and never in an output."
topic: "Format and domain"
---

<!-- keimeno: #e0hh4p9xpw -->
# Author comments

B-197. Refines ADR 0001, whose dialect reports every comment that is not an annotation, and ADR 0105, whose right margin holds the markers of review comments.

<!-- keimeno: #bnx00bkntb -->
## Context

Authors want to tell the next author why a paragraph is as it is: "Legal asked for these words", "Keep in step with the contract". In code that is a comment. In Word it is done with review comments, which then go out with the document by accident.

A review comment (ADR 0084) is another thing: it comes from a reader, belongs to a round and is resolved. A note (ADR 0157) is text for the reader.

Markdown has a form that authors know already, `<!-- text -->`, and GitHub does not show it. Stanza reports it as `html-unsupported` today, and `stanza format` refuses the document.

<!-- keimeno: #3t3tqn6ha3 -->
## Decision

**An HTML comment on lines of its own, at the top level of a document, is an author comment.** One that starts with `stanza:` stays an annotation.

```markdown
<!-- Legal asked for these words. Do not shorten. -->
<!-- stanza: #k7m2q9x4zb -->
## Liability
```

- **It belongs to the block after it.** The normal form puts it right above the annotation of that block. It moves, is copied and is deleted with the block, so no comment can lose its target, and no ID is needed.
- A comment above the first block is about the document. One after the last block stays at the end.
- Its text is plain, over as many lines as needed. A block may have several.
- `-->` cannot be in the text. The editor writes it as `-- >`.
- In a list, a table, a note or a line of text a comment is still reported.

**It is in no output:** not in the DOCX, a later PDF, or a file pushed for review. `stanza build` has no option to include it.

**In the editor** it stands in the right margin beside its block, with an icon and its first words, or the icon alone when there is no room. Review markers have a number, so the two differ. A click or Enter opens it to read and change. "Add author comment" is in the menu of the block and the Command Palette. "Show author comments" turns them off for the person, not in the file. The words are always "author comment" and "review comment", never "comment" alone. The screens are designed before it is built.

**The document gets the next `stanza-format`,** so that an older Stanza does not drop its comments.

<!-- keimeno: #7cg5c864xb -->
## Consequences

- An ordinary Markdown file that is adopted keeps its comments, also those meant for other tools, such as `<!-- prettier-ignore -->`.
- Comments are in Git for all to read. They are left out of outputs, and are not secret.
- Built-in TODO support (B-196) can later read a comment that starts with `TODO`.

<!-- keimeno: #dqnwhh23fh -->
## Alternatives considered

- **A block of its own,** ` ```stanza-comment `. GitHub would show it to every reader as code.
- **Comments tied to a block by its ID,** in the file or beside it. Most paragraphs have no ID, and a comment could outlive its block.
- **`//` at the start of a line.** Markdown shows it as text.
- **Comments on a few words,** as in Word. It needs marks in the text. The comment can quote the words.
