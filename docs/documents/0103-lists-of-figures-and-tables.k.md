---
keimeno-format: 1
title: "Lists of figures and tables"
type: "adr"
decided: "2026-11-29"
items:
  - "B-164"
number: "0103"
packages:
  - "core"
  - "format"
  - "export-docx"
refines:
  - "0018"
  - "0102"
status: "Accepted"
summary: "Lists of figures and of tables (`stanza-toc` with `of`)."
topic: "Format and domain"
---

<!-- keimeno: #nvkpd4vm7z -->
# Lists of figures and tables

Backlog item 164; refines ADRs 0018 and 0102.

<!-- keimeno: #fmxmvk1vbp -->
## Context

ADR 0102 gives captioned figures and tables a number per document, and names a table of figures and tables as the next step. ADR 0018 made the table of contents: a `stanza-toc` block, entries that are visible without any update, and page numbers that Word fills in when the stylesheet asks for them.

Word builds its own list of figures from numbering fields (SEQ) in the captions. ADR 0102 decided that a caption's number is text, not a field, so that the number is the one Stanza computes and the same everywhere. Word's own list therefore finds nothing, and the page numbers need another way.

<!-- keimeno: #h1dq03x7tg -->
## Decision

<!-- keimeno: #2pap4rsq7b -->
### The block

A list of figures or of tables is the table-of-contents block with the option `of`:

````markdown
```stanza-toc
of: figures
```
````

- **`of`** is `figures` or `tables`, one kind per list; there is no list of both. A document may have either or both, and several of each.
- **Without `of`** the block is the table of contents of ADR 0018, as before. `of` and `depth` do not go together (`invalid-toc-options`).
- **The entries** are the captioned figures or tables of the document, in order, each as its caption is drawn: the label, the number, the separator and the text of the caption, "Figure 1. The pump house.". Each links to the bookmark of its figure or table. A block without a caption has no number and no entry.
- **A heading above the list,** such as "List of figures", is the author's own heading, as for a table of contents.
- **Rules of ADR 0018 that stay:** the block is only allowed at the top level, and a list with nothing to list is a warning (`toc-empty`) and writes nothing.

<!-- keimeno: #zv72dfjt88 -->
### The style

The entries are paragraphs of the style `table-of-figures`, in Word the built-in style "Table of Figures". Like `figure` and `caption` (ADR 0102), it is built in when the stylesheet declares none: the body text with no spacing. Entries of a list of tables use the same style, as in Word.

<!-- keimeno: #s5pmr0qbd2 -->
### Page numbers

With `page-numbers` on (ADR 0018), page numbers come from hidden entry fields:

- **Each caption gets a TC field,** a hidden Word entry field that holds the text of its entry, with the identifier `F` for figures or `T` for tables. The caption stays plain text, as ADR 0102 decided; the field has no visible result.
- **Each list is one Word field over those entries,** `TOC \h \f F` or `TOC \h \f T`, marked for update. Its cached result is the entries, linked and with an empty page number, so the list is useful before any update. Word asks once on open, as for the table of contents, and fills in the page numbers.
- **The right tab** of the page numbers is at the text width of the page template, with a dot leader, as for the table of contents.

With `page-numbers` off, the list is plain linked paragraphs, with no field, no TC fields and no prompt.

<!-- keimeno: #9w5mbab13d -->
### The editor

The block is drawn like the table of contents: a box with a label ("List of figures") and the entries as they will be written, without page numbers, from the document as it is in the editor.

<!-- keimeno: #fjd1qaewnj -->
### Format

The document format has no change: the block and its body already exist. The stylesheet format stays at version 1, since the style is built in and the option is in the document.

<!-- keimeno: #kgbjx7tm5d -->
## Consequences

- Reports get their lists of figures and tables, linked and in the look of the stylesheet, with page numbers after one update in Word.
- The captions stay text, so the numbers stay those of Stanza, in the lists as in the captions and references.
- A Word update writes the entries from the TC fields. Whether it keeps the style `table-of-figures` for entries from TC fields, or uses its `TOC 1` style, is not yet tested in Word (spike 219 tested figures, not lists); if it uses `TOC 1`, the entries take the look of the first level of the table of contents after the update.
- Not tested in Word for the web, Word for Mac or LibreOffice.

<!-- keimeno: #zngx7p85z9 -->
## Alternatives considered

- **New block kinds,** `stanza-figures` and `stanza-tables`. Two more kinds for what is a table of contents of another kind of entry; the page-number setting would be shared anyway.
- **One list of figures and tables together.** Reports have separate lists, and Word's lists are per label.
- **SEQ fields in the captions,** so that Word's own list works. It would make the caption number a field that Word can recompute, against ADR 0102.
- **No page numbers.** Simpler, but the setting of ADR 0018 would mean nothing for these lists.
