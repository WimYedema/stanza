# Changelog

## Unreleased

**Before you update:** Word files are no longer protected, so that reviewers can comment in the browser, in SharePoint or OneDrive. Reviewers can now also change the text; **Get comments** lists those changes and never applies them. To keep the protection, for reviewers who use Word on the desktop, add `review-protection: comments` to the project file.

**Push** and **Pull** are now called **Send for review** and **Get comments**. On the command line, `stanza review push` and `stanza review pull` are now `stanza review send` and `stanza review get`; the old words are refused with the new ones in the message.

- **A tutorial.** **Stanza: Open Tutorial** opens a document that you change yourself, in six small steps: correct a word, add a row, refer to a table, make a heading, change the look and get the Word file. A bar counts the steps, and each finished one gets a tick. A second part gets a comment from Word. The Welcome page of VS Code and the Stanza view of a folder without a project lead to it too.
- **Review through SharePoint.** A project has one review folder, which Stanza asks for once. The Review tab explains what to choose, and says what to do after sending. With the SharePoint link of the folder in the project, colleagues see which folder to choose. The guide has the whole review in five steps.
- **Documents in review.** The Review tab lists every document of the project that is in the review folder, and gets the comments of all of them with one button. `stanza review get <folder>` does the same on the command line.
- **Comments in the browser, from the Review tab.** A project that protects its Word files says in the Review tab that reviewers need Word on their computer, and **Allow comments in the browser…** changes that.
- **Project settings in a form.** **Stanza: Project Settings** shows the title, stylesheet, authors, classification, page layout, review settings, properties of every document and link shortcuts of a project, which so far had to be typed in the project file. A change that documents do not fit lists them before it is kept. The properties of every document are no longer under **Record types** in the data editor.
- **Only new comments are counted.** The status in the Review tab no longer counts comments that came in before.

## 0.8.0

Data takes the shape you need: sections with properties, groups in tables, numbers with units, and views you can change the data from. Also a simpler top bar, and hints for habits people bring from Word.

**Before you update:** a document with properties under a heading, or with a reference that shows a property, is written as `stanza-format: 3`. Stanza 0.7.0 and older do not open it. Other documents keep their format.

- **Properties on any section.** **+ New property** in the Properties tab gives the sections under a heading properties, such as an owner or a priority, with a record type of their own in `types/`. In the text, the **+** in the margin of a section adds a property it does not have yet, or a new one that you name in a row of its own. **Turn into sections…** makes a section of each row of a table of data, and **Turn into a table…** does the reverse; references to the rows follow.
- **Change data from a view.** **Unlock** on a view opens its cells, and a change goes to the table, section or data file that holds the record. The view says how many other places show the same data, and Undo takes a change back there.
- **Sort, filter and group.** A click on a column heading sorts a view or a list in the Data Editor, and **▾** filters it; **Save to document** keeps that in the view. A view can group its rows by a property, with a row above each group or with merged cells.
- **Tables.** A table written by hand can have group rows and a footer row. Rows move by a handle or with Alt+Up and Alt+Down, and columns with **Move left** and **Move right** in their menu. Records move in the Data Editor and in the outline too. A Markdown table pasted as text becomes a table. The label column of a form, a cover table or the properties of a section fits its longest label, or has the `label-width` of the table style.
- **Numbers with units.** A number property can have a `unit` and a number of `decimals`. The file holds the plain number, and a column is drawn with its decimal marks in line.
- **Looks that follow the content.** `cell-styles` in the stylesheet give a cell a color by its value, such as a risk that is high. Properties can be drawn as lines in place of a table. New in the stylesheet are also capitals, no space between paragraphs of one style, and a `lead-in` for the bold words that start a paragraph. Note styles can be changed in the Style editor.
- **References that show a property.** A reference can show the title of a heading, figure or record, the value of a property, or a property of the document such as its version, also from another document.
- **A simpler top bar.** The insert menus are **Table**, **Figure** and **Other**. In a table, a figure, a diagram or a view the middle of the bar has its buttons, with a switch back to those for text. **Link** makes every kind of link, and defines a term; the buttons Reference and Define term are gone. The path bar lists the sections beside each level.
- **Buttons at the edge.** The buttons that add a row, a column, a caption or a property stand at the edge of the block, so that no text moves when the cursor goes in or out.
- **Hints for habits from Word.** A pasted line in a larger size can become a heading, pasted lines with bullets or numbers a list, a typed "Figure 3: …" a caption, and a list that starts with bold words gets a style for it. A typed number in a numbered heading can be removed.
- **New Document without a project** makes the project too, and so do **Import Word Document** and **Adopt Markdown File**. **New Project** opens the stylesheet in front of the first document.
- **Page breaks.** The editor shows a line where a style always starts a new page.
- **Command line.** `stanza records` lists, reads, changes and adds records, wherever they are written.
- **Paste as plain text** with Ctrl+Shift+V.
- **Typing and saving.** The cursor stays where you type when you come back from another window, when a save writes the rows of a view, and when the file changes outside. What was typed just before Undo, or just before a change from outside, is no longer lost. Tables that were pasted, or from which the header row was deleted, no longer damage the document.

## 0.7.0

Tables that become data without a setup first, a title on every new document, and features where an author looks for them: notes, a glossary, references to other documents, a list of all hints, and the version and revision history from Git.

- **A table becomes data from its column menu.** Choose Number, Date, Choice, Checkbox or another type in the menu ▾ of a column, and the table gets a record type, a file of its own in `types/`; Undo takes both back. **Set column types** does it for all columns at once, and a hint offers it on a table that looks like data. A data set no longer has to be listed in `stanza.yaml` first, and IDs that Stanza made are hidden unless **Show keys** is on.
- **Writing in a table.** **+ Row**, **+ Column** and **+ Caption** stand under the table while the cursor is in it. Enter goes down a row and adds one at the end, and Enter in an empty row leaves the table; a row left empty goes. A column has an alignment, and can be **Space to fill in** by hand, such as a signature, with its height set by `fill-height` in the table style. One **Table** menu holds the empty table, the lists of the project and the forms.
- **Title and authors on the page.** A new project shows a title block, and has a template with a cover. The title, the authors and the other properties are typed where they are drawn. Hints move a typed title, "Author:" or "Version:" line into the properties, and a page template that shows no title gets a warning.
- **Notes.** Type `>` and a space, or use Insert, for a Note, Tip, Important, Warning or Caution, written in the file as a GitHub alert such as `> [!WARNING]`. The stylesheet gives each kind its frame and label.
- **Terms and a glossary.** **Define term** on a selected word adds it to the project's list of terms and makes the word a reference, which shows the definition on hover. **Contents ▸ Glossary** draws the terms that a document uses.
- **References.** Typing `@` lists this document first and then the headings of the other documents of the project; in Word the reference links to the other file. A key in a reference property of a record in a section is drawn as a link. References in notes are checked, and a typed web address becomes a link.
- **Version, date and revision history from Git.** Headers, footers, covers and title blocks can show the tag of the commit and its date, or the last tag and "draft". A view with `data: revisions` draws a table of the version tags. `--doc-version`, `--date` and the front matter go before Git.
- **The Hints tab** lists every hint of the document by kind, with Apply and Dismiss for one or for all of a kind, and says once after an update which hints are new. `stanza hints` lists them for a project.
- **The Properties tab** shows first what the selection is, its problems and its style, and the rest under **More**; folded sections stay folded. Alt+Enter goes to it. It speaks of rows, columns and properties, not of records and fields.
- **Styles from the keyboard.** The top bar has a menu of character styles, **Aa ▾**. **Stanza: Apply Style…** and **Stanza: Apply Character Style…** list the styles, and take a style name in a key binding.
- **Command Palette.** **Stanza: Format**, **Assign IDs**, **Build Project** and **Validate Project** do what the command line does.
- **Zoom** with Ctrl and the mouse wheel, or with a pinch on a touchpad or touchscreen.
- **The cursor** can stand before, after and between blocks of every kind, such as before a table that starts the document, and typing there makes a paragraph. Enter at the start of a caption above its block makes a paragraph before it.
- **Style editor.** The properties an author is expected to decide come first, and the rest is under More. Table styles have `space-after`, the space under a table.
- **Word.** Links work in a protected document and after a table of contents is updated, and the file properties have no "Un-named" author.
- **Changes from outside.** Undo, and edits that Stanza makes itself, are no longer shown as made outside the editor.

## 0.6.0

Data in documents: records of a type, kept in a data file or in the document itself, shown in views and forms and edited in a data editor of their own. Also typing habits, hints, references to headings and rows, and long documents.

- **Record types** in `stanza.yaml` name the fields of a kind of record, such as a risk or an action: text, rich text, number, choice, date, yes-no, a reference to another record, or a list. A key field can have a sequence, such as `R-000`, which gives each new record the next key.
- **Data sets** say where the records are kept: in a YAML file that Stanza owns and numbers, in a CSV export of another tool that Stanza only reads, or in a table of a document, a row per record. `stanza format` writes the missing keys and the header of such a table, and **+ Row** writes the next key as the row is added.
- **Views.** A ` ```stanza-view ` block shows the records of a set as a table, with the fields, a filter and a sort it names. The editor draws it as a read-only table in a look of its own, drawn again when the data changes; the rows are written into the file under the view, and Word gets a table with its table style and a numbered caption. `values` in the stylesheet says how dates, numbers and money are written.
- **Forms.** A table of two columns can be one record, its labels in the first column: inserted from the **Form** menu, or made from a table with **Turn into a form**. A choice is chosen from a list, yes or no with a check box, a date is checked as it is typed, and a required field that is empty is marked.
- **Document types** in `stanza.yaml` give a kind of document its record of metadata, its required sections and the name of its file. **Stanza: New Document** asks for the type, fills in the next number and writes the sections as headings.
- **Records in sections.** A document type can make each heading at a level a record: the key in the heading, such as `B-158: Title`, and the fields in a list under it. The editor shows the labels of the fields, which cannot be typed over, offers the missing fields under a record, and chooses a choice from a list. **Insert record** adds one with the next key. On a heading with a key, the hint **Create records** sets up the record type, document type and set in one go, and a line of a field the type does not have offers **Add field**.
- **The data editor**, from **Data editor** in the top bar, has three views: **Data sets**, **Record types** and **Document types**. A record of a file Stanza owns can be edited, added and removed; a change to a type shows what it does to the records and views before it is kept. Edits are saved with Ctrl+S, as other edits are. A click on a key opens the record where it is written, and **Shown in** lists the views that show it.
- The **Properties tab** (the inspector) shows the record at the cursor, in a table or a section, with its fields and problems, and **Data in this document** lists each table, form and view with its count of records. It links to each level between the document and the cursor, such as the section, the table and the row.
- **Check levels.** `checks` in `stanza.yaml` sets a check to `error`, `warning`, `info` or `off`. `stanza validate --update-baseline` writes the problems there are now into `stanza-baseline.yaml`; they are no longer shown, and they do not stop a build. Export DOCX says in a message when it wrote nothing, and why.
- **Checks of the stylesheet** warn about a style that looks like another, such as a heading that looks like body text or emphasis that cannot be seen in an italic style, and about space and page breaks that work against the reader. The Style editor shows them in its problems line and at the property to set, at the level the project gives them.
- **Breaks.** Enter in an empty paragraph makes a break instead of an empty paragraph, drawn as `* * *` unless the stylesheet declares its own `break` style; the Style editor edits break styles. Empty paragraphs pasted from Word become one break.
- **Typing habits.** `- `, `1. `, `## `, three backticks and `***` at the start of a paragraph become a list, a heading, a code block and a break; `**bold**`, `*em*` and `` `code` `` become marks. One Ctrl+Z puts the typed characters back. Ctrl+B, Ctrl+I and Ctrl+E in the Stanza editor no longer also run VS Code's own shortcuts.
- **Sections.** Alt+Shift+Left and Alt+Shift+Right promote and demote a heading with its section, and a list item with its nested items. A section collapses from the ▾ before its heading, or all at once with Ctrl+K Ctrl+0, and stays collapsed when the document opens again.
- **Hints.** A light bulb beside a block offers a change, with Ctrl+. at the cursor: a bold line can become a heading, "figure 1", "section 2.2" or a key such as "A-01" typed as text can become a reference. A dismissed hint stays away.
- **References** to numbered headings show their number, "2.2", and follow it; typing "section " or "chapter " offers the headings. A reference to a row of a table of records, or to a paragraph in a cell, links to it. Inside a sentence a reference reads "figure 1" in lower case; `reference-case: label` in `captions` keeps the label as written. The reference picker (Ctrl+Shift+K) shows heading numbers and finds rows by key, and the link at the cursor has a section in the Properties tab with Follow and Remove link.
- **Captions** stay with their figure or table: Enter on a selected figure makes a paragraph after its caption, text typed on it goes into a paragraph before it, and deleting or copying it takes its caption too.
- **Diagrams** are drawn without Mermaid's own CSS, so they look the same in the editor and in Word, and colours a diagram sets with `classDef` are allowed.
- **Long documents.** Typing, Enter and changes of style stay immediate in a document of thousands of blocks, and it opens in about a second.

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
