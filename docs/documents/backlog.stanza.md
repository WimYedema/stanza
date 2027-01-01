---
stanza-format: 1
title: "Backlog"
type: "backlog"
---

<!-- stanza: #va1b3r3txn -->
# Backlog

Prioritized, highest first. Each item is a section: its heading is its key and its title, `B-158: Title` (ADR 0126), a list of fields comes first (its size and the items it depends on), and its text follows. Its theme is the heading above it (ADR 0118).

Sizes are relative effort: XS, S, M, L, XL. They are not time estimates.

<!-- stanza: #gyenkk8ey8 -->
## Done

Finished items are in `backlog-done`, in the order they were finished. Item numbers are kept.

<!-- stanza: #7m45jphkp1 -->
## Current priorities

The focus of release 0.7.0, set by the product owner on 2026-12-16: ease of use, the features an author expects, where they expect them, and data sets that authors use without needing to know it; and a title on every new document, by default and written where it is drawn (B-423, B-425). A proposed content, for the product owner to decide, in this order: B-423, B-424 and B-428; B-411, B-430 and B-412; B-433; B-354 and B-416; B-427, B-204 and the spike B-431; B-29 and B-213; B-125, B-391, B-53, B-418 and B-343; B-308 and B-422. If there is time: B-420, B-209 and B-161. Then what the acceptance test found, B-436 to B-455, all before the release (product owner, 2026-12-20), and B-461, a less crowded Properties tab (product owner, 2026-12-21). What the second run found, B-476 to B-486 and B-489, and B-488 of GitHub issue #112, before the release too (product owner, 2026-12-24). Agreed with the product owner on 2026-12-16: tables as data first; records under one section (B-413, B-414) and references that show a property of their target (B-408, B-409), a new feature of their own, after the release. It would move B-151, B-338, B-339, B-341, B-154, B-185, B-196, B-197 and B-250 to after the release.

The content first set for the next release, by the product owner on 2026-12-13, after those: B-354, B-343, B-391, B-125, B-308, B-29, B-209, B-53, B-213, B-151, B-338, B-339, B-341 and B-154, in that order. If there is time: B-185, B-196, B-197, B-250, and B-408 with B-409. After them the themes below, in their order.

The content of release 0.8.0 is the items with `release: 0.8.0`, agreed with the product owner on 2026-12-23. The goal, proposed on the same day: data takes the shape the author needs. Records live under any section, not only in whole documents (B-413, B-414, B-415, B-361); tables and views group, merge, sort and reorder without hand formatting (B-99, B-205, B-206, B-208, B-236, B-431, B-462, B-463, B-465); and a view can be unlocked to edit the data it shows (B-464). A smaller goal next to it: Stanza recognises more of the habits people bring from Word (B-345, B-349, B-351, B-333, B-347, B-348, B-376). B-457 comes first, since it splits `vscode`, which most of the release changes. B-127, B-159, B-185, B-197 and B-408 are refined in 0.8 and built later. B-466, records on the command line, is tooling that the later releases use too.

<!-- stanza: #6g7nbwg1k8 -->
## Theme: Found by the acceptance test of 0.7.0

What the acceptance test of 0.7.0 found, run by the product owner on 2026-12-20, who asked on the same day that all of it be fixed before the release. The second run, on 2026-12-24, found B-476 to B-486 and B-489, also to fix before the release. The bugs come first, then what works as written but was hard to find or use, then the test's own faults.

<!-- stanza: #d08cs4pqwe -->
## Theme: Working in components

The code has grown so that a change costs reading far more of it than the change touches. Asked by the product owner for release 0.8.0, on 2026-12-21.

<!-- stanza: #5tqjs9v917 -->
### B-457: The components and their contracts

- size: L
- depends-on: B-456
- release: 0.8.0
- done: 2026-12-24

The architect's first work: name the components and the contract of each, in an ADR, and make each contract a check that fails when it is broken (lint rules on imports, typed entry points, contract tests, the message trace of the webview protocol). `vscode` holds 34,000 of the 86,000 lines and is split first: the host, each webview, and the protocol between them. A task should need only its component and the contracts it uses; the ADR says how that was tried on three or four items of 0.8.0.

Built: ADR 0174 names the components, and `contract-principles` says what a good contract is. Lint rules hold what each part of the extension may import, and `npm run check` fails on a message that is never sent or handled. The edits of the records of a data file moved from the host to `project`, where B-466 can use them; `setRecordField` takes the record, the field and the value by name.

<!-- stanza: #8z9j8zz9vp -->
### B-458: The tokens a task cost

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

<!-- stanza: #ren5cydk5e -->
## Theme: Data: records, tables and forms

The rest of the work on data. The note `data-model` sets the model: records, record types, keys, the catalogue, document types and views, kept apart from the data. ADRs 0108 to 0114 are built, as are records in sections (ADRs 0118 and 0126), released in 0.6.0. What is left: table items, which are later properties of a view (ADR 0111), and what the acceptance test of 0.6.0 asked for. Proposed on 2026-12-16, first: turning a table or the subsections of a section into a data set (B-410 to B-415, GitHub issues #67, #68 and #70).

<!-- stanza: #7jme3zf9w8 -->
### B-413: Records under one section, design and ADR first

- size: M
- release: 0.8.0
- done: 2026-12-24

GitHub issue #67, 2026-12-14. Records in sections (ADR 0118) are every heading of one level in every document of a type, so the subsections of one section, such as the requirements under "Requirements" in a design note, cannot be records while the rest of the document is prose, and Create data set is not offered in a document that has a type (ADR 0127). Proposal: the record type travels with the section, as it does with a table. The annotation of a heading names it, `<!-- stanza: #rq4k2m8x1d records="requirement" -->`, and the headings one level below it, up to the next heading of its level or higher, are records of that type, with a field list and a body as ADR 0118 has them. The set names the section as it names a table, `{ source: 'design.stanza.md#rq4k2m8x1d' }`, and a reference names a record by key as for a row (ADR 0121). A document type's `records` stays as it is, for documents that are all records, such as the backlog. The ADR decides which field holds the body (the first `rich-text` field of the type, or a `body` in the annotation), whether a group level (ADR 0118) is possible here, and what a section of records inside a document type with `records` does: refused, or reported. Alternatives to weigh: `records: { under: <id> }` on the document type, which ties a type to one document; and a list of `records` per document type.

Built: A heading with `records` makes the headings one level below it records of a type (ADR 0176): checked, listed in views, built to DOCX, changed in the data editor and on the command line, and edited in the document editor, with the rest of the document as prose. Offering it from the editor is B-414.

<!-- stanza: #qw9c8r076b -->
### B-414: Properties on a section, and Create data set on a section with subsections

- size: S
- depends-on: B-413, B-426
- release: 0.8.0
- done: 2026-12-24

The way in for sections, as the column menu of B-411 is for tables. The Properties tab of any heading has "+ Property", and a section that has a list of `name: value` lines, or whose siblings have one, shows them there. The first property added under a heading makes the headings at its level, under the same parent, the records of B-413 at once, with defaults: a record type named after the parent heading, its fields from the lines of the siblings, and a key only when the headings already start with one (ADR 0126). A line says what was written to `stanza.yaml`, with Undo. Create data set (ADR 0127) on such a section does the same with its questions, in any document; it writes `records="…"` into the parent heading's annotation rather than a document type. The hint of ADR 0134 offers it on such a section in a document that has a type too, where today it offers nothing. The Create data set of today, which makes a document type of a whole document, stays for a document without a type, and the ADR of B-413 says which of the two a heading at the top level offers.

Built: + New property and Set up properties… in the Properties tab of a heading (ADR 0177, `design-properties-on-a-heading`). To check by hand: a note with three subsections under one heading; give one a property, type its value, and press Undo in the message.

<!-- stanza: #prb0165y8q -->
### B-415: Turn a table of records into sections, and back

- size: M
- depends-on: B-411, B-413
- release: 0.8.0
- done: 2026-12-24

A data set often starts as a table and outgrows it: a cell gets a paragraph, then a list. Turn into sections, in the Properties tab of a typed table, writes each row as a section of B-413 under a new heading with the table's caption as its text, with the same record type, the key in the heading (ADR 0126) and the longest text field as the body; Turn into a table does the reverse when no record has a body of more than one paragraph. References to rows (`#<table>/<key>`, ADR 0121) are written to the new section's ID in the project, and the set's `source` follows. One step for Undo in the document; the references in other documents are written and saved, and the action says how many before it does so. After B-411 and B-413.

Built: Turn into sections… and Turn into a table… in the Properties tab, under More (ADR 0179). A set that has other tables or sections too cannot hold both kinds, so the records become a set of their own then, and the form says so. A reference that showed the number of the table becomes a link, as a heading here has no number.

<!-- stanza: #kpw5jtjg5q -->
### B-99: Cell styles chosen by the content of the cell

- size: M
- release: 0.8.0
- done: 2026-12-24

Cell styles chosen by the content of the cell: named cell styles (background, and text properties such as bold) and rules on a table style, "a cell whose whole text equals X (trimmed, case-insensitive) gets cell style Y", resolved when rendering and exporting, so the document stays plain text. Compiled to the browser CSS and to cell shading in DOCX (generated output, centralised). ADR first, including whether a value without a rule is reported. Added at the request of the product owner. Weigh first a cell style per value of a choice field (ADR 0108), which fits the record types better, with matching on the text only for plain tables (product owner, 2026-12-06).

23-12-2026: Decided: a cell style per value of a choice field first, such as the status of a backlog item; matching on the text only for plain tables, after it.

Built: a stylesheet has `cell-styles`, each with a label, a base, a background and a character style for its text; a choice field of a record type gives a value one of them, `styles: { high: critical }`. The cell of the value has the look in a table of data, a form, a view and the properties under a heading, in the editor and in the DOCX; where properties are drawn as lines, the text alone has it. The style editor has a group Cell styles, which also says which values have a style; the data editor has a cell style beside each value of a choice. A new project starts with Positive, Attention and Critical. A style the stylesheet lacks is an error in the file of the type.

<!-- stanza: #tgbaa20z5w -->
### B-431: Spike: numbers with units, aligned on their decimal mark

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

<!-- stanza: #3hbmffex1r -->
### B-236: Label column width of cover tables

- size: S
- release: 0.8.0
- done: 2026-12-24

Label column width of cover tables: a table style property, for example `label-width: 90` (points) or `label-width: 25%`, that sets the width of the label column of a table of labels and values, the value column taking the rest. Today every cover table and title-block table (ADR 0089, ADR 0090) splits its two columns evenly. Corporate metadata tables nearly always have short labels ("Date:", "Doc. No:", "Author(s):") and long values (author lists, titles, document numbers), so an even split wastes half the width on the labels and wraps the values onto extra lines. On a cover that is worse than in the body: rows have fixed heights (ADR 0089), so a value that wraps is cut off by Word without a sign (item 231). The import cannot keep what the template has either: both the look-alike template of the `imported-report` example and the real technical report template checked for item 234 have a label column of about a fifth of the width, and the import has to drop it, which the example lists as a difference. A property of the table style, not of the entry, because it is a decision of the house style that all documents share, like the borders and the padding (no direct formatting). Export: the widths in `w:tblGrid` and `w:tcW` with a fixed layout, so that Word does not autofit them and the output stays deterministic; the same in the preview of the Pages panel. Import (ADR 0094): the width of the first column from `w:tblGrid` of the template, as a percentage of the table width. Later, the key-value layout of record types (item 207) can use the same property. Tables whose rows have different numbers of columns stay out, as for item 223. A short ADR, as an addition to ADR 0089. Found with the `imported-report` example, 2026-11-26. To be done with the other table work (product owner, 2026-11-27).

22-12-2026: Isn't the cover table a regular form table? the label column width could be automatic for all form tables, couldn't it?

23-12-2026: Not in the code: cover rows (ADR 0089) are page layout from the stylesheet, and forms (ADR 0113) are tables in the body. Both are tables of labels and values, so one table style property can serve both: `label-width`, with `auto` as the default, computed from the longest label and the font size, which keeps the output deterministic, since it comes from the input only. A cover needs a fixed width either way, since its rows have fixed heights.

Built: as ADR 0182 decides. A table style may set `label-width`, in the style editor "Label column": automatic, a percentage or points. Automatic is the default: it fits the longest label, between 15% and 40% of the table, in forms, key-value views, the properties of a record (all labels of the record type, so that every record is the same) and the tables of a cover or title block. The editor and the DOCX take it from the same code. The `widths` of a form still win, and the editor now shows them.

<!-- stanza: #b683f8apd8 -->
### B-149: Review dates: a `review-by` date in the front matter and a diagnostic when

- size: S
- depends-on: B-145, B-148

Review dates: a `review-by` date in the front matter and a diagnostic when it has passed, compared with a date given to the command (`--date`, as for build) and never with the clock. Depends on items 145 and 148.

<!-- stanza: #x5hm4ddt5c -->
### B-205: Spike, merged cells in Word

- size: S
- release: 0.8.0
- done: 2026-12-25

Spike, merged cells in Word: generate long tables with `gridSpan` and `vMerge` and check in Word what happens across page breaks, with a repeated header row and with rows kept whole (ADR 0012), and with a group row. Write the findings up in `spike-findings`, as was done for the TOC. Informs items 206 and 208.

<!-- stanza: #1mvf5ew28k -->
### B-206: Tables, group rows and footer row

- size: M
- release: 0.8.0
- done: 2026-12-24

Tables, group rows and footer row: a group row is a row whose only cell spans the whole width (requirements per category, a budget per phase), with its own style in the table style (background, text properties); a footer row style for totals. In a pipe table a group row is written as a row with the title in the first cell and the others empty, marked in the annotation, so that GitHub still shows a table. This covers most uses of item 169, which then stays for general merges and is reconsidered. ADR first: the dialect, `gridSpan` in DOCX, `colspan` in the CSS, the editor command. Item 205 first. Added after the table discussion of 2026-11-13.

23-12-2026: One ADR with B-208 and B-463, grouping in tables and views: a view grouped by a field is drawn with group rows or with merged cells. The footer row is a style only, with no calculations yet (product owner).

Built: `group-rows` and `footer-row` in the annotation of a table written by hand (ADR 0184), with their look in `group-row` and `footer-row` of the table style. The toolbar has "Group row" and "Footer row" for the row at the cursor. A group row is drawn as one cell, and with its cells while the cursor is in it, so that a row that is being typed can still get text in the others. A row added after the footer goes above it, and a table whose footer row is deleted has none. In the DOCX a group row goes across the table and stays with the next row, and the footer is the last row of the table style. The items that ADR 0184 covers are done; B-169 can be closed.

<!-- stanza: #60p3hptpvm -->
### B-168: Tables, header rows and columns

- size: S

Tables, header rows and columns: more than one header row, and header columns, as attributes of the table in its annotation (ADR 0048), working in both forms of a table.

22-12-2026: Is this still necessary with the data-driven tables we have now? I can conceive of multi-level columns and indices, but that's a bigger item than this.

23-12-2026: Mostly covered: forms and the key-value layout of views draw a header column already. Proposed: close it, and write a new item, of size L, for column headings of more than one level and indices when they are needed.

<!-- stanza: #rwxj88jmwr -->
### B-181: Example of data from a script

- size: S
- depends-on: B-170

Example of data from a script: a fixture project in which a script writes a CSV (a Makefile or an npm script runs it) and a table takes it as a data file of the catalogue (item 170), with a short description of the pattern. `stanza build` runs no code. This is the first step of the extension idea (item 183): it shows what a script cannot give, before a protocol is designed. Depends on item 170.

<!-- stanza: #pk8y07q79n -->
### B-208: Tables, merge repeated values

- size: M
- release: 0.8.0
- done: 2026-12-24

Tables, merge repeated values: `merge-repeats` on a column merges adjacent equal values when rendering (`rowspan` in the CSS, `vMerge` in DOCX), while the file stays flat, one complete record per row, so that it diffs, sorts and reads as CSV. In the editor each row keeps its own value and only the rendering merges, so that one edit never changes several rows silently. An alternative rendering of the same property is a group row (item 206). A property of a view (item 280). Items 205 and 280 first.

22-12-2026: This is a "group by" behavior I think. Align with [B-169](#m3cnh7cqx9).

23-12-2026: Agreed: it is the grouping of a view, in one ADR with B-206 and B-463.

Built: a view groups its rows by a field with `group` (ADR 0184), drawn as merged cells in a first column with `as: cells`: `rowspan` in the editor and `vMerge` in the DOCX. The rows written in the file stay flat. The first column of a grid was also drawn as a label column in LibreOffice, which reads the look of a table from bits that the DOCX did not have; it has them now.

<!-- stanza: #m3cnh7cqx9 -->
### B-169: Tables, merged cells

- size: M
- done: 2026-12-25

Tables, merged cells: `colspan` and `rowspan`, probably as a marker on the cell in the `stanza-table` body. ADR first.

22-12-2026: superseded by other backlog items, like [B-208](#pk8y07q79n).

23-12-2026: Proposed: close it as superseded by B-206 and B-208, which leaves merges in tables written by hand out on purpose.

Closed on 25-12-2026: B-206 gives group rows and a footer row, and B-208 merges repeated values (ADR 0184). Merges in tables written by hand stay out, as that ADR says.

<!-- stanza: #b6dnk1gnmg -->
### B-361: Record fields drawn as a list

- size: S
- release: 0.8.0
- done: 2026-12-24

Record fields drawn as a list: a document type, or the stylesheet, chooses how the fields of a record in a section are drawn (ADR 0118): `table`, the key-value table of today, or `list`, each field as its label in a lead-in style, a tab and its value, with a hanging indent and a tab stop so that the values line up in one column; a label longer than the tab stop is followed by its value on the same line. A tab stop in DOCX and a grid of two columns in CSS. The file stays `- size: M` either way: it holds the name of the field and not its label, and a bold label would be a mark that is easy to break. It can use the lead-in style of [B-345](#phacs1ce0b) but does not wait for it. Low priority (product owner, 2026-12-09).

Built: `record-fields` in the stylesheet names a paragraph style, and a character style for the labels (ADR 0180). The Styles view shows the properties of a record under the tables, with the choice between Table and Lines; Lines writes the styles `record-field` and `field-label` when they are not there.

<!-- stanza: #k2w873nh6s -->
### B-472: No space between paragraphs of the same style

- size: S
- release: 0.8.0
- done: 2026-12-24

A paragraph property that leaves out the space before and after a paragraph beside one of the same style, as "Don't add space between paragraphs of the same style" does in Word. The properties of a record drawn as lines (ADR 0180) then stand close together, with space after the last one; now the text after them stands as close as the lines do. It would also serve lists and addresses. An ADR first, as it is a new property. Found while building B-361.

Built: as ADR 0183 decides. A paragraph style may set `space-between-same: false`, in the style editor "Space between paragraphs of this style". It works for text, for lists, also nested ones, and for the properties of a record drawn as lines, in the editor and in the DOCX. "Lines" in the style editor makes the style of a line with it, with the space of body after the last line. The import of a cover reads it.

<!-- stanza: #e4z1xpaq41 -->
### B-473: Cell styles by the text of a plain table

- size: S
- depends-on: B-99

A table that is no table of data has no choice fields, so its cells get no cell style (B-99, ADR 0181). A rule on a table style could give one to a cell by its text: a cell whose whole text is X, trimmed and in any case, is drawn in cell style Y. The document stays plain text, and the look is worked out when it is shown and built. Needs an ADR, which also weighs whether to turn the table into data instead, which gives the same look today.

<!-- stanza: #6naw95319d -->
## Theme: Editor and review

Placed before the themes "Pipeline (CLI, no editor)" and "Collections and references" by the product owner.

<!-- stanza: #gan6zq2s54 -->
### B-376: Hint: a pasted line in a larger size becomes a heading

- size: S
- depends-on: B-331
- release: 0.8.0
- done: 2026-12-25

Hint: on paste, a bold paragraph in a larger size than the text around it is the strongest cue of a heading, but the cleaner of ADR 0023 drops sizes before the detector of B-331 sees the paragraph. Decide whether the cleaner marks such a paragraph before it drops the size, so that the hint can offer a heading for it even when it is long or not bold, and whether the size tells the level. Split from B-331 on 2026-12-10.

Built as ADR 0187: the sizes are read before the paste is cleaned and kept in memory only, and the size tells the level.

<!-- stanza: #phacs1ce0b -->
### B-345: Lead-in variant: a bold short description before a longer text, design and ADR first

- size: M
- release: 0.8.0
- done: 2026-12-25

Lead-in variant: a style may declare a `lead-in` variant next to `strong` and `emphasis` (ADR 0026). It says how the leading strong run of a block looks in that style. Authors write a bold short description followed by a longer text, as in a list item `* **A short description.** An explanation`, or as a first paragraph that is entirely strong with the description indented below it. Only a style that declares the variant treats leading bold as a lead-in, so plain bold in `body` stays strong. The author chooses it per block: the style of a list in its annotation, a paragraph style such as `run-in` for a paragraph, or a cell style. The file keeps plain Markdown, and without the annotation the text reads as bold. The cost is one variant per style, not one style per combination. Only `strong` can be a lead-in, it is always the leading run of the block, and there are no variants of variants. The ADR decides the schema change, how the editor treats the strong mark in such a style (ADR 0023), and the DOCX export, since Word character styles do not depend on context and the exporter would write one per style that declares a lead-in. An optional diagnostic reports an item with no lead-in. The hint that offers it is item 349. Proposed 2026-12-09 with the product owner, after a look at research on how people use word processors.

25-12-2026: ADR 0189 accepted.

Design: Lead-in is the last row of the marks of a style in the style editor, off with Turn on; its properties open when it is turned on, and the sample of the style starts with "Lead-in." In the document editor bold keeps its button and key. The Properties tab calls it Lead-in at the start of a block, and says "Strong: only at the start, as the lead-in" further on in a style without strong; the refusal says the same.

Built (ADR 0189): the variant `lead-in`, in the editor and as a character style such as "List Terms Lead In" in the DOCX. The memo in `examples/plain-memo` has a list with it.

<!-- stanza: #5z2ng1cfmz -->
### B-349: Hint: a list with bold lead-ins

- size: S
- depends-on: B-330, B-345
- release: 0.8.0
- done: 2026-12-25

Hint: the hint of item 330 offers a style with a `lead-in` variant (item 345) once for a list in which most items start with a strong run that ends in a period or a colon, and once for a paragraph that is entirely strong with an indented paragraph below it. It names the styles of the stylesheet that declare the variant, and offers nothing when there are none. Split from item 345 on 2026-12-09, since the variant does not need the hints.

Design: one hint for a block, "Use the style Terms", with the reason; it names the other styles that declare a lead-in. It is in the Hints tab as Bold lead-ins, with Apply all.

Built: for a list without a style of its own, of two items or more, when more than half start with bold that a period or a colon ends, or that is a line with its text below. A colon right after the bold counts too, as in `**Pumps**: two`. For a paragraph all in bold, when the paragraph below has a style with an indent; that hint takes the place of the one for a heading. A style is offered only when it takes the other marks of the text.

<!-- stanza: #4nmqwd3ma2 -->
### B-351: Hint: pasted paragraphs with list markers

- size: XS
- depends-on: B-330, B-332
- release: 0.8.0
- done: 2026-12-24

Hint: consecutive pasted paragraphs that start with the markers of item 332, or with a bullet character that Word writes as text, get the hint "Make list", one hint for the run. A run with markers at more than one indent becomes a nested list. ADR 0023 lists paragraphs with bullet characters as not covered. Split from item 332 on 2026-12-09.

Built: two or more paragraphs in a row that start with list markers get one hint, "Make list". Numbers must count from 1. Indents make a list in a list where the paste keeps them, which plain text does and HTML does not.

<!-- stanza: #efp8ve0ajx -->
### B-333: Typed section numbers in headings

- size: S
- depends-on: B-330
- release: 0.8.0
- done: 2026-12-24

Typed section numbers in headings: a heading that starts with a number such as `2.3` or `2.3.1` followed by a space gets the hint "Remove number", where the stylesheet numbers headings of that level (ADR 0011). Otherwise the number would be printed twice. Proposed 2026-12-09 after a look at research on how people use word processors.

Built: a heading at a numbered level that starts with a typed number gets the hint "Remove number". A bare whole number, as in "3 ways to start", gets it only when it is the number the heading has. The key of a record is left alone.

<!-- stanza: #fb39vx37ja -->
### B-240: The host is busy while a large project loads

- size: M

The host is busy while a large project loads (ADR 0101, found with item 191): since item 238 reads the files with Node, the corpus of 500 documents loads in the extension in about 0.85 s after the document is sent, close to the 0.76 s of `npm run bench`, but the host answers no message from any editor until it is done, so a click or a change made meanwhile waits. Keep the host responsive during the load, for example by giving way between documents, and check that the cold open until editable stays within 2 s on the corpus with `scripts/bench/responsiveness.mjs`. Keep the wait for project IDs (ADR 0078). Added at the request of the product owner; rewritten on 2026-11-27 after item 238.

<!-- stanza: #bh4vxjc616 -->
### B-378: Faster style changes and opens of a long document

- size: M
- depends-on: B-242

What B-242 left in a document of 3,000 blocks (ADR 0101), measured with `scripts/bench/responsiveness.mjs` on the corpus in VS Code 1.150: a style change takes p50 104 ms and p95 122 ms against 100 ms, the cold open until visible p95 1084 ms against 500 ms, and the warm open p95 966 ms against 300 ms. On each update ProseMirror looks up the decorations of every top-level block by scanning all of them, and context-classes gives every block one, so the work grows with the square of the length. Write the style class of a block that needs no context into its own HTML, and keep decorations for record headings, cells and list items. The heading numbers and the sections are also computed again for the whole document on each change. The benchmark itself: Enter changes the document in 3 of 20 runs and the style in 0 of 20 in the short document, so those rows measure little.

<!-- stanza: #6ytvxk1qaq -->
### B-334: Signature and address block, design and ADR first

- size: M

Signature and address block, design and ADR first: authors make the sign-off, the sender's address and label-and-value lines with tabs and spaces. A named block whose layout the stylesheet defines, as for the cover (ADR 0019), not a table and not formatting on the block. The ADR decides which blocks are needed; start from a memo and a letter. Most pages need no special layout; the exceptions are covers, headers and footers, and these blocks (product owner, 2026-12-09). Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #2m018tjfjt -->
### B-335: Hint: spaces and tabs align text

- size: M
- depends-on: B-330, B-334

Hint: paragraphs with several spaces or tabs between parts, in the same columns, get the hint "Make table". A line with one wide gap and a short right part, such as a date, gets "Make layout block" when item 334 has a block for it. Typed spaces and tabs for alignment are the most common way to imitate a table. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #v0569945xj -->
### B-347: Hint: a typed caption becomes a caption

- size: S
- depends-on: B-330
- release: 0.8.0
- done: 2026-12-24

Hint: a paragraph right above or below a figure or a table that starts with a label and a number, such as `Figure 3:` or `Table 2.`, gets the hint "Make caption" (ADR 0102). The conversion drops the typed label and number, since the caption numbers itself, and keeps the rest of the text. Authors type captions by hand, and then the lists of figures and tables (ADR 0103) and references to them miss them. Proposed 2026-12-09 after a look at research on how people use word processors.

Built: a paragraph beside a figure, a table or a view without a caption, such as "Figure 3: The pump house", gets the hint "Make caption". The mark after the number tells it from a sentence such as "Figure 3 shows". The word is the label of the stylesheet, or the English one.

<!-- stanza: #49hccgf1za -->
### B-348: Capitals as a style property

- size: S
- release: 0.8.0
- done: 2026-12-25

Capitals as a style property: a text property `capitals`, `all` or `small`, on paragraph and character styles and variants, drawn as `text-transform: uppercase` or `font-variant: small-caps` in CSS and as `w:caps` or `w:smallCaps` in DOCX. Authors type headings and labels in capitals, which no style can take back, since the case of each word is lost. With the property, the hint of item 330 tells the author who types a heading in capitals that its style can do it, where the style does; the author retypes it, since Stanza cannot tell an acronym from a word. Proposed 2026-12-09 after a look at research on how people use word processors.

22-12-2026: also include subscript and superscript?

23-12-2026: Better as an item of its own. Capitals are a matter of style; H₂O or m² is content, which must survive without a stylesheet. That makes it a mark of the dialect, and an ADR on its syntax, since Markdown has none: `<sup>`, or a form such as `^2^`.

Built as ADR 0186: `capitals: all`, `small` or `none`, also in the import of a cover from Word. No hint: there is no conversion it could offer.

<!-- stanza: #f9nm24801e -->
### B-491: A header row is never left alone at the end of a page

- size: XS
- release: 0.8.0
- done: 2026-12-25

When the header row of a table style does not repeat, the header of a table can be the last line of a page, with its first record on the next one. Seen in LibreOffice on 25-12-2026 with the sample for B-205. The paragraphs of a header row should be kept with the next row, as those of a group row are (ADR 0184). With `repeat: true` it did not happen.

<!-- stanza: #bysqft5r6g -->
### B-499: The top bar has a part for the table the cursor is in

- size: M
- release: 0.8.0
- done: 2026-12-26

In a table the bar gets seven buttons more, and loses others to the More menu. Asked by the product owner on 2026-12-26, who wants to go between the "outer" and the "inner" buttons. ADR 0200 decides it: a switch, Text and Table, and the middle of the bar for the one that is chosen. This item builds the switch, the remembered choice, the folding, the block list that keeps its width and names what is selected, and the part of a table, with the names "+ Row below" and "+ Column after". Test the bar at 740, 1,060, 1,600 and 2,250 px, a list in a cell, a table in a list item, a form, and a selection that leaves the table.

Built: the switch, Text and Table, stands after the marks while the whole selection is in one table that is not a form, and its choice is kept with the other state of the webview. The buttons of a table fold one by one into the More menu, the marked rows before the buttons that delete, so that + Row below and − Row stay in the bar the longest. The insert group now folds before the lists, since the middle folds from its end. In a bar too narrow for the switch and the More menu the block list gets smaller. A form has no part of its own, so Delete table for it is in the More menu. The block list says "Table: default" in a table, and "Figure", "Diagram" or "Table of risks" when one of those is selected.

<!-- stanza: #hpp40ptbqm -->
### B-500: The top bar has a part for a selected figure or diagram

- size: S
- depends-on: B-499
- release: 0.8.0
- done: 2026-12-27

With a figure selected most of the bar is disabled. ADR 0200 gives it Replace image…, Full width, Half width and Alt text…, and a diagram Edit diagram… in place of the first. They do what the Properties tab does; Alt text… goes to its field there.

Built: the switch says Text and Figure, or Text and Diagram, and Text is remembered for each on its own. Full width or Half width is on, as the picture has it. Alt text… puts the cursor in its field, or on the box for a picture that only decorates, and opens the Picture section when the author had folded it. The buttons fold one by one from the end, so that Replace image… and Edit diagram… stay the longest.

<!-- stanza: #3jdjevj7xa -->
### B-501: The top bar has a part for a selected view

- size: S
- depends-on: B-499
- release: 0.8.0
- done: 2026-12-27

ADR 0200 gives a view Unlock or Lock, Columns…, Filter…, Sort… and Open data. The three in the middle go to their place in the Properties tab. Last of the three, since the main actions of a view are on the view already.

Built: the switch says Text and Table. Unlock is the button on the view and in the Properties tab, and becomes Lock. Columns…, Filter… and Sort… put the focus on the first control of their part of the form. Filter… is disabled, with the reason, when no column has a list of values or yes and no. All of them are disabled, with the reason, when the project does not have the list. The buttons fold one by one from the end.

<!-- stanza: #fv204wectx -->
### B-521: A simpler top bar

- size: M
- depends-on: B-499
- release: 0.8.0
- done: 2026-12-27

Asked by the product owner on 2026-12-27, who expected the normal bar to become simpler and better organised too, and Figure to be a menu. ADR 0203 decides it: one insert group with the menus Table, Figure and Other, icons for the lists, Code block in the block list, the two editors in the More menu, and one Tab stop with the arrow keys along the bar.

Built: as decided. The Properties tab has Code block in its list of styles too, since both lists are one.

<!-- stanza: #8ktdm2mk7n -->
### B-490: Subscript and superscript

- size: M

H₂O, m² and x¹ are content, not style: they must survive without a stylesheet, so they are marks of the dialect and need an ADR on their syntax, since Markdown has none: `<sup>`, or a form such as `^2^`. Split from B-348, where the product owner asked for them on 22-12-2026. Proposed on 25-12-2026.

<!-- stanza: #72wfsnyq2t -->
### B-346: Word import: the habits in the report

- size: S
- depends-on: B-331, B-333, B-347

Word import: the import of ADR 0043 finds the habits that the hints find in the editor: bold lines used as headings, typed numbers in headings, paragraphs with bullet characters, typed captions and spaces or tabs for alignment. The ADR decides which it converts, where the result is certain (bullet characters at one indent, a typed number that equals the computed one), and which it lists in the import report with the paragraph. Page breaks before most level-1 headings give a line in the report that proposes `page-break-before` on `heading-1`; today the report says only "Page breaks were left out." Proposed 2026-12-09 after a look at research on how people use word processors.

22-12-2026: what's the work in this item?

23-12-2026: The import runs the same checks as the hints in the editor (bold lines as headings, typed numbers, bullet characters, typed captions, alignment with spaces), converts what is certain and lists the rest in the import report. The checks live in `editor` today and move to a package that `import-docx` can use, a question for the architect. Probably M, after the hints of 0.8.

<!-- stanza: #et23mm8532 -->
### B-353: Word import: cross-references become references

- size: M

Word import: cross-references become references. Word writes a cross-reference as a `REF` field to a bookmark (`REF _Ref123 \h`) on a heading, a caption or a numbered paragraph. The import keeps the text that the field shows and leaves the bookmark out ("Bookmarks were left out."), so every cross-reference of a Word document becomes plain text. Where the bookmark is on a heading or on the caption of a figure or a table, the field becomes a reference to that block: a number reference (ADR 0102) when the field shows a number (`\r`, `\n`, or the `SEQ` number of a caption), a link to the heading otherwise. This is certain, so it converts with no hint. Other fields, and a bookmark on a block that has no place in Stanza, keep their text and get a line in the report. `PAGEREF` keeps its text, with a line in the report, since a page number has no place in the body. A typed "figure 3" with no field gets the hint of item 352 after the import. Asked for by the product owner on 2026-12-09.

<!-- stanza: #3ww79hdc84 -->
### B-496: New Document makes a project, and New Project opens the stylesheet

- size: M
- release: 0.8.0
- done: 2026-12-26

Asked by the product owner on 2026-12-26. New Document stops when there is no project, and New Project opens a page to write on although it is about setting up. New Document, Import Word Document and Adopt Markdown File make a project when there is none, and New Project opens the style editor in front of the first document. Decided in ADR 0196 with the product owner on 2026-12-26, which holds the design. Also change Getting started in the README of the extension and in the one of the repository, which follow New Project today.

Built: as ADR 0196 decides. `createProjectAround` in `project` makes a project with a document that is brought in, and writes nothing unless that succeeds. A folder that is picked and turns out to have a project gets the document added to it. A folder that is not in the window opens in this window when it is empty, else in a new one; the document waits for it in the state of the extension, which now also starts when the opened folder has a `stanza.yaml`.

<!-- stanza: #8p64dywppy -->
### B-498: The buttons of a table, a view and a figure move nothing

- size: S
- release: 0.8.0
- done: 2026-12-26

The buttons under a table, a selected view and a selected figure (ADRs 0166, 0170) push the text after them down by 22 px and let it go back when the cursor leaves, so a click further down can land a row or a line too low. Asked by the product owner on 2026-12-26, who agreed to the places below on the same day. ADR 0199 decides it.

Design: + Row is a round + in the left margin on the bottom edge of the table, + Column the same + outside the right edge beside the header row, and + Caption stands above the top right corner, beside Unlock in a view. All are over the page and take no space. The titles, the tab order and when the buttons show stay as they are. Test that no block changes its place when the cursor goes into and out of each of the three kinds, that a click below them lands on what was pressed, and that + Row is clear of the grip of the row and of the shown keys. Look at a table in a list item, a table of one row, and a window of 740 px.

Built: the editor places the buttons from the size of the block, again when the block or the text above it changes size, and at each zoom. + Row stands a little lower than the edge, clear of the handle of the last row and of its key. The bar of an unlocked view keeps room beside Lock for + Caption. In VS Code no block changed its place when the cursor went into a table, a figure or a view, also for a table in a list item and one with a single row.

<!-- stanza: #by1xr9wmrm -->
### B-270: "Referred to by" across the project in the Properties tab

- size: S

"Referred to by" across the project in the Properties tab (the Object tab of ADR 0105, found with item 253): the tab lists the links and computed references to a node from its own document only. References from other documents of the project (ADR 0073) need the host, which has the project snapshot (ADR 0078): a message that asks for the places that refer to an ID, answered from the loaded project, each place a link that opens that document at it.

<!-- stanza: #1xh3zqqmge -->
### B-502: One Link button, which also defines a term

- size: M
- release: 0.8.0
- done: 2026-12-26

Define term is hard to find: it is only in the top bar, and disabled until text is selected. Asked by the product owner on 2026-12-26, who wants a more powerful Link button. ADR 0201 decides it: Link opens the list of Reference with web addresses in it, a last line that defines the selected text as a term, and Remove link in a link; the Reference and Define term buttons go. Define term also comes in the Command Palette and the context menu. Test it with one word, several lines, a term that exists, an address that is not allowed, nothing selected, a cursor in each kind of link, and a style that does not offer links. A screen reader reads the last line as one of the list.

Built: the list that Reference opened is now the list of Link, and `Ctrl+Shift+K` opens the same one. An address typed in it comes first; one that is not allowed says why. When nothing matches, Enter is on the Define line and no longer on the first heading, and where no term can be defined it does nothing. In a link the field shows where the link goes, and choosing another place keeps its text. Text selected before choosing a figure or table now stays too; it was replaced by "Figure 3". With nothing selected a figure still gets its number, and `@` works as before. Stanza: Define Term is a command, also in the context menu, and Stanza: Make Reference is called Stanza: Link; its command ID stays, so keys given to it still work.

<!-- stanza: #77fj3nbp6y -->
### B-218: Carry the open review threads into a pushed file

- size: M

To decide: carry the open review threads into a pushed file (ADR 0088, item 139). A push now writes a clean copy, so the comments of reviewers leave the file, which surprised the first user, and the push says so. Carrying them would put each open thread of the review documents on its text in the new DOCX (by anchor and quote, as the editor places them; at its block when the text changed; left out and reported when the block is gone), with its author, time, formatted text and replies, and with its Word comment ID (`durableId`), so that the next pull sees the same thread; resolved threads and reactions stay out, and a clean copy remains an option. The `docx` library writes comments with replies, resolved state and durable IDs. The exporter has to start and end comment ranges at characters inside a paragraph. It would be the first thing that goes from Git into a DOCX (ADR 0084), so ADR first. Added 2026-11-24.

<!-- stanza: #s1gnwp4gp0 -->
### B-417: The path bar lists the sections next to each level

- size: S
- release: 0.8.0
- done: 2026-12-24

GitHub issue #47, 2026-12-09. Each heading in the path bar (ADR 0105) gets a ▾ that lists the headings at its level under the same parent, the one shown marked, and the first level lists the top-level headings; choosing one goes to it, by its ID. B-192 was closed with this left out on 2026-12-13; the issue asks for it. The group and the document of the project in the path stay out, as B-192 has them.

Built: a ▾ beside each heading in the path bar that has others beside it, also when the cursor is on the heading. Down on the level opens the same list, with the focus on the section it is in. Choosing one puts the cursor in its heading. A menu that is higher than the window scrolls.

<!-- stanza: #mqrqxz1w86 -->
### B-419: Page breaks that are certain, in the editor

- size: S
- release: 0.8.0
- done: 2026-12-24

GitHub issue #46, 2026-12-09. Some page breaks need no page model: before a heading whose style has `page-break-before`, after a cover, and where a page template changes. Draw a line across the sheet there, with "New page" in the margin, so the author sees where a page starts for certain. Approximate guides every page height, with page numbers, are the open decision of B-173 (ADR 0058) and stay there; this item does not wait for it.

Design: a solid line across the sheet, in the space above the block, with "New page" above it in the right margin; the left margin holds the tag of the selected block and its hints. It is solid because the break is certain, so that approximate guides (ADR 0058) can be dashed. It is part of the page's look, not of the text, and changes no file.

Built: the line is above every heading, paragraph, code block and figure of the text whose style has `page-break-before`, its own or inherited, as in the DOCX. The first block has none, unless a title block stands before it. A style with less than 14 pt of space above gets that much in the editor, so that the line touches no text. The cover needs no line, as it is a sheet of its own, and a document has one page template, so none changes inside it. A list item whose style starts a new page has no line yet.

<!-- stanza: #95xmhdq5mc -->
### B-435: Note styles in the style editor

- size: S
- depends-on: B-420
- release: 0.8.0
- done: 2026-12-24

The style editor shows paragraph, character, table and break styles; note styles (ADR 0157) are edited in the stylesheet's text. Show them as a family of their own, with a sample of a frame per kind, their border, background, padding, label and the two styles, and + Add; a token that a note style uses opens it. In the document editor, the paragraphs of a note take the note style's paragraph style, as they do in the DOCX.

Built: Notes are a group of the Styles view, with the five kinds in their frames and any other note style. A kind that the stylesheet has no style for is shown as `note` draws it, and its first change writes a style for it. Edit style is beside the kind of a note in the Properties tab. In the document editor the paragraphs of a note and its label are in the note style's paragraph style, and a style that a note names is drawn. The uses of a style now count notes and what is in them, which they left out.

<!-- stanza: #jajfcsgb87 -->
### B-503: The Properties tab of an unlocked view says to change a row elsewhere

- size: S

With the cursor on a view, the Properties tab says, under Source, "A table of risks, drawn from its rows. Change a row where it is written to change it." It says the same once the view is unlocked (ADR 0191), while the view itself says "You are changing the risks themselves." The words are from before a view could be unlocked. Expected: they name Unlock while the view is locked, and do not contradict the bar while it is not. The text is in `stanza-block-view.ts` of `editor`.

Found on 27-12-2026 in VS Code (code-server), while the pictures of the readme were taken.

<!-- stanza: #16q3ma7m1h -->
### B-505: The line of a new property on a heading disappears

- size: S
- release: 0.8.0
- done: 2026-12-27

With the cursor in a section that has no properties, + New property gives the sections beside it properties and adds a line for the new one (ADR 0177). In VS Code the line appeared and was gone at once. The host sent the page the text of the document twice: once for the edit, and again when VS Code told that the file was not saved yet. The second copy came after the page had added the line, and took it away.

Fixed: the host keeps the text that it sent to the page, and does not send the same text again. This holds for every edit that Stanza makes in a document, so what is typed just after one is safe too.

Found on 27-12-2026, while the acceptance test of 0.8.0 was written.

<!-- stanza: #tprj83trf4 -->
### B-522: The type of a property takes the room of its value in the Properties tab

- size: S
- release: 0.8.0
- done: 2026-12-27

In the list of properties of a section or a table row, what each property takes stood beside its value. A choice with several values, such as Where and Result of a test, left the value one letter wide, with the two texts over each other. This happened at the normal width of the panel.

Design: a property shows its name and its value. Only while it has no value does it say in grey, in the place of the value, what it takes: "— one of Not run, Passed, Failed, Blocked". The tab is there to show what the selection holds (ADR 0167), the page has a list to choose from, and "Edit properties…" or "Edit columns…" shows all types. A link names the label of its type, "links to Backlog item" (principle 19). The name of a property stands beside the first line of a long value, and the note about Stanza's own ID is under the ID. The product owner chose this on 2026-12-27.

Found on 27-12-2026, in the acceptance test of 0.8.0.

<!-- stanza: #f072pjh9zm -->
### B-506: "Setting up Table…" stays after a column gets a type

- size: S
- release: 0.8.0
- done: 2026-12-27

Choosing a type for a column of a plain table makes the table data (ADR 0145), and the page says "Setting up Table…" meanwhile. The words stayed after the table was made. Fixed: they go once the document has changed, as they do for the properties of sections.

Found on 27-12-2026, while the acceptance test of 0.8.0 was written.

<!-- stanza: #k7nzp8r5fj -->
### B-507: Numbers beside a merged group cell are not lined up

- size: S
- release: 0.8.0
- done: 2026-12-27

In a view with merged group cells (ADR 0184), the numbers of a group's first row were to the right, and those of its other rows to the left. Those rows have one cell fewer, and the page counted the cells to find the column. Fixed in the document editor; the DOCX was right already.

Found on 27-12-2026, while the acceptance test of 0.8.0 was written.

<!-- stanza: #e519s4rfks -->
### B-508: The first words typed after opening a document are lost by a save at once

- size: S
- release: 0.8.0
- done: 2026-12-27

In VS Code, words typed first in a document that was just opened, with Ctrl+S within a third of a second, were gone from the page, from the file and from Undo. When VS Code tells that the file is not saved yet, the host sent the page the text of the document again, as in B-505, which did not cover the text that a page starts with.

Fixed: the host keeps the text that it opens the page with too, and does not send it again.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #v9pym0dprk -->
### B-509: Undo just after typing takes back too much, and a change from outside drops the last letters

- size: M
- release: 0.8.0
- done: 2026-12-27

The page sends what is typed a third of a second after the last key. Ctrl+Z before that undid the step before the typing, and the typed words were lost without a Redo. A change of the file from outside in that time dropped the letters typed last.

Fixed: Undo and Redo first send what was typed. A text from outside is joined with it, line by line, and the cursor stays where the author types (ADR 0202).

Two cases stay. When the same paragraph changes outside, the text from outside wins. When the page has just sent its text while the file changes, within some milliseconds, the text of the page wins.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #5q3jhfpe4n -->
### B-510: A table pasted without header cells damages the document

- size: S
- release: 0.8.0
- done: 2026-12-27

A table from Excel, or cells copied in Stanza itself, has no header cells. Pasted in a text, it became a table without a header row, which was saved as another table than the page showed.

Fixed: the first row of every table is its header row, and no other row has header cells, whatever edit made the table. The columns keep one width, alignment and space to fill in each.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #1k81fyttqd -->
### B-511: A selection from the text above a table into its rows damages the table

- size: S
- release: 0.8.0
- done: 2026-12-27

Typing over such a selection, or deleting it, took the header row away and left the rows below it, as in B-510.

Fixed with B-510: the first row that is left becomes the header row.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #49k55ckfwd -->
### B-512: A document does not open after a column is added to a table with alignment

- size: S
- release: 0.8.0
- done: 2026-12-27

* Column and − Column changed the cells, but not the `widths`, `align` and `fill` of the table, which have one value for each column. The file was then refused when it was opened again.

Fixed: the values follow their columns. A new column has no alignment and no space to fill in, and a width like the others.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #493v1jz8zv -->
### B-513: A save that writes the rows of a view moves the cursor to that view

- size: S
- release: 0.8.0
- done: 2026-12-27

With a view in the document whose rows were out of date, Ctrl+S put the cursor at the view (ADR 0056, ADR 0120). What was typed next was ignored, and the page said that the document was changed from outside.

Fixed: the cursor stays, and nothing is marked, since Stanza wrote the rows itself (ADR 0202).

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #2hjwmg6mgd -->
### B-514: Lines pasted over selected cells with the header row stop every save

- size: S
- release: 0.8.0
- done: 2026-12-27

The page then said that the content cannot be saved, and nothing typed after it was saved.

Fixed with B-510: the table keeps its header row.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #maz5s6v10t -->
### B-515: An empty list item in a table cell makes the file refused

- size: S

An empty item of a list in a cell is saved in a way that is refused when the document is opened: "The body of a stanza-table must be one bullet list of rows".

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #ms861g76ba -->
### B-516: A link directly after an exclamation mark is read as an image

- size: S

`Stop!` followed at once by a link is written as `Stop![see](address)`, which is the Markdown of an image. The file is then refused. The `!` has to be escaped.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #zh1sync00y -->
### B-517: A web address with a quote, a bar or a backslash is not written in normal form

- size: S

An address with `"`, `|`, `<` or a backquote is saved as typed, and as `%22` and so on by the next format, so the document is offered "Format and open". One that ends in a backslash breaks its link.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #kyhw2w7y7t -->
### B-518: A code block in a table cell stops every save

- size: S

A code block can still come into a cell, through a list with one in it. The page then says that a table cell holds no code blocks, and does not save. Code block can also fail without a message on a paragraph that holds more than text.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #6dtn4h2cnj -->
### B-519: A document titled CON, or in another script, gets a file name that does not work

- size: S

A document titled "CON" gets the file `con.stanza.md`, a name that Windows keeps for itself; not checked on Windows. Titles without Latin letters or digits all give `document.stanza.md`, so the second one is refused.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #41pbvny4ef -->
### B-520: The list button does nothing in a list in a list

- size: S
- release: 0.8.0
- done: 2026-12-27

Bulleted list or Numbered list, pressed on an item of the same kind in a list in a list, failed with an error that only the console showed, and nothing happened.

Fixed: the item becomes a paragraph, as from a list that is not in another.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- stanza: #q6sdbckfek -->
### B-541: The cursor is gone after switching to another window

- size: S
- release: 0.8.0
- done: 2026-12-31

Coming back to VS Code from another window, or to the document from another tab, the cursor was gone and what was typed went nowhere. VS Code gives the focus to the frame of the page, and the browser then takes it off the element inside that had it.

Fixed: the page of each of the three editors gives the focus back to what had it, with the cursor where it was. A click beside every field still takes the focus away.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- stanza: #3kexy6bk95 -->
### B-542: Undo does nothing after + Caption

- size: S
- release: 0.8.0
- done: 2026-12-31

An empty caption is no caption in the file, so VS Code had no step to undo.

Fixed: Ctrl+Z right after + Caption takes the empty caption away, and the cursor goes to the table, figure or view. After an edit, Ctrl+Z undoes that edit, as before. Ctrl+Y does not bring an empty caption back.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- stanza: #b6mk0yh9d3 -->
### B-543: Ctrl+Shift+V does nothing

- size: S
- release: 0.8.0
- done: 2026-12-31

VS Code does not give the key to the page of an editor, so a paste as plain text (ADR 0197) could not be made.

Fixed: the key runs a new command, Stanza: Paste as Plain Text. The lines of a Markdown table stay lines.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- stanza: #ggd5kxpana -->
### B-544: A cell style chosen in the data editor is not saved

- size: S
- release: 0.8.0
- done: 2026-12-31

A cell style chosen for a value waited for Keep the change, as a change that can break records does. Ctrl+S did not write it, and nothing said so, so the document did not change.

Design: ADR 0114 asks for this step only when records would no longer fit. A cell style is only a look, so it is written at once. So is the removal of a record with no value but its key, to which nothing refers. Ctrl+Z takes both back. For any other change that waits, Ctrl+S says "The change of Impact is not kept yet. Choose Keep the change or Cancel."

Built as designed.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- stanza: #gpa8s9p61x -->
### B-545: The type of a new property stays away after an undo of its Undo

- size: S
- release: 0.8.0
- done: 2026-12-31

After + New property and more typing, Undo in the notification takes the type and its file away. Ctrl+Z after it gave the document back its text, which names the type, but not the file, so the document had an error. Found by a stress test of T-51, which the product owner asked for.

Fixed: the file is written again when an undo or a redo gives the document a text that names a type the project no longer has.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- stanza: #866wre0dzd -->
### B-546: A new page is drawn as the end of one sheet and the start of the next

- size: M
- release: 0.9.0

The line of B-419 shows where a page starts for certain. The product owner expected the bottom of one sheet and the top of the next with a gap between them, as between the cover and the text, and the page numbers in the footer to follow. Only the breaks that are certain are known in the editor, so a page number after one is known only when the pages before it are (ADR 0058, B-173). Needs a design first.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- stanza: #679s3qa5fq -->
### B-548: A new property is named in a row of its own

- size: M
- release: 0.8.0
- done: 2027-01-01

* New property under the properties of a section added a line in which `Reviewer: Ben` did not become a property, and the buttons under the properties still moved the text below them.

Design: one + in the left margin, on the bottom edge of the properties, with the title "Add a property". It opens a list: the missing properties, "required" beside those that are, and "New property…". The arrow keys go through it, and Escape goes back to the text. A new property is a row with "Name" in grey in the column of the labels. Enter, Tab, a colon or a click elsewhere ends the name; Escape takes the row away. A name that cannot be used says why beside it, such as "Owner is in the list already.", and a screen reader hears it. In a read-only document the + is off. Principles 1, 15, 17 and 18.

Built: the above (ADR 0204), also for + New property in the Properties tab. Ctrl+Z takes back the line and the property in the file of the type, and a redo puts them back. Tried in VS Code.

Found on 01-01-2027 by the acceptance test of 0.8.0.

<!-- stanza: #8yp5w32tby -->
## Theme: Before the first full release

What is hard to change once 0.9 is out, from a review of 2026-12-31 asked by the product owner, who takes 0.9 as the first full release.

<!-- stanza: #5q2pnwax1r -->
### B-537: Say it when a project comes from a newer Stanza

- size: M
- release: 0.9.0

A setting that this version does not know in `stanza.yaml` gives "Unknown property", and no document of the project is checked. After the release every new setting does that to a colleague who has not updated, and an old version cannot be mended afterwards. ADR first, which decides:

- when `stanza.yaml` and a stylesheet get a higher `stanza-format`, as documents do (ADR 0176); today both are always 1, and any other number is refused;
- what an older Stanza does with a higher number: it says that the project was made with a newer Stanza and asks to update, and it does not write to the files;
- how an unknown property at a known number stays a typing error, with that message;
- the same message for a document of a newer format, which now says "Format version 4 is not supported (expected 1 to 3)".

The words are the same in the editor, the Problems panel and the command line.

<!-- stanza: #z81qdew6py -->
### B-538: A Word file can be changed unless the project protects it

- size: S
- release: 0.9.0

Without `review-protection` in `stanza.yaml` a DOCX is protected, so that Word for the web cannot comment on it. The product owner wants a file that can be written to as the default (2026-12-31). A new ADR refines ADR 0085, which kept the protection as the default for the sake of existing projects: absent means `none`, and `comments` is the choice of a project that sends its files to Word on the desktop only. The pull lists what reviewers change in the text, as now. A project without the setting gets files without protection after the update, so the changelog says so. B-523 then offers the protection as the choice, instead of the comments in the browser.

<!-- stanza: #50h5yfqf03 -->
## Theme: Everything in the editor

What an author can still only do on the command line, in a YAML file or in the Markdown, from an inventory of 2026-12-27 asked by the product owner, who put the first six items in release 0.9.0 on the same day. Groups in the document list are B-194 and B-201. Building with a chosen date, version or folder, and `stanza migrate`, stay on the command line, as they are for scripts or used once. The inventory was made from the code, not by trying each feature.

<!-- stanza: #37v03am56b -->
### B-523: Allow comments in Word for the web from the editor

- size: S
- release: 0.9.0

An author can push a document to a SharePoint folder from the Review tab, but Word for the web cannot comment on it until `review-protection: none` is written in `stanza.yaml` by hand (ADR 0085). Offer the choice where the author pushes, in words that say what it does: reviewers can comment in the browser, and can then also change the text. The project keeps the choice, so that a save and a build follow it too.

<!-- stanza: #j3xmx53v4y -->
### B-524: Set the column widths of a table in the editor

- size: M
- release: 0.9.0

The `widths` of a table are only set in its annotation. The editor keeps them when columns are added, moved or removed, but has no way to set them. Give the columns their widths on the table itself, with the exact numbers and a way back to automatic widths in the Properties tab. Widths stay shares of the table, as in the file.

<!-- stanza: #x1zmsr47ge -->
### B-525: Choose the depth of a table of contents

- size: S
- release: 0.9.0

Table of contents always inserts one with `depth: 2`, and the Properties tab only shows its source. Choose there how many levels of headings it lists, from 1 to 6.

<!-- stanza: #47by0xkj3b -->
### B-526: Add, rename and remove page layouts in the style editor

- size: M
- release: 0.9.0

The style editor changes the page templates that a stylesheet has, but cannot add one, so a second layout starts in the YAML. Add a layout, as a copy of another; rename one, with the documents and the project default that name it; and remove one that nothing uses, or say what uses it.

<!-- stanza: #51jen8ratb -->
### B-527: Import a cover from a Word template in the editor

- size: M
- release: 0.9.0

`stanza import cover` (ADR 0094) has no command in VS Code. Offer it in the Command Palette and in the style editor, where covers are made: pick the `.dotx` or `.docx`, name the new layout, see what could not be carried over, and open the layout that was made.

<!-- stanza: #pd9eshryxp -->
### B-528: The project settings in a form

- size: M
- release: 0.9.0

Edit in a form what is now only written in `stanza.yaml`: the title of the project, its stylesheet, the default authors, classification and page layout, the declared document properties (`metadata-fields`) and the link schemes. A change keeps the comments and the layout of the file and can be undone, as in the data editor. The design says where the form is and how it is found from a document. The setting of B-523 is shown there too.

<!-- stanza: #nj5fwy2jfy -->
### B-529: Set the levels of checks, and suppress a check where it is found

- size: M

The levels in `checks`, and `suppress` on a block, a style or a page layout (ADRs 0110, 0130 and 0144), are only written by hand. From a problem in the Problems tab or in the style editor, set the level of its check for the project, or suppress it at that place with a reason. List what is suppressed, so that it can be taken back.

<!-- stanza: #w64a7vzhf2 -->
### B-530: Start, change and remove record types in the data editor

- size: M

A record type starts from a table or from sections. The data editor edits its fields, but not the type itself. Add a record type with nothing to begin from; change its label, its key and the field that references show (`shows`), and its name with all that uses it; and remove one, after showing what uses it.

<!-- stanza: #7nswjr0s8g -->
### B-531: Set up a document type completely in the data editor

- size: M

The data editor edits the sections of a document type and shows the rest. Add and remove a document type, and set its record type, its file name and the records in its sections (ADRs 0109 and 0118), with what a change does to the documents of the type shown before it is kept.

<!-- stanza: #dkdq75javx -->
### B-532: Rename, remove and set up data sets in the data editor

- size: M

The data editor adds a data set but cannot change one. Rename a set, with the views that show it; remove one, after showing what uses it; set the separator and the decimal mark of a CSV file; and choose whether Stanza writes the file (`owned`, ADR 0112), saying first that it is then written in its normal form.

<!-- stanza: #bnsmeq4eq7 -->
### B-533: The words and formats of the whole stylesheet in the style editor

- size: M

These parts of a stylesheet have no place in the style editor: the word, separator and position of captions, and the case of the word in a reference; the words for chapter and section; how numbers, dates, yes and no and an empty value are written; the colours of diagrams by role; and whether a table of contents has page numbers.

<!-- stanza: #fasa30brpt -->
### B-534: Rename styles, and rename and remove colours and fonts

- size: M

A style can be added and deleted in the style editor, but not renamed. A colour or a font can only be added and changed, as ADR 0050 decided. Rename each with everything that names it, in the stylesheet, the documents and the record types, and remove a colour or font that nothing uses. This needs an ADR that refines ADR 0050.

<!-- stanza: #w01p9x0cmn -->
### B-535: The language of a code block, and a view whose rows stay out of the file

- size: S

Two settings that only the Markdown has, for the Properties tab: the language of a code block that is there already, which can now only be typed after the backticks of a new one; and `written: false` on a view, which keeps its rows out of the file (ADR 0150).

<!-- stanza: #72rj4kc76y -->
### B-536: The commands for the whole project in VS Code

- size: M

The editor formats, assigns IDs, fixes reference paths and lists hints for one document or one link at a time. Offer each for the whole project, as `stanza format`, with `--assign-ids` and `--fix-references`, and `stanza hints` do, and accept the problems found now as the baseline, as `stanza validate --update-baseline` does (ADR 0110). Say how many files change before they do.

<!-- stanza: #y8wzsvyx8n -->
## Theme: Collections and references

The references inside one document are done (items 116 to 118, 120; item 177 is under Later). A reference is a link whose destination is `#<id>` of a heading or another block that has an ID (no new syntax in the file), with the text kept as written. Targets are any block with an ID: headings, figures, tables and paragraphs, and rows of a table of records (ADR 0121).

<!-- stanza: #z1bp4jk4cp -->
### B-127: Document parts, such as appendices, design and ADR first

- size: L
- release: 0.8.0
- done: 2026-12-25

A document can have two or more parts, each with styles of its own: the body, then appendices. Proposed by the product owner on 2026-12-13, in place of a number scheme for appendix headings. A heading of a part style, such as `appendices`, starts a part. A part has its own page layout, with a cover page of its own if it wants one, such as a page that says "Appendices", and its headings are numbered in a scheme of their own that starts again in the part, `A`, `A.1` or `Appendix A`. The table of contents shows the part as a level of its own, and Word gets a section of its own for it. The content holds no numbers: the scheme is a decision of the stylesheet, as `numbered` is (ADR 0011). Builds on the page layouts and covers of ADRs 0019 and 0100. ADR first.

22-12-2026: There 3 common parts I think (to be researched): preface, main text, appendices. I think a natural way for a user to change parts is like the paragraph break: a part break. In 0.8 I would like to refine this ticket into smaller parts and do research on what is expected from parts and how people think about document parts.

23-12-2026: A part break fits: break styles exist already. In 0.8: the research and an ADR, then items for the parts, for a later release.

25-12-2026: Researched in `spike-findings`, "Parts of a document", and decided in ADR 0190. Split into B-492 to B-495, for a later release.

<!-- stanza: #cha1eqs75g -->
### B-492: Parts in the stylesheet and the file, with their numbers

- size: M

The first of the items of ADR 0190: `parts` in the stylesheet, a part break in the file, and the numbers of headings, captions and references per part. A part that comes twice, and a name that is a part and a break style, are reported. Split from B-127.

<!-- stanza: #1xzjxjtgzz -->
### B-493: Each part a section in the DOCX

- size: M
- depends-on: B-492

Each part of a document (ADR 0190) is a section in Word, with its own page numbers, `continue`, `restart` or `roman`, and its own page template. Split from B-127.

<!-- stanza: #76kxrda51p -->
### B-494: The part break in the editor

- size: S
- depends-on: B-492

The Break menu lists the parts of the stylesheet (ADR 0190), a part break is a line across the sheet with the name of the part, and the path at the top starts with the part. Split from B-127.

<!-- stanza: #d92yztxjqv -->
### B-495: The parts in the style editor

- size: S
- depends-on: B-492

The style editor shows and changes the parts of the stylesheet (ADR 0190). Split from B-127.

<!-- stanza: #wee98s9hfb -->
### B-408: A reference shows a property of its target, design and ADR first

- size: L
- release: 0.8.0
- done: 2026-12-24

One kind of inline reference that shows a property of its target, kept up to date, in place of four items merged on 2026-12-13 (B-176, B-199, B-200 and B-321): a value of the document's own metadata, such as its number (ADR 0081), which since ADR 0109 is a record of its document type's metadata record type; the title of a heading or the caption of a figure or table; and a field of a record that a reference names, also in a view (the column Refines of `adr-index` could show numbers). Document format 2 and the atoms of ADRs 0102 and 0133, `stanza:<property>[:<name>][:<target>]`, are built and carry it. The ADR decides the form of each, whether a title may point into another document, as a number may not, and the default a record type gives, such as `shows: number`. Then build it for top-level paragraphs, with the editor showing the value and the field on hover, and the DOCX the value, and the rows written into a file following it (ADR 0120). An unknown field is a diagnostic; the label is never shown in place of a value.

22-12-2026: At least the refinement of this ticket in 0.8.

Built: References that show a property (ADR 0178): a value of this document, the title of a heading, figure, table or record, or a field of a record, also in another document, in paragraphs, lists and cells. To check by hand: type @ and choose a property of the document; put the cursor in a reference to a risk and choose what it shows in the Properties tab.

<!-- stanza: #6pzgvp5s5c -->
### B-409: References to properties in headings and captions

- size: M
- depends-on: B-408

B-408 in headings and captions, with the table of contents, the navigation and the DOCX agreeing. A title that shows a title can go round in a circle, which has to be found and refused. What B-200 asked for; lists and cells came with B-408 (ADR 0178).

<!-- stanza: #8z7rczgp9h -->
## Theme: Pipeline (CLI, no editor)

<!-- stanza: #8820za322c -->
### B-466: Records on the command line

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

<!-- stanza: #efe87bj9a5 -->
### B-151: Link check: an explicit command `stanza check-links` for external addresses

- size: S
- depends-on: B-179

Link check: an explicit command `stanza check-links` for external addresses and link schemes (item 179), reported as a list. It is not part of `validate` or `build`, which stay offline. Depends on item 179. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #74h2n32791 -->
### B-421: Records read from another repository, design and ADR first

- size: L

GitHub issue #62, 2026-12-10. A tool in another repository, with its own VS Code extension, wants to read a project's records through Stanza's own code, so that both agree on what a file means: the record types, records in sections and in tables, their fields, references and diagnostics. The first use is a panel over this repository's backlog and ADRs. `@stanza/core` and `@stanza/format` are private, at version 0.0.0. Publish a small package with a stable surface, such as `loadProject(storage)` and the records of a set, that runs on Node, in an extension host and later in a browser: `core` does no IO and `project` reads through a storage port, so the surface is mostly there. The ADR decides the package and its name, what is public and what stays inside, how its version follows `stanza-format`, and where it is published, since the CLI is not on a registry today. Writing records (setting a field, moving a record between documents) is a later issue, as the issue says.

<!-- stanza: #xg2byvr9d3 -->
### B-504: LibreOffice draws the diagrams of a DOCX as black boxes

- size: S

In a DOCX opened in LibreOffice, a Mermaid flowchart shows its boxes filled black, with their text hidden or cut off. The DOCX holds an SVG and a PNG of each diagram (ADR 0104); LibreOffice draws the SVG. With the reference to the SVG taken out of the same file, LibreOffice draws the PNG, and that is right. To see it: build the example `technical-note` and open the DOCX in LibreOffice.

The cause is not looked for yet. A guess: LibreOffice does not apply the CSS in the SVG, where Mermaid puts the colours of the boxes, so writing the colours on the shapes themselves may be enough. Whether Word draws these SVGs as meant is a check that ADR 0104 names; this item says nothing about Word.

Found on 27-12-2026, while the pictures of the readme were taken.

<!-- stanza: #3rsa6m95we -->
## Theme: Remote areas and review

Documents that may not live in Git, and a review loop through SharePoint, with Git as the truth. A project declares named areas in `stanza.yaml`, each with a SharePoint URL and a use: `reference` (files that documents point to, such as evidence), `exchange` (a DOCX goes out for review and the comments come back) or `publish` (published output). Nothing in Stanza knows what the files are for. The only transport is a folder: an area is mounted at `remote/<name>/`, which is never tracked by Git, and the folder is the one that the OneDrive client has synced for that URL. Command-line tools (`m365`, rclone) were ruled out, since they need an app registration or admin approval, and Stanza holds no credentials. CI only publishes and never pulls. Reviews are ordinary unlisted documents (ADR 0072) with one heading per comment, linked to the block by `#id` (ADR 0068), and the status is plain text until forms exist (items 99 to 103). No new document type.

The review loop itself is done (items 138 to 141, 203, 211, 212 and 214), with the checks left from its spike in item 233: it works with file paths first, and the areas below then make a synced SharePoint folder the transport. Items 38 and 39 (importing and showing Word comments) were merged into items 140 and 141.

<!-- stanza: #f8znptrssj -->
### B-132: Remote areas, design and ADR first

- size: M

Remote areas, design and ADR first: the `remote-areas` config (name, URL, use), the `remote/<name>/` convention with the check that nothing under it is tracked, `<area>:<id>` links, the folder as the only transport, per-user override of the folder outside Git. Added at the request of the product owner.

<!-- stanza: #1n2jdw906v -->
### B-133: Read and validate `remote-areas`

- size: M

Read and validate `remote-areas` (ADR of item 132) in `format` and `project`, with diagnostics, and the tracked-files check as a command that the CLI and CI run, since `core` has no Git.

<!-- stanza: #wnwgf999gc -->
### B-134: Find the synced folder of an area by its URL, from the sync records

- size: S

Find the synced folder of an area by its URL, from the sync records of the OneDrive client (on Windows the registry key `HKCU\Software\SyncEngines\Providers\OneDrive`, an undocumented layout, so a best effort), with a per-user override and a message that names the library to sync. Check macOS and library shortcuts first.

<!-- stanza: #7n3pj25vea -->
### B-135: Manifest and `stanza remote sync`

- size: M

Manifest and `stanza remote sync`: one entry per file with ID, title and path relative to the area; the command adds new files with new IDs, reports missing ones and never removes an entry. Renames are fixed by hand. The files are part of the project index and the Stanza view, and are never built or read for content.

<!-- stanza: #n5hz31p0dm -->
### B-136: `<area>:<id>` references: resolved to the URL of the file, a hyperlink in DOCX

- size: M

`<area>:<id>` references: resolved to the URL of the file, a hyperlink in DOCX, the title in the editor, errors for an unknown ID and for a missing file. Offline, nothing is fetched.

<!-- stanza: #bsqwf17z5v -->
### B-137: Reports from the project index

- size: M

Reports from the project index: a generated list of the referenced remote files as a table in the DOCX, like the table of contents, and a report of the files that nothing refers to.

<!-- stanza: #4eq7b93k28 -->
### B-217: `review push` to an `exchange` area by its name

- size: XS
- depends-on: B-133, B-134

`review push` to an `exchange` area by its name (ADR 0088): the synced folder of the area as the destination, and the protection the area needs (ADR 0085), in place of a folder that is typed or picked. Depends on items 133 and 134. Split from item 139, 2026-11-24.

<!-- stanza: #kbf359fz4m -->
### B-233: Review round trip, the checks left from the spike of item 203

- size: S

Review round trip, the checks left from the spike of item 203 (section "Not yet tested" of `spike-findings`): how long the synced folder lags behind while a document stays open in Word desktop (AutoSave updates the cloud copy, the local file only after closing, which bounds how stale a pull can be); updating the table of contents under the protection (less urgent since ADR 0085 allows `review-protection: none`); and a work tenant: sharing for review only, mentions, and whether sharing changes the package. Needs a work Microsoft 365 account. Split off when item 203 was closed, 2026-11-25.

<!-- stanza: #qdt7nz259d -->
### B-142: Show a comment against how its block changed since the revision

- size: S

Show a comment against how its block changed since the revision it was made on (item 160).

<!-- stanza: #gzeax0arn1 -->
### B-143: Publication from CI

- size: S

Publication from CI: a documented pipeline that builds and uploads to the `publish` area, and a publish check that reports and does not block. CI never pulls.

<!-- stanza: #a387cmh6rz -->
### B-144: VS Code "Publish"

- size: S

VS Code "Publish": create the tag and push it, so that CI does the rest.

<!-- stanza: #m7a5m0dwsa -->
## Theme: Consistency and accuracy

Item 145, which every other check needs to be usable in an existing repository, is done (ADR 0110); items 292 to 295 built it, in the theme "Data: records, tables and forms".

<!-- stanza: #v9rnzhs5z0 -->
### B-147: Glossary terminology checks, extending item 161

- size: M
- depends-on: B-161, B-145

Glossary terminology checks, extending item 161: a term has a definition, a preferred form and deprecated forms. A deprecated form in the text is a warning with a quick fix to the preferred form, found by whole-word, case-insensitive match on the listed forms only (no stemming, since this differs per language). A term defined twice with different definitions in one project is an error. An option links the first use of a term. Depends on items 161 and 145.

<!-- stanza: #skgzdzhzq7 -->
### B-150: Drift detection: a block declares what it documents with `covers`

- size: L
- depends-on: B-145

Drift detection: a block declares what it documents with `covers` (for example `covers="src/auth/**"`) in its annotation, and a command `stanza review <id>` records the state of those files at the time of review in the annotation, as a content hash of the covered files or as a Git revision. A report lists the blocks whose covered files changed since. A content hash survives a rebase or squash and needs no Git; a revision allows a better message. The ADR decides, with the granularity (block or section), the files that are not found, and shallow clones. A report at warning level, not an error. Needs a Git adapter outside `core` if a revision is used. Depends on item 145.

<!-- stanza: #d7khffmhc0 -->
### B-338: Stylesheet checks: readability

- size: M

Stylesheet checks: readability. Contrast between text and background below the usual limit, body text under 9 pt, lines that are long for the page width and font size, justified text on a narrow measure, and a meaning carried by colour alone, such as a status marker that differs from body text only in hue. Proposed limits, for the ADR of item 336: contrast 4.5:1, or 3:1 for text of 18 pt or 14 pt bold (WCAG AA); a line of more than about 90 characters, estimated as the text width over half the font size; justified text on a line of fewer than about 45 characters; a character style or variant that differs from the text around it only in colour. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #pjc1dtvhn8 -->
### B-339: Stylesheet checks: fonts that a Word reader may not have

- size: S

Stylesheet checks: fonts that a Word reader may not have. Readers open the DOCX in Word, which substitutes a font it does not have and changes the layout. A table in the source lists the fonts that ship with Word on Windows and macOS; a font outside it is a warning. The check fetches nothing. Only the first font of a token reaches the DOCX (`export-docx/src/docx-props.ts`); the others serve the preview. So the check is of the first font, and a warning says that the fallbacks are not used by Word. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #k6mfn6p05x -->
### B-340: Spike: paragraph spacing in the preview and in Word

- size: S

Spike: do space before and space after between neighbouring paragraphs give the same gap in the CSS preview and in Word? If not, the preview and the DOCX disagree, and the compile step or a warning should say so. The CSS writes space before and after as margins (ADR 0021), which collapse to the larger of the two in a browser; ADR 0021 already notes that the two differ and that exact parity is not a goal, without saying how. The spike measures both, also at the top of a page, and decides whether the difference matters for item 337. Record the result in the spike findings. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #6zaszwpczf -->
### B-341: Stylesheet checks: duplicates and unused styles

- size: S

Stylesheet checks: styles with identical properties, styles that no document uses (the usage index of ADR 0052), and a stylesheet with many fonts or sizes. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #0t4eew8jv5 -->
## Theme: Content inclusion and source excerpts

Compose documents from single-sourced fragments in other Stanza documents or marked source-code comments. The defining text stays in one place; each consuming document stores an inclusion reference, not a copied expansion. Text can stay next to the code it describes, while documents supply the order, headings and narrative for different audiences. Editor and export resolve the current local sources; Git preserves reproducible revisions. This is ID-based transclusion, not a general templating language.

<!-- stanza: #tvsst0edny -->
### B-152: ID-based content inclusion, design and ADR

- size: L

ID-based content inclusion, design and ADR: include an identified fragment from another Stanza document or a marked source-code comment, read-only initially. Consider `![label](relative-file#id)` for inclusion, distinct from `[label](target)` navigation, instead of assuming a `stanza-include` block; settle the dialect, disambiguation from real images and ordinary Markdown/GitHub behavior before implementation. This is a proposed Stanza extension, not existing Markdown transclusion. IDs are authoritative and filenames are checked hints. Define explicit fragment boundaries, including heading-only versus whole-section inclusion; no arbitrary line ranges. Short text may be included inline, while lists, tables and sections require block placement; incompatible placement is a diagnostic. Keep origin visible and provide navigation to the definition; links within included text retain their source context. Settle metadata resolution context with item 146 and B-408, nesting and separation of source identity from rendered occurrence identity for repeated inclusions, DOCX bookmarks, reference destinations and review anchors; never duplicate or reassign source IDs to represent appearances. Missing or duplicate targets, inclusion cycles and paths outside the project/repository are diagnostics, never stale cached text. For source comments, retain the marker approach (`// stanza: #<id>`), restricted Markdown fragments (paragraphs, lists, marks, code), project-declared scan globs, a comment-style table per extension and line comments first; inspect marker lines without parsing or executing the language, and assign IDs only on markers. Resolve against the local working tree and index incoming inclusions for the places that refer to a block (B-270). Discuss with the product owner before any code. Extends the colocation discussion of 2026-11-13 with document composition requested by the product owner.

<!-- stanza: #jxtw1rxz99 -->
### B-153: Included content, explicit editing and write-back

- size: L
- depends-on: B-152

Included content, explicit editing and write-back: a later, deliberate shared-source edit mode for included Stanza fragments and source comments, separate from the initial read-only inclusion. Show the origin and make clear that an edit affects every consuming document; save only to the defining source, never silently detach or copy the fragment. Preserve source IDs and unrelated content. For comments, keep indentation and comment style, refuse text that would break the comment (for example `*/` in a block comment), and read the file again to check the result. A change of the defining file from outside is handled as in ADR 0062. Line comments first for source-code write-back. Depends on item 152.

<!-- stanza: #5thtcq8ka1 -->
### B-154: Code regions in documents

- size: M
- depends-on: B-152

Code regions in documents: embed a region of a source file, identified by a stable ID with explicit boundary markers, as a code block, read-only, with its language and a "go to source" link, so that an example is real code that is compiled and tested. The same inclusion mechanism as item 152; a missing region is a diagnostic. Depends on item 152; highlighting by item 167.

<!-- stanza: #277q4jzhxm -->
### B-155: Open the source beside the editor

- size: S
- depends-on: B-152

Open the source beside the editor: a command and an origin link from an included Stanza fragment, source comment or code region that open the defining document at its block or the source file at its marker, beside the consuming editor. Build on ID navigation (ADR 0077), ADR 0063 and item 174; no copied editing surface. Depends on item 152.

<!-- stanza: #2tv02k3946 -->
### B-156: Inclusion peek panel

- size: M
- depends-on: B-155

Inclusion peek panel: show a read-only preview of the defining Stanza fragment or the code/comment context around its marker without leaving the consuming editor, with origin and navigation; syntax highlighting for source code (item 167). Coordinate with link-target peeking in item 195 instead of creating unrelated preview mechanisms. Depends on item 155.

<!-- stanza: #h0kzfsp5g2 -->
### B-198: Shared single-sourced values

- size: M
- depends-on: B-409, B-152

Shared single-sourced values: extend B-408 and B-409 to values defined once for multiple documents, such as a product name, limit, version or service level, in project metadata or typed records (item 135). Resolve the value in editor, rendering and export without storing a copied expansion; unknown or missing values are diagnostics. Coordinate source identity, notation and compatibility with the broader inclusion design (item 152), including whether `![label](target)` applies and whether existing metadata tokens should migrate. Depends on B-409 and item 152; typed-record sources also depend on item 135.

<!-- stanza: #95a2e5cddk -->
## Later

<!-- stanza: #2mh50bmqwz -->
### B-237: Draw the shapes of an imported cover that a grid cannot have into

- size: M

To consider, low priority (product owner, 2026-11-27): draw the shapes of an imported cover that a grid cannot have into its background image (after items 227 and 229). Curves, gradients, drawn shapes and ornaments, which ADR 0098 leaves out, would become one picture of the page behind the cover (ADR 0097), while text boxes, rectangles of one color and pictures stay areas that the stylesheet controls. Ion (Dark), Facet, Slice, Whisp and Austin of Word's gallery lose their curves and gradients now. Every way starts the same: a copy of the first page with only the decoration left. Ways to draw it, to brainstorm before an ADR: (1) Word itself, through automation on Windows or AppleScript on a Mac, exported to PDF and turned into a PNG; exact, little code, but only where Word is, and Word automation can hang, so it needs a time limit and a fallback. (2) Ask the person to open that copy in Word and save it as PDF, and import the PDF: people who have a Word template likely have Word, and nothing is automated, but a PDF must still become a PNG. (3) LibreOffice headless, on any system, a little less exact. (4) A renderer of our own: the shapes as SVG and a WebAssembly rasterizer such as resvg, offline and the same bytes each time, but only the forms we write. The import result is committed once, so builds stay deterministic whichever way is chosen.

<!-- stanza: #hkjpkyt0ct -->
### B-210: SharePoint adapter, design first

- size: L

SharePoint adapter, design first: an optional adapter outside the core (local-first stays), with a command that uploads a built release (DOCX or PDF) to a document library, writes the Git tag and revision in the file properties and the footer, and maps version, status and classification from the project metadata to library columns; and a command that fetches the comments of the copy there for the pull of item 140. The copy is a build artifact with review protection (ADR 0030), and the source of truth stays in Git. Sign-in and tenant settings are not in the project, and no credentials are stored in it. ADR first, including the Graph permissions needed. Related to the publications of item 178. Only if spike 203 or the folder transport (items 132 to 136) shows that a folder does not work: it needs sign-in and Graph permissions, which the theme "Remote areas and review" rules out. Added after the repo and SharePoint discussion of 2026-11-13; moved to Later on 2026-11-21.

<!-- stanza: #5jfth57a3y -->
### B-189: GitHub navigation: explicit HTML anchors derived from immutable Stanza block

- size: M

GitHub navigation: explicit HTML anchors derived from immutable Stanza block IDs, generated and checked rather than separately maintained. Relative file links with ID fragments then work in GitHub as well as Stanza. ADR and dialect decision first (anchors are currently unsupported HTML); settle placement around lists/tables and the limitations of targets inside fenced `stanza-table` content. Low priority, requested by the product owner.

<!-- stanza: #ysvj3vhn4h -->
### B-157: Verified examples: a code block marked as verified

- size: M
- depends-on: B-181

Verified examples: a code block marked as verified (an attribute in its annotation) is extracted and run or compiled by an extension (item 183, or a script as in item 181) in a check, and a failure is a diagnostic. Depends on item 181 or 183.

<!-- stanza: #xxxbnfk0qn -->
### B-159: PDF adapter

- size: L
- release: 0.8.0

PDF adapter (ADR first; Typst is the leading candidate).

22-12-2026: high-level design and refinement in 0.8.

26-12-2026: Decided in ADR 0193, accepted by the product owner.

<!-- stanza: #r549v7bgnt -->
### B-160: Semantic change summary by stable ID

- size: S

Semantic change summary by stable ID.

<!-- stanza: #t78zf0jh7z -->
### B-162: Landscape sections

- size: M

Landscape sections.

<!-- stanza: #7fqvsnhn2d -->
### B-165: Minimal bibliography with a fixed citation style

- size: M

Minimal bibliography with a fixed citation style.

<!-- stanza: #3xab9zpdhv -->
### B-166: Browser host

- size: M

Browser host (VS Code web or standalone) behind the storage port. Goes up if documents for managers are to be written by people who do not use VS Code.

<!-- stanza: #bngw9vr5sw -->
### B-167: Code family: code blocks get their own family in the style editor, apart

- size: M

Code family: code blocks get their own family in the style editor, apart from the `code` mark (the inline variant), with room for syntax highlighting by language later. Needs an ADR first: what the family contains, and whether the paragraph style `code` moves to it. Added at the request of the product owner.

<!-- stanza: #42f6gawpma -->
### B-171: Line height like Word's

- size: S

Line height like Word's: in the compiled CSS, `line-spacing: multiple` multiplies the natural line height of the font family (a small table of known families, Calibri about 1.22) and not the font size, so that a paragraph is as tall in the editor as in Word. Changes the look of the editor, not the file. Found by the spike of ADR 0058.

<!-- stanza: #8225ksz32s -->
### B-172: Table row height

- size: S

Table row height: find why a table row is 2.5 to 4 pt taller in the editor than in Word (cell padding, borders, paragraph spacing in cells) and bring the CSS in line, checked against Word. ADR 0058.

<!-- stanza: #svrg2hx315 -->
### B-173: Page layout in the editor, undecided

- size: M

Page layout in the editor, undecided (ADR 0058): guides over the sheet, a read-only layout view with header and footer on every page (on request or after a pause), or spacer widgets. Decide first, with the product owner; then a pure page model in `core`. Items 171 and 172 come first.

<!-- stanza: #vnq8ytqpa1 -->
### B-174: Links that open the editor at a line, if VS Code allows it later

- size: S

Links that open the editor at a line, if VS Code allows it later: check whether a custom editor can be given the selection of a link (see ADR 0063), or whether `vscode://` links with a URI handler are let through by the chat, and then scroll to the block without `Ctrl+G`. Added with item 114.

<!-- stanza: #5sdgqeca24 -->
### B-177: Editor, find possible references, postponed by the product owner

- size: M

Editor, find possible references, postponed by the product owner: a command that lists the places where the text equals the title of a heading, or a name that the author gave it, with a preview, and turns one or all of them into references. Nothing is changed without the person choosing it. Stanza does not know how a document names its headings (codes such as T6; ADR 0070), so an ADR first settles how the author says it: an alias on a heading in its annotation, or a pattern in the project file that reads the name from the heading text, or the full text of the heading only. A coding assistant may do the bulk conversion as well; the single reference is item 118.

<!-- stanza: #c5497c2b5b -->
### B-178: Collections and publications, design first

- size: L

Collections and publications, design first (ADR 0072): several outlines (collections) with a document in more than one, each with the same tree of groups, and a collection that is built as one output (a publication) with its own cover, table of contents and numbering. Numbering across the documents of a publication is part of it (it was item 32): the headings continue from one document to the next, with a numbering scope on an outline group, a pure function over the outline built on `numberHeadings` and its `start` counters, and the same numbers in the DOCX, the table of contents, the editor and the Stanza view. Figures and tables are numbered with captions (item 163). Needs a decision on the context that numbers and cross-reference text depend on (a build for a collection, as in `stanza build --collection`). Added with item 30.

<!-- stanza: #myfzp8jv71 -->
### B-180: Smart links with live values, after item 179

- size: M

Smart links with live values, after item 179 (needs a way to fetch, and the only transport of the theme "Remote areas and review" is a folder, so this stays here and may not be done): `[](jira://PROJ-123/status)` shows a value from an external source. An explicit command (`stanza refresh`) fetches the values through an optional adapter and stores them in a file of the project, kept in Git; build and the editor read only the stored value, so that they stay offline and deterministic. A missing or stale value is a diagnostic, never silently empty. No credentials in the project. ADR first, including how the scheme says which field it wants and what the stored file looks like. Added at the request of the product owner.

<!-- stanza: #vtz9svmz4d -->
### B-182: Generated blocks in the editor

- size: M

Generated blocks in the editor: a block that comes from a source is marked in its annotation (for example `generated="<origin>"`), is read-only in the editor, shows where it comes from, and has a "go to source" link (ADR 0063, item 174). A change is refused instead of drifting from the source. ADR first, for the marker. Needs item 181 or 183 to be useful.

<!-- stanza: #css43fyvf7 -->
### B-183: Extensions, design and ADR

- size: L

Extensions, design and ADR: a program outside the process, declared in `stanza.yaml` with a pinned version, that reads source files (feature files, test results, OpenAPI, a schema, a config file) and writes records, blocks or diagnostics as JSON on stdout. An explicit command (`stanza refresh`, shared with item 180) runs it and stores the output in the project; `build` and the editor read only the stored output and never run an extension. An extension runs only when the person has approved it, never on opening a project or on a build. The ID of generated content comes from a key in the source, and a missing key is a diagnostic; nothing is invented. Output that varies over time, such as test results, carries the run or the tag it comes from, never the clock. Do this only after two or three uses of item 181 show what a script cannot do. Added after the preprocessor discussion of 2026-11-13.

<!-- stanza: #xp6rezhbta -->
### B-184: Traceability from tests, the first extension

- size: L

Traceability from tests, the first extension (after items 183, 207 and 140): requirements are Stanza headings or typed records with stable IDs, tests carry the ID in a tag, and the extension reads the tests (Gherkin feature files first, since they are close to prose) and optionally JUnit results, and writes a traceability matrix, requirement by test by result, as a typed table. Diagnostics for a requirement without a test and for a test that names an unknown requirement, as for broken references. A Word comment on a generated row is anchored by the ID of the row and pulled by item 140. Added after the preprocessor discussion of 2026-11-13.

<!-- stanza: #fjwxvfr6s8 -->
### B-185: Charts from data, deferred by the product owner on 2026-11-25; focus

- size: L
- release: 0.8.0

Charts from data, deferred by the product owner on 2026-11-25; focus on constrained figures (item 163) first. Original scope, after items 163 and 207: a chart block that names a source (a data file of the project or a typed table), its columns and a chart type from a small fixed list (bar, line, scatter); drawn as SVG at build time by a pinned renderer, the same picture in the editor and in DOCX (as an image, with a PNG fallback), with series colors from tokens in the stylesheet. No scripting. ADR first, including the renderer and how same input gives the same bytes.

22-12-2026: Refinement in 0.8

26-12-2026: Decided in ADR 0194, accepted by the product owner: charts are drawn with Apache ECharts.

<!-- stanza: #fgtyp89k5m -->
### B-186: Check the name "Stanza" for trademarks

- size: XS

Check the name "Stanza" for trademarks: it is also the name of a well-known localisation platform. The rename (ADR 0083) and the Marketplace release settled the names in use: the extension is `ienfald.stanza-docs`, "Stanza Docs", because `stanza` was taken; the npm package names and the CLI command are still to be checked. Low priority. Added after the vision discussion of 2026-11-13.

<!-- stanza: #4nvz0dkggk -->
### B-201: VS Code document groups and drag-and-drop

- size: M

VS Code document groups and drag-and-drop: add a **New Group** action to the Stanza tree's project and group context menus, prompting for a non-empty name and creating an empty group at the project root or inside the selected group. Support dragging documents and groups to reorder them and move them into or out of groups within the same project; reject moving a group into itself or its descendants and reject cross-project drops explicitly. Change only the document outline in `stanza.yaml`, never filenames, content or block IDs. Reuse item 123's source-preserving, undoable edits against the current buffer, with stale-edit protection and actionable errors. Keep existing keyboard/context-menu move actions available. Test nested and empty groups, reorder/regroup operations, invalid drops and unsaved project settings. Added at the request of the product owner. Moved after the review loop by the product owner, 2026-11-22. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #4s1a6mghwp -->
### B-194: Document-hierarchy authoring UI

- size: M

Document-hierarchy authoring UI: make the existing project outline of nested groups and ordered documents (ADR 0072) easy to define and edit, including adding/renaming groups and moving/reordering documents, potentially through breadcrumb actions as well as the Stanza view. Extend the outline-maintenance work of item 123 rather than introduce another hierarchy model. Before implementation, clarify whether restructuring heading subtrees inside a document is also wanted and design the interaction and confirmation of moves. Preserve block IDs and reference identity; multiple collections and combined publications remain item 178. Low priority, requested by the product owner.

<!-- stanza: #v1k51smcme -->
### B-195: Peek at a linked heading or block

- size: M

Peek at a linked heading or block: preview a reference target without leaving the current editing position, also across project documents, with its document/heading context and an explicit action to navigate there. Explore a hover preview, a side panel that can be pinned, or both; settle keyboard access, dismissal and focus behavior before implementation. Resolve by immutable ID using the shared project snapshot, show broken/ambiguous targets explicitly, and keep the preview read-only rather than create a second editing surface. Distinct from the source-code peek of item 156. Low priority, requested by the product owner. Principle 7 of `ux-principles`.

<!-- stanza: #hn27yr833k -->
### B-196: Built-in TODO support, after advanced tables and typed records

- size: M

Built-in TODO support, after advanced tables and typed records (the theme "Data: records, tables and forms", especially items 207 and 280): mark outstanding authoring work, associate it with a document or stable block ID, and list/filter/navigate to open and completed TODOs across the project. Reuse typed records/forms where appropriate instead of introducing a separate task system. ADR first: decide the semantic source representation, minimum status fields, completion behavior, deleted-target diagnostics and whether TODOs are excluded from or explicitly included in published output. Local-first and Git-tracked, with no external task service required. Low priority, requested by the product owner.

22-12-2026: Refinement in 0.8

<!-- stanza: #qyqtw6649b -->
### B-197: Authoring comments, distinct from review comments

- size: M
- release: 0.8.0

Authoring comments, distinct from review comments: coding-style explanatory notes about the source, comparable in purpose to `//` comments, displayed beside their content in the left/right page margin or a side gutter. These are not Word review exchanges or conversation threads. ADR and dialect decision first: syntax that round-trips without content loss, document-level versus immutable-ID block anchors, margin-side presentation, visibility controls, deleted-target diagnostics and exclusion from normal publication output. Keep notes in the Git-tracked source; do not treat literal `//` text or arbitrary HTML as new syntax without that decision. Low priority, requested by the product owner.

22-12-2026: refinement in 0.8

26-12-2026: Decided in ADR 0192, accepted by the product owner.

<!-- stanza: #65m2vetjs6 -->
### B-244: Report to VS Code that a file opened at startup goes to the text

- size: XS

Low priority, when Stanza has users (product owner, 2026-11-27): report to VS Code that a file opened at startup goes to the text editor when no session before has seen the custom editor that claims it (item 239). Its editor resolver waits for the extensions only when the file matches its cache of editors from earlier sessions or a user association, so a new profile shows text on the first start and the custom editor from the second on; `configurationDefaults` for `workbench.editorAssociations` does not help. Found in VS Code 1.148.0. Added at the request of the product owner.

<!-- stanza: #ynwbp7vqm3 -->
### B-247: References with computed text to figures and tables

- size: M

References with computed text to figures and tables in other documents, after item 163 (ADR 0102): today `![figure](stanza:number:<id>)` must point into the same document, and one into another document is the error `number-reference-other-document`. Decide with the product owner whether such a reference shows the number of the figure in its own document ("Figure 3 in Design notes") or waits for numbering across a publication (item 178); then compute it in the project, show it in the editor (the host sends the numbers of other documents) and link to the other DOCX as ordinary references between documents do (ADR 0073). Deferred by the product owner, 2026-11-29.

22-12-2026: isn't this done already?

23-12-2026: No: a number reference into another document is still the error `number-reference-other-document`. The decision is open: "Figure 3 in Design notes", or numbers across a publication (B-178).

<!-- stanza: #h81neqm5rw -->
### B-377: Page numbers of a target in body text

- size: M

The page number of a heading, figure or table in the text, "see page 12", as `stanza:page:<id>` in the shape of ADR 0133. Stanza does not lay out pages, so it cannot compute the number: in DOCX it is a `PAGEREF` field to the bookmark of the target (ADR 0009) that Word updates, as the table of contents with page numbers is (ADR 0018), and the editor shows a placeholder. That breaks the rule that the text of a reference is computed by Stanza, so ADR first. Proposed with ADR 0133, 2026-12-10.

<!-- stanza: #84ym5qj83h -->
### B-250: Two loose ends of figures found in review

- size: S
- release: 0.8.0
- done: 2026-12-24

Two loose ends of figures found in review (PR #16): the editor gets the images of a document as data URLs within one budget for the whole document, so a picked image that fits on its own can be left out on reload with "not shown" and no message; warn when an image is left out, or send images in parts. And the reference list shows a reference with computed text in a heading by its label, where the page and the table of contents show its number; use the drawn text there too.

Built: the host names the images that do not fit in its message, and the editor says which they are, that the images of the document are too large together, and that the DOCX has them all. The reference list shows the text of a heading or caption as it is drawn, and finds it by that text.

<!-- stanza: #t4bcqbp8xk -->
### B-462: Easily re-order rows/columns in a table

- size: M
- release: 0.8.0
- done: 2026-12-24

I would like to be able to re-order rows/columns in a table. In a table I imagine a drag handle on the left side on hover to re-order a row for example, or when selecting multiple rows. For columns I would like advice.

For non-table dataset, I'm not sure, perhaps re-ordering in the Data Editor only is better.

23-12-2026: Agreed with the product owner. Rows: a drag handle on hover, which also moves several selected rows, and Alt+Up and Alt+Down as in VS Code. Columns: Move left and Move right in the column menu (ADR 0145); dragging a column heading maybe later. Records in sections: moved in the Data Editor and in the outline. Design first (`ux-designer`).

24-12-2026: Design: `design-moving-rows-and-columns`, agreed, and ADR 0185. The rest of Alt+Up and Alt+Down, on a paragraph or a list item, is no part of it.

Built: a row of a table has a handle at its left edge, and Alt+Up and Alt+Down, which also move several selected rows; the column menu has Move left and Move right. In the Data Editor a record has the same handle and keys where the order of the set is that of its file, and stays in its table or its group. In the outline the heading of a record can be dragged onto another record of its group. `stanza records set` with another value for the group moves the record to the end of that group. The Data Editor shows a record in a section read only, so its form cannot change the group yet.

<!-- stanza: #fpgzkzes2t -->
### B-487: A Markdown table pasted as text becomes a table

- size: S
- depends-on: B-204
- release: 0.8.0
- done: 2026-12-26

Found by T-08 in the second run of the acceptance test of 0.7.0: three lines of a pipe table, copied from a plain text editor and pasted into the Stanza editor, stay text. Pipe tables are read from the file (ADR 0154), but a paste into the editor never reads Markdown. Plain text that is a pipe table, a header row, a row of markers and rows, is pasted as a table, with the alignment of its markers. Other Markdown in plain text stays text. A new feature, not for release 0.7 (product owner, 2026-12-24).

26-12-2026: For release 0.8 (product owner). Design: an author who copies a table from a README or a chat pastes it where the table should stand, and it is a table at once, with the cursor in its last cell. No hint and no message, since the lines can mean nothing else and the author sees what happened; Undo takes the paste back, and Ctrl+Shift+V pastes the lines as text (ADR 0197).

Built: pasted lines that are one pipe table, also those copied from VS Code with their colors, become a table with the alignment of the markers. With other text around them, with a row longer than the header, or where no table can stand, such as in a cell, the lines stay text.

<!-- stanza: #979vngjgh5 -->
### B-463: Sorting and slicing datasets

- size: S
- release: 0.8.0
- done: 2026-12-24

I would like to be able to sort and slice dataset, like this backlog. Currently it is sliced by theme, but it would be nice to be able to slice it to another field easily (like release). Also sorting on multiple fields would be nice such that I could sort by Done and Release, for example. I can imagine the effort for this is different for views and dataset definitions. These can be done in different backlog items.

23-12-2026: Split, agreed with the product owner. Views filter, and sort on several fields, already (ADR 0111). This item is what is missing in a view: grouping by any field, such as `release`, in one ADR with B-206 and B-208. The controls to sort and filter by hand are B-465. The field `release` of a backlog item is a choice, so that a filter or a group on it is checked.

Built: `group: release` in a view, or "Group by" in the Properties tab, slices it by any field with one value, with a row above each group or merged cells beside it (ADR 0184). The groups come in the order of the field, the rows in a group in that of `sort`, and the records without a value last, under the word `none` of the `values` of the stylesheet. The table style gives the row its look with `group-row`. A change in the Properties tab also keeps `written: false` of a view, which it used to drop.

<!-- stanza: #xvvfdx98rm -->
### B-464: Editable views

- size: L
- release: 0.8.0
- done: 2026-12-26

I would like to be able to "unlock" (and re-lock) a view from editing, such that I can make changes to the original dataset from a view. It should notify the user that the edit will causes changes in other locations (ideally with a count)

23-12-2026: Field values only, to start with (product owner): no records added or deleted from a view. ADR first, including what Undo does across documents and what happens to a view whose rows are written into its file (ADR 0120).

26-12-2026: Decided in ADR 0191, accepted by the product owner, with the design in `design-changing-data-from-a-view`.

Built: Unlock at the top right corner of a view, in the Properties tab and as a command; cells that open with the control of their field and write to the source of the record; the marks, the messages, Undo and Redo of the design. A set has one source, so the line for a table of which only some rows can be changed has no case yet. Text typed on a selected view no longer goes into a paragraph before it (ADR 0138), but says how to unlock. Tried in Chrome with the example `risk-register`, not in VS Code.

<!-- stanza: #xqz06y2fqk -->
### B-465: Sort and filter a data set by hand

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
