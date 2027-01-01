---
keimeno-format: 1
title: "Release 0.7.0"
type: "release-notes"
---

<!-- keimeno: #yqtq75jwgr -->
# Release 0.7.0

The backlog items done for release 0.7.0, in the order they were done (ADR 0150).

<!-- keimeno: #1bnnyb134b -->
## B-126: Follow and find references

- size: M
- done: 2026-12-13

Follow and find references: navigation implemented (ADR 0077): Ctrl/Cmd-click with hover/modifier hints and immediate feedback; optional relative Stanza filename checked against the definitive project-wide ID; stale-path warnings and explicit single/bulk fixes; file-only links open the document, never guessing title fragments. Remaining: "Find references" from a small backlinks glyph in the editor gutter beside a heading, visible on hover or while the cursor is inside that heading, with tooltip "Find references to this heading" and optionally a count when the index is ready. Also expose a keyboard command and context-menu action. Open one searchable picker of incoming references, showing the source document, containing heading and a short excerpt; selecting a result navigates to the referring location. Use immutable IDs and the shared project index across documents, including references with stale filename hints. The glyph must not shift content or enter exports. Start without a persistent panel; target previews can follow with item 195. Added with item 31; navigation and backlinks refinements requested by the product owner.

Dropped by the product owner on 2026-12-13. Following a reference is built (ADR 0077); what was left, a glyph in the margin and a picker of the places that refer to a heading, is mostly a second way to what B-270 shows in the Properties tab, across the project.

<!-- keimeno: #a7ctx80k1e -->
## B-176: Computed text of a reference in the document

- size: S
- done: 2026-12-13

Computed text of a reference in the document: the number or the title of the target, kept up to date, instead of the text as written. Added with item 116. The number is `stanza:number:<id>` (ADRs 0102 and 0133); the title is `stanza:title:<id>`, the text of a heading or the caption of a figure or table, in the shape of ADR 0133. Decide with the product owner whether it may point into another document, as a number may not.

Merged into B-408 and B-409 by the product owner on 2026-12-13: one kind of reference that shows a property of its target, the metadata of the document, a heading, a figure or a record.

<!-- keimeno: #b04ed4bvfw -->
## B-199: Document metadata values, first implementation

- size: M
- depends-on: B-146
- done: 2026-12-13

Document metadata values, first implementation (ADR 0081): implement plain-text metadata references end to end for top-level paragraphs, including semantic model, document format 2 with lossless format-1 compatibility and explicit migration, deterministic parsing/serialization and migration tests, validation with applicable project defaults, editor insertion and live read-only resolved display with field-name hover, and structural DOCX export tests. Keep references in source, not copied values. Until item 200, explicitly diagnose unsupported placements without silently losing or rewriting content. Formatting the reference itself is later work. Depends on item 146. Taken out of the current priorities by the product owner, 2026-11-25.

Merged into B-408 and B-409 by the product owner on 2026-12-13: one kind of reference that shows a property of its target, the metadata of the document, a heading, a figure or a record.

<!-- keimeno: #xf7s5zhnbs -->
## B-200: Document metadata values, remaining inline contexts

- size: M
- depends-on: B-199
- done: 2026-12-13

Document metadata values, remaining inline contexts (ADR 0081): extend item 199 to all other supported inline text, including headings, lists and table cells. Keep heading text, table of contents, navigation and export consistent with resolved metadata; preserve adjacent marks, references and source through editing, clipboard and round trips. Values remain plain text; formatting the reference itself is later work. Test missing values, defaults and updates in each affected context. Depends on item 199. Taken out of the current priorities by the product owner, 2026-11-25.

Merged into B-408 and B-409 by the product owner on 2026-12-13: one kind of reference that shows a property of its target, the metadata of the document, a heading, a figure or a record.

<!-- keimeno: #88sfbb6kgh -->
## B-321: What a reference shows: a field of the record it names

- size: M
- done: 2026-12-13

What a reference shows: a field of the record it names, in place of its title. One mechanism for every place a reference is drawn: a reference field in a view (the column Refines of `adr-index` shows the titles of the ADRs, where their numbers would make the chains easier to follow; ADR 0119), a reference in the body text (item 176: the number or the title of the target) and a metadata value (ADR 0081). Possible forms: a field path in a view (`refines.number`), a default per record type (`shows: number`), or both. The rows written into the file (ADR 0120) follow it. In the body text, an atom in the shape of ADR 0133, `stanza:field:<name>:<target>`. ADR first. Asked for by the product owner on 2026-12-06, after item 319.

Merged into B-408 and B-409 by the product owner on 2026-12-13: one kind of reference that shows a property of its target, the metadata of the document, a heading, a figure or a record.

<!-- keimeno: #c67x6v3xqy -->
## B-192: Hierarchy and heading breadcrumbs

- size: M
- done: 2026-12-13

Hierarchy and heading breadcrumbs: show the current project's group/document path and the heading ancestors of the cursor, with navigation to ancestors and a way to choose siblings or another document/section. Heading destinations use immutable IDs, not titles or rendered numbers. Reuse the declared outline (ADR 0072) and heading index; keep navigation responsive without rescanning the project on cursor movement. Related to hierarchy authoring in item 194 and the performance goals of item 191. Low priority, requested by the product owner. Principle 6 of `ux-principles` places it in the inspector.

Closed by the product owner on 2026-12-13: the path bar of the document editor (ADR 0105) shows the headings above the cursor and goes to them. Not built, and not asked for now: the group and document of the project in the path, and choosing a sibling section or another document.

<!-- keimeno: #avjmntqmjd -->
## B-407: Turn into a form skips empty rows

- size: XS
- done: 2026-12-13

Asked for in test T-10 of the second acceptance test of 0.6.0, on 2026-12-13. Table in the top bar inserts a table with a header row, so a person who wants a form must fill in the header row as one of the fields. Turn into a form (`planTurnIntoForm` in `editor/src/commands/tables.ts`) refuses a row whose label names no field, an empty one too. Leave out rows whose cells are all empty, so that the header row can stay empty.

Built: `planTurnIntoForm` in `editor/src/commands/tables.ts` leaves out rows whose cells are all empty, such as the empty header row of a new table, and refuses a table with nothing in it, with a reason.

<!-- keimeno: #a20p047af3 -->
## B-404: + Row puts the cursor in the first cell to fill in

- size: XS
- done: 2026-12-13

Asked for in test T-9 of the second acceptance test of 0.6.0, on 2026-12-12. "+ Row" in a table of records writes the next key into the new row (B-393), but leaves the cursor where it was. Put the cursor in the new row, in the first cell after the key cell, so the person can type at once.

Built: after "+ Row" the cursor goes to the first empty cell of the new row (`toFirstEmptyCell` in `editor/src/commands/tables.ts`): the cell after the key in a table of records, which B-393 fills in, the first cell in any other table. The top bar keeps the focus in the editor, so typing goes there.

<!-- keimeno: #gt1vykxv6z -->
## B-398: Links in a protected DOCX go to the top of the document

- size: S
- done: 2026-12-13

Test T-11, step 5. A reference to a heading in the DOCX goes to the top of the document in Word, and Word warns that some links are outside the document. The product owner found on 2026-12-12 that it happens only while the document is protected: with the protection taken off, the links work. A build protects a document for comments by default (`review-protection`, ADR 0084). Find what Word does with a link to a bookmark in a protected document, and whether the bookmarks or the links can be written so that it follows them; else say in the guide that links work once the protection is off. In Word online the same file follows its links while protected, so the DOCX is valid and this is how Word for desktop handles a protected document. Left to try: a `HYPERLINK \l` field in place of the `w:hyperlink` element, checked in Word for desktop; if that does not help, the note in the guide.

Put on the backlog for a later release by the product owner on 2026-12-12.

Built: when Word updates a table of contents or a list of figures it deletes the bookmarks the old entries link to, so the entries link to a bookmark of their own, `_Toc_<id>`, and the block's own bookmark stays (ADRs 0140, 0141). Checked by the product owner in Word for desktop, protected.

<!-- keimeno: #xq3sk5r7ew -->
## B-389: No space between a table and the paragraph after it in the editor

- size: XS
- done: 2026-12-13

Test T-7. Text typed straight after a table sits very close to it, with no visible margin. Check the space after a table in the editor's CSS against the table style and against Word.

Found on 2026-12-12: the editor draws what Word does. A table has no space of its own in either; the space under it is the space-before of the paragraph after it, which is 0 for `body` in the example stylesheet, and the build writes the paragraph straight after the table (`buildBlocks` in `export-docx/src/content.ts`). Space after a table would be a new property of a table style, such as `space-after`, written as the space-before of the next paragraph or as an empty paragraph in Word: a design for the product owner to decide.

Postponed by the product owner on 2026-12-12 to the release after 0.6.0.

Built: a table style may set `space-after`, drawn under the table, or under its caption below, in the editor and written in Word as the space before of the next paragraph (ADR 0149). The default stylesheet and the examples set it.

<!-- keimeno: #zn27nzq00j -->
## B-410: References in the fields of a record in a section

- size: S
- done: 2026-12-16

GitHub issue #70, 2026-12-14. A field of a record in a section can hold a reference to a row of a typed table (ADR 0121), `- boundaries: [TB1](#tb00000001/TB1)`, and validation and `stanza format` keep it. Two things lose it. The editor leaves the field list a plain list when a line holds a link mark, since the check in `packages/editor/src/record-sections.ts` reads plain text only, so the record gets no fields in the editor. The DOCX writes the value in the key-value table as plain text, with no hyperlink. Accept a link as the value of a reference field, or of a list of references, in the editor's field list, keep it as a link mark through editing, and write it as a hyperlink to its row in DOCX, as the same reference in a table cell is. Found after release 0.6.0, in the first real use of references between records.

Built (ADR 0142), after the product owner chose on 2026-12-16 that a reference field holds the key and that a typed key becomes a link without a step of its own. The editor draws each key in a reference field that names a record of the project as a link, with the record's title on hover, and Ctrl+click opens the record; a line whose key is written as a link is a field. The build writes each value of a reference field as a hyperlink to its record, and a row that only a field names gets its bookmark. `stanza format` and the editor write a written link in a reference field as its key.

<!-- keimeno: #s79zwndzjx -->
## B-426: Plain words for data in the editor

- size: S
- done: 2026-12-16

Release 0.7.0 should get authors to use data without needing to learn its model (product owner, 2026-12-16). The document editor uses the words of the model today: record type, data set, record, field. Where an author works on a page, use the words of the page: a table has columns and rows, a section has properties, a group of such sections is a list ("the list of requirements"), and the choice of what a column holds is "Values: number". The data editor and `stanza.yaml` keep the words of the model, and each place in the document editor that changes `stanza.yaml` says, in a short line, what it wrote there, so the model can be found and is never hidden. Go through the Properties tab, the hints, the messages and the commands, and write the words into `ux-principles`. Before B-411 and B-414, whose words follow it.

Built (ADR 0146): principle 19 of `ux-principles`, "The author's words, not the model's", with its rules, the words in use and why, chosen with the product owner after a review of the words of Word, Excel, Notion and Airtable. The Properties tab, the record hints, the toolbar, the editor's titles and the messages after Add property and Add properties to these sections use them. The data editor, `stanza.yaml`, the CLI and the messages of the checks keep the model's words.

<!-- keimeno: #r0pe4w4snq -->
## B-425: Title matter by default

- size: S
- done: 2026-12-16

Most documents have a title, so a new project starts with title matter rather than with none (product owner, 2026-12-16). Today the first document of a new project (ADR 0042) has no title on its page and no cover. The default stylesheet's default page template gets a title block with the title, the authors and the date, and the stylesheet gets a second template with a cover from the presets of ADR 0100 and the same title block, so a cover is chosen by choosing that template in the document's properties. This part does not wait for B-423. Once B-423 is built, a new document (ADR 0044) opens with the cursor in its title field, with "Title" as its placeholder. The example `plain-memo` shows the same. Existing projects keep their stylesheet; the check of B-429 tells them.

Decided in ADR 0144 with the product owner on 2026-12-16.

Built (ADRs 0144 and 0147): the default stylesheet has the styles `title` and `title-meta`, a title block with the title and the authors on `page`, and a template `page-cover` with the same title block and the classic cover, written with the edits of the style editor so that they are what Add title block and the preset write. The first document of a new project, and a new document without a type whose template has title matter, have no title heading, so the title is printed once. The cursor in the title field of a new document waits for B-423.

<!-- keimeno: #zdm08mxp3h -->
## B-429: Stylesheet check: a page template without title matter

- size: S
- done: 2026-12-16

A check of ADR 0130 at the level `warning`: a page template with neither a `title-block` nor a `cover` (ADRs 0019 and 0090), code `no-title-matter`, path `page-templates.<name>`, so the style editor shows it on the template. The message says that documents on this template show their title nowhere on the page, and the style editor offers "Add title block", with the title block of the default stylesheet (B-425), as it offers cover presets (ADR 0100). A letter has title matter too: its title is its subject line, which its title block shows as "Subject: …", so a letter template needs no exception (product owner, 2026-12-16). A template that is right without any, such as a form, can suppress the check with a reason, as a style does (ADR 0130); a short ADR refines ADR 0130 for `suppress` on a page template. Asked for by the product owner on 2026-12-16.

Decided in ADR 0144 with the product owner on 2026-12-16.

Built (ADRs 0144 and 0147): the stylesheet check `no-title-matter` at `page-templates.<name>`, `suppress` on a page template, and Add title block in the title block part of the Pages panel, which writes the title block and the styles it uses that the stylesheet lacks (`addTitleBlock` in `format`). The checks count the styles that page styles are based on as page styles, so the classic cover gives no warnings. This repository's docs and the test fixture suppress the check (their documents write their title as a heading), `imported-report` suppresses it on its unused template, and `risk-register` got a title block.

<!-- keimeno: #85kydxa78d -->
## B-405: Adding a field to a record in a section by typing

- size: S
- done: 2026-12-17

Asked for in test T-11 of the second acceptance test of 0.6.0, on 2026-12-12. Under a record heading, `-`  turns at once into the fields of the record (ADR 0137), so typing `deadline: 2027-03-01` reads as filling in a value, not as making a field, and nothing says that the line names no field until the cursor leaves it. Offer to add the field as the name is typed, for example when `:` ends a name that the record type does not have, with the hint "Add field deadline…" (ADR 0127). A proposal for the product owner to decide.

Built: the buttons under the properties of a section end with + New property, which adds an empty line that shows `name: value`; typed, the hint Add property offers it to the type (ADR 0148). Adding a line by typing `-`  under the list was turned down by the product owner on 2026-12-17: it would surprise authors.

<!-- keimeno: #8kc0xp5xm5 -->
## B-411: A table becomes data from its column menus, design and ADR first

- size: M
- done: 2026-12-17

GitHub issue #67, 2026-12-14; reworked on 2026-12-16 so that a table becomes data without the author asking for it (product owner, focus of release 0.7.0). A table becomes a data set only by hand today: a record type in `stanza.yaml` whose labels match the headers, `type="…"` in the table's annotation, and an entry of the catalogue. Create data set (ADR 0127) works on headings only.

The way in is what a table already offers. Each header cell of a table without a type gets a menu, with "Values: text ▾" (number, date, month, yes or no, a choice of…, a reference to…), "Required" and "Key". The first choice in it makes the table a data set at once, with defaults and no questions: a record type named after the caption, else the heading above, one field per column with the header as its label and the guessed type of every other column (guessed from all its values, as Add field guesses from one, with a choice when few values repeat in many rows), the first column as the key when its values are all there and all different, else a key column that the table does not show (B-430), and the set `{ source: '<document>#<table id>' }`. A line under the table says what was written to `stanza.yaml`, with Undo. From then on the table has what a typed table has: checked values, + Row with the next key (B-393), references to its rows (ADR 0121) and the Record section.

The same, all at once, is "Create data set" in the Properties tab of a table without a type, which shows the name, the fields and the key before it writes them, and offers a record type that exists when the headers are its labels, as Turn into a form does (ADR 0113). Both work in any document, also one that has a type, since a table's type travels in its annotation (ADR 0108). The ADR decides what a rich cell (ADR 0048) becomes, what a value that does not fit the guessed type does, and how names that are taken are made unique. Writing `stanza.yaml` and Undo as ADR 0127 has them, without the questions. Its words follow B-426.

Decided in ADR 0145 with the product owner on 2026-12-16.

Built (ADR 0145): a menu ▾ in each header cell of a top-level table without a type or form. Its first choice makes the table data at once with the defaults of `planTableData` in `format`: the name from the caption, else the heading above; a column of cells with more than a line is rich text; the first column is the ID when its values all have the form of a key (`R-12`) and are all different. Set column types…, in the menu and in the Properties tab of the table, shows the name, the type of each column, Required and the ID before it writes them. Its words follow ADR 0146: "Set column types", not "Create data set"; "Checkbox" and "Link to", not "yes or no" and "a reference to". Departures from the item, to be confirmed: the line with Undo is a VS Code notification, not a line under the table, since `stanza.yaml` is saved and Undo puts back both files. Set column types offers a record type that exists when the headers name its fields, by label or name, each a different one: "Each row is a" chooses it, and only the set of the table is written, named after the type. Until B-430, a table without an ID column gets Stanza's own key in a first column `key`, written at once so that the rows are records and not errors until a format; B-430 hides it and writes it last.

<!-- keimeno: #94m9yhba94 -->
## B-430: Hidden keys in a table of data, design and ADR first

- size: M
- depends-on: B-411
- done: 2026-12-17

A table of data needs a key for references to its rows (ADR 0121) and for + Row (B-393), but most tables that authors write have no column that they think of as one, so making the table data would add an "ID" column they never asked for. That column is the main cost of a data set over a plain table (product owner, 2026-12-16). Stanza already has a key for such tables: a type without a key field gets its own key, a column `key` that `stanza format --assign-ids` fills (ADR 0108). Hide that column in the editor and the DOCX, with "Show keys" in the column menu, which draws the keys in the left margin, per person; write a new own key on + Row and on paste of a row whose key the table has; write the column last rather than first, so the file and GitHub read as the table does. A key field the author writes, such as `R-12`, stays shown. Only the key is hidden: hiding other columns is what a view does (ADR 0111). Found while the ADR was written: a `hidden` setting on a key field is not needed, since a key the author writes is one they want to see.

Built (ADR 0145): the editor does not show the cells of the column `key` of a table whose type has no key field, and the cursor goes past them. The DOCX leaves the column out; the rows keep their bookmarks, which go by their place. A change that touches such a table gives each row whose key is empty or repeats one above it a new key, so + Row and a pasted row get theirs; text loaded from outside is left as it is. The column menu of such a table has Show keys or Hide keys, kept per person in the workspace state; on, the key of each row is drawn in the margin beside it. `stanza format`, and making a table data, write the column last, and move it there in a table that has it elsewhere. The Record section shows the key as ID. In the `@` list a row with Stanza's own key goes by the value of its first column shown, and a reference to it gets that text, not the key.

Decided in ADR 0145 with the product owner on 2026-12-16.

<!-- keimeno: #9z55pmymqf -->
## B-433: Typed tables need no entry in the catalogue

- size: M
- depends-on: B-411
- done: 2026-12-17

Decided in ADR 0151 with the product owner on 2026-12-17. A typed table names its set in its annotation: tables with `set="<name>"` are the set of that name, and the typed tables of one type without `set` are the set named after the type, as the documents of a type are one set (ADR 0109); the keys of a set differ across its tables. A view can show a set with `data: <name>`, the data editor lists it, and references to its rows work as before (ADR 0121). A set named both by `set` and in the catalogue is an error. Set column types (B-411) writes the type and no entry in `data`, and its Undo takes only the type back; when it gives a table a type that another table has (the choice of an existing type, left from B-411), it asks whether the rows join that set or are a set of their own, and writes `set="…"`, the document's name by default, for the latter. A check at the level `info` says which entries of the catalogue name a typed table that the annotation could name. Before B-430 and B-413 write more entries.

Built (ADR 0151): tables of one set are one data set of the kind `tables`, whose problems are shown at the row of the table they are in; the data editor reads "2 tables of the type X, in a, b". The default name of a set of their own comes from the document's title, as the webview does not know the file's path. The `actions` of the risk-register example name their set in the table and no longer in `stanza.yaml`.

<!-- keimeno: #wf7bjhdyvg -->
## B-434: Record types in files of their own

- size: M
- depends-on: B-433
- done: 2026-12-17

Decided in ADR 0151 with the product owner on 2026-12-17. A record type may be `types/<name>.yaml` next to `stanza.yaml`, with what an entry of `record-types` holds. Loading reads `types/` in the order of the names, reports a name in both places as an error at both, and a file whose name is no record name. Stanza writes a type it makes (Set column types, Create data set of ADR 0127) to its own file; the editors that change a type (Add field, the data editor, the Properties tab) write to the file it is in. `stanza new project` makes no `types/` until a type is made. After release 0.7.0.

Built (ADR 0151): `parseProject` takes the types of `types/`, which `loadProject` reads, and the problems of a type in its file are given at its file, with the path in it. The steps of a change go through `editProjectFiles`, which sends each to the file its type is in and writes a new type to a file of its own: Set column types, Create data set, Add property and the data editor use it. The data editor keeps a type file it changed unsaved, as a data file, and saves it with `stanza.yaml`; it makes no type. The document list commands and Edit styles read `types/` too. The `action` type of the risk-register example is `types/action.yaml`.

<!-- keimeno: #kdv3hv2h14 -->
## B-412: Hint: a table that looks like data

- size: XS
- depends-on: B-411, B-330
- done: 2026-12-17

The hint of ADR 0132 on a table without a type that has a header row and three or more rows: "Create data set…", which opens the Properties tab at the action of B-411, as ADR 0134 does for headings. Not on a table of two columns whose first column names fields, which is a form (ADR 0113), nor on a table in a cover. Part of GitHub issue #68.

Decided in ADR 0145 with the product owner on 2026-12-16.

Built (ADR 0145): the hint "Set column types…" on a top-level table without a type or form that has a header row, three rows or more and three columns or more. It opens Set column types in the Properties tab. A table of two columns gets no hint, since it may be a form, and the hint does not see the record types to tell; its column menus still make it data. A cover is not in the document, so it gets no hint.

<!-- keimeno: #sz9f6nmnxc -->
## B-427: Insert a table of a list from the project

- size: S
- done: 2026-12-17

A view (ADRs 0111 and 0120) shows the items of a list of the project as a table, but there is no button for one: an author must know the block. Add "Table from a list…" to the insert group of the top bar (ADR 0105), which lists the lists of the project by their plain names (B-426), with how many items each has, and inserts a view of the chosen one with its columns as they are, which the Properties tab then changes. This is where an author meets data from the other side: the list of risks from the risk sections, shown as a table in the summary.

Built: "Table from a list ▾" in the insert group of the top bar, and in the Insert menu when the group is folded, shown in a project with named lists. It lists each list a view can show (one the catalogue names, or a set named by its tables, ADR 0151) by its name with its number of rows, and inserts a view with `data: <name>` and the columns of its type, selected so that the Properties tab changes it. A list's name is the name of its set, as "Show all risks" uses it (ADR 0146).

<!-- keimeno: #ze32acragw -->
## B-204: Tables, column alignment

- size: S
- done: 2026-12-17

Tables, column alignment: a per-column alignment (`left`, `right`, `center`) as an attribute of the table in its annotation (ADR 0048), working in both forms of a table, not as per-cell formatting. Check first whether the dialect keeps the alignment markers of a GFM pipe table; if it does, those are the form to use. Compiled to the browser CSS and to the paragraph alignment in DOCX cells, centralised in the exporter. Numbers aligned right is the main use. Typed columns (item 207) can derive it from the type later, and a view (item 280) can set it. Added after the table discussion of 2026-11-13.

Built (ADR 0154): `align="…"` in the annotation of a table, a word per column (`left`, `center`, `right`, or `-` for the paragraph style), in both forms of a table; a count that is not the count of columns is reported. The markers of a pipe table (`:--`, `--:`, `:-:`) are read into it, and `stanza format` writes them as `align` with plain `---`; the warning `table-alignment-unsupported` is gone. A column of a number field of a typed table is right unless `align` says otherwise, in the editor and the build. The editor draws it with a class per table and rules per column; the DOCX aligns the paragraphs of each cell of the column, not its lists. The column menu has Align left, center and right, and Align as the style does, on every table with an ID, typed or not, and marks the one the column has.

<!-- keimeno: #7xjhtmhp5f -->
## B-423: Title matter written on the page, design and ADR first

- size: M
- done: 2026-12-17

Authors expect to write a title, the authors, a date and a version at the top of the first page, as in Word. In Stanza these are the document's properties (ADR 0007, ADR 0109), edited in the Properties tab at the first level of the path bar (ADRs 0080 and 0105), and the title block or the cover of the template shows them (ADRs 0019 and 0090), read-only in the editor. Few find it, so authors type a heading and a line "Author: …" into the body, which the template then shows a second time, and the values never reach the DOCX properties, the cover or the header. Proposal: the title matter is edited where it is drawn. The title block and the cover in the editor become editable in place: each token of an entry that names a property of the document (`title`, `authors`, `field:<name>`) is a field that the author types into, with the label of the property as its placeholder when it is empty ("Add authors"). Tab goes to the next field, and Enter or Down from the last one goes to the body. Authors and other lists are typed with commas. A value the build sets, such as `version` and the date of B-29, shows as such and cannot be typed. The file does not change form: the values stay in the front matter, and an edit is one undoable change to the buffer, so the draft, Apply and Cancel of ADR 0080 do not apply here; the Properties tab stays for every property, also the ones the template does not show. A template with neither a title block nor a cover gets no strip of its own in the editor: a new project has title matter by default (B-425), the style editor warns when a template has none (B-429), and the hint of B-428 points to the Properties tab. The ADR refines ADRs 0080 and 0090 and decides how text that does not come from a token is shown, how a property that two entries name is edited, and what the editor does with a token that names a property the document's type does not have. Asked for by the product owner on 2026-12-16 for release 0.7.0.

Decided in ADR 0143 with the product owner on 2026-12-16; the cover is edited in place too.

Built (ADR 0143): in the document editor, each token of the cover and the title block that names a property of the document (`title`, `authors`, `classification`, `field:<name>`) is a field to type into, with the property's label as its placeholder; empty entries are kept in the editor so that they can be filled, and left out of the build as before. A value the build or Word sets, such as the version or the page number, is drawn and cannot be typed. A field is written when the cursor leaves it, through the same edit as Apply in the Properties tab, so Undo takes it back as one step; Escape puts back what it had; Tab, Shift+Tab and Enter go from field to field, and Enter, Tab or Down from the last to the start of the body. A property shown twice follows what is typed in either, and a field keeps the focus and what is typed when the sheet is drawn again. A write from a field leaves a draft in the Properties tab as it is. The hints of B-424 and B-428 are items of their own.

<!-- keimeno: #pj0kp9qww1 -->
## B-424: Hint: typed title matter becomes the document's properties

- size: S
- depends-on: B-423, B-330
- done: 2026-12-17

Hint for authors who type the title matter anyway (ADR 0132). The first block of a document, when it is a level-1 heading or a short paragraph in a title or heading style and the document has no `title`, or one that is the same text: "Make this the document's title", which moves the text to `title` and removes the block where the template shows the title. Lines at the top in the form `Label: value`, as in "Author: J. Doe" or "Version 1.2", or a table of two such columns before the first heading: "Move to the document's properties", which sets the built-in properties they name (title, authors) and opens the Properties tab for the rest, with Add field as ADR 0134 has it for records. The Word import (B-346) lists the same in its report. The detectors run on the content that was written before (B-416) too.

Decided in ADR 0143 with the product owner on 2026-12-16; the cover is edited in place too.

Built (ADR 0143): the hint "Make this the document's title" on a first block that is a level 1 heading, or a paragraph in a style based on `title`, when the document has no title or the same one; using it sets the title and, where the template shows the title, takes the block out, as one edit and one step for Undo. The hint "Move to the document's properties" on `Label: value` lines at the top, after a typed title and before the first heading, whose labels name a property (title, author or authors, classification, and the project's fields by label or name); using it sets them and takes the lines out. The top blocks are read whichever of them was touched. Left for later: a table of two columns at the top, lines whose labels name no property (now the hint stops at the first, which stays), the Word import's report (B-346), and looking through what was written before (B-416).

<!-- keimeno: #9d5k0m0fc3 -->
## B-428: Hint: where the title is, when the template shows none

- size: XS
- depends-on: B-429, B-330
- done: 2026-12-17

In a document whose page template has neither a title block nor a cover, the hint of ADR 0132 on the first block says that the title and the other properties of the document are in the Properties tab, and opens it there, as ADR 0134 does. When that block looks like a title (B-424), the hint offers to move it into the properties instead. Not when the template suppresses the check of B-429, which says that its documents have no title matter on purpose. Dismissed per person, as other hints are.

Decided in ADR 0143 with the product owner on 2026-12-16; the cover is edited in place too.

Built (ADR 0143): in a document whose page template has no title matter and does not suppress `no-title-matter`, the hint "Title and properties…" on the first block opens the Properties tab at the document's title. Where the first block is a typed title, the hint of B-424 is offered instead.

<!-- keimeno: #xzt4pttz8z -->
## B-354: The Hints tab in the inspector

- size: M
- depends-on: B-330
- done: 2026-12-17

The Hints tab in the inspector, next to the Object, Review and Problems tabs (ADR 0105): the hints of item 330 for the whole document, grouped by kind (headings, lists, captions, references, alignment), each with its count. A hint shows its block and its context; choosing it goes to the block. Each can be applied or dismissed one by one, and a kind all at once, which is one step for Undo. The tab is where the list of item 352 lives, and where a document that comes from Word is cleaned up after the import (item 346). The tab shows a count, as the Problems tab does, and nothing when there are no hints. The ADR of item 330 decides whether hints are checks at the level `info`; if they are, this tab and the Problems tab must not both list them. Asked for by the product owner on 2026-12-09.

Built (ADR 0152): the Hints tab, after the Problems tab, lists every hint of the document, all detectors over all blocks, not only those touched in the session. It looks again 400 ms after an edit and when it is shown, never on each key, and draws its list only while it can be seen. Hints are grouped by kind in the editor's words (Headings, Title and properties, Tables that could have column types, Sections that could have properties, References), each group with its count, Apply all and Dismiss all; each hint with the first words of its block, which goes to it, and Apply (Open for one that opens the Properties tab) and Dismiss. Apply all applies from the end of the document, looking again after each, and sends one change, so one Undo takes it back. Dismissed hints are under Show dismissed, with Restore. The tab has the count of open hints and is hidden when there are none. `stanza hints` and the notice of new hints after an update are B-416.

<!-- keimeno: #c7fgd846an -->
## B-416: Suggestions for what was written before a feature existed

- size: M
- depends-on: B-354, B-412
- done: 2026-12-17

GitHub issue #68, 2026-12-14. The hints of ADR 0132 come only on a block that was typed, pasted or edited, so a document written before a release never gets the hints that release adds: tables that could be data sets, sections that could be records, typed numbers that could be references. The Hints tab of B-354 gets "Look through the document", which runs every detector over every block once and lists what it finds, grouped by kind, with Apply and Dismiss as for the other hints. `stanza hints <project>` prints the same for each document, so a whole project can be looked through after an update. When the extension is updated and a detector is new since the version that last opened the project, a document that has hints of the new kind says so once in the Hints tab ("New in 0.7.0: 3 tables could be data sets"), kept per person, as dismissals are, never in the project. Nothing changes the files until the author applies a hint. The detector for sections that could be records joins when B-414 is built.

Built (ADR 0152), on B-354: the Hints tab already lists every hint of a document, so it needs no "Look through the document". `stanza hints [project]` prints a line for each hint, `file:line: kind: label`, and how many, and exits 0; `--file` narrows it. Each kind of hint names the release it came in (`HINT_SINCE` in `core`): the headings, records, properties and typed references of 0.6.0, and the title matter and tables of 0.7.0. VS Code keeps, per person and document, the version that last said the new hints; a document kept before 0.7.0 counts as opened by 0.6.0. When a newer version opens a document that has hints of a newer kind, the Hints tab is marked until it is shown, and then says once "New in 0.7.0: Tables that could have column types (3)". The detector for sections that could be records joins with B-414.

<!-- keimeno: #1snpdnf0sw -->
## B-343: Style editor: show what the author should decide

- size: M
- done: 2026-12-17

Style editor: for each style family, show first the properties that an author is expected to decide, and put the rest under "more"; every property stays settable. For example, `page-break-before` is shown on a level-1 heading, the only heading where it is normally wanted, and is under "more" for other styles. Today every property of a family is shown in its group (`packages/vscode/src/webview/styles/groups.ts`). Builds on the groups by family of ADRs 0037 and 0038. Proposed 2026-12-09 after a look at research on how people use word processors.

Built (ADR 0155): the panel already shows what a style sets and what it inherits, and keeps the rest behind "+ Set a property" and "Show the N properties nobody sets". Of that rest, the properties that a family does not show first, by the table of ADR 0155, are now under More: the last group of + Set a property, and a link "More (n)" under the properties nobody sets, which keeps its place for the session. A property that is set or inherited is shown as before, wherever it is. Page break before is first on `heading-1` alone. Table, break and page styles show all of theirs.

<!-- keimeno: #fxty7b15ka -->
## B-391: A typed web address becomes a link

- size: S
- done: 2026-12-17

A web address typed in running text, such as `https://example.com`, stays plain text; it becomes a link only when made one by hand. Make it a link when the typing after it ends it (a space or Enter), with one Ctrl+Z to take it back, as the other typing shortcuts do (ADR 0023). Asked for in test T-12 of the acceptance test of 0.6.0, on 2026-12-11.

Built: a typing shortcut of ADR 0128. An address that starts with `http://`, `https://` or `www.` (which gets `https://`) and has a host with a dot, or `localhost`, becomes a link when a space or Enter ends it, after a space, a bracket or the start of the block. The punctuation after it, and a closing bracket it did not open, stay outside. Not in code, and not on text that is a link already. The address is an edit of its own before the link, so one Ctrl+Z takes the link back, and Backspace straight after does too.

<!-- keimeno: #ew7bmb0kcz -->
## B-418: Ctrl and the mouse wheel zoom the page

- size: XS
- done: 2026-12-17

GitHub issue #45, 2026-12-09. Ctrl and the mouse wheel, and a pinch on a touchpad, which the webview gets as the same event, zoom the page by the steps of Zoom In and Zoom Out (ADR 0106), in place of VS Code's zoom of the window, which the webview does not get. ADR 0106 has commands only; a short ADR refines it.

Built (ADR 0156): Ctrl and the wheel over the desk of the document editor, and a pinch, which the webview gets the same way, zoom the page by the steps of Zoom In and Zoom Out and keep VS Code's window as it is. A notch of a mouse wheel is one step; the small deltas of a pinch add up to a step every 50 pixels; one event takes at most one step. The point under the pointer stays where it is. Outside the desk, Ctrl and the wheel do as before.

<!-- keimeno: #3yyzaez3dz -->
## B-125: Editor, references to other documents

- size: M
- done: 2026-12-17

Editor, references to other documents (ADR 0073): the list of headings of "make a reference" (item 118) and of the `@` shorthand (item 120) also offers the headings of the other documents of the project, the current document first and each group marked with its document. The extension host sends them to the webview, as it does the used IDs, and again when a document changes. Added with item 31.

Built (ADR 0073): the host sends the headings of the other documents of the project, with their numbers, each document named by its title or else its path, and again when they change. Make reference and `@` list them after the headings of this document, a group per document in the order of the project, under "This document" and each title; a search keeps the documents with a match, and when nothing matches everything is listed. A heading of another document gets the same `#id` reference. Figures and tables of other documents are not offered: their computed text (ADR 0102) is for later.

<!-- keimeno: #24tf95qzy4 -->
## B-308: The test "applies to the stylesheets of the example projects"

- size: S
- done: 2026-12-17

Important, not urgent (product owner, 2026-12-05): the test "applies to the stylesheets of the example projects" in `packages/format/src/cover-presets.test.ts` takes 4 to 6 seconds alone and timed out at 30 seconds once in `npm run check`, when all test files run in parallel; the next run passed. Find out why it is slow (it applies every preset to every example stylesheet) and make it fast, or else give it a longer timeout, so that `npm run check` does not fail at random.

Built: it was slow because each edit of a stylesheet checks the whole stylesheet before and after it, and a preset makes about a dozen edits, each checking again the text the one before had just checked. The edits of `format` now keep the errors of the last two texts they checked, which takes about a third off; and the test is one test per example stylesheet, each under half a second, so none comes near the timeout when all files run at once. Before: 3.3 s in one test; after: about 2.1 s in eight.

<!-- keimeno: #bx4rc7evty -->
## B-29: Build info: version, date, and revision from Git

- size: S
- done: 2026-12-17

Build info: version, date, and revision from Git (tag, commit date, draft marker), with overrides from the project file and CLI flags, feeding the header and cover tokens. Low priority: tokens stay empty until then.

Built (ADR 0153): the token `version`, and a new token `date`, of headers, footers, covers and title blocks. The version is `--doc-version` on `stanza build`, else `version` in the front matter, else from Git: the tag on the commit without its `v` when the project's files have no changes, else the last tag before it and " draft", else "draft"; only tags that start with a digit, or `v` and a digit, count. The date is `--date`, else the date of the commit in UTC, in the stylesheet's date pattern; never the clock. The command line reads Git with `git`, export on save and Push for Review with VS Code's Git, and the document editor draws both as the build would. The tags before the commit come from the first 1000 commits in VS Code.

<!-- keimeno: #pxzw62tv0v -->
## B-53: VS Code commands in the Command Palette

- size: S
- done: 2026-12-17

VS Code commands in the Command Palette: build the project (one DOCX per document into `build/`), export the current document to DOCX, validate, format, and assign IDs, with their results in the Problems panel or an output channel. Export on save moved to item 65. The exporter and the command line exist already (items 16 and 26); this makes them available without a terminal. Low priority.

Built: "Stanza: Format" and "Stanza: Assign IDs" on the document in front, which change its open text as one edit that is not saved and that Undo takes back, and write nothing to the disk; "Stanza: Build Project", which offers to save the project's changed files first and writes one DOCX per document into `build/`, with the build's diagnostics in the Stanza output channel; and "Stanza: Validate Project", which refreshes the Problems panel and says how many errors and warnings it found. Export DOCX was there already (item 271). The refusals that say "Format the document first (Stanza: Format)" now name a command that exists.

<!-- keimeno: #f77t59nnz4 -->
## B-213: The author in the DOCX file properties

- size: XS
- done: 2026-12-17

The author in the DOCX file properties: the exporter leaves `dc:creator` as "Un-named". Write the authors from the document metadata, joined, or nothing when there are none; deterministic, like the rest of the output. Found in the spike of item 203, 2026-11-21.

Built: the core properties get the authors joined with "; " as before, and an empty creator and last modified by when there are none, where the docx library wrote "Un-named".

<!-- keimeno: #qs6r7rcv9b -->
## B-422: The guide on a `stanza` command that points at a missing checkout

- size: XS
- done: 2026-12-17

GitHub issue #69, 2026-12-14. After `npm link --workspace @stanza/cli`, moving or removing the checkout leaves a `stanza` command that fails with Node's `MODULE_NOT_FOUND`, before Stanza runs, so Stanza cannot explain it. Add to the README's install section how to see where the global link points (`npm ls -g @stanza/cli`), how to tell a missing checkout from one that is not built (`packages/cli/dist/main.js` missing), and how to remove the link (`npm rm -g @stanza/cli`) and link a built checkout again.

Built: a paragraph and three steps in the README's section on the command line: what the error looks like, `npm ls -g @stanza/cli` to see where the link points, how to tell a missing checkout from one that is not built, and `npm rm -g @stanza/cli` with `npm link --workspace @stanza/cli` to link a built checkout again.

<!-- keimeno: #3bgaf4bn1t -->
## B-432: Docs that merge without conflicts

- size: S
- done: 2026-12-17

Every pull request conflicted with every other in `backlog-done`, the priorities and the ADR index, and two pull requests took the same ADR number. Decided in ADR 0150 with the product owner on 2026-12-17: a done item stays in place until the release moves it to the release notes (`scripts/release-notes.mjs`), the priorities do not say what is done, the ADR index is not written into its file (a view with `written: false`), and ADR numbers that clash are caught by the checks and renumbered by `scripts/adr-renumber.mjs`.

<!-- keimeno: #ntvwen8dhv -->
## B-420: Notes and warnings, design and ADR first

- size: M
- done: 2026-12-18

GitHub issue #43, 2026-12-08. Authors want a paragraph or two set apart in a frame: a note, a warning, an important point. Today they use a table of one cell, which is a table to the lists of tables and the references. GitHub's alerts are the form to use, since they read as a note on GitHub and as a quote anywhere else: `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`, followed by paragraphs and lists. A block quote is not part of the dialect today (`blockquote-unsupported`). The stylesheet gets a frame style per kind (border, background, padding, and a label such as "Warning" with its own text style), which is the box that ADR 0006 left for later in place of paragraph borders. DOCX: a table of one cell in a table style of its own, kept out of the list of tables and with its rows kept whole, or paragraph borders and shading; a spike in Word decides. The ADR also decides whether a plain block quote, with no kind, comes with it, and the editor command. Asked for by the product owner.

Built in part (ADR 0157): the file, the editor and the checks. A GitHub alert, `> [!NOTE]`, TIP, IMPORTANT, WARNING or CAUTION in any case, at the top level is a note: a block of its own with its kind, its paragraphs and lists, and an ID and a style from its annotation; `stanza format` writes it as an alert with the kind in capitals. Another block in it is reported (`note-content`) and kept after it; a quote that is no alert stays unsupported. In the editor a note is a frame with its label; typing `>` and a space at the start of a paragraph offers the five kinds, Note first, and Enter, Tab or a click makes the note, as one step for Undo, while typing on or Escape keeps `>` . Insert has Note, and the Properties tab has the kind of the note the cursor is in. Its paragraphs and lists are checked as those of a cell. The spike in Word (T-22, `spike-findings`) chose a table of one cell. Built with it: `note-styles` in the stylesheet, a style per kind with a `border` all round, a `background`, `padding`, `space-after`, the `label` that heads the note, which is also its name in the editor, a `label-style` and a `paragraph-style`. A kind without a style is drawn with `note`, keeping its own word, and a stylesheet without `note` has a built-in grey one; the default stylesheet of a new project has all five, each in its own colour. In the DOCX a note is a table of one cell in a table style of its own (`WarningFrame`, "Warning frame"), with its row kept whole and no caption, so it is no table to the lists and references; the frame style repeats the look of the note's paragraph style, which Word and LibreOffice otherwise take from the document defaults in a table. The editor draws each kind's frame and label from its style. Left for B-435: note styles in the style editor.

<!-- keimeno: #yw97p198fg -->
## B-161: Glossary of referenceable terms

- size: M
- done: 2026-12-18

Glossary of referenceable terms, refined on 2026-12-16 with GitHub issue #44. A glossary is a data set of a record type that the project marks as its glossary: a term, its definition (rich text) and other forms, in a table (B-411) or in sections (B-413), so it needs no model of its own. In the editor: "Add to glossary" on a selection adds a record with the selected text as its term and puts the cursor in its definition; the definition of a term shows on hover and in the Properties tab. A use of a term is a reference to its record (ADR 0121), so it goes to the definition, and B-408 can show its text. Making links of the uses automatically, and checks of deprecated forms, are B-147; an index of the pages where terms are used is for later, after page numbers of targets (B-377).

22-12-2026: what is the work in this?

23-12-2026: None left: built in ADR 0158 and ADR 0159 (pull requests #106 and #108) and checked in the acceptance test of 0.7.0, so it is done.

<!-- keimeno: #ebw8tym6e1 -->
## B-436: The version of a build counts the build output as a change

- size: XS
- depends-on: B-29
- done: 2026-12-20

T-05: after `git tag v1.0` the header showed "1.0 draft", not "1.0". The version is the tag only when the project's files have no changes (ADR 0153), and `git status` counted the folder `build/` that the first build wrote, untracked. Leave the output folder out of the check, and have a new project ignore it in a `.gitignore`.

Built: the command line asks `git status` with the output folder excluded, and the editor's Git leaves out the changes under it, so a tagged commit builds as its tag however often it is built. `stanza new project` and Stanza: New Project write a `.gitignore` with `build/` when the folder has none.

<!-- keimeno: #7yneqp3vdb -->
## B-437: Typing in the fields of the title block and the cover does nothing

- size: S
- depends-on: B-423
- done: 2026-12-20

T-01 and T-02: a click on the title of the title block or the cover marks it, but what is typed does not appear. The fields of ADR 0143 take no keys in the editor as built.

Built: the sheet is drawn before the project is ready, and its fields kept `contenteditable="false"` from then on; they now open when the document can be edited. A field also stays open while the write of the one before it is on its way to the host, and what is typed in it is written when the answer comes, so a quick Tab loses nothing.

<!-- keimeno: #dzx5zs9y42 -->
## B-438: Uses of a term are plain text in the DOCX

- size: S
- depends-on: B-161
- done: 2026-12-20

T-26: in Word, the uses of a term in a document with a glossary are plain text, not links to its row of the glossary (ADR 0158).

Built: Contents ▸ Glossary inserts the glossary without an ID, and the build gave bookmarks only to the rows of a glossary with one, so each use, whose list is in the terms document that is not built, became plain text. A glossary without an ID now gets one for the build that no block of the document has.

<!-- keimeno: #k42f4tf71v -->
## B-439: A key typed in a field becomes a link before it is finished

- size: S
- depends-on: B-410
- done: 2026-12-20

T-14: typing B-207 into Depends on made "B-2" a link at once, as B-2 is an item, and put the cursor at the start of the field. A key typed in a field becomes a link when the word is done, at a comma, a space or when the cursor leaves it, and the cursor stays where it was.

Built: the key that the cursor is in or at the end of is not drawn as a link, so it becomes one at a comma, a space, or when the cursor leaves it, and nothing changes under the cursor while it is typed. The jump of the cursor did not happen in a browser outside VS Code; it came with the link drawn under it, which is now not done.

<!-- keimeno: #r8aqxxvsh6 -->
## B-440: No paragraph after a table at the end of the document

- size: S
- done: 2026-12-20

T-07: after a table that ends the document, the cursor stands to its right but typing there does nothing; only `#` adds a caption. Typing after the last table adds a paragraph. The label "Table 1: " of a caption could also be deleted with the block left a caption; deleting it should make the block a paragraph.

Built: ProseMirror's gap cursor put typed text into the first block that holds text, which after a table is its caption, so text typed after the last table became "Table 1. …". Typing and Enter at the gap cursor now make a paragraph; a caption is added with Add caption. Backspace at the start of a caption makes it a paragraph with its text, after or before its block, since its label is drawn and not typed.

<!-- keimeno: #b0mexa8afd -->
## B-441: Undo of a column type leaves the file in `types/`

- size: XS
- depends-on: B-434
- done: 2026-12-20

T-06: Undo after a table became data took back the table but left `types/<name>.yaml`, so choosing a type again made a second file with another name. Undo removes the file that the step wrote.

Built: Undo in the notification removed the file already, but it had no test, and the notification goes out of sight after a few seconds; Ctrl+Z then takes back only the document. A type that nothing uses is now no taken name: making a table data again gives it the same name and writes its file again, and Undo puts back what was there. The host checks that nothing in the project uses it (`recordTypeUses`).

<!-- keimeno: #7h51mcfyst -->
## B-442: The Properties tab of a note offers what does not apply

- size: S
- depends-on: B-420
- done: 2026-12-20

T-11: in a note, the Properties tab has a Style section and the toolbar a Paragraph menu whose choices do nothing. A code block in a list in a note is reported as not allowed in a table. Show only what applies in a note, and name the note in the message.

Built: the editor's context says when the cursor is in a note. There the block menu of the toolbar shows "Note" and cannot be opened, the Properties tab has no Style section for the paragraph, and Code block is refused, as a note holds paragraphs and lists only. The check of a block in a note says "A note holds paragraphs and lists, not code blocks." and "A block in a note takes the style of the note and has no ID.", with the code it had.

<!-- keimeno: #ppcv8c9ev7 -->
## B-443: The model's words left in the editor

- size: XS
- depends-on: B-426
- done: 2026-12-20

T-18: views in the Properties tab still say record and field, the path bar shows `recordField` and `recordChoice`, and the document's properties say "Known fields not set". Use the words of ADR 0146.

Built: the Properties tab of a view says "Table of", "Columns", "Grid: a row each", "Key-value: one row", "Filter: show the rows with", and the view is "Table" in its heading and the path bar; its source reads "A table of actions, drawn from its rows. Change a row where it is written to change it." The path bar names a line of properties by its property, and the list of them "properties". The document's properties say "More properties" for the ones not set.

<!-- keimeno: #aka43j1yfm -->
## B-444: The notification of Build Project does not go away

- size: XS
- depends-on: B-53
- done: 2026-12-20

T-13: after Stanza: Build Project in a project whose documents refer to each other, the notification of the build stayed. In T-20 it went.

Built: the build waited inside its progress for the answer to the message that said what it built, so the progress stayed until that message was answered, and a message that VS Code hides after a while is never answered. The progress now ends with the build, and the message comes after it.

<!-- keimeno: #mv7smfjwt3 -->
## B-445: The Hints tab does not come back after Undo

- size: XS
- depends-on: B-354
- done: 2026-12-20

T-15: after Apply all the Hints tab goes, as it has no hints left, but Undo puts the blocks back without the tab.

Built: VS Code's Undo comes to the webview as text from outside, which did not look at the hints again until the next edit. The webview now looks at the hints when such a text comes in, so the tab comes back with the blocks.

<!-- keimeno: #q0508w8cb4 -->
## B-446: + Column on a table of data adds a property to its type

- size: S
- depends-on: B-411
- done: 2026-12-20

T-10: on a table with a type, + Column added a column that the type does not have, and the Properties tab has no visible way to add a property. When the table is the only use of its type, + Column adds a property to the type, as one step for Undo; when other tables or sections use it, a dialog says how many and offers to add it to the type or to cancel. The Properties tab of such a table gets Add property. Refines ADR 0145.

Built (ADR 0160): + Column on a table of data asks the host, which adds the property "New column" to the type after the column at the cursor and the column to the table, with Undo for both. When other tables, forms, sections or files of data use the type, a dialog asks first. The Row section of the Properties tab has + Column, which adds it after the last property.

<!-- keimeno: #24k5nq2szx -->
## B-447: Show keys in the Properties tab

- size: XS
- depends-on: B-430
- done: 2026-12-20

T-06: Show keys is in the column menu, among the types of the column, where it was hard to find; the Properties tab of the table is where it was looked for. Move it there.

Built: ADR 0161 (proposed), which refines ADR 0145. Show keys is a checkbox in the Row section of the Properties tab, for a table of data whose type has no key of its own, with the cursor in any row of it. It is no longer in the column menu, which keeps the alignment of the column. It is still kept per person, by the host.

<!-- keimeno: #49gg1rwgwv -->
## B-448: One Table menu in the toolbar

- size: XS
- depends-on: B-427
- done: 2026-12-20

T-09: the toolbar has Table and, under Insert, Table from a list. Make one menu, Table ▾, with Empty table and From a list….

Built: the insert group starts with one menu, Table ▾. It offers Empty table, then the lists of the project under the heading From a list, each by its name and number of rows. In a project without lists, From a list… is in the menu, disabled, with its reason. When the insert group is folded, the Insert menu offers Empty table and, as before, the lists.

<!-- keimeno: #qkycv853pe -->
## B-449: The `@` list grouped by document and kind

- size: S
- depends-on: B-125
- done: 2026-12-20

T-13: the list of `@` shows the documents, sections, tables and rows of the project at one level, which makes it long. Group the targets under their document, and rows under their table.

Built: the list has two levels. Each document, and the terms, have a heading of their own; in this document, the headings, figures and tables are one group and the rows of each table another, indented under "This document". A table's rows are a group of their own, named by the table's number and caption, or by its record type when it has none; before, the rows of all tables of a type were one group. The headings of the groups are drawn smaller and dimmer than the targets, so they no longer look like targets. Typing still filters the list, and the arrows go from target to target over the headings.

<!-- keimeno: #z55rs1aky2 -->
## B-450: A term shows its definition, and is defined where it is used

- size: S
- depends-on: B-161
- done: 2026-12-20

T-24 and T-25: pointing at a use of a term shows the link, not the definition, which is only in the Properties tab. Show the term and its definition on hover. Define term asks for a short definition in place and stays in the document, rather than opening the terms document.

Built: Proposed ADR 0163. The hover of a use of a term said only how to follow the link, because that hint replaced the title with the definition; now the term and its definition come first and the hint after them. Define term, for a list in the terms document or for none yet, opens a small field under the selected term for a short definition on one line. Enter adds the term with it to the terms document, or makes that document, and the author stays in the document; Escape gives it up. The message after it offers Undo and Open.

<!-- keimeno: #y7apcf22zf -->
## B-451: A glossary that looks like one

- size: XS
- depends-on: B-161
- done: 2026-12-20

T-25: the glossary is drawn as a plain table. Give the default stylesheet a glossary style: terms in bold, no grid, the definition beside or under the term.

Built: Proposed ADR 0162. A glossary with no table style of its own takes the table style `glossary` when the stylesheet has one, else `table`, in the editor, the build and the list of where styles are used. The term of each row is strong. The default stylesheet, and so a new project, has a `glossary` style with no lines and a bold header row without shading; the definition is beside the term.

<!-- keimeno: #4ad3fda5ga -->
## B-452: The column menu opens upward near the bottom of the screen

- size: XS
- depends-on: B-411
- done: 2026-12-20

T-07: the menu ▾ of a header cell near the bottom of the window opens below it, out of sight. Open it upward when there is no room below.

Built: the menu is measured once it is shown. It opens under the button when it fits there, and above it when it does not and there is more room above. It stays inside the window from side to side. A menu taller than the window starts at its top and scrolls.

<!-- keimeno: #fhe7trpzy8 -->
## B-454: A level 1 heading becomes the title where the template shows none

- size: XS
- depends-on: B-424, B-428
- done: 2026-12-20

T-03: in a document whose template shows no title, a level 1 heading at the top that differs from the document's title gets no hint, and "Title and properties…" opens an empty form. Offer "Make this the document's title" there too, which sets the title and keeps the heading, as the template shows no other.

Built (ADR 0164, proposed): where the page template shows no title, the hint "Make this the document's title" is offered on a level 1 heading at the top also when the document has another title. Its reason names that title. Using it sets the title and keeps the heading; "Title and properties…" is not offered on the block then. Where the template shows the title, a heading that differs from it still gets no hint.

<!-- keimeno: #5p9tqe5xbm -->
## B-455: The acceptance test of 0.7.0, its own faults

- size: XS
- done: 2026-12-20

T-03 starts from a document whose title differs from the heading, so the hint it tests cannot appear; T-08 expects `stanza format` to rewrite `---:`, which it keeps as the author wrote it (product owner, 2026-12-20); T-16 opens a folder that `npm run uat` does not make; T-20 has no step that gives the project a problem for Show Problems. Fix the steps, and make Setup give a project that looks last opened with 0.6.0.

Built: T-03 makes the document with the title "Pump test" and types the same heading as its first block, so the hint can show. T-08 expects Stanza: Format to keep `---:`. Setup copies `risk-register` to `old-risk-register-` and the time of the run. VS Code keeps in the workspace's state which version last said a document's new hints, and a document with no record counts as opened by 0.6.0, so a folder with a new name each run always looks last opened with 0.6.0; T-16 opens it. T-20 breaks a link in the text before Validate Project, so Show Problems has an error to show.

<!-- keimeno: #qfvz2a9957 -->
## B-453: Pinch zoom is smooth, also on a touchscreen

- size: S
- depends-on: B-418
- done: 2026-12-21

T-17: pinching on a touchpad zooms by steps and late; on a touchscreen it does nothing. Follow the pinch as it moves, and settle on a step when it ends.

Design: the page follows the fingers, on a touchpad and on a touchscreen, about the point between them (principle 16), as image viewers and browsers do (principle 9). It stops following at 50% and 200%, the ends of the steps. The status bar shows the zoom as it changes. When the pinch ends it settles on the nearest step, which the status bar then shows; a notch of the wheel still takes one step. Nothing is written to a file: the zoom is kept per person, as before (principle 17). The keyboard keeps Zoom In, Zoom Out and Reset Zoom. ADR 0169, proposed.

Built: a pinch on a touchpad, Ctrl and the wheel in events under 50 pixels, scales the page by e^(−delta/100) per event, about the pointer; two fingers on a touchscreen scale it by how far apart they are, about the point between them. The page follows between 50% and 200%, and settles on the nearest step 200 ms after the last event of a touchpad, or when a finger is lifted. A notch of the wheel still takes one step. The desk has `touch-action: pan-x pan-y`, so the browser does not zoom it. In `view.ts` (`wheelZoom`, `nearestStep`, `clampPinch`, and `follow` and `settle` on the zoom) and `main.ts`.

<!-- keimeno: #bc6t10gcrb -->
## B-456: An architect and a UX designer

- size: S
- done: 2026-12-21

Two roles as Claude skills (ADR 0165): an architect who turns the backlog items of a release into tasks per component and keeps the contracts between them, and a UX designer who designs each change to the interface against `ux-principles` before it is built. The task backlog of a release is a document of the type `task-backlog`.

Built: the skills `.claude/skills/architect` and `.claude/skills/ux-designer`; the types `task` and `task-backlog` in `docs/stanza.yaml`, a task backlog per component and release with an overview view across them; and CLAUDE.md naming the roles.

<!-- keimeno: #1fxzja0fmj -->
## B-459: Enter and buttons in a table, ADR first

- size: M
- done: 2026-12-21

Tables work like lists and the properties of a record (ADR 0166, accepted 2026-12-21): "+ Row", "+ Column" and "+ Caption" under a table while the cursor is in it; Enter in a cell goes to the next row and adds one at the end, at once in a cell of text alone, and from an empty paragraph in a cell of rich text, as in a list; Enter in an empty row leaves the table, to a caption below it or the paragraph after; Enter in an empty caption removes it; an empty row goes when the cursor leaves it. Asked for by the product owner on 2026-12-21.

Design: the buttons are the record section's buttons in look and place (principle 18), shown only while the cursor is in the table so the page reads as the document (principle 11). Their titles say they add at the end ("Add a row at the end", "Add a column at the end", "Add a caption"), since the Table menu adds after the cursor; on a table of data "+ Column" keeps the title of ADR 0160. Each is a button in the tab order after the table, and a screen reader announces it by its title (principle 15). Removing an empty row is a change the author sees as it happens, at the cursor, and Undo brings it back (principle 17). Enter does not make an empty caption: a table caption is drawn above the table by default, and an empty one would renumber the tables after it while the cursor passed.

Built: `table-enter.ts` in the editor. Enter goes down a row in the same column, at once in a column of a table of data whose property is not rich text, and from an empty paragraph in a cell of rich text, which it removes when the cell has more; from the last row it adds a row as + Row does, in one change. Enter in an empty row removes it, unless it is the only body row, and leaves the table, to a caption below or to the paragraph after it, made when there is none. A form adds no row and is left from its last. Enter in an empty caption of a table removes it. An empty row goes when the cursor leaves it, in a change appended to the one that moved the cursor. A row is empty when no cell but the key column holds text or a picture. The buttons are a widget under the table at the cursor, in the look of the record section's; + Column on a table of data asks the host to add the property after the last one (`add-table-column`).

<!-- keimeno: #wt8bfxa9cc -->
## B-258: What the Command Palette should do for styles

- size: XS
- done: 2026-12-21

To reassess, low priority (product owner, 2026-12-03): what the Command Palette should do for styles. ADR 0105 asks for an entry per paragraph style, "Stanza: Apply Style › Note", so that people can bind their own keys in VS Code, with no default keys for project styles. The Command Palette only lists commands fixed in the package.json of the extension, so it cannot list the styles of a project one by one. One "Apply Style…" command with a list of the styles, which takes a style name as its argument for a key binding, is the nearest that VS Code allows.

Built: as ADR 0168 decides. Stanza: Apply Style… and Stanza: Apply Character Style… list the styles of their family, by label, in the stylesheet of the editor in front (the webview tells the host its styles, `styles-shown`), and apply the one chosen (`apply-style`), as the block list and the Character style menu do. Each takes a style name, or a label, as the argument of a key binding; an unknown one is named in a warning and changes nothing. In `host/style-commands.ts`.

<!-- keimeno: #fef7463psj -->
## B-461: A Properties tab that shows first what the selection is

- size: M
- depends-on: B-459
- done: 2026-12-23

An author found the Properties tab too crowded to find what they needed, and the product owner agreed (2026-12-21). The tab draws up to 18 sections in one fixed order. The style comes first and what the selection holds comes later. Sections with nothing to say take as much room as those that do. Character styles can be applied only there. Not found by the acceptance test, but part of 0.7.0 (product owner, 2026-12-21).

Design: `design-properties-tab`. Every selection gets three bands: the way up on one line, then a First band with the node's problems and what it holds, then More (n) with the rest, as in the style editor (ADR 0155). Checks become "Problems here", drawn only when there is a problem. The Hint section goes. Appearance moves under More, and Edit style moves next to the style. Character styles get a menu in the top bar and a command each. Stanza: Show Properties (`Alt+Enter`) opens the tab from the keyboard. Agreed with the product owner on 2026-12-21, character styles included, and recorded in ADR 0167.

Built: in three parts. (a) `object-tab.ts` draws the way up on one line, the First band by the kind of selection (`firstKeys`), and More (n); each First-band heading folds its section, kept per person in the webview state; More opens for a refused mark and for a hint's action under it. "Problems here" replaces Checks; the Hint section is gone; Edit style is next to the style; Reference is one line, with the Bookmark under More. A selected figure or view without a caption has "+ Caption" under it, as a table has, and Caption is under More for all three (ADR 0170). (b) The top bar has `Aa ▾`, the Character style menu, after Link (ADR 0171), and the commands Stanza: Apply Style… and Stanza: Apply Character Style… (ADR 0168). (c) Stanza: Show Properties, on Alt+Enter while a Stanza editor is in front, opens the Properties tab with the focus on the first control of its First band; Escape there puts the focus back in the text.

<!-- keimeno: #z8f83b71se -->
## B-467: The data editor can edit or remove another record than the one shown

- size: S
- done: 2026-12-23

The page named a record of an owned data file by its place. When R-001 was removed and R-002 changed before the list was drawn again, the change went into R-003, with no message: about half a second in a project as large as `docs`. A removal that waited for Keep the change also passed to the next record when another program took a record out. Not found by the acceptance test, but while writing the contract principles; it was there in 0.6.0, and was reproduced on 2026-12-23.

Built: an edit and a removal name the record by its key, with its place and the count of records for a record whose key is missing or not its own. The host finds it in the file as it is by then, and refuses with a message when it is gone or cannot be told apart. The selection and a removal that waits stay with their record when others come or go. The tests cover it; by hand it is a matter of being quick.

<!-- keimeno: #zh2fzea5xk -->
## B-460: Space to fill in, in a table

- size: M
- done: 2026-12-23

A cell marked as space to fill in by hand, such as the signature rows of a sign-off table: not empty, so it is kept (B-459) and passes the checks, drawn in the editor as a light area and in the DOCX as the cell with its height. How it is written, and whether it is a style of cell or a mark, needs an ADR first. Named by the product owner on 2026-12-21.

Design: who and when: an author writes a sign-off table, or a list of attendees, whose cells are meant to be filled in on paper. Where: the column menu of the table (ADR 0145), next to Align, because it is about a column, as alignment is (principle 1); a sign-off table is set up once, so a menu is near enough (principle 5). It writes `fill="- - by-hand by-hand"` in the table's annotation, which the author sees in the file (principle 17). The words: the menu entry "Space to fill in", checked or not, with the tooltip "Leave the empty cells of this column to be filled in by hand, as for a signature." In each state: an empty cell of such a column is a light area, as tall as the table style's `fill-height`, with no placeholder text, so it does not look like text to delete (principle 4); a screen reader reads it as "To fill in by hand". A cell of the column with text in it is an ordinary cell. The header row never is. The keys: the column menu is reached as it is today; Enter in a row of such cells goes down a row and does not leave the table (ADR 0166). Not allowed: a single cell to fill in, in a column that is not; and a line or a box drawn by Stanza in the cell, which would be direct formatting; the table style's borders draw that. ADR 0172, accepted on 2026-12-23.

Built: as ADR 0172 decides. `fill="- - by-hand"` in a table's annotation is read and written by `format`, in both forms of a table; a word that is not `by-hand` or `-`, or a count that is not the count of columns, is reported. In `core`, `Table.fill`, `isSpaceToFill`, and `byHand` on a record, whose required check then passes; a column to fill in needs no field while it is empty. The table style's `fill-height`, 28 pt by default, gives a row with space to fill in its least height in the DOCX and in the CSS; the style editor and the Appearance section show it. In the editor, an empty body cell of such a column is a light area with the label "To fill in by hand", a row of them is not empty for B-459, and the column menu has "Space to fill in" (`set-column-fill`). T-32 tests it by hand.

<!-- keimeno: #0yfa7vjap0 -->
## B-209: Revision history table from Git

- size: M
- depends-on: B-29
- done: 2026-12-23

Revision history table from Git: version, date and change, taken from the tags of the repository and their messages (or from a file in the project), as a typed table, so that nobody types it by hand and a tagged revision reproduces it. The date is the date of the tag, never the clock. Depends on item 29 (build info) and items 207 and 280. ADR first. Added after the table discussion of 2026-11-13.

Design: who and when: an author who wants a revision history at the front of a document, kept in step with the releases. Where: a view, as any table drawn from data (principle 1): the author writes ` ```stanza-view ` with `data: revisions`, and the menus get no new entry. It is drawn read-only, with the version, date and change columns named "Version", "Date" and "Change", and its rows link to nothing, as they are not in the project. In each state: in Git with tags, the rows; with none, the empty table and the note "No revisions: the project has no version tags in Git."; while Git is read, the view as last drawn. The keys: as for any view. Nothing is written to a file (principle 17); to change a row, the author changes the tag's message in Git. ADR 0173, accepted on 2026-12-23.

Built: as ADR 0173 decides. When a document has a view with `data: revisions` and the project has no set of that name, loading the project asks its storage for the tags of Git (`versionTags`, a new optional method of the storage port) and makes the set `revisions`, of the type Revision, with `revisionRecords` in `core`. The command line and the extension host both run `git for-each-ref --merged=HEAD` on the project's folder (`VERSION_TAG_ARGS`, `parseVersionTags`), so only the tags in the history of the commit built count, and an annotated tag gives its own date and message. A view of the revisions never has its rows written in the file. Outside Git, or with no version tag, the set is empty and a note says so. T-33 tests it by hand.

<!-- keimeno: #t99bew78t8 -->
## B-468: A copied record loses the names of its properties

- size: XS
- done: 2026-12-24

Copying a section with properties and pasting it, in the same document or another, wrote the values of typed properties without their names: `- 3` where `- number: 3` was copied. Properties chosen from a list kept theirs. No message said so, and the pasted section then missed its required properties. Not found by the acceptance test, but while building W-12 for release 0.8.0; reproduced on 2026-12-24.

Built: a line of properties is pasted as the file writes it, `name: value`. A part of one value, copied alone, is still pasted as only that text. To check by hand: copy a whole item of a backlog and paste it at the end of the document.

<!-- keimeno: #w76k4j9cjm -->
## B-476: The path bar in a heading that groups records names the document twice

- size: XS
- depends-on: B-471
- done: 2026-12-24

T-34, second run of the acceptance test: with the cursor in the heading of a theme of the backlog, a level 2 heading that groups records, the path bar read "Backlog › Backlog". Just after the heading it showed the theme, as it should. B-471 put right the path bar on an ordinary heading, not on a group heading. The path bar in a group heading ends at that heading.

Built: with the cursor in a heading, the path bar ends at `§` and the name of that heading, with its number when it has one, in place of its style.

<!-- keimeno: #cfa3xx09ah -->
## B-477: Enter in the last cell of a plain table does nothing when the cell has text

- size: XS
- depends-on: B-459
- done: 2026-12-24

T-28, second run: in a table without a type, Enter in the last cell after its text, then Enter again, does nothing, and the cursor stays where it is. ADR 0166 has the first Enter start a second paragraph in the cell and the second remove it and go down a row, from the last row by adding a row. It works in a table of data and in an empty cell.

Built: the empty paragraph that the first Enter made is taken away, and the row is added to the table the cursor is in. With a note or a paragraph after the table the second Enter did nothing; with another table there, it added the row to that one.

<!-- keimeno: #8zg5s6vfx2 -->
## B-478: No way past a note at the end of the document, or between a table and a note

- size: S
- depends-on: B-420, B-440
- done: 2026-12-24

T-32, second run: with a note as the last block of the document, neither Enter in an empty paragraph of the note nor the arrow keys move the cursor after it, so nothing can be typed there. Between a table and a note right after it the cursor cannot stand either. B-440 put a paragraph after a table that ends the document; a note needs the same, and a place for the cursor between two blocks that have no text of their own between them, as a table and a table have.

Built: the cursor can stand before a note, after it, and between it and a table, as it can around a table, with the arrow keys or a click; typing or Enter there starts a paragraph. Enter in an empty paragraph at the end of a note leaves the note.

<!-- keimeno: #n9sgbjw9p4 -->
## B-479: Define term on a term that is defined asks for a definition it then ignores

- size: XS
- depends-on: B-450
- done: 2026-12-24

T-25, second run: Define term on a second "cache" still opened the field for a definition. The definition typed there was ignored, the word became a reference to the first row, and no row was added. ADR 0159 has a term that is in the terms document already become a reference at once, with a notification that says so and no field.

Built: a term that the list has becomes a reference at once, without the field.

<!-- keimeno: #j1nq9na1cn -->
## B-480: No warning on a page template without title matter

- size: XS
- depends-on: B-429
- done: 2026-12-24

T-04, second run: after the title block and the cover were taken off the page template of a new project, the style editor showed no warning that documents on it show their title nowhere. Add title block worked. The check `no-title-matter` of ADR 0144 is to be shown on the template in the style editor, as other checks of the stylesheet are.

Built: the check was on the problems line at the top, out of sight when the inspector is scrolled, and its link did nothing. The panel of a page template now shows its own checks under Layout, as that of a style does, and the link opens the template.

<!-- keimeno: #w0tjd7z91c -->
## B-481: The Properties tab forgets a folded section, and Edit style stands out of line

- size: XS
- depends-on: B-461
- done: 2026-12-24

Two faults of the Properties tab of B-461. T-29, second run: a section folded with its heading, such as Style, stays folded in another block but opens again when the document is closed and opened, which ADR 0167 has kept per person. GitHub issue #161: the button Edit style is not in line with the list of styles beside it, and not as tall.

Built: the folded sections are kept for the person in the workspace, for every document, and Edit style stands on the line of the style list, at its height.

<!-- keimeno: #r16tph6yqz -->
## B-482: An empty caption shows nothing of what to type

- size: XS
- depends-on: B-461
- done: 2026-12-24

T-29, second run: + Caption adds an empty centred line with the cursor in it, and "Table 3" or "Figure 2" only shows once something is typed, so the author has to guess what the line is for. The empty caption shows its label and number at once, and a placeholder such as "Caption" after them, as the empty fields of the title block do.

Built: an empty caption shows its label and number, and a grey "Caption" until text is typed. The captions after it keep their numbers until then, as an empty caption is not in the document.

<!-- keimeno: #b2hqrvr5fy -->
## B-483: Text pasted from a plain text editor gets empty lines between its lines

- size: XS
- done: 2026-12-24

T-08, second run: three lines of a Markdown table, copied from a plain text editor on Windows and pasted into the Stanza editor, stayed text, with an empty paragraph between each line. The empty paragraphs come from the Windows line ends of the copied text: plain text is pasted one paragraph per line, without the empty ones. That a pasted Markdown table stays text is not a fault but a feature not yet built, B-487, after this release.

Found: the editor already makes one paragraph of each line, with either line end, and no empty ones; tried in Chrome with text of Windows and with the HTML that VS Code puts on the clipboard. The empty lines seen in the file are those that Markdown has between two paragraphs. A test holds it.

<!-- keimeno: #d8bhtkn036 -->
## B-484: A reference to a table shows its ID

- size: XS
- depends-on: B-449
- done: 2026-12-24

T-13, second run: a reference to a table, chosen with `@`, showed Stanza's key instead of something an author can read. Which it was is still to be found: a table, whose reference is "Table" and its number (ADR 0102), or a row of the data table of T-06. Those rows have Stanza's own key, which is not shown, and the picker names such a row by its title, or by the key when the title is empty (ADR 0145), which matches what was seen. A reference never shows a key that the page does not show: a row with Stanza's own key and no title is named by its first cell that has text, or by its table and place.

Built: it was a row with Stanza's own key. Such a row is named by its first cell that has text, or by its table and place, such as "Risk, row 3", in the `@` list, in the text of a new reference and in the Properties tab. A reference made before keeps the text it was given.

<!-- keimeno: #b3djte3xgr -->
## B-485: The hint on "Version: 2" under a typed title does nothing

- size: XS
- depends-on: B-424
- done: 2026-12-24

T-03, second run: of the lines "Author: Ann Example" and "Version: 2" under the typed title, the hint to move the lines into the properties left "Version: 2" where it was, with no message. The front matter has a property `version`, which the build fills from Git (ADR 0153). Either the line becomes that property, or the hint says why it stays.

Built: a typed "Version:" line becomes `version` in the front matter, the document's own version (ADR 0153), which no longer has to be declared in the project.

<!-- keimeno: #kn3hxr9gsa -->
## B-486: The acceptance test of 0.7.0, faults of its second run

- size: XS
- done: 2026-12-24

T-16 opens a copy of `risk-register`, which has no hints, so the Hints tab cannot show what is new in 0.7.0: Setup copies `imported-report` in its place, whose table has the hint of B-412. T-03 says to make a document "without a type", which reads as without title matter. T-08 pastes a Markdown table into the Stanza editor, which reads no Markdown (B-487): it pastes the lines into the file as text instead, and checks that the editor then draws the column aligned. T-30 and T-32 did not say how to add a character style and `fill-height`. The checks of B-467 to B-475, which went to release 0.7 during the test, have steps: T-34 and step 7 of T-11.

Built: as above, and the tests that found B-476 to B-489 name them and expect the fix. All results are Not run again.

<!-- keimeno: #4wfqgh54nn -->
## B-488: Undo and Stanza's own edits are shown as changes from outside

- size: S
- done: 2026-12-24

GitHub issue #112, 2026-12-18; not found by the acceptance test. An undo, or an edit that Stanza makes itself, can show the banner of changes made outside the editor. The editor marks every new text from the host as changed from outside (ADR 0062), unless the host says it is undoing. Edits that Stanza makes through the host, such as a column type, a term, Apply all of the Hints tab, Format and Assign IDs, and the Undo of their notifications, come back as such a text, marked. Only text from another editor or tool is marked; what the author did or undid in Stanza is not.

Built: the host tells its own edits from others while VS Code applies them, and looks only at events that change the text: VS Code sends one more after an undo, when the file becomes saved or unsaved, which marked the undo as from outside.

<!-- keimeno: #g4g7xkmyvd -->
## B-489: Ctrl+Z after a table becomes data leaves its type in `types/`

- size: S
- depends-on: B-441
- done: 2026-12-24

T-06, second run: after a table became data from its column menu, Ctrl+Z took back the table but left the file of the new record type in `types/`, used by nothing. Undo in the notification takes back both (B-441). Ctrl+Z takes back the file too, as the notification does.

Built: Ctrl+Z takes back the file, and Ctrl+Y writes it again; so too, in 0.8, when sections get properties (ADR 0177). The file stays when another table or document uses the type by then, or, with a message, when it changed since.

<!-- keimeno: #ywzjqjm2v1 -->
## B-469: The outline numbers the headings of records

- size: XS
- done: 2026-12-24

The project outline in the Explorer numbers every heading by its level. A heading of a record has no number in the document, the DOCX and the path bar (ADR 0126), so with a stylesheet that numbers headings the outline shows numbers there that nothing else has, and the headings after them can get another number than in the document. Found by reading `headings.ts` while building W-13, not seen on screen. It is so for documents of a type with records and for records under a heading.

Built: `withStyledRecordHeadings` in `core` gives a document with its record headings in `record-heading`, and everything that numbers headings takes that one. It was more than the outline: Go to Heading, the picker of references, the contents drawn in the editor, which listed records that the DOCX leaves out, and the check of a typed "section 2.3", which counted records.

<!-- keimeno: #8vjry14kbz -->
## B-470: References in a note are checked too

- size: XS
- done: 2026-12-24

A reference in a note is not among the references of its document, so a broken one is not reported, the block it points at does not say that it is referred to, and a path to a document that moved is not put right. The last also holds for a reference in a caption. Found while building B-415.

Built: the references of a document hold those in notes, and paths are put right in notes and in captions.

<!-- keimeno: #k31s5mqc6k -->
## B-471: The path bar on headings, and pasted numbers of figures

- size: XS
- done: 2026-12-24

Three small faults of the document editor, found and put right while building release 0.8.0:

- With the cursor on a heading, the path bar showed the section before it, at the same level, as if it held the heading.
- The path bar gave the heading of a record a number, which the document does not (ADR 0126), and counted it for the headings after it.
- A copied reference such as "figure 1" was pasted as the word "figure" instead of the reference.

<!-- keimeno: #d825cycqht -->
## B-474: The properties of a record stay within the margins in the editor

- size: XS
- done: 2026-12-24

The document editor drew the properties under a heading with the indent and the space a browser gives a list: an empty strip on the left, and the frame past the right margin. The table is now as wide as the text, as in the DOCX. Found while building B-99.

<!-- keimeno: #7t2gqp1d15 -->
## B-475: A build does not ask for the ID of a table it draws

- size: XS
- done: 2026-12-24

A build warned "This block has no ID" for the properties of each record, which it draws as a table and which cannot have one; a project that sets `missing-id` to error could not build. Missing IDs are now only reported for the blocks of the file. Found while building B-99.

<!-- keimeno: #kpf2zpj1kv -->
## B-497: No way to write before a captioned table, a list or a code block at the start

- size: S
- depends-on: B-440, B-478
- done: 2026-12-26

Found by the product owner on 2026-12-26, after the second run: in a document that starts with a table with a caption, the cursor cannot go before the caption, so nothing can be written there. The same held before a list and a code block at the start of the document, after a code block at its end, and between a table and any of these. B-440 and B-478 put it right for one kind of block each. An author can write before, after and between blocks of every kind, and one test holds that for the kinds to come.

Design: who and when: an author who adds an introduction above a table, or goes on after a code block. Where: in the page, at the place itself, with the keys that move the cursor everywhere else (principles 5 and 15); no new control and no new words. The place is drawn as the short line that tables have already, and typing or Enter there makes a paragraph. Enter at the start of a caption above its block makes a paragraph before it, as at the start of a heading; it moved the text of the caption to below the block. The file changes only when a paragraph is made (principle 17). ADR 0198.

Built: the cursor can stand beside every block of the schema but a paragraph and a heading, where Enter makes a paragraph. The test tries the start, the end and each pair of blocks, and fails for a kind of block without a sample.
