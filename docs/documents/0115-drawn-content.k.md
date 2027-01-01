---
keimeno-format: 1
title: "Drawn content"
type: "adr"
decided: "2026-12-05"
items:
  - "B-309"
number: "0115"
packages:
  - "editor"
  - "css"
  - "vscode"
status: "Accepted"
summary: "Drawn content in one light grey wash, with where it comes from on hover and in the inspector."
topic: "Editor"
---

<!-- keimeno: #7epv8vwqmz -->
# Drawn content

Backlog item 309, asked for by the product owner on 2026-12-05, with its mockup (https://claude.ai/artifact/C7K7FUHkj3HMEVQLBCp8qr, page "Drawn content (item 309)"). Builds on ADR 0105 (the document editor layout) and on the UX principles (`ux-principles`), principle 18 above all. Reviews the looks that ADRs 0018, 0080, 0102, 0103, 0111 and 0113 gave their parts.

<!-- keimeno: #px93pakgxa -->
## Context

The editor shows content that is not typed in the document. It comes from elsewhere in the document, from the stylesheet or from the data of the project, and the editor draws it. Each part got its own look when it was built:

- A table of contents and a list of figures or tables (ADRs 0018, 0103): a dashed box with a label in capitals, such as "Table of contents (down to level 2, page numbers added by Word)".
- A view (ADR 0111): the same box, labelled "View of risks, read-only: edit the data at its source".
- A heading number: drawn at 70% opacity, and it cannot be selected.
- A caption number (ADR 0102): it cannot be selected, but looks typed.
- The text of a computed reference: it looks typed, and is marked only when its target is gone.
- The labels of a form (ADR 0113): header cells that cannot be typed in, with a title on hover.
- The generated values of the document's properties (ADR 0080): a heading "System and generated values (read-only)".

That is seven parts with five looks. The labels say again what a shared look could say once. More parts will come, such as content included from another document. Principle 18 asks for one look for one kind of thing.

<!-- keimeno: #yrttmm9v3q -->
## Decision

Content that the editor draws, and that is not typed in the document, is **drawn content**. It has one look: a light grey wash, which goes when the content is clicked. The look never says where the content comes from; hover and the inspector do. Of four options drawn in the mockup (a wash cleared when clicked, a thin bar on the left, a dotted frame with a tab, shading only when clicked) the product owner chose the first.

**Drawn content is in the wash.** A table of contents, a list of figures or tables, a view, the text of a computed reference, the labels of a form, and later included content get the same light grey wash. A block gets no border and no label. Inside the wash the content is drawn in the styles of the document. An empty block says so inside the wash ("No headings yet."). The wash is one colour of the editor's own CSS, not of the stylesheet, unlike the selection, the mark of a changed block and the marks of the checks.

**Clicked, it shows as printed.** A drawn block or reference that is selected loses the wash, and only the selection outline remains. The labels of a form lose it while the cursor is in the form, and then show as the table style draws them. It still cannot be typed in.

**Numbers from the style are not drawn content.** Heading, caption and list numbers belong to the formatting of their paragraph, as list numbers do in Word, and get no wash. Heading numbers lose their 70% opacity, so they show as printed. As today, they cannot be selected.

**Hover says where the content comes from and how to change it.** It is one sentence, such as "A table of contents, drawn from the headings down to level 2. Change a heading to change it." For a block, the same sentence opens the inspector, in a section Source.

**The properties panel follows the same rule.** Generated values are in the wash of the inspector, among the other properties, without a heading of their own.

**A problem keeps its own mark.** The bar in the margin and the wavy line stay as they are. The wash never means a problem, and a drawn part with a problem shows both.

**Screen readers get what the label said.** A drawn block is a group whose accessible name is its sentence.

**What is not drawn content.** A value of a form chosen with a control (a list of choices, a check box) is typed in the document; only the control is drawn. A figure's image is in the document, by its file. A Mermaid diagram is drawn from its source, but the source is in the document and is edited in place (item 268), so it keeps its own look.

<!-- keimeno: #ry114qerby -->
## Consequences

- The dashed box and the labels in capitals are gone. Their text is the title and the accessible name of the block, and the Source of the inspector.
- One class, `stanza-drawn`, and one rule in the editor's own CSS give the look. The labels of a form have a second rule, which outweighs the header cells of the table style while the form does not hold the cursor.
- A person who has not seen the editor before learns one look, not five.
- The hover sentences replace texts that were spread over the code. Each part has one.
- A block without a label is harder to tell from the content around it; the wash carries that alone.

<!-- keimeno: #hf8vvjfsee -->
## Alternatives considered

- **A thin bar on the left**, as Obsidian marks an embedded note. The editor already uses bars on the left for the checks (ADR 0057), so a drawn bar would be read as a problem, or need a colour of its own.
- **A dotted frame, with a tab naming the content when clicked**, as Word marks a content control. It is clear, but the tab puts a label on the page again, and the inspector already names the selection.
- **Shading only when clicked**, Word's default for fields. The page then looks as printed at rest, but a person learns that a block cannot be typed in only by trying.
- **A label on every drawn block, in one shared form.** It repeats on every page what the look already says.

<!-- keimeno: #7s9yc6ck33 -->
## Not covered

The look of included content, which has no ADR yet; it takes the wash when it comes. The style editor's specimen and the data editor, which are read-only as a whole and show this in their own way (UX principle 11). A link from the Source of a view to its set, which comes with the data editor (ADR 0114).
