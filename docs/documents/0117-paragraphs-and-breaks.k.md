---
keimeno-format: 1
title: "Paragraphs and breaks"
type: "adr"
decided: "2026-12-05"
items:
  - "B-315"
number: "0117"
packages:
  - "core"
  - "format"
  - "editor"
refines:
  - "0004"
  - "0005"
  - "0022"
status: "Accepted"
summary: "Paragraphs and breaks: Enter in an empty paragraph makes a break; no empty paragraphs."
topic: "Editor"
---

<!-- keimeno: #z0p0n13vra -->
# Paragraphs and breaks

Backlog item 315, from a bug the product owner found on 2026-12-05 and the way of entering text that the product owner proposed, with its mockup (https://claude.ai/artifact/C7K7FUHkj3HMEVQLBCp8qr, page "Paragraphs and breaks (item 315)"). Refines ADR 0004 (the document model), ADR 0005 (the dialect and its normal form) and ADR 0022 (the schema of the editor). Builds on the UX principles (`ux-principles`), principles 4, 6, 10 and 18.

<!-- keimeno: #ysjjmr8k71 -->
## Context

In the editor, Enter in an empty paragraph makes another empty paragraph, so a person can put several empty lines between two paragraphs. The file cannot hold them: Markdown has no empty paragraph, and the normal form drops them (ADR 0005). Undo is the undo of the text (ADR 0022), and the page is drawn again from the text, so an undo makes the empty lines go. The DOCX, made from the file, never has them. The editor shows something that the file does not hold.

Empty lines for space are the habit of Word that the product vision rules out: the space between paragraphs is a property of their style, not content. But a person who presses Enter twice often means something: that a part ends and another starts. A scene of a story, a stanza of a poem and a part of a letter end that way. That is meaning, and it has no place in the model.

The model has no line break inside a paragraph either (ADRs 0004 and 0005). Poetry is the case that seems to need one. It does not: a line of a poem can be a paragraph of its own, in a style without space between its paragraphs, and a hanging indent makes a long line wrap as a line of verse does, which a line break inside a paragraph cannot.

Markdown has a block for a break between parts: the thematic break, `***`. The parser reads it today only to report `thematic-break-unsupported`.

<!-- keimeno: #1mrrbf98bz -->
## Decision

<!-- keimeno: #kvrwtayf66 -->
### The break

A **break** is a block of its own, which separates two parts of a text: scenes, stanzas, parts of a letter. It has no content. It is written as a thematic break, `***` on a line of its own, and read from any thematic break (`***`, `---`, `___`). It can have an ID, as other blocks can, and a style.

The stylesheet gives it its look in a style of its own kind, `break`, as it gives a table its look: the space it takes, and what is drawn in it, nothing, a rule or a text such as ⁂. The built-in style draws ⁂, centred in an empty line of the body style, so that a person who presses Enter twice sees at once that a break is a thing of its own, and not space; the DOCX shows the same. A project that wants space alone, or a rule, declares its own `break` style, and can add others, such as `scene`.

<!-- keimeno: #m2d2sw1jmm -->
### Entering text

- **Enter** ends the paragraph and starts a new one, as today. A line of a poem is a paragraph.
- **Enter in an empty paragraph** turns it into a break and puts the cursor in a new paragraph after it. So Enter twice at the end of a paragraph, or at the start of one, leaves a break between the two.
- **Enter in an empty paragraph after a break** does nothing. The editor says why in a short note at the cursor, which its live region also reads out: "One break separates two parts. The space it takes comes from its style." (principles 4 and 10). The note goes when the person types or moves the cursor.
- **The exceptions keep the meaning people expect.** In a list, Enter in an empty item leaves the list. In a code block, Enter is a new line. In a table cell, Enter in an empty paragraph does nothing: a break has no meaning in a cell.
- **An empty paragraph that the cursor leaves is dropped**, as the file would drop it, so the page always matches the file.
- The block list of the top bar has Break among the block types, after Code block, for a person who does not use Enter twice.

<!-- keimeno: #5j7q555wtm -->
### The editor always shows a break

Whatever its style draws, the editor marks a break with a thin, light, solid line across the text column in the colour of the editor's marks, not of the stylesheet, so that a break is never invisible, and a break meant as space alone is still seen (principle 6). The line is not drawn content (ADR 0115): the break is typed in the document. Selected, the break gets the outline of a selected block and the tag `⁂ break` in the margin, or the name of its style. It is selected, copied and deleted as a block.

<!-- keimeno: #qpdr8ygx9t -->
### Checks and the normal form

- `break-repeated` (warning): two breaks with nothing between them. `stanza format` keeps one.
- `break-at-edge` (warning): a break at the start or the end of the document, or of a section, right after its heading or right before the next. `stanza format` drops it.
- `thematic-break-unsupported` goes.
- A break is a block at the top level, or of a list item. It is not allowed in a table cell, where the parser reports `break-in-cell` and the normal form leaves it out.

<!-- keimeno: #73xf29y9n6 -->
### DOCX, CSS and import

- **DOCX:** an empty paragraph in the break style's paragraph style, with its space before and after, and its text or a bottom border when the style draws one. It is kept with the paragraph after it, so a page does not start with a break.
- **CSS:** a block with the class `stanza-break` and the class of its style, the height of a line of its paragraph style; the style's text or rule is drawn in its `::before`, so that `::after` stays free for the tag of a selected block. In the editor the block holds the editor's own line.
- **Word import:** a run of empty paragraphs between two paragraphs of the body becomes one break. Empty paragraphs elsewhere, such as before a heading, at the start or end of the document or of a cell, are dropped, as today. Two line breaks in a row inside a paragraph still end the paragraph (ADR 0049).

<!-- keimeno: #9ngzrrmd54 -->
## Consequences

- What the editor shows is what the file holds: the bug of the empty lines goes, and undo and the DOCX agree with the page.
- A person who presses Enter twice gets a break, which means something and is styled once, in place of empty lines that each document spaces its own way.
- Poetry is one paragraph per line, with a break between stanzas; its look is a paragraph style and a break style.
- The model gains one block and no inline content. There is still no line break inside a paragraph; a need for one that a paragraph per line does not meet would be a new decision.
- A Markdown file with thematic breaks, which was reported, is now read.
- A Word document that uses empty paragraphs for space gets breaks where they separate paragraphs of the body; the checks show them, and the person removes those that were only space.

<!-- keimeno: #0arwtmhza9 -->
## Alternatives considered

- **A line break inside a paragraph** (Shift+Enter, a backslash at the end of the line in the file, `w:br` in DOCX), for poetry and addresses. It adds inline content to the model, rules for breaks at the edges and in a row, and a second way to end a line. A paragraph per line covers poetry and addresses, and gives verse its hanging indent.
- **Empty paragraphs kept in the file**, written as a paragraph with only a non-breaking space or a comment. It keeps the habit of space as content, which the product vision rules out, and makes the file unlike plain Markdown.
- **Enter in an empty paragraph does nothing**, with no break. Simple, but it drops the meaning a person gives to the second Enter, and leaves no way to separate parts.
- **A built-in style of space alone**, decided first and then changed by the product owner on the same day: a break that looks like space is taken for space, so people would keep using it as such, and an accidental one would go unseen in the DOCX. ⁂ teaches what a break is better than the message on the third Enter.
- **The break shown only as its style draws it.** A break of space alone could not be told from the space between paragraphs, so an accidental one would not be seen.

<!-- keimeno: #1tcn1hfwek -->
## Not covered

- A line break inside a paragraph.
- A page break as content; where a page breaks is for the styles (keep with next, page break before).
- The numbering of parts, such as I, II, III between stanzas.
