# Documentation index

Read the ADR for the topic you work on; later ADRs refine earlier ones, so read the whole chain named on a line. File names are `docs/documents/NNNN-*.stanza.md`. Other files: `docs/documents/architecture.stanza.md` (boundaries), `docs/documents/product-vision.stanza.md`, `docs/documents/ux-principles.stanza.md` (UX and design principles for the editors; read before UI work), `docs/documents/data-model.stanza.md` (records, record types and how documents show them; read before work on tables, forms, metadata or data files), `docs/documents/backlog.stanza.md` (open work) and `docs/documents/backlog-done.stanza.md` (history), records in sections (ADR 0118), `docs/documents/spike-findings.stanza.md`. The documents are Stanza documents (ADR 0064); this index is plain Markdown.

## Format and domain (`core`, `format`)

- 0001, 0005, 0024: the Markdown dialect, its normal form, IDs of new blocks.
- 0003, 0004: editor state versus domain model; the document model.
- 0048: tables with paragraphs and lists in cells (`stanza-table`).
- 0018: `stanza-toc` block (0103 adds lists of figures and tables). 0011: heading numbering. 0068: references inside a document.
- 0007: project file and metadata. 0020: assigning IDs.
- 0108: record types in `stanza.yaml` (`record-types`), the types of fields and their canonical stored forms, keys (a key field, numbered in sequence, or a key Stanza writes), the catalogue of sets of data (`data`), and tables typed in their annotation (`type=`). Read the note `data-model` first.
- 0109: document types (`document-types`), each naming the record type of its metadata: the field `type` in the front matter, metadata fields, required sections with rules on their content, numbered documents and their file names, and the documents of a type as a set of the catalogue.
- 0111: views: a `stanza-view` block with YAML (`data`, `layout` grid or key-value, `fields`, `filter` on choice fields, `sort`), drawn as a table when shown or built (0120 writes its rows into the file), read-only with links to the source; `values` in the stylesheet for numbers, dates and yes/no.
- 0120: views written into the file: the rows of a view as a table marked `written` right after its block, written by `stanza format` and on save, out of date a warning (`view-out-of-date`) and a failure of `format --check`; the build still draws from the data. Reverses that part of 0111.
- 0112: data files: CSV, JSON and YAML as sets of the catalogue, read when the project is loaded or built and never written unless `owned: true`, then in a normal form that `stanza format` writes.
- 0113: forms: a two-column table with `form="<record type>"` in its annotation, one row per field (the first in the header row), the key the block's ID unless the type names a key field; drawn with a header column, edited with fixed labels.
- 0114: the data editor: a custom editor for the data part of `stanza.yaml` with the views Data sets, Record types and Document types, the centre showing and the inspector editing, records of owned files edited there, what a change of a type does shown before it is kept, and views defined in the document editor's Object tab.
- 0118: records in sections: in a document of a type with `records`, each section at a level is a record, its heading the title, a list of `name: value` fields first and the rest its rich-text body; the records of documents of some types as a set of the catalogue (`sections`).
- 0082: project link-scheme templates, offline URL resolution, editor and DOCX destinations.
- 0081: plain metadata values as semantic inline references, document format 2 and staged implementation.
- 0102: figures (an annotated image paragraph, alt text, full or half width), captions of figures and tables, their numbers per document, and references with computed text in the atom notation of 0081.
- 0103: lists of figures and of tables, a `stanza-toc` block with `of: figures` or `of: tables`; entries in the style `table-of-figures`, page numbers from hidden TC fields in the captions.
- 0104: Mermaid diagrams as figures (an annotated top-level `mermaid` fence), pictures drawn in a browser and stored as `assets/diagrams/<id>-<hash>.svg` and `.png`, the theme from the stylesheet's tokens, SVG with a PNG fallback in DOCX.
- 0033, 0034: style property list; style labels.

## Stylesheet and pages (`core`, `format`, `css`)

- 0006: typed stylesheet (read first). 0035: comment-preserving text edits. 0059: banded table rows. 0065: colors and fonts only from tokens. 0074: move raw colors and fonts into tokens (`format --fix-stylesheet`, quick fix).
- 0016, 0017, 0019, 0089, 0090: page templates, header and footer slots, cover page; 0089 divides the cover into rows and adds images and cover margins; 0090 adds a title block at the top of the first body page; 0092 adds columns and named areas (a cover grid); 0093 adds background colors of rows and areas; 0097 adds a background image behind the whole cover page, stretched to it; 0099 warns when the text of a document is too long for an area of the cover; 0095 makes a header or footer a grid too, with a distance from the edge.
- 0021: browser CSS.

## DOCX export (`export-docx`)

- 0008: mapping (read first). 0009: bookmarks. 0010, 0013: lists, blocks in list items. 0012: tables.
- 0030, 0085: review protection; 0085 makes it the setting `review-protection` (`comments` or `none`), since Word for the web cannot comment on a protected file.

## Word import (`import-docx`, `project`)

- 0043: scope. 0045: reading. 0046: tables and TOC. 0047: command. 0049: line breaks. 0060: adopting a Markdown file (same pipeline, other source).
- 0084: pulling review comments from a reviewed DOCX into a review document (`review pull`), the reviewed version and anchors for a margin view.
- 0094: importing the cover of a Word template (`stanza import cover`): the first page as a cover grid, with frames placed where they are, placeholders as tokens, and the styles, tokens and images it needs; since 0095 also the body header and footer as grids, with fields as tokens. 0098 adds shapes anchored to the page: text boxes, filled rectangles and pictures, also in groups, laid out with the flow as one grid over the page.
- 0088: pushing a document for review (`stanza review push`): replace the file in the review folder unless it was saved and not pulled, or write a new one with `--new`.

## Project and CLI (`project`, `cli`)

- 0002: host and dependencies. 0014: project package and CLI. 0015: format command. 0072: the list of documents (order, groups).
- 0042, 0044: new project, new document. 0052: style usage index. 0061: AGENTS.md for coding agents. 0064: the documentation as a Stanza project.
- 0110: check levels (`checks` in `stanza.yaml`: error, warning, info, off), problems of reading that never change, the baseline `stanza-baseline.yaml` (by block ID, else by count) and suppressions with a reason (`suppress=` in an annotation, or in the baseline).
- 0076: agent editing workflow, selected-file checks and formatting, bounded validation diagnostics.
- 0077: reference filename hints, stale-path diagnostics and explicit fixes, Ctrl/Cmd-click navigation.
- 0078: shared project snapshots, staged document startup and local startup timings.
- 0101: responsiveness budgets (p95 for action feedback, warm and cold open), first open in a new window measured in parts, the reference setup and corpus, and benchmarks kept apart from the unit tests.
- 0079: document-list initialization and maintenance, outline moves and quick fixes.
- 0119: the ADR index made from fields on the ADRs (`topic`, `packages`, `summary`, `refines`), as a Stanza document with a view of the ADRs per topic, in place of this file; the first use of 0120.
- 0083: the rename from Phrase to Stanza, the `legacy-format` diagnostic and `stanza migrate`. In older ADRs, Phrase means Stanza.

## Editor (`editor`)

- 0022: schema and adapter (read first). 0023: commands and paste. 0026: style choice and variants. 0062: marks for changes from outside. 0063: opening at a line (Go to Line). 0069, 0070, 0071: making a reference (0070: by the text of headings only; 0071: typing @). 0073: references between documents. 0075: a link to a web address, the Link button.
- 0031: stanza blocks. 0029: heading depth rule.
- 0117: paragraphs and breaks: Enter in an empty paragraph makes a break, a block written `***` and styled by a style of the kind `break`; the editor always shows a break with a thin line; no empty paragraphs and no line break inside a paragraph (a line of verse is a paragraph). Refines 0004, 0005 and 0022.
- 0115: drawn content: what the editor draws and is not typed (a table of contents, a list, a view, computed references, form labels, generated properties) is in one light grey wash, which goes when it is clicked; where it comes from is said on hover and in a section Source of the inspector. Numbers from the style are formatting, not drawn content. Replaces the dashed boxes and labels of 0031, 0103 and 0111.
- 0116: panels fold from their own header: the inspector folds with a » in its header into its rail, whose buttons open it again, in all three editors; the list of the data editor folds with a ‹ into a strip on the left. No button for a panel in the top bar. Refines 0105 and 0114.

## VS Code extension (`vscode`)

- `ux-principles`: the direction for both editors, with the differences from what is built. The ADRs below describe what is built; new ADRs, after the mockups of items 245 and 246, will supersede them where they differ.
- 0025: custom editor (read first). 0032: export on save. 0056: cursor after external change.
- 0080: document properties (in the Properties tab since item 257, ADR 0105), explicit/inherited/missing/system metadata, staged buffer edits and stale-draft checks.
- Document view: 0027 toolbar and keys, 0028 paper look, 0106 zoom in the status bar with Fit width and always the sheet, 0058 page layout findings (open), 0054 and 0055 style cards and state line, 0057 heading numbers and diagnostics.
- 0086: review comments in the editor, placing threads, resolving from the editor; its margin cards are replaced by the Review tab and markers of 0105 (item 254).
- 0105: the layout of the document editor (read first for the editor around the page): top bar, path bar with one level per node, the selection outlined with its style tag, an inspector with the tabs Properties (named Object in the ADR), Review and Problems that folds into a rail below 1000 px, review markers in the margin, the missing-variant note, a command per style. Supersedes 0054, 0055, 0080 and 0086 where they differ.
- 0107: the layout of the style editor (read first for the style editor): a top bar with Back to document, the views Styles (the mockup's Specimen), Page layout, Theme (the mockup's Theme tokens) and Uses in project, Find, the count of undeclared marks, unsaved changes and Diff; the Styles view with the samples of every style once, in groups, and a marks grid where a gap is declared, declared with changes, or left off on purpose (`false`); table styles as sample tables with selectable parts; theme tokens with where each is used; one inspector with its breadcrumb. Supersedes 0036 to 0041 where they differ.
- Style editor: 0036 shell, 0037 paragraph panel, 0038 groups, 0039 character styles, 0040 table styles, 0041 collapsible groups, 0050 theme, 0051 page templates, 0091 cover and title block (the whole block is written again, `setBlock`), 0100 cover presets to start from, 0096 grids of the cover, header and footer (numbers in the panel, areas dragged in the preview) and the Page layout tab (cover page and body pages, the layout chosen above them), 0053 add and delete, 0066 token pickers, 0067 link to the token.
