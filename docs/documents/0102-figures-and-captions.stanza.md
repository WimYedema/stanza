---
stanza-format: 1
title: "ADR 0102: Figures and captions"
---

<!-- stanza: #zwxfvcxwda -->
# ADR 0102: Figures and captions

Status: Proposed. Backlog item 163, with items 164 and 220 after it; refines ADRs 0001, 0004, 0068 and 0081. Spike 219 (`spike-findings`, "Figures and captions in Word") gives the rule for the page. The points under Decision were agreed with the product owner on 2026-11-27 and 2026-11-28; the questions at the end are still open.

<!-- stanza: #0mn86wag4g -->
## Context

Stanza has no figures. An image in a document is dropped with the warning `image-unsupported`, and only its alt text is kept. The product vision puts images and captions in the later tier, and computes caption numbers and the text of references ("Figure 3") rather than leaving them to Word fields. Item 163 narrows a first release: one local PNG or JPEG per figure, top-level and centred, at full or half the text width, with alt text, an optional caption and a computed number, and nothing that floats, wraps, crops or sits side by side.

Much of what figures need is there: the covers load images from the project, check them and embed them in DOCX (ADR 0089), the editor receives images for the covers, references go by ID (ADRs 0068, 0073), and ADR 0081 decided an inline atom for values that Stanza computes, `![label](stanza:title)`. What is missing is captions, their numbers, and reference text that Stanza fills in. Tables need the same, so they are designed together.

<!-- stanza: #ydxym8f7dc -->
## Decision

<!-- stanza: #agm82k12r2 -->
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

<!-- stanza: #vbknqmyykj -->
### A caption of a table

A table gets a caption the same way: a paragraph with the style `caption` directly after the table. Where it is drawn, above or below the table, is a matter of the stylesheet (open question 2).

<!-- stanza: #73ajxrd805 -->
### The document model

`core` gains a block `figure`: its ID, the path, the alt text or decorative, the size, and an optional caption (inline content). A table gains an optional caption. Both are checked in `core`: the alt text, the caption's style, a caption with nothing to belong to. Whether the image file exists, is PNG or JPEG and is sharp enough is checked when the project is loaded, as for cover images.

<!-- stanza: #yx49e5xk82 -->
### Numbers

- **Captioned figures and captioned tables are numbered in document order, each kind on its own, per document,** since each document is its own DOCX. Numbering across a collection is item 178.
- **The stylesheet gives the label and the separator,** for example `Figure` and `.` , and `Table`: the caption is drawn as "Figure 3. The pump station after the refit…". The label is the stylesheet's, so a document in another language names its own. The number is never in the file.

<!-- stanza: #343rjgaevd -->
### References with computed text

A reference whose text Stanza computes is an atom in the notation of ADR 0081, with the ID as its target:

```markdown
The intake is shown in ![figure](stanza:number:k7m2q9x4zb).
```

- It is drawn as the label and number of the target, "Figure 3", and is a link to it, in the editor and in DOCX (a link to the bookmark, ADR 0009). It is computed when drawn and built, never stored.
- **The bracket text identifies the atom** and is not a cached value, as in ADR 0081; on GitHub it shows as that text.
- **Targets:** a captioned figure or table, and later a numbered heading ("section 2.3", ADR 0011). A target without a number, or that is gone, is an error, as a broken reference is (ADR 0068).
- An ordinary reference, `[the intake](#k7m2q9x4zb)`, stays as it is: a link with the text the author wrote.

<!-- stanza: #ks9923vad8 -->
### On the page (from spike 219)

- **The image paragraph has keep-with-next, the caption keep-lines-together,** so Word keeps a figure and its whole caption on one page.
- **The exporter scales a picture down** when it and its caption do not fit in the text area of the page template: Word never does, and the limit is exact. The caption's lines are estimated as the cover text of ADR 0099 is, a character as half the font size, with room to spare.
- **A figure that would have to shrink to less than half its width** gets a warning (`figure-too-tall`); it is still built.
- **A picture with less than 150 pixels per inch** at its printed width gets a warning (`figure-low-resolution`).
- **The figure style may not set an exact line height,** which would cut the picture off; the stylesheet check refuses it.

<!-- stanza: #4gh815chrn -->
### The stylesheet

Two reserved paragraph styles, like the headings: `figure` (spacing and alignment of the image paragraph, centred by default) and `caption`. A section for the numbering of captions gives the labels and the separator per kind, and whether a table's caption goes above or below.

<!-- stanza: #e5z0scr42z -->
### The editor

- The image is drawn at its size on the page, with its caption under it, editable as a paragraph. The caption's number is drawn but cannot be edited.
- **Inserting a figure** picks a PNG or JPEG file; a file outside the project is copied into `assets/` first. The alt text is asked for when the figure is made. **Replacing the image** keeps the ID.
- Alt text, size and decorative are set where the selected block's properties are; in the direction of `ux-principles` that is the inspector.
- The atom of a computed reference is made from the list of targets of ADR 0069, which offers only headings today and then also offers the numbered figures and tables; typing "figure" to make one is item 220.

<!-- stanza: #zb1ree10h7 -->
### DOCX

The image paragraph has the style `figure`, the bookmark of the figure's ID, and the picture inline at the computed size. The caption paragraph has the style `caption`, with the label and number as text before the caption's own text, not as a SEQ field. A computed reference is a hyperlink to the bookmark with the computed text.

<!-- stanza: #mtd9w2qgj7 -->
## Format

Documents with a figure, a table caption or a computed reference use document format 2, the same version that ADR 0081 introduces for metadata atoms, whichever is built first. A document of format 1 cannot hold a figure, so an older Stanza refuses such a document instead of dropping its images when it saves. Format-1 documents are read and kept as they are; inserting a figure upgrades the document, as inserting a metadata atom does. The stylesheet gains the two reserved styles and the caption numbering, optional and with defaults, so its format stays 1.

<!-- stanza: #fg0qjr8ay6 -->
## Consequences

- Figures and table captions come with numbers and references that cannot go stale.
- The same atom serves numbered headings later, and the table of figures and tables (item 164) can be built from the numbers.
- Floating figures, figures in lists or tables, side by side, SVG and boxes stay out, as item 163 says; each would need its own decision.
- Not tested in Word for the web, Word for Mac or LibreOffice (spike 219).

<!-- stanza: #7m7k140gyf -->
## Open questions for the product owner

1. **The atom's form.** `![figure](stanza:number:k7m2q9x4zb)`, as above, or with `#` before the ID, `stanza:number#k7m2q9x4zb`, which reads more like the ordinary reference `#k7m2q9x4zb`?
1. **Table captions above or below?** Above is common in reports; below keeps one rule for figures and tables. The proposal is a stylesheet setting, defaulting to above for tables and below for figures.
1. **The order of work.** The proposal: (a) figures without numbers (format, model, checks, DOCX, shown in the editor); (b) inserting and replacing in the editor; (c) captions with numbers and computed references, for figures and tables together; then items 164 and 220. Each step is usable on its own.
