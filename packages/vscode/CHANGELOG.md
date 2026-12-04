# Changelog

## 0.5.0

A new layout for both editors: a top bar, the page in the centre and an inspector beside it. Diagrams written as Mermaid text, and review comments in a tab of their own.

- **Document editor.** A path bar under the top bar shows where the cursor is, from the document down to the mark; choosing a level outlines that block and tags it with its style. An inspector on the right shows what is chosen: its style, the marks its style offers, its ID and what refers to it, a figure's alt text and size, its caption, and its checks. It folds into a rail when the editor is narrow.
- The top bar is one row that never wraps: the rarest actions fold into `⋯` when it is narrow. **Export DOCX** is a button and a command.
- Zoom is in the status bar, with steps and **Fit width**, and commands to zoom in, out and reset. The Sheet button and the plain page are gone.
- **The Review tab.** A document's review threads are in a tab of the inspector, numbered as markers in the margin of the page, with Push and Pull at the top. Threads whose text is gone can be reattached to the selection, and changes made in Word are listed, never applied.
- **The Problems tab** lists the checks of the document, those at the cursor first, with their quick fixes. A mark that a style does not offer gets a note at the cursor with **Declare variant**. The document's properties (title, authors, metadata) are in the inspector.
- **Diagrams.** A top-level ` ```mermaid ` fence is a diagram, numbered, captioned and referred to like any figure, with its alt text in the annotation (`alt="…"`). Its picture is stored in `assets/diagrams/` as an SVG with a PNG beside it; Word gets the SVG with the PNG as its fallback, at its own size and never enlarged.
- **Diagram** in the top bar inserts one; a double click edits its text under the drawing, which is drawn again as you type, with Mermaid's error and line when it cannot be. A diagram whose picture is missing or out of date is drawn again when the document opens.
- `stanza diagrams` draws the pictures with an installed Edge or Chrome, never downloading one; `stanza diagrams --check` needs no browser, for CI. Validating reports a diagram without a picture or with one that is out of date, and a diagram that sets its own theme or colours. A `diagrams` section in the stylesheet gives the colours of diagrams as tokens; the font is that of the body text.
- **Style editor.** The views are **Styles**, **Page layout**, **Theme** and **Uses in project**, with one inspector for what is selected. Styles shows every style at once, in groups, drawn on real text from the project; the inspector shows what a style sets, what it inherits and from which style, its marks and how much the project uses it.
- **Marks** in the Styles view is a grid of paragraph styles against Strong, Emphasis, Code and Link. A gap, where no style of the chain says anything about a mark, can be declared, declared with changes, or left off on purpose (`false`); the top bar counts the gaps.
- Table styles are sample tables whose parts (table, header row, banded rows, borders, cell text) are selected on the sample, each shown on its own in the inspector.
- **Theme** says how many styles use each colour and font, and the inspector of a token lists every style, table part and page layout that uses it, each a link.
- **Edit style** in the document editor opens the style of the block at the cursor, its sample showing that block, and **Back to document** returns. **Uses in project** lists every use of a style by document; a click opens the document there.
- Both editors look the same: square pages on the same grey desk, and the chosen block, sample or cell outlined in one colour.

## 0.4.0

Figures and captions: pictures in documents, numbered captions for figures and tables, references that keep their numbers right, and lists of figures and tables.

- A figure is a PNG or JPEG alone in a paragraph, with alt text that says what it shows, or marked as decorative, at the full or half width of the text. The **Figure** button picks the image, copies it into `assets/` when it comes from outside the project, and asks for the alt text and size; a double click changes a figure or replaces its image.
- Validating a document reports an image that is missing, not a PNG or JPEG, or outside the project, and warns about one that is too tall for a page or has too few pixels for print. In Word a figure is scaled down so that it and its caption fit on one page.
- A caption of a figure or table is the paragraph of the style `caption` after it. Captions are numbered per document, "Figure 1. " and "Table 1. ", drawn below a figure and above a table; a `captions` section in the stylesheet sets the labels, the separator and the position. The **Caption** button adds one.
- A reference such as `![figure](stanza:number:<id>)` shows the current number of its figure or table, "Figure 2", and links to it. Make reference, typing `@`, and typing "Figure " or "Table " offer the numbered figures and tables; a typed number or the arrow keys choose one, and Enter or Tab inserts it.
- A list of figures or of tables is a table of contents with `of: figures` or `of: tables`, added with the **Figures** and **Tables** buttons. With page numbers on, Word fills them in when it updates the fields.
- The styles `figure`, `caption` and `table-of-figures` are built in, so a stylesheet does not have to declare them.
- A document opens faster in the Stanza editor: project files are read with less waiting, and the editor's script is fetched together with what it shares with the style editor.

## 0.3.0

Cover pages: a cover laid out like a corporate one, made in the style editor, started from a preset or imported from a Word template.

- A cover can be divided into rows of a height, or into a grid of columns, rows and named areas, with a logo or other images, margins of its own, background colors for rows and areas, and a background image behind the whole page.
- A title block at the top of the first page, for documents without a cover: a logo, the title and a table of metadata above the text.
- Headers and footers can be grids too, with a logo or several lines, at a distance from the edge of the page that you choose.
- The style editor's **Page layout** tab shows the two parts of a layout, **Cover page** and **Body pages**, each with its own preview. Columns, rows and areas are set in the panel, and areas are made by dragging across the cells of the preview; arrows in the preview show what a size field sets.
- Start a cover from one of five presets: classic, title in the lower third, bands, side band, or a controlled document with a table of its number, version, status, date and classification.
- `stanza import cover` imports the cover, header and footer of a Word template (`.dotx` or `.docx`): its layout, frames, tables, text boxes, coloured shapes and pictures, with placeholders and content controls as the title, authors and other values.
- Validating a document warns when its text, such as a long abstract, is too long for its area of the cover, which Word would cut off without a sign.
- The editor shows the cover and title block of a document as they will look.
- A change that would lose what was made, such as switching a cover to none, asks first.

## 0.2.0

The review round in Word: push a document to a review folder, pull the comments back, and work through them beside the text.

- **Stanza: Push for Review** and `stanza review push` build a document and write it to a review folder, replacing the file there unless it was saved in Word and not pulled, or writing a new one beside it.
- **Stanza: Pull Review Comments** writes the comments of a reviewed DOCX into a review document in `reviews/`: one heading per thread, linked to the commented text, with replies, resolved state and reactions, and the changes reviewers made to the text, which are never applied.
- Review comments in the editor: the comments of a document's reviews are shown beside the commented text, as cards or as markers in a narrow editor, and can be resolved, reopened and opened in their review document.
- Review buttons in the Stanza editor: **Push** to the document's review folder, **Pull** from the file pushed there, and a status that says which is due, such as new comments from reviewers.
- A push says how many comments leave the file it replaces, and VS Code asks first, with a choice not to ask again.
- Pulled review comments keep their bold, italic, code and links; a mention stays the reviewer's name, without the address.
- Every exported DOCX records the document, the Git commit and whether it had uncommitted changes, and carries its own source, hidden in the file.
- `review-protection: none` in `stanza.yaml` exports documents without the protection for comments, so that reviewers in Word for the web can comment.
- Building no longer stops when one of the files is open in Word: that file is reported and the others are written.
- Inline code and code blocks in the Stanza editor keep the colours of the stylesheet in a dark theme, as the rest of the page does.

## 0.1.0

First public release, as an alpha pre-release.

- Visual editor for `*.stanza.md` documents, bound to the Markdown file.
- Style editor for a project's stylesheet ("Open With" → Stanza Styles).
- DOCX export into the project's `build/` folder on save, and "Open in Word".
- Stanza view in the Explorer with the project's documents and headings, and commands to keep the document list in order.
- New Project, New Document, Import Word Document and Adopt Markdown File commands.
- References between documents by block ID, with diagnostics and quick fixes.
- Project link schemes such as `jira://PROJ-123`.
- A document properties panel for title, authors, classification and custom metadata.
