---
keimeno-format: 1
title: "Figures and captions"
type: "adr"
decided: "2026-11-28"
items:
  - "B-163"
  - "B-164"
  - "B-220"
number: "0102"
packages:
  - "core"
  - "format"
  - "export-docx"
  - "editor"
refines:
  - "0001"
  - "0004"
  - "0068"
  - "0081"
status: "Accepted"
summary: "Figures, captions of figures and tables, their numbers, and references to them."
topic: "Format and domain"
---

<!-- keimeno: #zwxfvcxwda -->
# Figures and captions

Backlog item 163, with items 164 and 220 after it, all done 2026-11-29; refines ADRs 0001, 0004, 0068 and 0081. Spike 219 (`spike-findings`, "Figures and captions in Word") gives the rule for the page.

<!-- keimeno: #0mn86wag4g -->
## Context

Stanza has no figures. An image in a document is dropped with the warning `image-unsupported`, and only its alt text is kept. The product vision puts images and captions in the later tier, and computes caption numbers and the text of references ("Figure 3") rather than leaving them to Word fields. Item 163 narrows a first release: one local PNG or JPEG per figure, top-level and centred, at full or half the text width, with alt text, an optional caption and a computed number, and nothing that floats, wraps, crops or sits side by side.

Much of what figures need is there: the covers load images from the project, check them and embed them in DOCX (ADR 0089), the editor receives images for the covers, references go by ID (ADRs 0068, 0073), and ADR 0081 decided an inline atom for values that Stanza computes, `![label](stanza:title)`. What is missing is captions, their numbers, and reference text that Stanza fills in. Tables need the same, so they are designed together.

<!-- keimeno: #ydxym8f7dc -->
## Decision

<!-- keimeno: #agm82k12r2 -->
### A figure in the file

A figure is an image alone in a paragraph, with the annotation before it. Its caption, if it has one, is the next paragraph, with the style `caption`:

```markdown
<!-- stanza: #k7m2q9x4zb size="half" -->
![Three tanks beside the pump house, seen from the road](../assets/pump-station.png)

<!-- stanza: .caption -->
The pump station after the refit, with the [new intake](#a1b2c3d4e5).
```

- **It renders on GitHub** as an image with a paragraph under it, which is how the file reads without Stanza.
- **The ID is required,** as for headings and tables (ADR 0001): a figure can be referred to. Replacing the image keeps the ID; a copy gets a new one (ADR 0024).
- **`size`** is `full` (the default, then not written) or `half`: the share of the text width of the page template. The aspect ratio is always kept. There is no other size.
- **The alt text** is the image's text in brackets. It is required. A purely decorative figure says so with `decorative="true"` and has empty brackets; empty brackets without it are an error.
- **The path** is relative to the document, so that GitHub shows the image, and must stay inside the project. Only PNG and JPEG.
- **The caption** is the paragraph directly after the image paragraph, when it has the style `caption`. It holds text with marks and references like any paragraph. A caption paragraph that follows no figure or table is an error. Without a caption, a figure has no number.

<!-- keimeno: #vbknqmyykj -->
### A caption of a table

A table gets a caption the same way: a paragraph with the style `caption` directly after the table. Where a caption is drawn is a setting of the stylesheet, per kind: above the table and below the figure by default.

<!-- keimeno: #73ajxrd805 -->
### The document model

`core` gains a block `figure`: its ID, the path, the alt text or decorative, the size, and an optional caption (inline content). A table gains an optional caption. Both are checked in `core`: the alt text, the caption's style, a caption with nothing to belong to. Whether the image file exists, is PNG or JPEG and is sharp enough is checked when the project is loaded, as for cover images.

<!-- keimeno: #yx49e5xk82 -->
### Numbers

- **Captioned figures and captioned tables are numbered in document order, each kind on its own, per document,** since each document is its own DOCX. Numbering across a collection is item 178.
- **The stylesheet gives the label and the separator,** for example `Figure` and `.` , and `Table`: the caption is drawn as "Figure 3. The pump station after the refit…". The label is the stylesheet's, so a document in another language names its own. The number is never in the file.

<!-- keimeno: #343rjgaevd -->
### References with computed text

A reference whose text Stanza computes is an atom in the notation of ADR 0081, with the ID as its target:

```markdown
The intake is shown in ![figure](stanza:number:k7m2q9x4zb).
```

- It is drawn as the label and number of the target, "Figure 3", and is a link to it, in the editor and in DOCX (a link to the bookmark, ADR 0009). It is computed when drawn and built, never stored.
- **The bracket text identifies the atom** and is not a cached value, as in ADR 0081; on GitHub it shows as that text.
- **The target is `stanza:number:` and the ID,** in the shape of the metadata values (`stanza:field:subtitle`): what follows `stanza:` names what Stanza computes, in parts separated by colons. It takes no file name as a location hint (ADR 0077), since the ID is unique in the project.
- **Targets:** a captioned figure or table, and later a numbered heading ("section 2.3", ADR 0011). A target without a number, or that is gone, is an error, as a broken reference is (ADR 0068).
- An ordinary reference, `[the intake](#k7m2q9x4zb)`, stays as it is: a link with the text the author wrote.

<!-- keimeno: #ks9923vad8 -->
### On the page (from spike 219)

- **The image paragraph has keep-with-next, the caption keep-lines-together,** so Word keeps a figure and its whole caption on one page.
- **The exporter scales a picture down** when it and its caption do not fit in the text area of the page template: Word never does, and the limit is exact. The caption's lines are estimated as the cover text of ADR 0099 is, a character as half the font size, with room to spare.
- **A figure that would have to shrink to less than half its width** gets a warning (`figure-too-tall`); it is still built.
- **A picture with less than 150 pixels per inch** at its printed width gets a warning (`figure-low-resolution`).
- **The figure style may not set an exact line height,** which would cut the picture off; the stylesheet check refuses it.

<!-- keimeno: #4gh815chrn -->
### The stylesheet

Two reserved paragraph styles, like the headings: `figure` (spacing and alignment of the image paragraph, centred by default) and `caption`. A section for the numbering of captions gives the labels, the separator and the place of the caption (above or below) per kind.

<!-- keimeno: #e5z0scr42z -->
### The editor

- The image is drawn at its size on the page, with its caption under it, editable as a paragraph. The caption's number is drawn but cannot be edited.
- **Inserting a figure** picks a PNG or JPEG file; a file outside the project is copied into `assets/` first. The alt text is asked for when the figure is made. **Replacing the image** keeps the ID.
- Alt text, size and decorative are set where the selected block's properties are; in the direction of `ux-principles` that is the inspector.
- The atom of a computed reference is made from the list of targets of ADR 0069, which offers only headings today and then also offers the numbered figures and tables; typing "figure" to make one is item 220.

<!-- keimeno: #zb1ree10h7 -->
### DOCX

The image paragraph has the style `figure`, the bookmark of the figure's ID, and the picture inline at the computed size. The caption paragraph has the style `caption`, with the label and number as text before the caption's own text, not as a SEQ field. A computed reference is a hyperlink to the bookmark with the computed text.

<!-- keimeno: #mtd9w2qgj7 -->
## Format

Documents with a figure, a table caption or a computed reference use document format 2, the same version that ADR 0081 introduces for metadata atoms, whichever is built first. A document of format 1 cannot hold a figure, so an older Stanza refuses such a document instead of dropping its images when it saves. Format-1 documents are read and kept as they are; inserting a figure upgrades the document, as inserting a metadata atom does. The stylesheet gains the two reserved styles and the caption numbering, optional and with defaults, so its format stays 1.

<!-- keimeno: #fg0qjr8ay6 -->
## Consequences

- Figures and table captions come with numbers and references that cannot go stale.
- The same atom serves numbered headings later, and the table of figures and tables (item 164) can be built from the numbers.
- Floating figures, figures in lists or tables, side by side, SVG and boxes stay out, as item 163 says; each would need its own decision.
- Not tested in Word for the web, Word for Mac or LibreOffice (spike 219).

<!-- keimeno: #kj74b59zxp -->
## Order of work

Each step is usable on its own:

1. Figures without numbers: the format, the model, the checks of the image files, DOCX, and the figure shown in the editor.
1. Inserting and replacing a figure in the editor, with its alt text and size.
1. Captions with numbers and references with computed text, for figures and tables together.
1. Then the table of figures and tables (item 164) and typing "figure" to make a reference (item 220).
