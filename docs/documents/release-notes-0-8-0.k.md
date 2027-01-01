---
keimeno-format: 1
title: "Release 0.8.0"
type: "release-notes"
---

<!-- keimeno: #zs75grad2q -->
# Release 0.8.0

The backlog items done for release 0.8.0, in the order they were done (ADR 0150).

<!-- keimeno: #5tqjs9v917 -->
## B-457: The components and their contracts

- size: L
- depends-on: B-456
- release: 0.8.0
- done: 2026-12-24

The architect's first work: name the components and the contract of each, in an ADR, and make each contract a check that fails when it is broken (lint rules on imports, typed entry points, contract tests, the message trace of the webview protocol). `vscode` holds 34,000 of the 86,000 lines and is split first: the host, each webview, and the protocol between them. A task should need only its component and the contracts it uses; the ADR says how that was tried on three or four items of 0.8.0.

Built: ADR 0174 names the components, and `contract-principles` says what a good contract is. Lint rules hold what each part of the extension may import, and `npm run check` fails on a message that is never sent or handled. The edits of the records of a data file moved from the host to `project`, where B-466 can use them; `setRecordField` takes the record, the field and the value by name.

<!-- keimeno: #8z9j8zz9vp -->
## B-458: The tokens a task cost

- size: S
- depends-on: B-456
- release: 0.8.0
- done: 2026-12-24

Record what each task cost, so the architect can see when the components or the process need to change, and calibrate the sizes. Claude Code's local transcripts hold the token usage of each step and the branch it ran on, but they are deleted after about 30 days and do not hold cloud sessions, so the numbers are written down when a task is done.

- A script, `scripts/task-tokens.mjs <branch>`, sums a branch's steps, context tokens (cache reads and writes, and fresh input) and output tokens from the local transcripts.
- A task gets a `size`, estimated by the architect when planning, and `steps` and `tokens`, filled in by the pull request that marks it done. Only the numbers are committed, not the transcripts.
- The overview of a release shows them in its view. At the release the architect compares them: steps against size, to calibrate the estimates; context per step per component, where a high or rising value says the component is too large or its contracts leak.

A first count from the transcripts left (2026-12-21): context is over 99 % of the tokens, about 440,000 per step on large branches, so the cost is steps times context per step. Tokens are recorded, not prices, which change.

Built: the script counts an answer of the model once, however many lines the transcript has of it, takes the steps of subagents too, and prints the fields for the task. It was written in a cloud session and tried on a made-up transcript only, so its first use on a real one is still to be checked. Tasks done in a cloud session have no numbers.

<!-- keimeno: #7jme3zf9w8 -->
## B-413: Records under one section, design and ADR first

- size: M
- release: 0.8.0
- done: 2026-12-24

GitHub issue #67, 2026-12-14. Records in sections (ADR 0118) are every heading of one level in every document of a type, so the subsections of one section, such as the requirements under "Requirements" in a design note, cannot be records while the rest of the document is prose, and Create data set is not offered in a document that has a type (ADR 0127). Proposal: the record type travels with the section, as it does with a table. The annotation of a heading names it, `<!-- stanza: #rq4k2m8x1d records="requirement" -->`, and the headings one level below it, up to the next heading of its level or higher, are records of that type, with a field list and a body as ADR 0118 has them. The set names the section as it names a table, `{ source: 'design.stanza.md#rq4k2m8x1d' }`, and a reference names a record by key as for a row (ADR 0121). A document type's `records` stays as it is, for documents that are all records, such as the backlog. The ADR decides which field holds the body (the first `rich-text` field of the type, or a `body` in the annotation), whether a group level (ADR 0118) is possible here, and what a section of records inside a document type with `records` does: refused, or reported. Alternatives to weigh: `records: { under: <id> }` on the document type, which ties a type to one document; and a list of `records` per document type.

Built: A heading with `records` makes the headings one level below it records of a type (ADR 0176): checked, listed in views, built to DOCX, changed in the data editor and on the command line, and edited in the document editor, with the rest of the document as prose. Offering it from the editor is B-414.

<!-- keimeno: #qw9c8r076b -->
## B-414: Properties on a section, and Create data set on a section with subsections

- size: S
- depends-on: B-413, B-426
- release: 0.8.0
- done: 2026-12-24

The way in for sections, as the column menu of B-411 is for tables. The Properties tab of any heading has "+ Property", and a section that has a list of `name: value` lines, or whose siblings have one, shows them there. The first property added under a heading makes the headings at its level, under the same parent, the records of B-413 at once, with defaults: a record type named after the parent heading, its fields from the lines of the siblings, and a key only when the headings already start with one (ADR 0126). A line says what was written to `stanza.yaml`, with Undo. Create data set (ADR 0127) on such a section does the same with its questions, in any document; it writes `records="…"` into the parent heading's annotation rather than a document type. The hint of ADR 0134 offers it on such a section in a document that has a type too, where today it offers nothing. The Create data set of today, which makes a document type of a whole document, stays for a document without a type, and the ADR of B-413 says which of the two a heading at the top level offers.

Built: + New property and Set up properties… in the Properties tab of a heading (ADR 0177, `design-properties-on-a-heading`). To check by hand: a note with three subsections under one heading; give one a property, type its value, and press Undo in the message.

<!-- keimeno: #prb0165y8q -->
## B-415: Turn a table of records into sections, and back

- size: M
- depends-on: B-411, B-413
- release: 0.8.0
- done: 2026-12-24

A data set often starts as a table and outgrows it: a cell gets a paragraph, then a list. Turn into sections, in the Properties tab of a typed table, writes each row as a section of B-413 under a new heading with the table's caption as its text, with the same record type, the key in the heading (ADR 0126) and the longest text field as the body; Turn into a table does the reverse when no record has a body of more than one paragraph. References to rows (`#<table>/<key>`, ADR 0121) are written to the new section's ID in the project, and the set's `source` follows. One step for Undo in the document; the references in other documents are written and saved, and the action says how many before it does so. After B-411 and B-413.

Built: Turn into sections… and Turn into a table… in the Properties tab, under More (ADR 0179). A set that has other tables or sections too cannot hold both kinds, so the records become a set of their own then, and the form says so. A reference that showed the number of the table becomes a link, as a heading here has no number.

<!-- keimeno: #kpw5jtjg5q -->
## B-99: Cell styles chosen by the content of the cell

- size: M
- release: 0.8.0
- done: 2026-12-24

Cell styles chosen by the content of the cell: named cell styles (background, and text properties such as bold) and rules on a table style, "a cell whose whole text equals X (trimmed, case-insensitive) gets cell style Y", resolved when rendering and exporting, so the document stays plain text. Compiled to the browser CSS and to cell shading in DOCX (generated output, centralised). ADR first, including whether a value without a rule is reported. Added at the request of the product owner. Weigh first a cell style per value of a choice field (ADR 0108), which fits the record types better, with matching on the text only for plain tables (product owner, 2026-12-06).

23-12-2026: Decided: a cell style per value of a choice field first, such as the status of a backlog item; matching on the text only for plain tables, after it.

Built: a stylesheet has `cell-styles`, each with a label, a base, a background and a character style for its text; a choice field of a record type gives a value one of them, `styles: { high: critical }`. The cell of the value has the look in a table of data, a form, a view and the properties under a heading, in the editor and in the DOCX; where properties are drawn as lines, the text alone has it. The style editor has a group Cell styles, which also says which values have a style; the data editor has a cell style beside each value of a choice. A new project starts with Positive, Attention and Critical. A style the stylesheet lacks is an error in the file of the type.

<!-- keimeno: #3hbmffex1r -->
## B-236: Label column width of cover tables

- size: S
- release: 0.8.0
- done: 2026-12-24

Label column width of cover tables: a table style property, for example `label-width: 90` (points) or `label-width: 25%`, that sets the width of the label column of a table of labels and values, the value column taking the rest. Today every cover table and title-block table (ADR 0089, ADR 0090) splits its two columns evenly. Corporate metadata tables nearly always have short labels ("Date:", "Doc. No:", "Author(s):") and long values (author lists, titles, document numbers), so an even split wastes half the width on the labels and wraps the values onto extra lines. On a cover that is worse than in the body: rows have fixed heights (ADR 0089), so a value that wraps is cut off by Word without a sign (item 231). The import cannot keep what the template has either: both the look-alike template of the `imported-report` example and the real technical report template checked for item 234 have a label column of about a fifth of the width, and the import has to drop it, which the example lists as a difference. A property of the table style, not of the entry, because it is a decision of the house style that all documents share, like the borders and the padding (no direct formatting). Export: the widths in `w:tblGrid` and `w:tcW` with a fixed layout, so that Word does not autofit them and the output stays deterministic; the same in the preview of the Pages panel. Import (ADR 0094): the width of the first column from `w:tblGrid` of the template, as a percentage of the table width. Later, the key-value layout of record types (item 207) can use the same property. Tables whose rows have different numbers of columns stay out, as for item 223. A short ADR, as an addition to ADR 0089. Found with the `imported-report` example, 2026-11-26. To be done with the other table work (product owner, 2026-11-27).

22-12-2026: Isn't the cover table a regular form table? the label column width could be automatic for all form tables, couldn't it?

23-12-2026: Not in the code: cover rows (ADR 0089) are page layout from the stylesheet, and forms (ADR 0113) are tables in the body. Both are tables of labels and values, so one table style property can serve both: `label-width`, with `auto` as the default, computed from the longest label and the font size, which keeps the output deterministic, since it comes from the input only. A cover needs a fixed width either way, since its rows have fixed heights.

Built: as ADR 0182 decides. A table style may set `label-width`, in the style editor "Label column": automatic, a percentage or points. Automatic is the default: it fits the longest label, between 15% and 40% of the table, in forms, key-value views, the properties of a record (all labels of the record type, so that every record is the same) and the tables of a cover or title block. The editor and the DOCX take it from the same code. The `widths` of a form still win, and the editor now shows them.

<!-- keimeno: #1mvf5ew28k -->
## B-206: Tables, group rows and footer row

- size: M
- release: 0.8.0
- done: 2026-12-24

Tables, group rows and footer row: a group row is a row whose only cell spans the whole width (requirements per category, a budget per phase), with its own style in the table style (background, text properties); a footer row style for totals. In a pipe table a group row is written as a row with the title in the first cell and the others empty, marked in the annotation, so that GitHub still shows a table. This covers most uses of item 169, which then stays for general merges and is reconsidered. ADR first: the dialect, `gridSpan` in DOCX, `colspan` in the CSS, the editor command. Item 205 first. Added after the table discussion of 2026-11-13.

23-12-2026: One ADR with B-208 and B-463, grouping in tables and views: a view grouped by a field is drawn with group rows or with merged cells. The footer row is a style only, with no calculations yet (product owner).

Built: `group-rows` and `footer-row` in the annotation of a table written by hand (ADR 0184), with their look in `group-row` and `footer-row` of the table style. The toolbar has "Group row" and "Footer row" for the row at the cursor. A group row is drawn as one cell, and with its cells while the cursor is in it, so that a row that is being typed can still get text in the others. A row added after the footer goes above it, and a table whose footer row is deleted has none. In the DOCX a group row goes across the table and stays with the next row, and the footer is the last row of the table style. The items that ADR 0184 covers are done; B-169 can be closed.

<!-- keimeno: #pk8y07q79n -->
## B-208: Tables, merge repeated values

- size: M
- release: 0.8.0
- done: 2026-12-24

Tables, merge repeated values: `merge-repeats` on a column merges adjacent equal values when rendering (`rowspan` in the CSS, `vMerge` in DOCX), while the file stays flat, one complete record per row, so that it diffs, sorts and reads as CSV. In the editor each row keeps its own value and only the rendering merges, so that one edit never changes several rows silently. An alternative rendering of the same property is a group row (item 206). A property of a view (item 280). Items 205 and 280 first.

22-12-2026: This is a "group by" behavior I think. Align with [B-169](#m3cnh7cqx9).

23-12-2026: Agreed: it is the grouping of a view, in one ADR with B-206 and B-463.

Built: a view groups its rows by a field with `group` (ADR 0184), drawn as merged cells in a first column with `as: cells`: `rowspan` in the editor and `vMerge` in the DOCX. The rows written in the file stay flat. The first column of a grid was also drawn as a label column in LibreOffice, which reads the look of a table from bits that the DOCX did not have; it has them now.

<!-- keimeno: #b6dnk1gnmg -->
## B-361: Record fields drawn as a list

- size: S
- release: 0.8.0
- done: 2026-12-24

Record fields drawn as a list: a document type, or the stylesheet, chooses how the fields of a record in a section are drawn (ADR 0118): `table`, the key-value table of today, or `list`, each field as its label in a lead-in style, a tab and its value, with a hanging indent and a tab stop so that the values line up in one column; a label longer than the tab stop is followed by its value on the same line. A tab stop in DOCX and a grid of two columns in CSS. The file stays `- size: M` either way: it holds the name of the field and not its label, and a bold label would be a mark that is easy to break. It can use the lead-in style of [B-345](#phacs1ce0b) but does not wait for it. Low priority (product owner, 2026-12-09).

Built: `record-fields` in the stylesheet names a paragraph style, and a character style for the labels (ADR 0180). The Styles view shows the properties of a record under the tables, with the choice between Table and Lines; Lines writes the styles `record-field` and `field-label` when they are not there.

<!-- keimeno: #k2w873nh6s -->
## B-472: No space between paragraphs of the same style

- size: S
- release: 0.8.0
- done: 2026-12-24

A paragraph property that leaves out the space before and after a paragraph beside one of the same style, as "Don't add space between paragraphs of the same style" does in Word. The properties of a record drawn as lines (ADR 0180) then stand close together, with space after the last one; now the text after them stands as close as the lines do. It would also serve lists and addresses. An ADR first, as it is a new property. Found while building B-361.

Built: as ADR 0183 decides. A paragraph style may set `space-between-same: false`, in the style editor "Space between paragraphs of this style". It works for text, for lists, also nested ones, and for the properties of a record drawn as lines, in the editor and in the DOCX. "Lines" in the style editor makes the style of a line with it, with the space of body after the last line. The import of a cover reads it.

<!-- keimeno: #4nmqwd3ma2 -->
## B-351: Hint: pasted paragraphs with list markers

- size: XS
- depends-on: B-330, B-332
- release: 0.8.0
- done: 2026-12-24

Hint: consecutive pasted paragraphs that start with the markers of item 332, or with a bullet character that Word writes as text, get the hint "Make list", one hint for the run. A run with markers at more than one indent becomes a nested list. ADR 0023 lists paragraphs with bullet characters as not covered. Split from item 332 on 2026-12-09.

Built: two or more paragraphs in a row that start with list markers get one hint, "Make list". Numbers must count from 1. Indents make a list in a list where the paste keeps them, which plain text does and HTML does not.

<!-- keimeno: #efp8ve0ajx -->
## B-333: Typed section numbers in headings

- size: S
- depends-on: B-330
- release: 0.8.0
- done: 2026-12-24

Typed section numbers in headings: a heading that starts with a number such as `2.3` or `2.3.1` followed by a space gets the hint "Remove number", where the stylesheet numbers headings of that level (ADR 0011). Otherwise the number would be printed twice. Proposed 2026-12-09 after a look at research on how people use word processors.

Built: a heading at a numbered level that starts with a typed number gets the hint "Remove number". A bare whole number, as in "3 ways to start", gets it only when it is the number the heading has. The key of a record is left alone.

<!-- keimeno: #v0569945xj -->
## B-347: Hint: a typed caption becomes a caption

- size: S
- depends-on: B-330
- release: 0.8.0
- done: 2026-12-24

Hint: a paragraph right above or below a figure or a table that starts with a label and a number, such as `Figure 3:` or `Table 2.`, gets the hint "Make caption" (ADR 0102). The conversion drops the typed label and number, since the caption numbers itself, and keeps the rest of the text. Authors type captions by hand, and then the lists of figures and tables (ADR 0103) and references to them miss them. Proposed 2026-12-09 after a look at research on how people use word processors.

Built: a paragraph beside a figure, a table or a view without a caption, such as "Figure 3: The pump house", gets the hint "Make caption". The mark after the number tells it from a sentence such as "Figure 3 shows". The word is the label of the stylesheet, or the English one.

<!-- keimeno: #s1gnwp4gp0 -->
## B-417: The path bar lists the sections next to each level

- size: S
- release: 0.8.0
- done: 2026-12-24

GitHub issue #47, 2026-12-09. Each heading in the path bar (ADR 0105) gets a ▾ that lists the headings at its level under the same parent, the one shown marked, and the first level lists the top-level headings; choosing one goes to it, by its ID. B-192 was closed with this left out on 2026-12-13; the issue asks for it. The group and the document of the project in the path stay out, as B-192 has them.

Built: a ▾ beside each heading in the path bar that has others beside it, also when the cursor is on the heading. Down on the level opens the same list, with the focus on the section it is in. Choosing one puts the cursor in its heading. A menu that is higher than the window scrolls.

<!-- keimeno: #mqrqxz1w86 -->
## B-419: Page breaks that are certain, in the editor

- size: S
- release: 0.8.0
- done: 2026-12-24

GitHub issue #46, 2026-12-09. Some page breaks need no page model: before a heading whose style has `page-break-before`, after a cover, and where a page template changes. Draw a line across the sheet there, with "New page" in the margin, so the author sees where a page starts for certain. Approximate guides every page height, with page numbers, are the open decision of B-173 (ADR 0058) and stay there; this item does not wait for it.

Design: a solid line across the sheet, in the space above the block, with "New page" above it in the right margin; the left margin holds the tag of the selected block and its hints. It is solid because the break is certain, so that approximate guides (ADR 0058) can be dashed. It is part of the page's look, not of the text, and changes no file.

Built: the line is above every heading, paragraph, code block and figure of the text whose style has `page-break-before`, its own or inherited, as in the DOCX. The first block has none, unless a title block stands before it. A style with less than 14 pt of space above gets that much in the editor, so that the line touches no text. The cover needs no line, as it is a sheet of its own, and a document has one page template, so none changes inside it. A list item whose style starts a new page has no line yet.

<!-- keimeno: #95xmhdq5mc -->
## B-435: Note styles in the style editor

- size: S
- depends-on: B-420
- release: 0.8.0
- done: 2026-12-24

The style editor shows paragraph, character, table and break styles; note styles (ADR 0157) are edited in the stylesheet's text. Show them as a family of their own, with a sample of a frame per kind, their border, background, padding, label and the two styles, and + Add; a token that a note style uses opens it. In the document editor, the paragraphs of a note take the note style's paragraph style, as they do in the DOCX.

Built: Notes are a group of the Styles view, with the five kinds in their frames and any other note style. A kind that the stylesheet has no style for is shown as `note` draws it, and its first change writes a style for it. Edit style is beside the kind of a note in the Properties tab. In the document editor the paragraphs of a note and its label are in the note style's paragraph style, and a style that a note names is drawn. The uses of a style now count notes and what is in them, which they left out.

<!-- keimeno: #wee98s9hfb -->
## B-408: A reference shows a property of its target, design and ADR first

- size: L
- release: 0.8.0
- done: 2026-12-24

One kind of inline reference that shows a property of its target, kept up to date, in place of four items merged on 2026-12-13 (B-176, B-199, B-200 and B-321): a value of the document's own metadata, such as its number (ADR 0081), which since ADR 0109 is a record of its document type's metadata record type; the title of a heading or the caption of a figure or table; and a field of a record that a reference names, also in a view (the column Refines of `adr-index` could show numbers). Document format 2 and the atoms of ADRs 0102 and 0133, `stanza:<property>[:<name>][:<target>]`, are built and carry it. The ADR decides the form of each, whether a title may point into another document, as a number may not, and the default a record type gives, such as `shows: number`. Then build it for top-level paragraphs, with the editor showing the value and the field on hover, and the DOCX the value, and the rows written into a file following it (ADR 0120). An unknown field is a diagnostic; the label is never shown in place of a value.

22-12-2026: At least the refinement of this ticket in 0.8.

Built: References that show a property (ADR 0178): a value of this document, the title of a heading, figure, table or record, or a field of a record, also in another document, in paragraphs, lists and cells. To check by hand: type @ and choose a property of the document; put the cursor in a reference to a risk and choose what it shows in the Properties tab.

<!-- keimeno: #8820za322c -->
## B-466: Records on the command line

- size: M
- release: 0.8.0
- done: 2026-12-24

Commands to read and change the records of any data set of the catalogue, a table, sections or a document type, as the Data Editor does, for scripts and for Claude, who now edits the backlog with ad hoc scripts that nothing checks until `docs:check`. Proposed on 2026-12-23 and taken into 0.8.0 by the product owner.

- `stanza records list <set> [--filter field=value] [--sort field,…] [--fields field,…] [--json]`: a view on the command line (ADR 0111), with the code that evaluates views.
- `stanza records get <set> <key>`: one record, its fields and its text.
- `stanza records set <set> <key> field=value …`: refuses a value that the field's type does not allow, and writes the canonical form.
- `stanza records new <set> [--key <key>] field=value …`: a new record, with the next free key when the key type gives one (`B-466`), its ID and its fields in their declared order. For a set whose records are documents, such as the ADRs (ADR 0109), it makes the document as `stanza new document --type` does, with the next number, and fills in its metadata fields.

The CLI and the Data Editor make an edit through the same function, so that the two cannot drift; where it lives is a question for the architect, with B-457. Rich-text fields take `--text-file`, or stay with the editor at first; the ADR decides. Local files only, so validate and build stay offline. Later, `move` for the order of records (B-462). Most of `scripts/docs.mjs` can then use it.

Built: `list` and `get` read a set as a view does; `set` and `new` change and add a record in a data file, a table, a section or a document, by the calls that the Data Editor uses too (ADR 0175). `--text-file` came along. Left for later: `move` (B-462), forms, and `scripts/docs.mjs` on top of it.

<!-- keimeno: #84ym5qj83h -->
## B-250: Two loose ends of figures found in review

- size: S
- release: 0.8.0
- done: 2026-12-24

Two loose ends of figures found in review (PR #16): the editor gets the images of a document as data URLs within one budget for the whole document, so a picked image that fits on its own can be left out on reload with "not shown" and no message; warn when an image is left out, or send images in parts. And the reference list shows a reference with computed text in a heading by its label, where the page and the table of contents show its number; use the drawn text there too.

Built: the host names the images that do not fit in its message, and the editor says which they are, that the images of the document are too large together, and that the DOCX has them all. The reference list shows the text of a heading or caption as it is drawn, and finds it by that text.

<!-- keimeno: #t4bcqbp8xk -->
## B-462: Easily re-order rows/columns in a table

- size: M
- release: 0.8.0
- done: 2026-12-24

I would like to be able to re-order rows/columns in a table. In a table I imagine a drag handle on the left side on hover to re-order a row for example, or when selecting multiple rows. For columns I would like advice.

For non-table dataset, I'm not sure, perhaps re-ordering in the Data Editor only is better.

23-12-2026: Agreed with the product owner. Rows: a drag handle on hover, which also moves several selected rows, and Alt+Up and Alt+Down as in VS Code. Columns: Move left and Move right in the column menu (ADR 0145); dragging a column heading maybe later. Records in sections: moved in the Data Editor and in the outline. Design first (`ux-designer`).

24-12-2026: Design: `design-moving-rows-and-columns`, agreed, and ADR 0185. The rest of Alt+Up and Alt+Down, on a paragraph or a list item, is no part of it.

Built: a row of a table has a handle at its left edge, and Alt+Up and Alt+Down, which also move several selected rows; the column menu has Move left and Move right. In the Data Editor a record has the same handle and keys where the order of the set is that of its file, and stays in its table or its group. In the outline the heading of a record can be dragged onto another record of its group. `stanza records set` with another value for the group moves the record to the end of that group. The Data Editor shows a record in a section read only, so its form cannot change the group yet.

<!-- keimeno: #979vngjgh5 -->
## B-463: Sorting and slicing datasets

- size: S
- release: 0.8.0
- done: 2026-12-24

I would like to be able to sort and slice dataset, like this backlog. Currently it is sliced by theme, but it would be nice to be able to slice it to another field easily (like release). Also sorting on multiple fields would be nice such that I could sort by Done and Release, for example. I can imagine the effort for this is different for views and dataset definitions. These can be done in different backlog items.

23-12-2026: Split, agreed with the product owner. Views filter, and sort on several fields, already (ADR 0111). This item is what is missing in a view: grouping by any field, such as `release`, in one ADR with B-206 and B-208. The controls to sort and filter by hand are B-465. The field `release` of a backlog item is a choice, so that a filter or a group on it is checked.

Built: `group: release` in a view, or "Group by" in the Properties tab, slices it by any field with one value, with a row above each group or merged cells beside it (ADR 0184). The groups come in the order of the field, the rows in a group in that of `sort`, and the records without a value last, under the word `none` of the `values` of the stylesheet. The table style gives the row its look with `group-row`. A change in the Properties tab also keeps `written: false` of a view, which it used to drop.

<!-- keimeno: #tgbaa20z5w -->
## B-431: Spike: numbers with units, aligned on their decimal mark

- size: S
- release: 0.8.0
- done: 2026-12-25

Something Word makes hard: numbers in a column aligned on their decimal mark, with their unit after them, without a decimal tab set by hand in each column. Proposed with the product owner on 2026-12-16, as a spike for release 0.7.0, before an ADR. The idea: a number field gets a `unit` and a number of `decimals` (the column menu of ADR 0145 guesses them); the file holds the plain number (`12.5`), as a reference field holds its key (ADR 0142); the editor and the build draw the unit, the stylesheet's decimal mark and digit groups (ADR 0111), and right-align the value, padded to the column's longest fraction with figure spaces (U+2007) and, for a whole number, a punctuation space (U+2008), so that with figures of one width the decimal marks and the units line up with no measuring. Check, and write up in `spike-findings`:

- In Word for desktop, Word online and LibreOffice, a right-aligned cell whose text ends in figure spaces: are they kept, or hung past the margin as trailing spaces are? If they are hung, try a no-break space, a decimal tab at a position counted from the right edge, or the right-aligned cell with the padding before a zero-width no-break space.
- Whether Calibri, Aptos, Arial and Cambria have U+2007 and U+2008 and figures of one width by default, and whether Word can ask a style for figures of one width (`w14:numSpacing`).
- In the editor: the padding and the unit drawn as decorations, so that the cell's text stays `12.5`, and what the cursor does at them.
- A unit per value or once in the header ("Mass (kg)"), as a choice of the stylesheet.

Informs B-204, which aligns columns, and an ADR for numbers with units. A unit other than the column's is reported, not converted.

25-12-2026: ADR 0188 accepted. The questions about Word and LibreOffice were answered on 18-12-2026, in `spike-findings`. The cursor at drawn padding in the editor, and a screen reader, are left for the item that builds it.

Design: the column menu of a data table offers "Number in kg" when two or more cells end in the same word, and takes the unit out of the cells; Undo puts it back. The inspector of a number field has Unit and Decimals. The unit is drawn in the header, or after each value when the stylesheet says `values: { unit: value }`. A form and a record section write it after the field's label or value in the same way.

Built (ADR 0188): the file holds the plain number, and the editor, views, forms and the build draw the decimal mark, zeros, unit and padding. A unit typed after a number is taken off when the cursor leaves the cell, when it is the field's own; another unit is reported.

What the spike left open, tried in Chrome on 25-12-2026: the cursor stops only in the number and never in the drawn zeros, unit or padding; a click on the unit puts it at the end of the number. In the accessibility tree a cell reads "12.57 kg", without the padding. It was not tried with a screen reader itself. In a font whose digits differ in width, such as Inter, the decimal marks are a few pixels off.

<!-- keimeno: #x5hm4ddt5c -->
## B-205: Spike, merged cells in Word

- size: S
- release: 0.8.0
- done: 2026-12-25

Spike, merged cells in Word: generate long tables with `gridSpan` and `vMerge` and check in Word what happens across page breaks, with a repeated header row and with rows kept whole (ADR 0012), and with a group row. Write the findings up in `spike-findings`, as was done for the TOC. Informs items 206 and 208.

<!-- keimeno: #m3cnh7cqx9 -->
## B-169: Tables, merged cells

- size: M
- done: 2026-12-25

Tables, merged cells: `colspan` and `rowspan`, probably as a marker on the cell in the `stanza-table` body. ADR first.

22-12-2026: superseded by other backlog items, like [B-208](#pk8y07q79n).

23-12-2026: Proposed: close it as superseded by B-206 and B-208, which leaves merges in tables written by hand out on purpose.

Closed on 25-12-2026: B-206 gives group rows and a footer row, and B-208 merges repeated values (ADR 0184). Merges in tables written by hand stay out, as that ADR says.

<!-- keimeno: #gan6zq2s54 -->
## B-376: Hint: a pasted line in a larger size becomes a heading

- size: S
- depends-on: B-331
- release: 0.8.0
- done: 2026-12-25

Hint: on paste, a bold paragraph in a larger size than the text around it is the strongest cue of a heading, but the cleaner of ADR 0023 drops sizes before the detector of B-331 sees the paragraph. Decide whether the cleaner marks such a paragraph before it drops the size, so that the hint can offer a heading for it even when it is long or not bold, and whether the size tells the level. Split from B-331 on 2026-12-10.

Built as ADR 0187: the sizes are read before the paste is cleaned and kept in memory only, and the size tells the level.

<!-- keimeno: #phacs1ce0b -->
## B-345: Lead-in variant: a bold short description before a longer text, design and ADR first

- size: M
- release: 0.8.0
- done: 2026-12-25

Lead-in variant: a style may declare a `lead-in` variant next to `strong` and `emphasis` (ADR 0026). It says how the leading strong run of a block looks in that style. Authors write a bold short description followed by a longer text, as in a list item `* **A short description.** An explanation`, or as a first paragraph that is entirely strong with the description indented below it. Only a style that declares the variant treats leading bold as a lead-in, so plain bold in `body` stays strong. The author chooses it per block: the style of a list in its annotation, a paragraph style such as `run-in` for a paragraph, or a cell style. The file keeps plain Markdown, and without the annotation the text reads as bold. The cost is one variant per style, not one style per combination. Only `strong` can be a lead-in, it is always the leading run of the block, and there are no variants of variants. The ADR decides the schema change, how the editor treats the strong mark in such a style (ADR 0023), and the DOCX export, since Word character styles do not depend on context and the exporter would write one per style that declares a lead-in. An optional diagnostic reports an item with no lead-in. The hint that offers it is item 349. Proposed 2026-12-09 with the product owner, after a look at research on how people use word processors.

25-12-2026: ADR 0189 accepted.

Design: Lead-in is the last row of the marks of a style in the style editor, off with Turn on; its properties open when it is turned on, and the sample of the style starts with "Lead-in." In the document editor bold keeps its button and key. The Properties tab calls it Lead-in at the start of a block, and says "Strong: only at the start, as the lead-in" further on in a style without strong; the refusal says the same.

Built (ADR 0189): the variant `lead-in`, in the editor and as a character style such as "List Terms Lead In" in the DOCX. The memo in `examples/plain-memo` has a list with it.

<!-- keimeno: #5z2ng1cfmz -->
## B-349: Hint: a list with bold lead-ins

- size: S
- depends-on: B-330, B-345
- release: 0.8.0
- done: 2026-12-25

Hint: the hint of item 330 offers a style with a `lead-in` variant (item 345) once for a list in which most items start with a strong run that ends in a period or a colon, and once for a paragraph that is entirely strong with an indented paragraph below it. It names the styles of the stylesheet that declare the variant, and offers nothing when there are none. Split from item 345 on 2026-12-09, since the variant does not need the hints.

Design: one hint for a block, "Use the style Terms", with the reason; it names the other styles that declare a lead-in. It is in the Hints tab as Bold lead-ins, with Apply all.

Built: for a list without a style of its own, of two items or more, when more than half start with bold that a period or a colon ends, or that is a line with its text below. A colon right after the bold counts too, as in `**Pumps**: two`. For a paragraph all in bold, when the paragraph below has a style with an indent; that hint takes the place of the one for a heading. A style is offered only when it takes the other marks of the text.

<!-- keimeno: #49hccgf1za -->
## B-348: Capitals as a style property

- size: S
- release: 0.8.0
- done: 2026-12-25

Capitals as a style property: a text property `capitals`, `all` or `small`, on paragraph and character styles and variants, drawn as `text-transform: uppercase` or `font-variant: small-caps` in CSS and as `w:caps` or `w:smallCaps` in DOCX. Authors type headings and labels in capitals, which no style can take back, since the case of each word is lost. With the property, the hint of item 330 tells the author who types a heading in capitals that its style can do it, where the style does; the author retypes it, since Stanza cannot tell an acronym from a word. Proposed 2026-12-09 after a look at research on how people use word processors.

22-12-2026: also include subscript and superscript?

23-12-2026: Better as an item of its own. Capitals are a matter of style; H₂O or m² is content, which must survive without a stylesheet. That makes it a mark of the dialect, and an ADR on its syntax, since Markdown has none: `<sup>`, or a form such as `^2^`.

Built as ADR 0186: `capitals: all`, `small` or `none`, also in the import of a cover from Word. No hint: there is no conversion it could offer.

<!-- keimeno: #f9nm24801e -->
## B-491: A header row is never left alone at the end of a page

- size: XS
- release: 0.8.0
- done: 2026-12-25

When the header row of a table style does not repeat, the header of a table can be the last line of a page, with its first record on the next one. Seen in LibreOffice on 25-12-2026 with the sample for B-205. The paragraphs of a header row should be kept with the next row, as those of a group row are (ADR 0184). With `repeat: true` it did not happen.

<!-- keimeno: #z1bp4jk4cp -->
## B-127: Document parts, such as appendices, design and ADR first

- size: L
- release: 0.8.0
- done: 2026-12-25

A document can have two or more parts, each with styles of its own: the body, then appendices. Proposed by the product owner on 2026-12-13, in place of a number scheme for appendix headings. A heading of a part style, such as `appendices`, starts a part. A part has its own page layout, with a cover page of its own if it wants one, such as a page that says "Appendices", and its headings are numbered in a scheme of their own that starts again in the part, `A`, `A.1` or `Appendix A`. The table of contents shows the part as a level of its own, and Word gets a section of its own for it. The content holds no numbers: the scheme is a decision of the stylesheet, as `numbered` is (ADR 0011). Builds on the page layouts and covers of ADRs 0019 and 0100. ADR first.

22-12-2026: There 3 common parts I think (to be researched): preface, main text, appendices. I think a natural way for a user to change parts is like the paragraph break: a part break. In 0.8 I would like to refine this ticket into smaller parts and do research on what is expected from parts and how people think about document parts.

23-12-2026: A part break fits: break styles exist already. In 0.8: the research and an ADR, then items for the parts, for a later release.

25-12-2026: Researched in `spike-findings`, "Parts of a document", and decided in ADR 0190. Split into B-492 to B-495, for a later release.

<!-- keimeno: #xqz06y2fqk -->
## B-465: Sort and filter a data set by hand

- size: M
- release: 0.8.0
- done: 2026-12-25

Controls to sort and filter in the Data Editor and on a view in the document editor: a click on a column heading sorts by it, Shift and a click adds a field to the sort, and a filter per column. In the Data Editor they change only what is shown; on a view, "Save to view" writes them to its `sort` and `filter` (ADR 0111). Split from B-463 on 2026-12-23. Design first (`ux-designer`).

Design: for the Data Editor, 2026-12-25. Who and when: someone looks for the open risks, or for the records without an owner, in a set of hundreds.

- **Sorting.** The heading of a column is a button. A click sorts by it, a second click turns the order round, a third gives the order of the set back. Shift with a click or Enter does the same for one more field, after the others. An arrow stands in the heading, `↑` or `↓`, with its place when there are more. The order is that of a view (ADR 0111): a choice by its values, a record without a value last.
- **Filtering.** `▾` in the heading opens the filter of the column. A choice or a checkbox lists its values, each with its count, and "No value" when a record has none; ticking one shows the records with it. Any other field has "Contains". Each change shows at once. Escape or Enter closes the filter, and the focus goes back to its button.
- **What is on.** A line above the records says it: "12 of 48 records, sorted by Status, then Title (descending).", with Clear sorting and Clear filters. A screen reader hears the same. When no record passes, the headings stay, so that a filter can be changed.
- **Moving.** While records are sorted or filtered they have no handle, and the line says "Clear the sorting to move records." (B-462).
- **The files.** Nothing is written. The sorting stays with the set until the editor closes. A new record clears the filters, which would hide it, and a message says so.

Built, first part: the above.

Built, second part: a click on a heading of a view in the document editor sorts it on the page, `▾` filters a choice or a checkbox, and a line under the table has Save to document and Reset (ADR 0195). Tried in Chrome with the example `risk-register`, not in VS Code.

<!-- keimeno: #bysqft5r6g -->
## B-499: The top bar has a part for the table the cursor is in

- size: M
- release: 0.8.0
- done: 2026-12-26

In a table the bar gets seven buttons more, and loses others to the More menu. Asked by the product owner on 2026-12-26, who wants to go between the "outer" and the "inner" buttons. ADR 0200 decides it: a switch, Text and Table, and the middle of the bar for the one that is chosen. This item builds the switch, the remembered choice, the folding, the block list that keeps its width and names what is selected, and the part of a table, with the names "+ Row below" and "+ Column after". Test the bar at 740, 1,060, 1,600 and 2,250 px, a list in a cell, a table in a list item, a form, and a selection that leaves the table.

Built: the switch, Text and Table, stands after the marks while the whole selection is in one table that is not a form, and its choice is kept with the other state of the webview. The buttons of a table fold one by one into the More menu, the marked rows before the buttons that delete, so that + Row below and − Row stay in the bar the longest. The insert group now folds before the lists, since the middle folds from its end. In a bar too narrow for the switch and the More menu the block list gets smaller. A form has no part of its own, so Delete table for it is in the More menu. The block list says "Table: default" in a table, and "Figure", "Diagram" or "Table of risks" when one of those is selected.

<!-- keimeno: #3ww79hdc84 -->
## B-496: New Document makes a project, and New Project opens the stylesheet

- size: M
- release: 0.8.0
- done: 2026-12-26

Asked by the product owner on 2026-12-26. New Document stops when there is no project, and New Project opens a page to write on although it is about setting up. New Document, Import Word Document and Adopt Markdown File make a project when there is none, and New Project opens the style editor in front of the first document. Decided in ADR 0196 with the product owner on 2026-12-26, which holds the design. Also change Getting started in the README of the extension and in the one of the repository, which follow New Project today.

Built: as ADR 0196 decides. `createProjectAround` in `project` makes a project with a document that is brought in, and writes nothing unless that succeeds. A folder that is picked and turns out to have a project gets the document added to it. A folder that is not in the window opens in this window when it is empty, else in a new one; the document waits for it in the state of the extension, which now also starts when the opened folder has a `stanza.yaml`.

<!-- keimeno: #8p64dywppy -->
## B-498: The buttons of a table, a view and a figure move nothing

- size: S
- release: 0.8.0
- done: 2026-12-26

The buttons under a table, a selected view and a selected figure (ADRs 0166, 0170) push the text after them down by 22 px and let it go back when the cursor leaves, so a click further down can land a row or a line too low. Asked by the product owner on 2026-12-26, who agreed to the places below on the same day. ADR 0199 decides it.

Design: + Row is a round + in the left margin on the bottom edge of the table, + Column the same + outside the right edge beside the header row, and + Caption stands above the top right corner, beside Unlock in a view. All are over the page and take no space. The titles, the tab order and when the buttons show stay as they are. Test that no block changes its place when the cursor goes into and out of each of the three kinds, that a click below them lands on what was pressed, and that + Row is clear of the grip of the row and of the shown keys. Look at a table in a list item, a table of one row, and a window of 740 px.

Built: the editor places the buttons from the size of the block, again when the block or the text above it changes size, and at each zoom. + Row stands a little lower than the edge, clear of the handle of the last row and of its key. The bar of an unlocked view keeps room beside Lock for + Caption. In VS Code no block changed its place when the cursor went into a table, a figure or a view, also for a table in a list item and one with a single row.

<!-- keimeno: #1xh3zqqmge -->
## B-502: One Link button, which also defines a term

- size: M
- release: 0.8.0
- done: 2026-12-26

Define term is hard to find: it is only in the top bar, and disabled until text is selected. Asked by the product owner on 2026-12-26, who wants a more powerful Link button. ADR 0201 decides it: Link opens the list of Reference with web addresses in it, a last line that defines the selected text as a term, and Remove link in a link; the Reference and Define term buttons go. Define term also comes in the Command Palette and the context menu. Test it with one word, several lines, a term that exists, an address that is not allowed, nothing selected, a cursor in each kind of link, and a style that does not offer links. A screen reader reads the last line as one of the list.

Built: the list that Reference opened is now the list of Link, and `Ctrl+Shift+K` opens the same one. An address typed in it comes first; one that is not allowed says why. When nothing matches, Enter is on the Define line and no longer on the first heading, and where no term can be defined it does nothing. In a link the field shows where the link goes, and choosing another place keeps its text. Text selected before choosing a figure or table now stays too; it was replaced by "Figure 3". With nothing selected a figure still gets its number, and `@` works as before. Stanza: Define Term is a command, also in the context menu, and Stanza: Make Reference is called Stanza: Link; its command ID stays, so keys given to it still work.

<!-- keimeno: #fpgzkzes2t -->
## B-487: A Markdown table pasted as text becomes a table

- size: S
- depends-on: B-204
- release: 0.8.0
- done: 2026-12-26

Found by T-08 in the second run of the acceptance test of 0.7.0: three lines of a pipe table, copied from a plain text editor and pasted into the Stanza editor, stay text. Pipe tables are read from the file (ADR 0154), but a paste into the editor never reads Markdown. Plain text that is a pipe table, a header row, a row of markers and rows, is pasted as a table, with the alignment of its markers. Other Markdown in plain text stays text. A new feature, not for release 0.7 (product owner, 2026-12-24).

26-12-2026: For release 0.8 (product owner). Design: an author who copies a table from a README or a chat pastes it where the table should stand, and it is a table at once, with the cursor in its last cell. No hint and no message, since the lines can mean nothing else and the author sees what happened; Undo takes the paste back, and Ctrl+Shift+V pastes the lines as text (ADR 0197).

Built: pasted lines that are one pipe table, also those copied from VS Code with their colors, become a table with the alignment of the markers. With other text around them, with a row longer than the header, or where no table can stand, such as in a cell, the lines stay text.

<!-- keimeno: #xvvfdx98rm -->
## B-464: Editable views

- size: L
- release: 0.8.0
- done: 2026-12-26

I would like to be able to "unlock" (and re-lock) a view from editing, such that I can make changes to the original dataset from a view. It should notify the user that the edit will causes changes in other locations (ideally with a count)

23-12-2026: Field values only, to start with (product owner): no records added or deleted from a view. ADR first, including what Undo does across documents and what happens to a view whose rows are written into its file (ADR 0120).

26-12-2026: Decided in ADR 0191, accepted by the product owner, with the design in `design-changing-data-from-a-view`.

Built: Unlock at the top right corner of a view, in the Properties tab and as a command; cells that open with the control of their field and write to the source of the record; the marks, the messages, Undo and Redo of the design. A set has one source, so the line for a table of which only some rows can be changed has no case yet. Text typed on a selected view no longer goes into a paragraph before it (ADR 0138), but says how to unlock. Tried in Chrome with the example `risk-register`, not in VS Code.

<!-- keimeno: #hpp40ptbqm -->
## B-500: The top bar has a part for a selected figure or diagram

- size: S
- depends-on: B-499
- release: 0.8.0
- done: 2026-12-27

With a figure selected most of the bar is disabled. ADR 0200 gives it Replace image…, Full width, Half width and Alt text…, and a diagram Edit diagram… in place of the first. They do what the Properties tab does; Alt text… goes to its field there.

Built: the switch says Text and Figure, or Text and Diagram, and Text is remembered for each on its own. Full width or Half width is on, as the picture has it. Alt text… puts the cursor in its field, or on the box for a picture that only decorates, and opens the Picture section when the author had folded it. The buttons fold one by one from the end, so that Replace image… and Edit diagram… stay the longest.

<!-- keimeno: #3jdjevj7xa -->
## B-501: The top bar has a part for a selected view

- size: S
- depends-on: B-499
- release: 0.8.0
- done: 2026-12-27

ADR 0200 gives a view Unlock or Lock, Columns…, Filter…, Sort… and Open data. The three in the middle go to their place in the Properties tab. Last of the three, since the main actions of a view are on the view already.

Built: the switch says Text and Table. Unlock is the button on the view and in the Properties tab, and becomes Lock. Columns…, Filter… and Sort… put the focus on the first control of their part of the form. Filter… is disabled, with the reason, when no column has a list of values or yes and no. All of them are disabled, with the reason, when the project does not have the list. The buttons fold one by one from the end.

<!-- keimeno: #fv204wectx -->
## B-521: A simpler top bar

- size: M
- depends-on: B-499
- release: 0.8.0
- done: 2026-12-27

Asked by the product owner on 2026-12-27, who expected the normal bar to become simpler and better organised too, and Figure to be a menu. ADR 0203 decides it: one insert group with the menus Table, Figure and Other, icons for the lists, Code block in the block list, the two editors in the More menu, and one Tab stop with the arrow keys along the bar.

Built: as decided. The Properties tab has Code block in its list of styles too, since both lists are one.

<!-- keimeno: #16q3ma7m1h -->
## B-505: The line of a new property on a heading disappears

- size: S
- release: 0.8.0
- done: 2026-12-27

With the cursor in a section that has no properties, + New property gives the sections beside it properties and adds a line for the new one (ADR 0177). In VS Code the line appeared and was gone at once. The host sent the page the text of the document twice: once for the edit, and again when VS Code told that the file was not saved yet. The second copy came after the page had added the line, and took it away.

Fixed: the host keeps the text that it sent to the page, and does not send the same text again. This holds for every edit that Stanza makes in a document, so what is typed just after one is safe too.

Found on 27-12-2026, while the acceptance test of 0.8.0 was written.

<!-- keimeno: #tprj83trf4 -->
## B-522: The type of a property takes the room of its value in the Properties tab

- size: S
- release: 0.8.0
- done: 2026-12-27

In the list of properties of a section or a table row, what each property takes stood beside its value. A choice with several values, such as Where and Result of a test, left the value one letter wide, with the two texts over each other. This happened at the normal width of the panel.

Design: a property shows its name and its value. Only while it has no value does it say in grey, in the place of the value, what it takes: "— one of Not run, Passed, Failed, Blocked". The tab is there to show what the selection holds (ADR 0167), the page has a list to choose from, and "Edit properties…" or "Edit columns…" shows all types. A link names the label of its type, "links to Backlog item" (principle 19). The name of a property stands beside the first line of a long value, and the note about Stanza's own ID is under the ID. The product owner chose this on 2026-12-27.

Found on 27-12-2026, in the acceptance test of 0.8.0.

<!-- keimeno: #f072pjh9zm -->
## B-506: "Setting up Table…" stays after a column gets a type

- size: S
- release: 0.8.0
- done: 2026-12-27

Choosing a type for a column of a plain table makes the table data (ADR 0145), and the page says "Setting up Table…" meanwhile. The words stayed after the table was made. Fixed: they go once the document has changed, as they do for the properties of sections.

Found on 27-12-2026, while the acceptance test of 0.8.0 was written.

<!-- keimeno: #k7nzp8r5fj -->
## B-507: Numbers beside a merged group cell are not lined up

- size: S
- release: 0.8.0
- done: 2026-12-27

In a view with merged group cells (ADR 0184), the numbers of a group's first row were to the right, and those of its other rows to the left. Those rows have one cell fewer, and the page counted the cells to find the column. Fixed in the document editor; the DOCX was right already.

Found on 27-12-2026, while the acceptance test of 0.8.0 was written.

<!-- keimeno: #e519s4rfks -->
## B-508: The first words typed after opening a document are lost by a save at once

- size: S
- release: 0.8.0
- done: 2026-12-27

In VS Code, words typed first in a document that was just opened, with Ctrl+S within a third of a second, were gone from the page, from the file and from Undo. When VS Code tells that the file is not saved yet, the host sent the page the text of the document again, as in B-505, which did not cover the text that a page starts with.

Fixed: the host keeps the text that it opens the page with too, and does not send it again.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #v9pym0dprk -->
## B-509: Undo just after typing takes back too much, and a change from outside drops the last letters

- size: M
- release: 0.8.0
- done: 2026-12-27

The page sends what is typed a third of a second after the last key. Ctrl+Z before that undid the step before the typing, and the typed words were lost without a Redo. A change of the file from outside in that time dropped the letters typed last.

Fixed: Undo and Redo first send what was typed. A text from outside is joined with it, line by line, and the cursor stays where the author types (ADR 0202).

Two cases stay. When the same paragraph changes outside, the text from outside wins. When the page has just sent its text while the file changes, within some milliseconds, the text of the page wins.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #5q3jhfpe4n -->
## B-510: A table pasted without header cells damages the document

- size: S
- release: 0.8.0
- done: 2026-12-27

A table from Excel, or cells copied in Stanza itself, has no header cells. Pasted in a text, it became a table without a header row, which was saved as another table than the page showed.

Fixed: the first row of every table is its header row, and no other row has header cells, whatever edit made the table. The columns keep one width, alignment and space to fill in each.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #1k81fyttqd -->
## B-511: A selection from the text above a table into its rows damages the table

- size: S
- release: 0.8.0
- done: 2026-12-27

Typing over such a selection, or deleting it, took the header row away and left the rows below it, as in B-510.

Fixed with B-510: the first row that is left becomes the header row.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #49k55ckfwd -->
## B-512: A document does not open after a column is added to a table with alignment

- size: S
- release: 0.8.0
- done: 2026-12-27

* Column and − Column changed the cells, but not the `widths`, `align` and `fill` of the table, which have one value for each column. The file was then refused when it was opened again.

Fixed: the values follow their columns. A new column has no alignment and no space to fill in, and a width like the others.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #493v1jz8zv -->
## B-513: A save that writes the rows of a view moves the cursor to that view

- size: S
- release: 0.8.0
- done: 2026-12-27

With a view in the document whose rows were out of date, Ctrl+S put the cursor at the view (ADR 0056, ADR 0120). What was typed next was ignored, and the page said that the document was changed from outside.

Fixed: the cursor stays, and nothing is marked, since Stanza wrote the rows itself (ADR 0202).

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #2hjwmg6mgd -->
## B-514: Lines pasted over selected cells with the header row stop every save

- size: S
- release: 0.8.0
- done: 2026-12-27

The page then said that the content cannot be saved, and nothing typed after it was saved.

Fixed with B-510: the table keeps its header row.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #41pbvny4ef -->
## B-520: The list button does nothing in a list in a list

- size: S
- release: 0.8.0
- done: 2026-12-27

Bulleted list or Numbered list, pressed on an item of the same kind in a list in a list, failed with an error that only the console showed, and nothing happened.

Fixed: the item becomes a paragraph, as from a list that is not in another.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #q6sdbckfek -->
## B-541: The cursor is gone after switching to another window

- size: S
- release: 0.8.0
- done: 2026-12-31

Coming back to VS Code from another window, or to the document from another tab, the cursor was gone and what was typed went nowhere. VS Code gives the focus to the frame of the page, and the browser then takes it off the element inside that had it.

Fixed: the page of each of the three editors gives the focus back to what had it, with the cursor where it was. A click beside every field still takes the focus away.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- keimeno: #3kexy6bk95 -->
## B-542: Undo does nothing after + Caption

- size: S
- release: 0.8.0
- done: 2026-12-31

An empty caption is no caption in the file, so VS Code had no step to undo.

Fixed: Ctrl+Z right after + Caption takes the empty caption away, and the cursor goes to the table, figure or view. After an edit, Ctrl+Z undoes that edit, as before. Ctrl+Y does not bring an empty caption back.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- keimeno: #b6mk0yh9d3 -->
## B-543: Ctrl+Shift+V does nothing

- size: S
- release: 0.8.0
- done: 2026-12-31

VS Code does not give the key to the page of an editor, so a paste as plain text (ADR 0197) could not be made.

Fixed: the key runs a new command, Stanza: Paste as Plain Text. The lines of a Markdown table stay lines.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- keimeno: #ggd5kxpana -->
## B-544: A cell style chosen in the data editor is not saved

- size: S
- release: 0.8.0
- done: 2026-12-31

A cell style chosen for a value waited for Keep the change, as a change that can break records does. Ctrl+S did not write it, and nothing said so, so the document did not change.

Design: ADR 0114 asks for this step only when records would no longer fit. A cell style is only a look, so it is written at once. So is the removal of a record with no value but its key, to which nothing refers. Ctrl+Z takes both back. For any other change that waits, Ctrl+S says "The change of Impact is not kept yet. Choose Keep the change or Cancel."

Built as designed.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- keimeno: #gpa8s9p61x -->
## B-545: The type of a new property stays away after an undo of its Undo

- size: S
- release: 0.8.0
- done: 2026-12-31

After + New property and more typing, Undo in the notification takes the type and its file away. Ctrl+Z after it gave the document back its text, which names the type, but not the file, so the document had an error. Found by a stress test of T-51, which the product owner asked for.

Fixed: the file is written again when an undo or a redo gives the document a text that names a type the project no longer has.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- keimeno: #679s3qa5fq -->
## B-548: A new property is named in a row of its own

- size: M
- release: 0.8.0
- done: 2027-01-01

* New property under the properties of a section added a line in which `Reviewer: Ben` did not become a property, and the buttons under the properties still moved the text below them.

Design: one + in the left margin, on the bottom edge of the properties, with the title "Add a property". It opens a list: the missing properties, "required" beside those that are, and "New property…". The arrow keys go through it, and Escape goes back to the text. A new property is a row with "Name" in grey in the column of the labels. Enter, Tab, a colon or a click elsewhere ends the name; Escape takes the row away. A name that cannot be used says why beside it, such as "Owner is in the list already.", and a screen reader hears it. In a read-only document the + is off. Principles 1, 15, 17 and 18.

Built: the above (ADR 0204), also for + New property in the Properties tab. Ctrl+Z takes back the line and the property in the file of the type, and a redo puts them back. Tried in VS Code.

Found on 01-01-2027 by the acceptance test of 0.8.0.
