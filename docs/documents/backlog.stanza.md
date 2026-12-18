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

The focus of release 0.7.0, set by the product owner on 2026-12-16: ease of use, the features an author expects, where they expect them, and data sets that authors use without needing to know it; and a title on every new document, by default and written where it is drawn (B-423, B-425). A proposed content, for the product owner to decide, in this order: B-423, B-424 and B-428; B-411, B-430 and B-412; B-433; B-354 and B-416; B-427, B-204 and the spike B-431; B-29 and B-213; B-125, B-391, B-53, B-418 and B-343; B-308 and B-422. If there is time: B-420, B-209 and B-161. Agreed with the product owner on 2026-12-16: tables as data first; records under one section (B-413, B-414) and references that show a property of their target (B-408, B-409), a new feature of their own, after the release. It would move B-151, B-338, B-339, B-341, B-154, B-185, B-196, B-197 and B-250 to after the release.

The content first set for the next release, by the product owner on 2026-12-13, after those: B-354, B-343, B-391, B-125, B-308, B-29, B-209, B-53, B-213, B-151, B-338, B-339, B-341 and B-154, in that order. If there is time: B-185, B-196, B-197, B-250, and B-408 with B-409. After them the themes below, in their order.

<!-- stanza: #d08cs4pqwe -->
## Theme: Data: records, tables and forms

The rest of the work on data. The note `data-model` sets the model: records, record types, keys, the catalogue, document types and views, kept apart from the data. ADRs 0108 to 0114 are built, as are records in sections (ADRs 0118 and 0126), released in 0.6.0. What is left: table items, which are later properties of a view (ADR 0111), and what the acceptance test of 0.6.0 asked for. Proposed on 2026-12-16, first: turning a table or the subsections of a section into a data set (B-410 to B-415, GitHub issues #67, #68 and #70).

<!-- stanza: #8kc0xp5xm5 -->
### B-411: A table becomes data from its column menus, design and ADR first

- size: M
- done: 2026-12-17

GitHub issue #67, 2026-12-14; reworked on 2026-12-16 so that a table becomes data without the author asking for it (product owner, focus of release 0.7.0). A table becomes a data set only by hand today: a record type in `stanza.yaml` whose labels match the headers, `type="…"` in the table's annotation, and an entry of the catalogue. Create data set (ADR 0127) works on headings only.

The way in is what a table already offers. Each header cell of a table without a type gets a menu, with "Values: text ▾" (number, date, month, yes or no, a choice of…, a reference to…), "Required" and "Key". The first choice in it makes the table a data set at once, with defaults and no questions: a record type named after the caption, else the heading above, one field per column with the header as its label and the guessed type of every other column (guessed from all its values, as Add field guesses from one, with a choice when few values repeat in many rows), the first column as the key when its values are all there and all different, else a key column that the table does not show (B-430), and the set `{ source: '<document>#<table id>' }`. A line under the table says what was written to `stanza.yaml`, with Undo. From then on the table has what a typed table has: checked values, + Row with the next key (B-393), references to its rows (ADR 0121) and the Record section.

The same, all at once, is "Create data set" in the Properties tab of a table without a type, which shows the name, the fields and the key before it writes them, and offers a record type that exists when the headers are its labels, as Turn into a form does (ADR 0113). Both work in any document, also one that has a type, since a table's type travels in its annotation (ADR 0108). The ADR decides what a rich cell (ADR 0048) becomes, what a value that does not fit the guessed type does, and how names that are taken are made unique. Writing `stanza.yaml` and Undo as ADR 0127 has them, without the questions. Its words follow B-426.

Decided in ADR 0145 with the product owner on 2026-12-16.

Built (ADR 0145): a menu ▾ in each header cell of a top-level table without a type or form. Its first choice makes the table data at once with the defaults of `planTableData` in `format`: the name from the caption, else the heading above; a column of cells with more than a line is rich text; the first column is the ID when its values all have the form of a key (`R-12`) and are all different. Set column types…, in the menu and in the Properties tab of the table, shows the name, the type of each column, Required and the ID before it writes them. Its words follow ADR 0146: "Set column types", not "Create data set"; "Checkbox" and "Link to", not "yes or no" and "a reference to". Departures from the item, to be confirmed: the line with Undo is a VS Code notification, not a line under the table, since `stanza.yaml` is saved and Undo puts back both files. Set column types offers a record type that exists when the headers name its fields, by label or name, each a different one: "Each row is a" chooses it, and only the set of the table is written, named after the type. Until B-430, a table without an ID column gets Stanza's own key in a first column `key`, written at once so that the rows are records and not errors until a format; B-430 hides it and writes it last.

<!-- stanza: #94m9yhba94 -->
### B-430: Hidden keys in a table of data, design and ADR first

- size: M
- depends-on: B-411
- done: 2026-12-17

A table of data needs a key for references to its rows (ADR 0121) and for + Row (B-393), but most tables that authors write have no column that they think of as one, so making the table data would add an "ID" column they never asked for. That column is the main cost of a data set over a plain table (product owner, 2026-12-16). Stanza already has a key for such tables: a type without a key field gets its own key, a column `key` that `stanza format --assign-ids` fills (ADR 0108). Hide that column in the editor and the DOCX, with "Show keys" in the column menu, which draws the keys in the left margin, per person; write a new own key on + Row and on paste of a row whose key the table has; write the column last rather than first, so the file and GitHub read as the table does. A key field the author writes, such as `R-12`, stays shown. Only the key is hidden: hiding other columns is what a view does (ADR 0111). Found while the ADR was written: a `hidden` setting on a key field is not needed, since a key the author writes is one they want to see.

Built (ADR 0145): the editor does not show the cells of the column `key` of a table whose type has no key field, and the cursor goes past them. The DOCX leaves the column out; the rows keep their bookmarks, which go by their place. A change that touches such a table gives each row whose key is empty or repeats one above it a new key, so + Row and a pasted row get theirs; text loaded from outside is left as it is. The column menu of such a table has Show keys or Hide keys, kept per person in the workspace state; on, the key of each row is drawn in the margin beside it. `stanza format`, and making a table data, write the column last, and move it there in a table that has it elsewhere. The Record section shows the key as ID. In the `@` list a row with Stanza's own key goes by the value of its first column shown, and a reference to it gets that text, not the key.

Decided in ADR 0145 with the product owner on 2026-12-16.

<!-- stanza: #9z55pmymqf -->
### B-433: Typed tables need no entry in the catalogue

- size: M
- depends-on: B-411
- done: 2026-12-17

Decided in ADR 0151 with the product owner on 2026-12-17. A typed table names its set in its annotation: tables with `set="<name>"` are the set of that name, and the typed tables of one type without `set` are the set named after the type, as the documents of a type are one set (ADR 0109); the keys of a set differ across its tables. A view can show a set with `data: <name>`, the data editor lists it, and references to its rows work as before (ADR 0121). A set named both by `set` and in the catalogue is an error. Set column types (B-411) writes the type and no entry in `data`, and its Undo takes only the type back; when it gives a table a type that another table has (the choice of an existing type, left from B-411), it asks whether the rows join that set or are a set of their own, and writes `set="…"`, the document's name by default, for the latter. A check at the level `info` says which entries of the catalogue name a typed table that the annotation could name. Before B-430 and B-413 write more entries.

Built (ADR 0151): tables of one set are one data set of the kind `tables`, whose problems are shown at the row of the table they are in; the data editor reads "2 tables of the type X, in a, b". The default name of a set of their own comes from the document's title, as the webview does not know the file's path. The `actions` of the risk-register example name their set in the table and no longer in `stanza.yaml`.

<!-- stanza: #wf7bjhdyvg -->
### B-434: Record types in files of their own

- size: M
- depends-on: B-433
- done: 2026-12-17

Decided in ADR 0151 with the product owner on 2026-12-17. A record type may be `types/<name>.yaml` next to `stanza.yaml`, with what an entry of `record-types` holds. Loading reads `types/` in the order of the names, reports a name in both places as an error at both, and a file whose name is no record name. Stanza writes a type it makes (Set column types, Create data set of ADR 0127) to its own file; the editors that change a type (Add field, the data editor, the Properties tab) write to the file it is in. `stanza new project` makes no `types/` until a type is made. After release 0.7.0.

Built (ADR 0151): `parseProject` takes the types of `types/`, which `loadProject` reads, and the problems of a type in its file are given at its file, with the path in it. The steps of a change go through `editProjectFiles`, which sends each to the file its type is in and writes a new type to a file of its own: Set column types, Create data set, Add property and the data editor use it. The data editor keeps a type file it changed unsaved, as a data file, and saves it with `stanza.yaml`; it makes no type. The document list commands and Edit styles read `types/` too. The `action` type of the risk-register example is `types/action.yaml`.

<!-- stanza: #kdv3hv2h14 -->
### B-412: Hint: a table that looks like data

- size: XS
- depends-on: B-411, B-330
- done: 2026-12-17

The hint of ADR 0132 on a table without a type that has a header row and three or more rows: "Create data set…", which opens the Properties tab at the action of B-411, as ADR 0134 does for headings. Not on a table of two columns whose first column names fields, which is a form (ADR 0113), nor on a table in a cover. Part of GitHub issue #68.

Decided in ADR 0145 with the product owner on 2026-12-16.

Built (ADR 0145): the hint "Set column types…" on a top-level table without a type or form that has a header row, three rows or more and three columns or more. It opens Set column types in the Properties tab. A table of two columns gets no hint, since it may be a form, and the hint does not see the record types to tell; its column menus still make it data. A cover is not in the document, so it gets no hint.

<!-- stanza: #7jme3zf9w8 -->
### B-413: Records under one section, design and ADR first

- size: M

GitHub issue #67, 2026-12-14. Records in sections (ADR 0118) are every heading of one level in every document of a type, so the subsections of one section, such as the requirements under "Requirements" in a design note, cannot be records while the rest of the document is prose, and Create data set is not offered in a document that has a type (ADR 0127). Proposal: the record type travels with the section, as it does with a table. The annotation of a heading names it, `<!-- stanza: #rq4k2m8x1d records="requirement" -->`, and the headings one level below it, up to the next heading of its level or higher, are records of that type, with a field list and a body as ADR 0118 has them. The set names the section as it names a table, `{ source: 'design.stanza.md#rq4k2m8x1d' }`, and a reference names a record by key as for a row (ADR 0121). A document type's `records` stays as it is, for documents that are all records, such as the backlog. The ADR decides which field holds the body (the first `rich-text` field of the type, or a `body` in the annotation), whether a group level (ADR 0118) is possible here, and what a section of records inside a document type with `records` does: refused, or reported. Alternatives to weigh: `records: { under: <id> }` on the document type, which ties a type to one document; and a list of `records` per document type.

<!-- stanza: #qw9c8r076b -->
### B-414: Properties on a section, and Create data set on a section with subsections

- size: S
- depends-on: B-413, B-426

The way in for sections, as the column menu of B-411 is for tables. The Properties tab of any heading has "+ Property", and a section that has a list of `name: value` lines, or whose siblings have one, shows them there. The first property added under a heading makes the headings at its level, under the same parent, the records of B-413 at once, with defaults: a record type named after the parent heading, its fields from the lines of the siblings, and a key only when the headings already start with one (ADR 0126). A line says what was written to `stanza.yaml`, with Undo. Create data set (ADR 0127) on such a section does the same with its questions, in any document; it writes `records="…"` into the parent heading's annotation rather than a document type. The hint of ADR 0134 offers it on such a section in a document that has a type too, where today it offers nothing. The Create data set of today, which makes a document type of a whole document, stays for a document without a type, and the ADR of B-413 says which of the two a heading at the top level offers.

<!-- stanza: #prb0165y8q -->
### B-415: Turn a table of records into sections, and back

- size: M
- depends-on: B-411, B-413

A data set often starts as a table and outgrows it: a cell gets a paragraph, then a list. Turn into sections, in the Properties tab of a typed table, writes each row as a section of B-413 under a new heading with the table's caption as its text, with the same record type, the key in the heading (ADR 0126) and the longest text field as the body; Turn into a table does the reverse when no record has a body of more than one paragraph. References to rows (`#<table>/<key>`, ADR 0121) are written to the new section's ID in the project, and the set's `source` follows. One step for Undo in the document; the references in other documents are written and saved, and the action says how many before it does so. After B-411 and B-413.

<!-- stanza: #sz9f6nmnxc -->
### B-427: Insert a table of a list from the project

- size: S
- done: 2026-12-17

A view (ADRs 0111 and 0120) shows the items of a list of the project as a table, but there is no button for one: an author must know the block. Add "Table from a list…" to the insert group of the top bar (ADR 0105), which lists the lists of the project by their plain names (B-426), with how many items each has, and inserts a view of the chosen one with its columns as they are, which the Properties tab then changes. This is where an author meets data from the other side: the list of risks from the risk sections, shown as a table in the summary.

Built: "Table from a list ▾" in the insert group of the top bar, and in the Insert menu when the group is folded, shown in a project with named lists. It lists each list a view can show (one the catalogue names, or a set named by its tables, ADR 0151) by its name with its number of rows, and inserts a view with `data: <name>` and the columns of its type, selected so that the Properties tab changes it. A list's name is the name of its set, as "Show all risks" uses it (ADR 0146).

<!-- stanza: #kpw5jtjg5q -->
### B-99: Cell styles chosen by the content of the cell

- size: M

Cell styles chosen by the content of the cell: named cell styles (background, and text properties such as bold) and rules on a table style, "a cell whose whole text equals X (trimmed, case-insensitive) gets cell style Y", resolved when rendering and exporting, so the document stays plain text. Compiled to the browser CSS and to cell shading in DOCX (generated output, centralised). ADR first, including whether a value without a rule is reported. Added at the request of the product owner. Weigh first a cell style per value of a choice field (ADR 0108), which fits the record types better, with matching on the text only for plain tables (product owner, 2026-12-06).

<!-- stanza: #ze32acragw -->
### B-204: Tables, column alignment

- size: S
- done: 2026-12-17

Tables, column alignment: a per-column alignment (`left`, `right`, `center`) as an attribute of the table in its annotation (ADR 0048), working in both forms of a table, not as per-cell formatting. Check first whether the dialect keeps the alignment markers of a GFM pipe table; if it does, those are the form to use. Compiled to the browser CSS and to the paragraph alignment in DOCX cells, centralised in the exporter. Numbers aligned right is the main use. Typed columns (item 207) can derive it from the type later, and a view (item 280) can set it. Added after the table discussion of 2026-11-13.

Built (ADR 0154): `align="…"` in the annotation of a table, a word per column (`left`, `center`, `right`, or `-` for the paragraph style), in both forms of a table; a count that is not the count of columns is reported. The markers of a pipe table (`:--`, `--:`, `:-:`) are read into it, and `stanza format` writes them as `align` with plain `---`; the warning `table-alignment-unsupported` is gone. A column of a number field of a typed table is right unless `align` says otherwise, in the editor and the build. The editor draws it with a class per table and rules per column; the DOCX aligns the paragraphs of each cell of the column, not its lists. The column menu has Align left, center and right, and Align as the style does, on every table with an ID, typed or not, and marks the one the column has.

<!-- stanza: #tgbaa20z5w -->
### B-431: Spike: numbers with units, aligned on their decimal mark

- size: S

Something Word makes hard: numbers in a column aligned on their decimal mark, with their unit after them, without a decimal tab set by hand in each column. Proposed with the product owner on 2026-12-16, as a spike for release 0.7.0, before an ADR. The idea: a number field gets a `unit` and a number of `decimals` (the column menu of ADR 0145 guesses them); the file holds the plain number (`12.5`), as a reference field holds its key (ADR 0142); the editor and the build draw the unit, the stylesheet's decimal mark and digit groups (ADR 0111), and right-align the value, padded to the column's longest fraction with figure spaces (U+2007) and, for a whole number, a punctuation space (U+2008), so that with figures of one width the decimal marks and the units line up with no measuring. Check, and write up in `spike-findings`:

- In Word for desktop, Word online and LibreOffice, a right-aligned cell whose text ends in figure spaces: are they kept, or hung past the margin as trailing spaces are? If they are hung, try a no-break space, a decimal tab at a position counted from the right edge, or the right-aligned cell with the padding before a zero-width no-break space.
- Whether Calibri, Aptos, Arial and Cambria have U+2007 and U+2008 and figures of one width by default, and whether Word can ask a style for figures of one width (`w14:numSpacing`).
- In the editor: the padding and the unit drawn as decorations, so that the cell's text stays `12.5`, and what the cursor does at them.
- A unit per value or once in the header ("Mass (kg)"), as a choice of the stylesheet.

Informs B-204, which aligns columns, and an ADR for numbers with units. A unit other than the column's is reported, not converted.

<!-- stanza: #3hbmffex1r -->
### B-236: Label column width of cover tables

- size: S

Label column width of cover tables: a table style property, for example `label-width: 90` (points) or `label-width: 25%`, that sets the width of the label column of a table of labels and values, the value column taking the rest. Today every cover table and title-block table (ADR 0089, ADR 0090) splits its two columns evenly. Corporate metadata tables nearly always have short labels ("Date:", "Doc. No:", "Author(s):") and long values (author lists, titles, document numbers), so an even split wastes half the width on the labels and wraps the values onto extra lines. On a cover that is worse than in the body: rows have fixed heights (ADR 0089), so a value that wraps is cut off by Word without a sign (item 231). The import cannot keep what the template has either: both the look-alike template of the `imported-report` example and the real technical report template checked for item 234 have a label column of about a fifth of the width, and the import has to drop it, which the example lists as a difference. A property of the table style, not of the entry, because it is a decision of the house style that all documents share, like the borders and the padding (no direct formatting). Export: the widths in `w:tblGrid` and `w:tcW` with a fixed layout, so that Word does not autofit them and the output stays deterministic; the same in the preview of the Pages panel. Import (ADR 0094): the width of the first column from `w:tblGrid` of the template, as a percentage of the table width. Later, the key-value layout of record types (item 207) can use the same property. Tables whose rows have different numbers of columns stay out, as for item 223. A short ADR, as an addition to ADR 0089. Found with the `imported-report` example, 2026-11-26. To be done with the other table work (product owner, 2026-11-27).

<!-- stanza: #b683f8apd8 -->
### B-149: Review dates: a `review-by` date in the front matter and a diagnostic when

- size: S
- depends-on: B-145, B-148

Review dates: a `review-by` date in the front matter and a diagnostic when it has passed, compared with a date given to the command (`--date`, as for build) and never with the clock. Depends on items 145 and 148.

<!-- stanza: #x5hm4ddt5c -->
### B-205: Spike, merged cells in Word

- size: S

Spike, merged cells in Word: generate long tables with `gridSpan` and `vMerge` and check in Word what happens across page breaks, with a repeated header row and with rows kept whole (ADR 0012), and with a group row. Write the findings up in `spike-findings`, as was done for the TOC. Informs items 206 and 208.

<!-- stanza: #1mvf5ew28k -->
### B-206: Tables, group rows and footer row

- size: M

Tables, group rows and footer row: a group row is a row whose only cell spans the whole width (requirements per category, a budget per phase), with its own style in the table style (background, text properties); a footer row style for totals. In a pipe table a group row is written as a row with the title in the first cell and the others empty, marked in the annotation, so that GitHub still shows a table. This covers most uses of item 169, which then stays for general merges and is reconsidered. ADR first: the dialect, `gridSpan` in DOCX, `colspan` in the CSS, the editor command. Item 205 first. Added after the table discussion of 2026-11-13.

<!-- stanza: #60p3hptpvm -->
### B-168: Tables, header rows and columns

- size: S

Tables, header rows and columns: more than one header row, and header columns, as attributes of the table in its annotation (ADR 0048), working in both forms of a table.

<!-- stanza: #rwxj88jmwr -->
### B-181: Example of data from a script

- size: S
- depends-on: B-170

Example of data from a script: a fixture project in which a script writes a CSV (a Makefile or an npm script runs it) and a table takes it as a data file of the catalogue (item 170), with a short description of the pattern. `stanza build` runs no code. This is the first step of the extension idea (item 183): it shows what a script cannot give, before a protocol is designed. Depends on item 170.

<!-- stanza: #pk8y07q79n -->
### B-208: Tables, merge repeated values

- size: M

Tables, merge repeated values: `merge-repeats` on a column merges adjacent equal values when rendering (`rowspan` in the CSS, `vMerge` in DOCX), while the file stays flat, one complete record per row, so that it diffs, sorts and reads as CSV. In the editor each row keeps its own value and only the rendering merges, so that one edit never changes several rows silently. An alternative rendering of the same property is a group row (item 206). A property of a view (item 280). Items 205 and 280 first.

<!-- stanza: #m3cnh7cqx9 -->
### B-169: Tables, merged cells

- size: M

Tables, merged cells: `colspan` and `rowspan`, probably as a marker on the cell in the `stanza-table` body. ADR first.

<!-- stanza: #b6dnk1gnmg -->
### B-361: Record fields drawn as a list

- size: S

Record fields drawn as a list: a document type, or the stylesheet, chooses how the fields of a record in a section are drawn (ADR 0118): `table`, the key-value table of today, or `list`, each field as its label in a lead-in style, a tab and its value, with a hanging indent and a tab stop so that the values line up in one column; a label longer than the tab stop is followed by its value on the same line. A tab stop in DOCX and a grid of two columns in CSS. The file stays `- size: M` either way: it holds the name of the field and not its label, and a bold label would be a mark that is easy to break. It can use the lead-in style of B-345 but does not wait for it. Low priority (product owner, 2026-12-09).

<!-- stanza: #6naw95319d -->
## Theme: Editor and review

Placed before the themes "Pipeline (CLI, no editor)" and "Collections and references" by the product owner.

<!-- stanza: #7xjhtmhp5f -->
### B-423: Title matter written on the page, design and ADR first

- size: M
- done: 2026-12-17

Authors expect to write a title, the authors, a date and a version at the top of the first page, as in Word. In Stanza these are the document's properties (ADR 0007, ADR 0109), edited in the Properties tab at the first level of the path bar (ADRs 0080 and 0105), and the title block or the cover of the template shows them (ADRs 0019 and 0090), read-only in the editor. Few find it, so authors type a heading and a line "Author: …" into the body, which the template then shows a second time, and the values never reach the DOCX properties, the cover or the header. Proposal: the title matter is edited where it is drawn. The title block and the cover in the editor become editable in place: each token of an entry that names a property of the document (`title`, `authors`, `field:<name>`) is a field that the author types into, with the label of the property as its placeholder when it is empty ("Add authors"). Tab goes to the next field, and Enter or Down from the last one goes to the body. Authors and other lists are typed with commas. A value the build sets, such as `version` and the date of B-29, shows as such and cannot be typed. The file does not change form: the values stay in the front matter, and an edit is one undoable change to the buffer, so the draft, Apply and Cancel of ADR 0080 do not apply here; the Properties tab stays for every property, also the ones the template does not show. A template with neither a title block nor a cover gets no strip of its own in the editor: a new project has title matter by default (B-425), the style editor warns when a template has none (B-429), and the hint of B-428 points to the Properties tab. The ADR refines ADRs 0080 and 0090 and decides how text that does not come from a token is shown, how a property that two entries name is edited, and what the editor does with a token that names a property the document's type does not have. Asked for by the product owner on 2026-12-16 for release 0.7.0.

Decided in ADR 0143 with the product owner on 2026-12-16; the cover is edited in place too.

Built (ADR 0143): in the document editor, each token of the cover and the title block that names a property of the document (`title`, `authors`, `classification`, `field:<name>`) is a field to type into, with the property's label as its placeholder; empty entries are kept in the editor so that they can be filled, and left out of the build as before. A value the build or Word sets, such as the version or the page number, is drawn and cannot be typed. A field is written when the cursor leaves it, through the same edit as Apply in the Properties tab, so Undo takes it back as one step; Escape puts back what it had; Tab, Shift+Tab and Enter go from field to field, and Enter, Tab or Down from the last to the start of the body. A property shown twice follows what is typed in either, and a field keeps the focus and what is typed when the sheet is drawn again. A write from a field leaves a draft in the Properties tab as it is. The hints of B-424 and B-428 are items of their own.

<!-- stanza: #pj0kp9qww1 -->
### B-424: Hint: typed title matter becomes the document's properties

- size: S
- depends-on: B-423, B-330
- done: 2026-12-17

Hint for authors who type the title matter anyway (ADR 0132). The first block of a document, when it is a level-1 heading or a short paragraph in a title or heading style and the document has no `title`, or one that is the same text: "Make this the document's title", which moves the text to `title` and removes the block where the template shows the title. Lines at the top in the form `Label: value`, as in "Author: J. Doe" or "Version 1.2", or a table of two such columns before the first heading: "Move to the document's properties", which sets the built-in properties they name (title, authors) and opens the Properties tab for the rest, with Add field as ADR 0134 has it for records. The Word import (B-346) lists the same in its report. The detectors run on the content that was written before (B-416) too.

Decided in ADR 0143 with the product owner on 2026-12-16; the cover is edited in place too.

Built (ADR 0143): the hint "Make this the document's title" on a first block that is a level 1 heading, or a paragraph in a style based on `title`, when the document has no title or the same one; using it sets the title and, where the template shows the title, takes the block out, as one edit and one step for Undo. The hint "Move to the document's properties" on `Label: value` lines at the top, after a typed title and before the first heading, whose labels name a property (title, author or authors, classification, and the project's fields by label or name); using it sets them and takes the lines out. The top blocks are read whichever of them was touched. Left for later: a table of two columns at the top, lines whose labels name no property (now the hint stops at the first, which stays), the Word import's report (B-346), and looking through what was written before (B-416).

<!-- stanza: #9d5k0m0fc3 -->
### B-428: Hint: where the title is, when the template shows none

- size: XS
- depends-on: B-429, B-330
- done: 2026-12-17

In a document whose page template has neither a title block nor a cover, the hint of ADR 0132 on the first block says that the title and the other properties of the document are in the Properties tab, and opens it there, as ADR 0134 does. When that block looks like a title (B-424), the hint offers to move it into the properties instead. Not when the template suppresses the check of B-429, which says that its documents have no title matter on purpose. Dismissed per person, as other hints are.

Decided in ADR 0143 with the product owner on 2026-12-16; the cover is edited in place too.

Built (ADR 0143): in a document whose page template has no title matter and does not suppress `no-title-matter`, the hint "Title and properties…" on the first block opens the Properties tab at the document's title. Where the first block is a typed title, the hint of B-424 is offered instead.

<!-- stanza: #gan6zq2s54 -->
### B-376: Hint: a pasted line in a larger size becomes a heading

- size: S
- depends-on: B-331

Hint: on paste, a bold paragraph in a larger size than the text around it is the strongest cue of a heading, but the cleaner of ADR 0023 drops sizes before the detector of B-331 sees the paragraph. Decide whether the cleaner marks such a paragraph before it drops the size, so that the hint can offer a heading for it even when it is long or not bold, and whether the size tells the level. Split from B-331 on 2026-12-10.

<!-- stanza: #phacs1ce0b -->
### B-345: Lead-in variant: a bold short description before a longer text, design and ADR first

- size: M

Lead-in variant: a style may declare a `lead-in` variant next to `strong` and `emphasis` (ADR 0026). It says how the leading strong run of a block looks in that style. Authors write a bold short description followed by a longer text, as in a list item `* **A short description.** An explanation`, or as a first paragraph that is entirely strong with the description indented below it. Only a style that declares the variant treats leading bold as a lead-in, so plain bold in `body` stays strong. The author chooses it per block: the style of a list in its annotation, a paragraph style such as `run-in` for a paragraph, or a cell style. The file keeps plain Markdown, and without the annotation the text reads as bold. The cost is one variant per style, not one style per combination. Only `strong` can be a lead-in, it is always the leading run of the block, and there are no variants of variants. The ADR decides the schema change, how the editor treats the strong mark in such a style (ADR 0023), and the DOCX export, since Word character styles do not depend on context and the exporter would write one per style that declares a lead-in. An optional diagnostic reports an item with no lead-in. The hint that offers it is item 349. Proposed 2026-12-09 with the product owner, after a look at research on how people use word processors.

<!-- stanza: #5z2ng1cfmz -->
### B-349: Hint: a list with bold lead-ins

- size: S
- depends-on: B-330, B-345

Hint: the hint of item 330 offers a style with a `lead-in` variant (item 345) once for a list in which most items start with a strong run that ends in a period or a colon, and once for a paragraph that is entirely strong with an indented paragraph below it. It names the styles of the stylesheet that declare the variant, and offers nothing when there are none. Split from item 345 on 2026-12-09, since the variant does not need the hints.

<!-- stanza: #4nmqwd3ma2 -->
### B-351: Hint: pasted paragraphs with list markers

- size: XS
- depends-on: B-330, B-332

Hint: consecutive pasted paragraphs that start with the markers of item 332, or with a bullet character that Word writes as text, get the hint "Make list", one hint for the run. A run with markers at more than one indent becomes a nested list. ADR 0023 lists paragraphs with bullet characters as not covered. Split from item 332 on 2026-12-09.

<!-- stanza: #efp8ve0ajx -->
### B-333: Typed section numbers in headings

- size: S
- depends-on: B-330

Typed section numbers in headings: a heading that starts with a number such as `2.3` or `2.3.1` followed by a space gets the hint "Remove number", where the stylesheet numbers headings of that level (ADR 0011). Otherwise the number would be printed twice. Proposed 2026-12-09 after a look at research on how people use word processors.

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

Hint: a paragraph right above or below a figure or a table that starts with a label and a number, such as `Figure 3:` or `Table 2.`, gets the hint "Make caption" (ADR 0102). The conversion drops the typed label and number, since the caption numbers itself, and keeps the rest of the text. Authors type captions by hand, and then the lists of figures and tables (ADR 0103) and references to them miss them. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #49hccgf1za -->
### B-348: Capitals as a style property

- size: S

Capitals as a style property: a text property `capitals`, `all` or `small`, on paragraph and character styles and variants, drawn as `text-transform: uppercase` or `font-variant: small-caps` in CSS and as `w:caps` or `w:smallCaps` in DOCX. Authors type headings and labels in capitals, which no style can take back, since the case of each word is lost. With the property, the hint of item 330 tells the author who types a heading in capitals that its style can do it, where the style does; the author retypes it, since Stanza cannot tell an acronym from a word. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #72wfsnyq2t -->
### B-346: Word import: the habits in the report

- size: S
- depends-on: B-331, B-333, B-347

Word import: the import of ADR 0043 finds the habits that the hints find in the editor: bold lines used as headings, typed numbers in headings, paragraphs with bullet characters, typed captions and spaces or tabs for alignment. The ADR decides which it converts, where the result is certain (bullet characters at one indent, a typed number that equals the computed one), and which it lists in the import report with the paragraph. Page breaks before most level-1 headings give a line in the report that proposes `page-break-before` on `heading-1`; today the report says only "Page breaks were left out." Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #xzt4pttz8z -->
### B-354: The Hints tab in the inspector

- size: M
- depends-on: B-330
- done: 2026-12-17

The Hints tab in the inspector, next to the Object, Review and Problems tabs (ADR 0105): the hints of item 330 for the whole document, grouped by kind (headings, lists, captions, references, alignment), each with its count. A hint shows its block and its context; choosing it goes to the block. Each can be applied or dismissed one by one, and a kind all at once, which is one step for Undo. The tab is where the list of item 352 lives, and where a document that comes from Word is cleaned up after the import (item 346). The tab shows a count, as the Problems tab does, and nothing when there are no hints. The ADR of item 330 decides whether hints are checks at the level `info`; if they are, this tab and the Problems tab must not both list them. Asked for by the product owner on 2026-12-09.

Built (ADR 0152): the Hints tab, after the Problems tab, lists every hint of the document, all detectors over all blocks, not only those touched in the session. It looks again 400 ms after an edit and when it is shown, never on each key, and draws its list only while it can be seen. Hints are grouped by kind in the editor's words (Headings, Title and properties, Tables that could have column types, Sections that could have properties, References), each group with its count, Apply all and Dismiss all; each hint with the first words of its block, which goes to it, and Apply (Open for one that opens the Properties tab) and Dismiss. Apply all applies from the end of the document, looking again after each, and sends one change, so one Undo takes it back. Dismissed hints are under Show dismissed, with Restore. The tab has the count of open hints and is hidden when there are none. `stanza hints` and the notice of new hints after an update are B-416.

<!-- stanza: #c7fgd846an -->
### B-416: Suggestions for what was written before a feature existed

- size: M
- depends-on: B-354, B-412
- done: 2026-12-17

GitHub issue #68, 2026-12-14. The hints of ADR 0132 come only on a block that was typed, pasted or edited, so a document written before a release never gets the hints that release adds: tables that could be data sets, sections that could be records, typed numbers that could be references. The Hints tab of B-354 gets "Look through the document", which runs every detector over every block once and lists what it finds, grouped by kind, with Apply and Dismiss as for the other hints. `stanza hints <project>` prints the same for each document, so a whole project can be looked through after an update. When the extension is updated and a detector is new since the version that last opened the project, a document that has hints of the new kind says so once in the Hints tab ("New in 0.7.0: 3 tables could be data sets"), kept per person, as dismissals are, never in the project. Nothing changes the files until the author applies a hint. The detector for sections that could be records joins when B-414 is built.

Built (ADR 0152), on B-354: the Hints tab already lists every hint of a document, so it needs no "Look through the document". `stanza hints [project]` prints a line for each hint, `file:line: kind: label`, and how many, and exits 0; `--file` narrows it. Each kind of hint names the release it came in (`HINT_SINCE` in `core`): the headings, records, properties and typed references of 0.6.0, and the title matter and tables of 0.7.0. VS Code keeps, per person and document, the version that last said the new hints; a document kept before 0.7.0 counts as opened by 0.6.0. When a newer version opens a document that has hints of a newer kind, the Hints tab is marked until it is shown, and then says once "New in 0.7.0: Tables that could have column types (3)". The detector for sections that could be records joins with B-414.

<!-- stanza: #et23mm8532 -->
### B-353: Word import: cross-references become references

- size: M

Word import: cross-references become references. Word writes a cross-reference as a `REF` field to a bookmark (`REF _Ref123 \h`) on a heading, a caption or a numbered paragraph. The import keeps the text that the field shows and leaves the bookmark out ("Bookmarks were left out."), so every cross-reference of a Word document becomes plain text. Where the bookmark is on a heading or on the caption of a figure or a table, the field becomes a reference to that block: a number reference (ADR 0102) when the field shows a number (`\r`, `\n`, or the `SEQ` number of a caption), a link to the heading otherwise. This is certain, so it converts with no hint. Other fields, and a bookmark on a block that has no place in Stanza, keep their text and get a line in the report. `PAGEREF` keeps its text, with a line in the report, since a page number has no place in the body. A typed "figure 3" with no field gets the hint of item 352 after the import. Asked for by the product owner on 2026-12-09.

<!-- stanza: #1snpdnf0sw -->
### B-343: Style editor: show what the author should decide

- size: M
- done: 2026-12-17

Style editor: for each style family, show first the properties that an author is expected to decide, and put the rest under "more"; every property stays settable. For example, `page-break-before` is shown on a level-1 heading, the only heading where it is normally wanted, and is under "more" for other styles. Today every property of a family is shown in its group (`packages/vscode/src/webview/styles/groups.ts`). Builds on the groups by family of ADRs 0037 and 0038. Proposed 2026-12-09 after a look at research on how people use word processors.

Built (ADR 0155): the panel already shows what a style sets and what it inherits, and keeps the rest behind "+ Set a property" and "Show the N properties nobody sets". Of that rest, the properties that a family does not show first, by the table of ADR 0155, are now under More: the last group of + Set a property, and a link "More (n)" under the properties nobody sets, which keeps its place for the session. A property that is set or inherited is shown as before, wherever it is. Page break before is first on `heading-1` alone. Table, break and page styles show all of theirs.

<!-- stanza: #by1xr9wmrm -->
### B-270: "Referred to by" across the project in the Properties tab

- size: S

"Referred to by" across the project in the Properties tab (the Object tab of ADR 0105, found with item 253): the tab lists the links and computed references to a node from its own document only. References from other documents of the project (ADR 0073) need the host, which has the project snapshot (ADR 0078): a message that asks for the places that refer to an ID, answered from the loaded project, each place a link that opens that document at it.

<!-- stanza: #77fj3nbp6y -->
### B-218: Carry the open review threads into a pushed file

- size: M

To decide: carry the open review threads into a pushed file (ADR 0088, item 139). A push now writes a clean copy, so the comments of reviewers leave the file, which surprised the first user, and the push says so. Carrying them would put each open thread of the review documents on its text in the new DOCX (by anchor and quote, as the editor places them; at its block when the text changed; left out and reported when the block is gone), with its author, time, formatted text and replies, and with its Word comment ID (`durableId`), so that the next pull sees the same thread; resolved threads and reactions stay out, and a clean copy remains an option. The `docx` library writes comments with replies, resolved state and durable IDs. The exporter has to start and end comment ranges at characters inside a paragraph. It would be the first thing that goes from Git into a DOCX (ADR 0084), so ADR first. Added 2026-11-24.

<!-- stanza: #fxty7b15ka -->
### B-391: A typed web address becomes a link

- size: S
- done: 2026-12-17

A web address typed in running text, such as `https://example.com`, stays plain text; it becomes a link only when made one by hand. Make it a link when the typing after it ends it (a space or Enter), with one Ctrl+Z to take it back, as the other typing shortcuts do (ADR 0023). Asked for in test T-12 of the acceptance test of 0.6.0, on 2026-12-11.

Built: a typing shortcut of ADR 0128. An address that starts with `http://`, `https://` or `www.` (which gets `https://`) and has a host with a dot, or `localhost`, becomes a link when a space or Enter ends it, after a space, a bracket or the start of the block. The punctuation after it, and a closing bracket it did not open, stay outside. Not in code, and not on text that is a link already. The address is an edit of its own before the link, so one Ctrl+Z takes the link back, and Backspace straight after does too.

<!-- stanza: #s1gnwp4gp0 -->
### B-417: The path bar lists the sections next to each level

- size: S

GitHub issue #47, 2026-12-09. Each heading in the path bar (ADR 0105) gets a ▾ that lists the headings at its level under the same parent, the one shown marked, and the first level lists the top-level headings; choosing one goes to it, by its ID. B-192 was closed with this left out on 2026-12-13; the issue asks for it. The group and the document of the project in the path stay out, as B-192 has them.

<!-- stanza: #ew7bmb0kcz -->
### B-418: Ctrl and the mouse wheel zoom the page

- size: XS
- done: 2026-12-17

GitHub issue #45, 2026-12-09. Ctrl and the mouse wheel, and a pinch on a touchpad, which the webview gets as the same event, zoom the page by the steps of Zoom In and Zoom Out (ADR 0106), in place of VS Code's zoom of the window, which the webview does not get. ADR 0106 has commands only; a short ADR refines it.

Built (ADR 0156): Ctrl and the wheel over the desk of the document editor, and a pinch, which the webview gets the same way, zoom the page by the steps of Zoom In and Zoom Out and keep VS Code's window as it is. A notch of a mouse wheel is one step; the small deltas of a pinch add up to a step every 50 pixels; one event takes at most one step. The point under the pointer stays where it is. Outside the desk, Ctrl and the wheel do as before.

<!-- stanza: #mqrqxz1w86 -->
### B-419: Page breaks that are certain, in the editor

- size: S

GitHub issue #46, 2026-12-09. Some page breaks need no page model: before a heading whose style has `page-break-before`, after a cover, and where a page template changes. Draw a line across the sheet there, with "New page" in the margin, so the author sees where a page starts for certain. Approximate guides every page height, with page numbers, are the open decision of B-173 (ADR 0058) and stay there; this item does not wait for it.

<!-- stanza: #ntvwen8dhv -->
### B-420: Notes and warnings, design and ADR first

- size: M
- done: 2026-12-18

GitHub issue #43, 2026-12-08. Authors want a paragraph or two set apart in a frame: a note, a warning, an important point. Today they use a table of one cell, which is a table to the lists of tables and the references. GitHub's alerts are the form to use, since they read as a note on GitHub and as a quote anywhere else: `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`, followed by paragraphs and lists. A block quote is not part of the dialect today (`blockquote-unsupported`). The stylesheet gets a frame style per kind (border, background, padding, and a label such as "Warning" with its own text style), which is the box that ADR 0006 left for later in place of paragraph borders. DOCX: a table of one cell in a table style of its own, kept out of the list of tables and with its rows kept whole, or paragraph borders and shading; a spike in Word decides. The ADR also decides whether a plain block quote, with no kind, comes with it, and the editor command. Asked for by the product owner.

Built in part (ADR 0157): the file, the editor and the checks. A GitHub alert, `> [!NOTE]`, TIP, IMPORTANT, WARNING or CAUTION in any case, at the top level is a note: a block of its own with its kind, its paragraphs and lists, and an ID and a style from its annotation; `stanza format` writes it as an alert with the kind in capitals. Another block in it is reported (`note-content`) and kept after it; a quote that is no alert stays unsupported. In the editor a note is a frame with its label; typing `>` and a space at the start of a paragraph offers the five kinds, Note first, and Enter, Tab or a click makes the note, as one step for Undo, while typing on or Escape keeps `>` . Insert has Note, and the Properties tab has the kind of the note the cursor is in. Its paragraphs and lists are checked as those of a cell. The spike in Word (T-22, `spike-findings`) chose a table of one cell. Built with it: `note-styles` in the stylesheet, a style per kind with a `border` all round, a `background`, `padding`, `space-after`, the `label` that heads the note, which is also its name in the editor, a `label-style` and a `paragraph-style`. A kind without a style is drawn with `note`, keeping its own word, and a stylesheet without `note` has a built-in grey one; the default stylesheet of a new project has all five, each in its own colour. In the DOCX a note is a table of one cell in a table style of its own (`WarningFrame`, "Warning frame"), with its row kept whole and no caption, so it is no table to the lists and references; the frame style repeats the look of the note's paragraph style, which Word and LibreOffice otherwise take from the document defaults in a table. The editor draws each kind's frame and label from its style. Left for B-435: note styles in the style editor.

<!-- stanza: #95xmhdq5mc -->
### B-435: Note styles in the style editor

- size: S
- depends-on: B-420

The style editor shows paragraph, character, table and break styles; note styles (ADR 0157) are edited in the stylesheet's text. Show them as a family of their own, with a sample of a frame per kind, their border, background, padding, label and the two styles, and + Add; a token that a note style uses opens it. In the document editor, the paragraphs of a note take the note style's paragraph style, as they do in the DOCX.

<!-- stanza: #n3k8w2q9ta -->
## Theme: Agents in authoring

Proposed 2026-12-09, for the product owner to place and reorder. Agents help the writer keep an overview of a large document, and review it through separate lenses. They do not write the document for the writer.

Rules for every item here, from principle 11 ("AI is optional") and the deterministic build:

- Nothing in the theme is needed to write, validate or build. Without a configured agent the features are absent.
- An agent proposes. A person accepts. Nothing a model made enters the build unless it was accepted into the source.
- What an agent says is anchored to block IDs and tied to a hash of the blocks it read, so that a stale result is shown as stale.
- The provider is a personal choice, kept in the user's settings and not in `stanza.yaml`. Nothing is sent without consent (refining ADR 0061).
- The person's AI budget is respected: nothing is asked twice about the same content (a cache by hash), expensive work starts only when the person asks, and use is counted and can be limited (item 346).

The order gives value early and often. Item 329 needs no model at all. Items 331 and 336 let any agent that speaks MCP work on a project, with no credentials in Stanza. Item 332 brings the first model call, item 346 the ledger and limits that go with it, and 333 and 334 are the first features that use it. The later items each add one lens or one provider on top of those.

<!-- stanza: #9vzr7tjthj -->
### Section briefing from the structure, without a model

- number: 329
- size: M
- depends-on: 270

Section briefing from the structure, without a model: a panel in the editor package (not in the host) that follows the cursor and answers "where am I?" from what Stanza already knows. It shows the place of the section in the outline, what the section refers to, what refers to it (also from other documents, item 270), the terms first defined before it, and the open threads: forward references, TODO markers and review threads. A view of the editor only, nothing written to the file. It is the skeleton that item 333 adds gists to, and it is useful alone on a large document.

<!-- stanza: #t6cmf1deyr -->
### ADR: agents in authoring

- number: 330
- size: S

ADR: agents in authoring. Decides the port between Stanza and a model (a prompt and context in, structured findings or text out) in an isomorphic package that imports nothing of VS Code, Node or the DOM, with the adapters outside it, where the provider is configured (user settings, not `stanza.yaml`, keys in the secret storage of the host), what is sent and when the person consented, how results are kept (a local cache keyed by a hash of the blocks read, never in the build), and the output contract of a finding (block ID, a quote that must occur in that block, severity, evidence, suggestion). Refines ADR 0061, whose "Nothing is sent" holds until the person configures a provider and consents. Also decides the host services that the features need and each host implements: settings, secret storage, a store for the cache and the usage ledger, a consent prompt, and a way to show status. VS Code, a browser host and a standalone shell (ADR 0002) each supply them, so that the briefing, the findings, the budget and the reviewers are written once against these and work in every host. The lint rule of the package boundaries enforces it. A hosted mode is a separate decision: it needs its own ADR, because a service would hold credentials and receive content, and the principle of local-first operation says why that cannot be assumed. Also decides the two directions: Stanza asks a model (items 332 on), and the person's own agent calls Stanza (items 331 and 336). Also decides the budget: model calls start only on request, on leaving a section, or before a push, with gists the one background spender (debounced, cancelled by typing); an input token cap per call; an estimate and a confirmation before a large run; what the usage ledger records (item 346); and what happens at a limit (background work stops first, a request of the person still asks before it runs).

<!-- stanza: #12ky0t83jt -->
### MCP server with read tools

- number: 331
- size: M
- depends-on: 330

MCP server with read tools: `stanza mcp` on the command line serves a project over stdio to any agent that speaks MCP. Tools: the outline of a document or project, one section by ID, the references to and from a block, the glossary, and `validate` with its diagnostics. Read only, offline, no credentials and no model call by Stanza. It extends what `AGENTS.md` (ADR 0061) and the selected `validate` (ADR 0076) already give an agent, and it works with whatever provider the person's agent uses. Node only. A remote MCP endpoint for a browser or hosted mode is a later decision (item 330).

<!-- stanza: #hg50md50hw -->
### Agent port, the VS Code language model adapter and consent

- number: 332
- size: M
- depends-on: 330

Agent port, the VS Code language model adapter and consent: the port of ADR 330 in its own isomorphic package, with `vscode.lm` as the first adapter, which is the only code of this item that imports VS Code, since it uses the model the person already has and the host asks for consent. A setting to choose the provider, a visible record of what was sent in the last call, and no call at all while nothing is configured. Check the current API of the host, its model list and its limits before building. Tests use a fake adapter, so no test calls a model.

<!-- stanza: #jnmg8yq9pr -->
### Usage ledger, status meter and budget limits

- number: 346
- size: M
- depends-on: 332

Usage ledger, status meter and budget limits: every model call is recorded on this machine by feature, reviewer and day, with the tokens and requests that the provider reports and an estimate where it reports none. Tokens and requests are counted, not money, since the quota may belong to the person's plan. A meter shows today's use, through the status display of the host (the status bar in VS Code). The ledger is kept through the store of the host services, a file on this machine in VS Code and the browser's own storage in a browser host. The person can set a daily or monthly limit. At the limit, background work stops first, and a request of the person still asks before it runs. Without a limit Stanza only warns. A large run, such as a review of a whole document, shows an estimate first and asks above a threshold. An input token cap per call, a cap on the length of a reply, and at most one retry of a reply that does not parse. Check which usage data the host's language model API reports (item 332). Comes before item 333, the first feature that spends in the background.

<!-- stanza: #xpvm9qpstn -->
### Gists in the briefing

- number: 333
- size: L
- depends-on: 329, 332, 346

Gists in the briefing: a one-line gist for each block and section, shown in the briefing of item 329 and in the outline, and a short "what the reader knows by this point" for the section at the cursor. Built in levels: the gist of a section comes from the gists of what is in it, each kept in a local cache by a hash of its source, so editing one paragraph makes again only that block and its parents. Made in the background after a pause or a save. The last gist is shown with a "stale" mark until the new one arrives. Every line links to the blocks it comes from. Nothing is written to the file or the build.

<!-- stanza: #18csdkyn6g -->
### Reviewer definitions, findings, and "Review this section" with a consistency reviewer

- number: 334
- size: L
- depends-on: 332

Reviewer definitions, findings, and "Review this section" with a consistency reviewer: a reviewer is a file in the project (`reviewers/<name>.md`) with its aspect, rubric, scope (block, section, document or collection), the context it gets, and its trigger. Stanza checks every finding against the contract of ADR 330: a real block ID, a quote that occurs in that block, a severity. A finding that fails is dropped. Findings show as review threads marked with the reviewer, kept on this machine and out of the pushed file and the exports for Word reviewers (items 139 and 160 show why). A dismissal is remembered by reviewer and block hash. At most a few findings per run, and "nothing to report" is a result. A run reads only the blocks that changed since this reviewer last read them, within the input token cap of item 346, and shows an estimate before a run over the threshold. The first reviewer is consistency: terms against the glossary, numbers and names that differ between documents, claims that contradict each other. The command runs on request for the section at the cursor.

<!-- stanza: #e7rrjakcfk -->
### OpenAI-compatible endpoint adapter

- number: 335
- size: M
- depends-on: 332

OpenAI-compatible endpoint adapter: a URL and a key, with the key in the secret storage of the host. The one adapter that has no host code, so it is the provider for a standalone or browser host. A browser may not be allowed to call a given provider directly; check that, and say so in the consent and the error. This covers local models (Ollama, LM Studio, vLLM) and most hosted providers, and so a person without a model in the editor. Consent shows the host name the content goes to. A local URL is marked as staying on the machine.

<!-- stanza: #stvt7c6bs8 -->
### MCP write tools: findings from the person's own agent

- number: 336
- size: S
- depends-on: 331, 334

MCP write tools: `add_finding` takes a finding in the contract of item 334 and runs the same checks, so the person's own agent can run a reviewer file as a prompt and report back. Stanza still holds no credentials. It writes only the local finding store, never a document.

<!-- stanza: #qzpzk3semw -->
### Reviewer: narrative arc

- number: 337
- size: M
- depends-on: 333, 334

Reviewer: narrative arc: whether what the introduction promises is delivered, whether the order of sections serves the argument, and where there are gaps, repetition or weak transitions. Works from the outline and the gists of item 333 and not from the whole text, so it is cheap on a large document. Scope is the document.

<!-- stanza: #wva9sm3avw -->
### Reviewer: audience segments

- number: 338
- size: M
- depends-on: 334

Reviewer: audience segments: reads as a persona that the project declares (for example executive, implementer, auditor; in `stanza.yaml` or the front matter of a document type) and reports the questions it cannot answer, jargon it cannot follow and context that is missing. One run per chosen persona.

<!-- stanza: #hpbq7qfk19 -->
### Reviewers defined in the project

- number: 339
- size: S
- depends-on: 334

Reviewers defined in the project: a person or team adds files to `reviewers/`, and they appear next to the built-in ones, are checked by `validate` (a known scope, a known trigger, a rubric present) and travel with the project in Git. The built-in reviewers use the same format, so this item is mostly the checks and a command to copy a built-in one as a start.

<!-- stanza: #aqzfms6z9p -->
### Reviewer: accuracy against what a block covers

- number: 340
- size: M
- depends-on: 150, 334

Reviewer: accuracy against what a block covers: for a block whose covered files changed (item 150), explains what changed in them and drafts the edit to the text. Also checks figures against numbers in the text. Reports a claim it cannot verify as unverified, with what it looked at. It never says that a claim is true without evidence.

<!-- stanza: #x56qs9202h -->
### Review coverage view

- number: 341
- size: M
- depends-on: 334

Review coverage view: a grid of sections by reviewer, showing which sections each reviewer has read since the last change of their blocks (by hash), and with how many open findings. It answers "what has not been looked at since I changed it?" before a push.

<!-- stanza: #610b30x08r -->
### Triage of pulled Word comments

- number: 342
- size: L
- depends-on: 334

Triage of pulled Word comments (ADR 0084): groups the comments of reviewers by topic, maps each to its block, and proposes an edit for those that ask for one. A proposed edit shows as a mark of a change from outside (ADR 0062), and the person accepts or rejects each. Comments are never answered or resolved for the person.

<!-- stanza: #xatq49k73e -->
### Release digest

- number: 343
- size: M
- depends-on: 333

Release digest: what changed between two tags in plain words, per document and section, for reviewers who only read the DOCX. A proposal that the person edits and then keeps as a normal document. Built from the changed blocks and their gists.

<!-- stanza: #f1261a4q98 -->
### CLI agent adapter

- number: 344
- size: S
- depends-on: 332

CLI agent adapter: runs a command that the person configures, with the prompt on stdin and JSON on stdout, for agent tools that have no API key. Last of the adapters, since it is the most fragile; consent shows the command that runs.

<!-- stanza: #qv6fz1px33 -->
### Alt text proposals for figures

- number: 345
- size: S
- depends-on: 334

Alt text proposals for figures: for a figure without alt text, a reviewer proposes one and the person accepts it into the document. Needs a model that reads images, so it is offered only when the provider can.

<!-- stanza: #y8wzsvyx8n -->
## Theme: Collections and references

The references inside one document are done (items 116 to 118, 120; item 177 is under Later). A reference is a link whose destination is `#<id>` of a heading or another block that has an ID (no new syntax in the file), with the text kept as written. Targets are any block with an ID: headings, figures, tables and paragraphs, and rows of a table of records (ADR 0121).

<!-- stanza: #3yyzaez3dz -->
### B-125: Editor, references to other documents

- size: M
- done: 2026-12-17

Editor, references to other documents (ADR 0073): the list of headings of "make a reference" (item 118) and of the `@` shorthand (item 120) also offers the headings of the other documents of the project, the current document first and each group marked with its document. The extension host sends them to the webview, as it does the used IDs, and again when a document changes. Added with item 31.

Built (ADR 0073): the host sends the headings of the other documents of the project, with their numbers, each document named by its title or else its path, and again when they change. Make reference and `@` list them after the headings of this document, a group per document in the order of the project, under "This document" and each title; a search keeps the documents with a match, and when nothing matches everything is listed. A heading of another document gets the same `#id` reference. Figures and tables of other documents are not offered: their computed text (ADR 0102) is for later.

<!-- stanza: #z1bp4jk4cp -->
### B-127: Document parts, such as appendices, design and ADR first

- size: L

A document can have two or more parts, each with styles of its own: the body, then appendices. Proposed by the product owner on 2026-12-13, in place of a number scheme for appendix headings. A heading of a part style, such as `appendices`, starts a part. A part has its own page layout, with a cover page of its own if it wants one, such as a page that says "Appendices", and its headings are numbered in a scheme of their own that starts again in the part, `A`, `A.1` or `Appendix A`. The table of contents shows the part as a level of its own, and Word gets a section of its own for it. The content holds no numbers: the scheme is a decision of the stylesheet, as `numbered` is (ADR 0011). Builds on the page layouts and covers of ADRs 0019 and 0100. ADR first.

<!-- stanza: #wee98s9hfb -->
### B-408: A reference shows a property of its target, design and ADR first

- size: L

One kind of inline reference that shows a property of its target, kept up to date, in place of four items merged on 2026-12-13 (B-176, B-199, B-200 and B-321): a value of the document's own metadata, such as its number (ADR 0081), which since ADR 0109 is a record of its document type's metadata record type; the title of a heading or the caption of a figure or table; and a field of a record that a reference names, also in a view (the column Refines of `adr-index` could show numbers). Document format 2 and the atoms of ADRs 0102 and 0133, `stanza:<property>[:<name>][:<target>]`, are built and carry it. The ADR decides the form of each, whether a title may point into another document, as a number may not, and the default a record type gives, such as `shows: number`. Then build it for top-level paragraphs, with the editor showing the value and the field on hover, and the DOCX the value, and the rows written into a file following it (ADR 0120). An unknown field is a diagnostic; the label is never shown in place of a value.

<!-- stanza: #6pzgvp5s5c -->
### B-409: References to properties in headings, lists and cells

- size: M
- depends-on: B-408

B-408 in every other place inline text can be: headings, list items and table cells, with the table of contents, the navigation and the DOCX agreeing, and marks, references and the source kept through editing, the clipboard and round trips. What B-200 asked for.

<!-- stanza: #8z7rczgp9h -->
## Theme: Pipeline (CLI, no editor)

<!-- stanza: #24tf95qzy4 -->
### B-308: The test "applies to the stylesheets of the example projects"

- size: S
- done: 2026-12-17

Important, not urgent (product owner, 2026-12-05): the test "applies to the stylesheets of the example projects" in `packages/format/src/cover-presets.test.ts` takes 4 to 6 seconds alone and timed out at 30 seconds once in `npm run check`, when all test files run in parallel; the next run passed. Find out why it is slow (it applies every preset to every example stylesheet) and make it fast, or else give it a longer timeout, so that `npm run check` does not fail at random.

Built: it was slow because each edit of a stylesheet checks the whole stylesheet before and after it, and a preset makes about a dozen edits, each checking again the text the one before had just checked. The edits of `format` now keep the errors of the last two texts they checked, which takes about a third off; and the test is one test per example stylesheet, each under half a second, so none comes near the timeout when all files run at once. Before: 3.3 s in one test; after: about 2.1 s in eight.

<!-- stanza: #bx4rc7evty -->
### B-29: Build info: version, date, and revision from Git

- size: S
- done: 2026-12-17

Build info: version, date, and revision from Git (tag, commit date, draft marker), with overrides from the project file and CLI flags, feeding the header and cover tokens. Low priority: tokens stay empty until then.

Built (ADR 0153): the token `version`, and a new token `date`, of headers, footers, covers and title blocks. The version is `--doc-version` on `stanza build`, else `version` in the front matter, else from Git: the tag on the commit without its `v` when the project's files have no changes, else the last tag before it and " draft", else "draft"; only tags that start with a digit, or `v` and a digit, count. The date is `--date`, else the date of the commit in UTC, in the stylesheet's date pattern; never the clock. The command line reads Git with `git`, export on save and Push for Review with VS Code's Git, and the document editor draws both as the build would. The tags before the commit come from the first 1000 commits in VS Code.

<!-- stanza: #0yfa7vjap0 -->
### B-209: Revision history table from Git

- size: M
- depends-on: B-29

Revision history table from Git: version, date and change, taken from the tags of the repository and their messages (or from a file in the project), as a typed table, so that nobody types it by hand and a tagged revision reproduces it. The date is the date of the tag, never the clock. Depends on item 29 (build info) and items 207 and 280. ADR first. Added after the table discussion of 2026-11-13.

<!-- stanza: #pxzw62tv0v -->
### B-53: VS Code commands in the Command Palette

- size: S
- done: 2026-12-17

VS Code commands in the Command Palette: build the project (one DOCX per document into `build/`), export the current document to DOCX, validate, format, and assign IDs, with their results in the Problems panel or an output channel. Export on save moved to item 65. The exporter and the command line exist already (items 16 and 26); this makes them available without a terminal. Low priority.

Built: "Stanza: Format" and "Stanza: Assign IDs" on the document in front, which change its open text as one edit that is not saved and that Undo takes back, and write nothing to the disk; "Stanza: Build Project", which offers to save the project's changed files first and writes one DOCX per document into `build/`, with the build's diagnostics in the Stanza output channel; and "Stanza: Validate Project", which refreshes the Problems panel and says how many errors and warnings it found. Export DOCX was there already (item 271). The refusals that say "Format the document first (Stanza: Format)" now name a command that exists.

<!-- stanza: #f77t59nnz4 -->
### B-213: The author in the DOCX file properties

- size: XS
- done: 2026-12-17

The author in the DOCX file properties: the exporter leaves `dc:creator` as "Un-named". Write the authors from the document metadata, joined, or nothing when there are none; deterministic, like the rest of the output. Found in the spike of item 203, 2026-11-21.

Built: the core properties get the authors joined with "; " as before, and an empty creator and last modified by when there are none, where the docx library wrote "Un-named".

<!-- stanza: #efe87bj9a5 -->
### B-151: Link check: an explicit command `stanza check-links` for external addresses

- size: S
- depends-on: B-179

Link check: an explicit command `stanza check-links` for external addresses and link schemes (item 179), reported as a list. It is not part of `validate` or `build`, which stay offline. Depends on item 179. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #74h2n32791 -->
### B-421: Records read from another repository, design and ADR first

- size: L

GitHub issue #62, 2026-12-10. A tool in another repository, with its own VS Code extension, wants to read a project's records through Stanza's own code, so that both agree on what a file means: the record types, records in sections and in tables, their fields, references and diagnostics. The first use is a panel over this repository's backlog and ADRs. `@stanza/core` and `@stanza/format` are private, at version 0.0.0. Publish a small package with a stable surface, such as `loadProject(storage)` and the records of a set, that runs on Node, in an extension host and later in a browser: `core` does no IO and `project` reads through a storage port, so the surface is mostly there. The ADR decides the package and its name, what is public and what stays inside, how its version follows `stanza-format`, and where it is published, since the CLI is not on a registry today. Writing records (setting a field, moving a record between documents) is a later issue, as the issue says.

<!-- stanza: #qs6r7rcv9b -->
### B-422: The guide on a `stanza` command that points at a missing checkout

- size: XS
- done: 2026-12-17

GitHub issue #69, 2026-12-14. After `npm link --workspace @stanza/cli`, moving or removing the checkout leaves a `stanza` command that fails with Node's `MODULE_NOT_FOUND`, before Stanza runs, so Stanza cannot explain it. Add to the README's install section how to see where the global link points (`npm ls -g @stanza/cli`), how to tell a missing checkout from one that is not built (`packages/cli/dist/main.js` missing), and how to remove the link (`npm rm -g @stanza/cli`) and link a built checkout again.

Built: a paragraph and three steps in the README's section on the command line: what the error looks like, `npm ls -g @stanza/cli` to see where the link points, how to tell a missing checkout from one that is not built, and `npm rm -g @stanza/cli` with `npm link --workspace @stanza/cli` to link a built checkout again.

<!-- stanza: #3bgaf4bn1t -->
### B-432: Docs that merge without conflicts

- size: S
- done: 2026-12-17

Every pull request conflicted with every other in `backlog-done`, the priorities and the ADR index, and two pull requests took the same ADR number. Decided in ADR 0150 with the product owner on 2026-12-17: a done item stays in place until the release moves it to the release notes (`scripts/release-notes.mjs`), the priorities do not say what is done, the ADR index is not written into its file (a view with `written: false`), and ADR numbers that clash are caught by the checks and renumbered by `scripts/adr-renumber.mjs`.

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

<!-- stanza: #wt8bfxa9cc -->
### B-258: What the Command Palette should do for styles

- size: XS

To reassess, low priority (product owner, 2026-12-03): what the Command Palette should do for styles. ADR 0105 asks for an entry per paragraph style, "Stanza: Apply Style › Note", so that people can bind their own keys in VS Code, with no default keys for project styles. The Command Palette only lists commands fixed in the package.json of the extension, so it cannot list the styles of a project one by one. One "Apply Style…" command with a list of the styles, which takes a style name as its argument for a key binding, is the nearest that VS Code allows.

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

PDF adapter (ADR first; Typst is the leading candidate).

<!-- stanza: #r549v7bgnt -->
### B-160: Semantic change summary by stable ID

- size: S

Semantic change summary by stable ID.

<!-- stanza: #yw97p198fg -->
### B-161: Glossary of referenceable terms

- size: M

Glossary of referenceable terms, refined on 2026-12-16 with GitHub issue #44. A glossary is a data set of a record type that the project marks as its glossary: a term, its definition (rich text) and other forms, in a table (B-411) or in sections (B-413), so it needs no model of its own. In the editor: "Add to glossary" on a selection adds a record with the selected text as its term and puts the cursor in its definition; the definition of a term shows on hover and in the Properties tab. A use of a term is a reference to its record (ADR 0121), so it goes to the definition, and B-408 can show its text. Making links of the uses automatically, and checks of deprecated forms, are B-147; an index of the pages where terms are used is for later, after page numbers of targets (B-377).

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

Charts from data, deferred by the product owner on 2026-11-25; focus on constrained figures (item 163) first. Original scope, after items 163 and 207: a chart block that names a source (a data file of the project or a typed table), its columns and a chart type from a small fixed list (bar, line, scatter); drawn as SVG at build time by a pinned renderer, the same picture in the editor and in DOCX (as an image, with a PNG fallback), with series colors from tokens in the stylesheet. No scripting. ADR first, including the renderer and how same input gives the same bytes.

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

<!-- stanza: #qyqtw6649b -->
### B-197: Authoring comments, distinct from review comments

- size: M

Authoring comments, distinct from review comments: coding-style explanatory notes about the source, comparable in purpose to `//` comments, displayed beside their content in the left/right page margin or a side gutter. These are not Word review exchanges or conversation threads. ADR and dialect decision first: syntax that round-trips without content loss, document-level versus immutable-ID block anchors, margin-side presentation, visibility controls, deleted-target diagnostics and exclusion from normal publication output. Keep notes in the Git-tracked source; do not treat literal `//` text or arbitrary HTML as new syntax without that decision. Low priority, requested by the product owner.

<!-- stanza: #65m2vetjs6 -->
### B-244: Report to VS Code that a file opened at startup goes to the text

- size: XS

Low priority, when Stanza has users (product owner, 2026-11-27): report to VS Code that a file opened at startup goes to the text editor when no session before has seen the custom editor that claims it (item 239). Its editor resolver waits for the extensions only when the file matches its cache of editors from earlier sessions or a user association, so a new profile shows text on the first start and the custom editor from the second on; `configurationDefaults` for `workbench.editorAssociations` does not help. Found in VS Code 1.148.0. Added at the request of the product owner.

<!-- stanza: #ynwbp7vqm3 -->
### B-247: References with computed text to figures and tables

- size: M

References with computed text to figures and tables in other documents, after item 163 (ADR 0102): today `![figure](stanza:number:<id>)` must point into the same document, and one into another document is the error `number-reference-other-document`. Decide with the product owner whether such a reference shows the number of the figure in its own document ("Figure 3 in Design notes") or waits for numbering across a publication (item 178); then compute it in the project, show it in the editor (the host sends the numbers of other documents) and link to the other DOCX as ordinary references between documents do (ADR 0073). Deferred by the product owner, 2026-11-29.

<!-- stanza: #h81neqm5rw -->
### B-377: Page numbers of a target in body text

- size: M

The page number of a heading, figure or table in the text, "see page 12", as `stanza:page:<id>` in the shape of ADR 0133. Stanza does not lay out pages, so it cannot compute the number: in DOCX it is a `PAGEREF` field to the bookmark of the target (ADR 0009) that Word updates, as the table of contents with page numbers is (ADR 0018), and the editor shows a placeholder. That breaks the rule that the text of a reference is computed by Stanza, so ADR first. Proposed with ADR 0133, 2026-12-10.

<!-- stanza: #84ym5qj83h -->
### B-250: Two loose ends of figures found in review

- size: S

Two loose ends of figures found in review (PR #16): the editor gets the images of a document as data URLs within one budget for the whole document, so a picked image that fits on its own can be left out on reload with "not shown" and no message; warn when an image is left out, or send images in parts. And the reference list shows a reference with computed text in a heading by its label, where the page and the table of contents show its number; use the drawn text there too.
