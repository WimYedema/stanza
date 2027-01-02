---
keimeno-format: 1
title: "References to numbered headings"
type: "adr"
decided: "2026-12-10"
items:
  - "B-248"
number: "0133"
packages:
  - "core"
  - "format"
  - "export-docx"
  - "editor"
refines:
  - "0102"
  - "0011"
status: "Accepted"
summary: "A computed reference to a numbered heading shows only its number; \"chapter\" and \"section\" from the stylesheet open the picker; atoms are `stanza:<property>[:<name>][:<target>]`."
topic: "Format and domain"
---

<!-- keimeno: #b9srtja7b5 -->
# References to numbered headings

Backlog item B-248. Refines ADR 0102, whose computed references name "a numbered heading" as a later target, and ADR 0011, which numbers the headings. Decided with the product owner on 2026-12-10.

<!-- keimeno: #knfs2kqdsq -->
## Context

A reference to a figure shows "Figure 3": the label and the number, as Word's cross-reference "Only label and number" does. Word has no such label for headings. Its cross-reference to a heading inserts the heading number alone, "2.3", and the author types the word before it, or not: "see 2.3", "in section 2.3", "Section 2.3 shows". Style guides differ on the case of that word.

<!-- keimeno: #8s121pc1bq -->
## Decision

<!-- keimeno: #wq4n7vd3ex -->
### What the reference shows

- `![number](stanza:number:<heading id>)` is drawn as the number of the heading, "2.3", without a word, and links to it in the editor and in DOCX. A figure or table keeps its label, "Figure 3".
- A heading without a number is the error `number-reference-no-number`, as a figure without a caption is.
- The bracket text is `number`. It identifies the atom (ADR 0081), and on GitHub "see section number" reads better than "see section section".

<!-- keimeno: #3k8x1mbc2t -->
### The words

A new optional stylesheet section names the words for headings, with these defaults:

```yaml
headings:
  chapter: Chapter
  section: Section
```

"Chapter" names a level-1 heading, "section" a heading of a lower level (product owner, 2026-12-09). They are never printed. They are what the editor recognises as typed, in any case, so a document in another language has its own.

<!-- keimeno: #r1w6ac5hpm -->
### Typing

Typing the word for chapters and a space offers the numbered level-1 headings of the document; the word for sections offers the numbered headings of the lower levels. The list, keys and rules are those of item 220. Choosing one keeps the typed word, in the author's case, and inserts the atom after it.

<!-- keimeno: #6zd2qw8hfn -->
### Atoms for other properties

`stanza:number:<id>` is one case of a general shape, `stanza:<property>[:<name>][:<target>]`. Without a target, the property belongs to this document (`stanza:title`, `stanza:field:subtitle`, ADR 0081). With one, it belongs to the block, row or record named, written last as references write it (`<id>`, or `<table id>/<key>`, ADR 0121). The bracket text is the property's name. Later items add properties in this shape: the text of a heading or the caption of a figure (`stanza:title:<id>`, item 176), a field of a row or record (`stanza:field:<name>:<target>`, item 321) and a page number, which only Word can compute (item 377). Each states whether it may point into another document; a number may not (ADR 0102).

<!-- keimeno: #k6fe9mvzgc -->
## Consequences

- References to headings read as authors write them, and the word is never wrong in case.
- "Section 2.3" typed as text can become a reference by replacing only the number (item 352).
- The stylesheet gains an optional section, so its format stays 1.
