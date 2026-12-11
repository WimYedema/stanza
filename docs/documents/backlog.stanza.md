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

Set by the product owner on 2026-12-04: the data model of the note `data-model`. The spike (item 279), the ADRs (0108 to 0113) and the data editor's mockup and ADR (0114) are done; next are the build items at the top of the theme "Data: records, tables and forms", in their order. Existing prerequisites still apply.

On 2026-12-09 the product owner put item B-355, the key of a record in its heading, before them; it is done, as are B-356 to B-359; B-360 waits for the hints of B-330.

On 2026-12-10 the product owner put the aids for navigating the code with less context first, B-367 to B-374, found after B-277: scripts that answer "where is it" in one call, and splits of the files of more than 1,100 lines.

On 2026-12-10 the product owner set the content of release 0.6.0, the data release: finish what is there rather than start new themes. In this order: B-364, B-360, B-242 and B-352, then a walk through the extension and Word, and the changelog.

<!-- stanza: #40fkgxsg9v -->
## Theme: Found in the acceptance test of release 0.6.0

The acceptance test of 0.6.0 (the document `release-0-6-0-acceptance-test`), run by the product owner on 2026-12-11. Each item names its test. The cause of the first nine was found in the code; the last three were seen in the test, and their cause is not known yet. The order is a proposal: what stops a feature of the release first.

<!-- stanza: #yej47hfmvx -->
### B-379: Create data set does not appear on a heading

- size: S

Test T-10, and T-17, which could not be run after it. The hint "Create records" and the Properties tab do nothing on a heading such as "R-901: Power cut". Create data set (ADR 0127) is drawn only when the level chosen in the path is a `section` (`createDataSetSection` in `webview/document/data-sections.ts`). With the cursor in a heading, the path leaves out that heading's own section on purpose (`sections` in `editor/src/selection-path.ts`), so the chosen level is the heading as a block, and nothing is drawn. Using the hint puts the cursor in exactly that heading. The unit test passes a `section` level made by hand, so it did not see this. Offer Create data set when the chosen level is a heading block too, with that heading's level, and test it through the path of a real editor.

<!-- stanza: #7h3zr0xc95 -->
### B-380: The Record section and Turn into a form at a cell of a table

- size: S

Tests T-14 and T-15. With the cursor in a cell, the Properties tab shows the cell, since the path chooses the deepest level by default. The Record section of a typed table (`recordSection`, item 310) and Turn into a form (`formSection` in `webview/document/object-tab.ts`) are drawn only when the chosen level is the table, so a person sees them only after choosing ▦ in the path bar. Draw them when the cursor is anywhere in the table: the record of the row at the cursor, and Turn into a form for a table of two columns. The Properties tab also does not show how to go one level up: it has a link back to the document, but none to the row or the table that holds the cell, so the path bar is the only way, and that is not obvious. Give the tab a way to the levels between, such as the path of the chosen level with each level a link.

<!-- stanza: #9fqnv49p7n -->
### B-381: Choices and check boxes of records stay disabled after the project loads

- size: XS

Test T-22. The size of a backlog item cannot be chosen: its list is greyed out until something near it changes. The editor starts read-only until the project is ready (`editable: message.projectReady` in `webview/document/main.ts`). A choice or yes-no control of a record in a section sets `disabled` from `view.editable` once, when it is drawn (`editor/src/record-sections.ts`), and its widget key is the field and the value, so ProseMirror keeps the disabled control when the editor becomes editable. The controls of forms (`editor/src/forms.ts`) do the same. Draw them again when the editor becomes editable, or read `view.editable` when they are used.

<!-- stanza: #qqenrts9fm -->
### B-382: A key gets a hint in its own row or record heading

- size: XS

Tests T-14 and T-22. "A-01" in the key column of the actions table, and "B-158" in the heading of the backlog item B-158, are offered "Make reference" to themselves. `typedReferencesIn` (`editor/src/typed-references.ts`) reads every text block, the key cells and record headings included. Leave out the key where it is defined: the key cell of a row of a typed table, and the key part of a record heading (ADR 0126).

<!-- stanza: #035z2vgbfn -->
### B-383: The Style editor shows no checks of how a stylesheet looks

- size: M

Test T-24. ADR 0130 puts each check at the property to set, "so that the style editor shows it there", but the Style editor parses the stylesheet without the checks (`parseStylesheet(text)` in `webview/styles/main.ts`, without `looks`), and has no place to show a warning. They reach only VS Code's Problems panel, once the file is saved and the project loaded again. From the CLI the checks work: `heading-2` at 10.5 pt, not bold, in ink gives `heading-like-body`. Show the warnings in the Style editor: in its problems and at the property in the style's inspector, updated as the style is edited.

<!-- stanza: #qx4s5faqtm -->
### B-384: Data editor: Alt+Up and Alt+Down do not move a section

- size: XS

Test T-21. A section of a document type moves by dragging, but not with Alt+Down after it is clicked. Selecting a section draws the list again (`selectSection` in `webview/data/main.ts`) and leaves the focus nowhere, so the key handler on the section's button never runs. Only a move puts the focus back. Keep the focus on the selected section after a click, as the field table does for fields.

<!-- stanza: #ff83p1bdrw -->
### B-385: Enter on a selected figure splits it from its caption

- size: S

Test T-2. With a figure selected, Enter puts an empty paragraph between the figure and its caption, and text can be typed there. A caption is a block of its own after the figure (ADR 0102), and Enter on a selected node inserts a paragraph after the node. Enter on a selected figure or table with a caption should put the new paragraph after the caption.

<!-- stanza: #m6v2tk17nc -->
### B-386: Breaks in a collapsed section stay visible

- size: XS

Test T-6. The blocks of a collapsed section are hidden with `display: none` (`COLLAPSED_CLASS` in `editor/src/editor.ts`), but a break keeps showing. The CSS of a break sets `display: block` (`packages/css/src/compile.ts`), which likely wins over the rule of a collapsed block. Hide a break in a collapsed section too, and test it with a break in the section.

<!-- stanza: #g6gp8j541k -->
### B-387: Ctrl+B in the Stanza editor also shows or hides VS Code's side bar

- size: XS

Test T-1, and seen before. Ctrl+B makes the text strong and also runs VS Code's own Ctrl+B, which shows or hides the side bar: the extension contributes no key binding for it in its editor. Bind Ctrl+B, Ctrl+I and the other mark keys to commands of the Stanza editor when it is active (`activeCustomEditorId == stanza.editor`), so VS Code does not act on them as well.

<!-- stanza: #3tdb629pa2 -->
### B-388: Following a reference to a row does not show the cursor

- size: XS

Test T-9. Ctrl+click on a reference to a row of a table scrolls to the row, but the cursor cannot be seen there. `revealRow` (`editor/src/editor.ts`) sets the selection in the first cell and does not focus the editor. Whether that is the cause is not known: a reference to a heading goes the same way and was not reported.

<!-- stanza: #xq3sk5r7ew -->
### B-389: No space between a table and the paragraph after it in the editor

- size: XS

Test T-7. Text typed straight after a table sits very close to it, with no visible margin. Check the space after a table in the editor's CSS against the table style and against Word.

<!-- stanza: #a9637kdp0r -->
### B-390: A new field line of a record in a section is cut off

- size: XS

Test T-22. Adding a field with the button under the list of fields of a record adds the line, but the list does not grow enough to show it.

<!-- stanza: #7ct3yzp39d -->
### B-392: A build with errors accepted by the baseline writes nothing and says nothing

- size: S

Found after tests T-11 and T-16. With errors in a document accepted by the baseline (ADR 0110), `stanza build` says "0 errors", exits 0 and writes no DOCX, without "Nothing was written". The DOCX left in `build` from before stays, so it looks current. The top bar's Export DOCX refuses such a document too, and says so only in the status bar for a few seconds, so the old file was opened in Word instead. Decide whether an error accepted by the baseline still stops a build. Either way the build says which documents it did not write and why, exits with an error when it wrote nothing that was asked for, and Export DOCX says it in a message, as it does when it writes.

<!-- stanza: #tvejq9etwc -->
### B-393: + Row in a typed table writes the next key

- size: S

Test T-14. A new row of a typed table gets its key only from `stanza format` (B-286), so in the editor it has none, and the Record section shows a record without a key. Write the next key of the sequence into the key cell when "+ Row" adds a row, as Insert record does for a record in a section (ADR 0126). Decided with the product owner on 2026-12-11.

<!-- stanza: #qadsyws3pk -->
### B-394: Typing after a choice control changes its hidden value

- size: XS

Test T-22. The cursor can be put after the list of a choice field of a record in a section, such as size; a letter typed there goes into the hidden text of the line, so "M" becomes "Mx" and the list shows "Mx (not allowed)". Keep typing out of a line that is chosen with a control, or move the cursor past it.

<!-- stanza: #wtfwt51srb -->
### B-395: The case of the label in a reference

- size: S

Test T-8. A reference to a figure or table shows the label as the stylesheet writes it, "Figure 3", also inside a sentence. Build ADR 0136, decided with the product owner on 2026-12-11: lower case inside a sentence, the label as written at the start of one, with `reference-case` in the stylesheet's `captions`.

<!-- stanza: #d08cs4pqwe -->
## Theme: Data: records, tables and forms

The rest of the work on data, after the ADRs above. The note `data-model` sets the model: records, record types, keys, the catalogue, document types and views, kept apart from the data. Items 101 and 102 build ADR 0113 (forms); item 99 and the other table items are later properties of a view (ADR 0111).

The build items of ADRs 0108, 0110, 0109, 0111, 0112, 0113 and 0114 come first, in that order: the document types need the levels and the baseline, views and forms need the records, and the data editor shows all of it.

<!-- stanza: #kpw5jtjg5q -->
### B-99: Cell styles chosen by the content of the cell

- size: M

Cell styles chosen by the content of the cell: named cell styles (background, and text properties such as bold) and rules on a table style, "a cell whose whole text equals X (trimmed, case-insensitive) gets cell style Y", resolved when rendering and exporting, so the document stays plain text. Compiled to the browser CSS and to cell shading in DOCX (generated output, centralised). ADR first, including whether a value without a rule is reported. Added at the request of the product owner. Weigh first a cell style per value of a choice field (ADR 0108), which fits the record types better, with matching on the text only for plain tables (product owner, 2026-12-06).

<!-- stanza: #ze32acragw -->
### B-204: Tables, column alignment

- size: S

Tables, column alignment: a per-column alignment (`left`, `right`, `center`) as an attribute of the table in its annotation (ADR 0048), working in both forms of a table, not as per-cell formatting. Check first whether the dialect keeps the alignment markers of a GFM pipe table; if it does, those are the form to use. Compiled to the browser CSS and to the paragraph alignment in DOCX cells, centralised in the exporter. Numbers aligned right is the main use. Typed columns (item 207) can derive it from the type later, and a view (item 280) can set it. Added after the table discussion of 2026-11-13.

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

<!-- stanza: #88sfbb6kgh -->
### B-321: What a reference shows: a field of the record it names

- size: M

What a reference shows: a field of the record it names, in place of its title. One mechanism for every place a reference is drawn: a reference field in a view (the column Refines of `adr-index` shows the titles of the ADRs, where their numbers would make the chains easier to follow; ADR 0119), a reference in the body text (item 176: the number or the title of the target) and a metadata value (ADR 0081). Possible forms: a field path in a view (`refines.number`), a default per record type (`shows: number`), or both. The rows written into the file (ADR 0120) follow it. In the body text, an atom in the shape of ADR 0133, `stanza:field:<name>:<target>`. ADR first. Asked for by the product owner on 2026-12-06, after item 319.

<!-- stanza: #b6dnk1gnmg -->
### B-361: Record fields drawn as a list

- size: S

Record fields drawn as a list: a document type, or the stylesheet, chooses how the fields of a record in a section are drawn (ADR 0118): `table`, the key-value table of today, or `list`, each field as its label in a lead-in style, a tab and its value, with a hanging indent and a tab stop so that the values line up in one column; a label longer than the tab stop is followed by its value on the same line. A tab stop in DOCX and a grid of two columns in CSS. The file stays `- size: M` either way: it holds the name of the field and not its label, and a bold label would be a mark that is easy to break. It can use the lead-in style of B-345 but does not wait for it. Low priority (product owner, 2026-12-09).

<!-- stanza: #6naw95319d -->
## Theme: Editor and review

Placed before the themes "Pipeline (CLI, no editor)" and "Collections and references" by the product owner.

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

The Hints tab in the inspector, next to the Object, Review and Problems tabs (ADR 0105): the hints of item 330 for the whole document, grouped by kind (headings, lists, captions, references, alignment), each with its count. A hint shows its block and its context; choosing it goes to the block. Each can be applied or dismissed one by one, and a kind all at once, which is one step for Undo. The tab is where the list of item 352 lives, and where a document that comes from Word is cleaned up after the import (item 346). The tab shows a count, as the Problems tab does, and nothing when there are no hints. The ADR of item 330 decides whether hints are checks at the level `info`; if they are, this tab and the Problems tab must not both list them. Asked for by the product owner on 2026-12-09.

<!-- stanza: #et23mm8532 -->
### B-353: Word import: cross-references become references

- size: M

Word import: cross-references become references. Word writes a cross-reference as a `REF` field to a bookmark (`REF _Ref123 \h`) on a heading, a caption or a numbered paragraph. The import keeps the text that the field shows and leaves the bookmark out ("Bookmarks were left out."), so every cross-reference of a Word document becomes plain text. Where the bookmark is on a heading or on the caption of a figure or a table, the field becomes a reference to that block: a number reference (ADR 0102) when the field shows a number (`\r`, `\n`, or the `SEQ` number of a caption), a link to the heading otherwise. This is certain, so it converts with no hint. Other fields, and a bookmark on a block that has no place in Stanza, keep their text and get a line in the report. `PAGEREF` keeps its text, with a line in the report, since a page number has no place in the body. A typed "figure 3" with no field gets the hint of item 352 after the import. Asked for by the product owner on 2026-12-09.

<!-- stanza: #1snpdnf0sw -->
### B-343: Style editor: show what the author should decide

- size: M

Style editor: for each style family, show first the properties that an author is expected to decide, and put the rest under "more"; every property stays settable. For example, `page-break-before` is shown on a level-1 heading, the only heading where it is normally wanted, and is under "more" for other styles. Today every property of a family is shown in its group (`packages/vscode/src/webview/styles/groups.ts`). Builds on the groups by family of ADRs 0037 and 0038. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- stanza: #by1xr9wmrm -->
### B-270: "Referred to by" across the project in the Object tab

- size: S

"Referred to by" across the project in the Object tab (ADR 0105, found with item 253): the tab lists the links and computed references to a node from its own document only. References from other documents of the project (ADR 0073) need the host, which has the project snapshot (ADR 0078): a message that asks for the places that refer to an ID, answered from the loaded project, each place a link that opens that document at it.

<!-- stanza: #77fj3nbp6y -->
### B-218: Carry the open review threads into a pushed file

- size: M

To decide: carry the open review threads into a pushed file (ADR 0088, item 139). A push now writes a clean copy, so the comments of reviewers leave the file, which surprised the first user, and the push says so. Carrying them would put each open thread of the review documents on its text in the new DOCX (by anchor and quote, as the editor places them; at its block when the text changed; left out and reported when the block is gone), with its author, time, formatted text and replies, and with its Word comment ID (`durableId`), so that the next pull sees the same thread; resolved threads and reactions stay out, and a clean copy remains an option. The `docx` library writes comments with replies, resolved state and durable IDs. The exporter has to start and end comment ranges at characters inside a paragraph. It would be the first thing that goes from Git into a DOCX (ADR 0084), so ADR first. Added 2026-11-24.

<!-- stanza: #fxty7b15ka -->
### B-391: A typed web address becomes a link

- size: S

A web address typed in running text, such as `https://example.com`, stays plain text; it becomes a link only when made one by hand. Make it a link when the typing after it ends it (a space or Enter), with one Ctrl+Z to take it back, as the other typing shortcuts do (ADR 0023). Asked for in test T-12 of the acceptance test of 0.6.0, on 2026-12-11.

<!-- stanza: #y8wzsvyx8n -->
## Theme: Collections and references

The references inside one document are done (items 116 to 118, 120; item 177 is under Later). A reference is a link whose destination is `#<id>` of a heading or another block that has an ID (no new syntax in the file), with the text kept as written. Targets are headings for now.

<!-- stanza: #3yyzaez3dz -->
### B-125: Editor, references to other documents

- size: M

Editor, references to other documents (ADR 0073): the list of headings of "make a reference" (item 118) and of the `@` shorthand (item 120) also offers the headings of the other documents of the project, the current document first and each group marked with its document. The extension host sends them to the webview, as it does the used IDs, and again when a document changes. Added with item 31.

<!-- stanza: #1bnnyb134b -->
### B-126: Follow and find references

- size: M

Follow and find references: navigation implemented (ADR 0077): Ctrl/Cmd-click with hover/modifier hints and immediate feedback; optional relative Stanza filename checked against the definitive project-wide ID; stale-path warnings and explicit single/bulk fixes; file-only links open the document, never guessing title fragments. Remaining: "Find references" from a small backlinks glyph in the editor gutter beside a heading, visible on hover or while the cursor is inside that heading, with tooltip "Find references to this heading" and optionally a count when the index is ready. Also expose a keyboard command and context-menu action. Open one searchable picker of incoming references, showing the source document, containing heading and a short excerpt; selecting a result navigates to the referring location. Use immutable IDs and the shared project index across documents, including references with stale filename hints. The glyph must not shift content or enter exports. Start without a persistent panel; target previews can follow with item 195. Added with item 31; navigation and backlinks refinements requested by the product owner.

<!-- stanza: #z1bp4jk4cp -->
### B-127: Appendix numbering: a paragraph style property for the number scheme

- size: S

Appendix numbering: a paragraph style property for the number scheme (`decimal` or `upper-alpha`) and an optional prefix, so that an `appendix-heading` style based on `heading-1` is numbered `A`, `A.1` or `Appendix A`; used by `numberHeadings`, the table of contents, the editor and the DOCX. A decision in the stylesheet, as `numbered` is (ADR 0011), so the content holds no numbers. ADR first. Per document; it does not depend on composing documents. Added with item 32.

<!-- stanza: #b04ed4bvfw -->
### B-199: Document metadata values, first implementation

- size: M
- depends-on: B-146

Document metadata values, first implementation (ADR 0081): implement plain-text metadata references end to end for top-level paragraphs, including semantic model, document format 2 with lossless format-1 compatibility and explicit migration, deterministic parsing/serialization and migration tests, validation with applicable project defaults, editor insertion and live read-only resolved display with field-name hover, and structural DOCX export tests. Keep references in source, not copied values. Until item 200, explicitly diagnose unsupported placements without silently losing or rewriting content. Formatting the reference itself is later work. Depends on item 146. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #xf7s5zhnbs -->
### B-200: Document metadata values, remaining inline contexts

- size: M
- depends-on: B-199

Document metadata values, remaining inline contexts (ADR 0081): extend item 199 to all other supported inline text, including headings, lists and table cells. Keep heading text, table of contents, navigation and export consistent with resolved metadata; preserve adjacent marks, references and source through editing, clipboard and round trips. Values remain plain text; formatting the reference itself is later work. Test missing values, defaults and updates in each affected context. Depends on item 199. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #8z7rczgp9h -->
## Theme: Pipeline (CLI, no editor)

<!-- stanza: #24tf95qzy4 -->
### B-308: The test "applies to the stylesheets of the example projects"

- size: S

Important, not urgent (product owner, 2026-12-05): the test "applies to the stylesheets of the example projects" in `packages/format/src/cover-presets.test.ts` takes 4 to 6 seconds alone and timed out at 30 seconds once in `npm run check`, when all test files run in parallel; the next run passed. Find out why it is slow (it applies every preset to every example stylesheet) and make it fast, or else give it a longer timeout, so that `npm run check` does not fail at random.

<!-- stanza: #bx4rc7evty -->
### B-29: Build info: version, date, and revision from Git

- size: S

Build info: version, date, and revision from Git (tag, commit date, draft marker), with overrides from the project file and CLI flags, feeding the header and cover tokens. Low priority: tokens stay empty until then.

<!-- stanza: #0yfa7vjap0 -->
### B-209: Revision history table from Git

- size: M
- depends-on: B-29

Revision history table from Git: version, date and change, taken from the tags of the repository and their messages (or from a file in the project), as a typed table, so that nobody types it by hand and a tagged revision reproduces it. The date is the date of the tag, never the clock. Depends on item 29 (build info) and items 207 and 280. ADR first. Added after the table discussion of 2026-11-13.

<!-- stanza: #pxzw62tv0v -->
### B-53: VS Code commands in the Command Palette

- size: S

VS Code commands in the Command Palette: build the project (one DOCX per document into `build/`), export the current document to DOCX, validate, format, and assign IDs, with their results in the Problems panel or an output channel. Export on save moved to item 65. The exporter and the command line exist already (items 16 and 26); this makes them available without a terminal. Low priority.

<!-- stanza: #f77t59nnz4 -->
### B-213: The author in the DOCX file properties

- size: XS

The author in the DOCX file properties: the exporter leaves `dc:creator` as "Un-named". Write the authors from the document metadata, joined, or nothing when there are none; deterministic, like the rest of the output. Found in the spike of item 203, 2026-11-21.

<!-- stanza: #efe87bj9a5 -->
### B-151: Link check: an explicit command `stanza check-links` for external addresses

- size: S
- depends-on: B-179

Link check: an explicit command `stanza check-links` for external addresses and link schemes (item 179), reported as a list. It is not part of `validate` or `build`, which stay offline. Depends on item 179. Taken out of the current priorities by the product owner, 2026-11-25.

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

New theme. Item 145, which every other check needs to be usable in an existing repository, is done (ADR 0110); items 292 to 295 built it, in the theme "Data: records, tables and forms".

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

ID-based content inclusion, design and ADR: include an identified fragment from another Stanza document or a marked source-code comment, read-only initially. Consider `![label](relative-file#id)` for inclusion, distinct from `[label](target)` navigation, instead of assuming a `stanza-include` block; settle the dialect, disambiguation from real images and ordinary Markdown/GitHub behavior before implementation. This is a proposed Stanza extension, not existing Markdown transclusion. IDs are authoritative and filenames are checked hints. Define explicit fragment boundaries, including heading-only versus whole-section inclusion; no arbitrary line ranges. Short text may be included inline, while lists, tables and sections require block placement; incompatible placement is a diagnostic. Keep origin visible and provide navigation to the definition; links within included text retain their source context. Settle metadata resolution context with items 146 and 200, nesting and separation of source identity from rendered occurrence identity for repeated inclusions, DOCX bookmarks, reference destinations and review anchors; never duplicate or reassign source IDs to represent appearances. Missing or duplicate targets, inclusion cycles and paths outside the project/repository are diagnostics, never stale cached text. For source comments, retain the marker approach (`// stanza: #<id>`), restricted Markdown fragments (paragraphs, lists, marks, code), project-declared scan globs, a comment-style table per extension and line comments first; inspect marker lines without parsing or executing the language, and assign IDs only on markers. Resolve against the local working tree and index incoming inclusions for Find references (item 126). Discuss with the product owner before any code. Extends the colocation discussion of 2026-11-13 with document composition requested by the product owner.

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
- depends-on: B-200, B-152

Shared single-sourced values: extend items 199 and 200 to values defined once for multiple documents, such as a product name, limit, version or service level, in project metadata or typed records (item 135). Resolve the value in editor, rendering and export without storing a copied expansion; unknown or missing values are diagnostics. Coordinate source identity, notation and compatibility with the broader inclusion design (item 152), including whether `![label](target)` applies and whether existing metadata tokens should migrate. Depends on items 200 and 152; typed-record sources also depend on item 135.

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

Glossary of referenceable terms.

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

<!-- stanza: #a7ctx80k1e -->
### B-176: Computed text of a reference in the document

- size: S

Computed text of a reference in the document: the number or the title of the target, kept up to date, instead of the text as written. Added with item 116. The number is `stanza:number:<id>` (ADRs 0102 and 0133); the title is `stanza:title:<id>`, the text of a heading or the caption of a figure or table, in the shape of ADR 0133. Decide with the product owner whether it may point into another document, as a number may not.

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

<!-- stanza: #c67x6v3xqy -->
### B-192: Hierarchy and heading breadcrumbs

- size: M

Hierarchy and heading breadcrumbs: show the current project's group/document path and the heading ancestors of the cursor, with navigation to ancestors and a way to choose siblings or another document/section. Heading destinations use immutable IDs, not titles or rendered numbers. Reuse the declared outline (ADR 0072) and heading index; keep navigation responsive without rescanning the project on cursor movement. Related to hierarchy authoring in item 194 and the performance goals of item 191. Low priority, requested by the product owner. Principle 6 of `ux-principles` places it in the inspector.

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
