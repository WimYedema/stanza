---
keimeno-format: 1
title: "The style editor's layout"
type: "adr"
decided: "2026-12-03"
items:
  - "B-259"
  - "B-260"
  - "B-261"
  - "B-262"
  - "B-263"
  - "B-264"
  - "B-265"
number: "0107"
packages:
  - "vscode"
refines:
  - "0026"
  - "0036"
  - "0037"
  - "0038"
  - "0039"
  - "0040"
  - "0041"
  - "0050"
  - "0053"
  - "0066"
  - "0067"
status: "Accepted"
summary: "The layout of the style editor: its views, the samples of every style, the marks grid and one inspector (read first for the style editor)."
topic: "VS Code extension"
---

<!-- keimeno: #se9amamfd3 -->
# The style editor's layout

Backlog item 259, done 2026-12-03; items 260 to 265 build it. From the mockup of item 246 (https://claude.ai/artifact/C7K7FUHkj3HMEVQLBCp8qr, page "Style editor"), read again against what changed in the document editor (ADRs 0105, 0106). Supersedes ADRs 0036 to 0041 where they differ, and refines ADRs 0026, 0050, 0053, 0066 and 0067. Decided with the product owner on 2026-12-03, with the views renamed: the mockup's Specimen is Styles, and Theme tokens is Theme.

<!-- keimeno: #0hzjys5ypg -->
## Context

The UX principles (`ux-principles`) give both editors one shape: a top bar, a rendered surface in the centre and an inspector on the right. The document editor has it since ADR 0105. The style editor still has a tab per family, a list of entries, a panel with every property of the selected entry and a sample document under it (ADRs 0036 to 0041). A person sees one family at a time, the panel shows every property whether the style sets it or not, and a mark that a style does not offer is only found when an author runs into it.

The mockup of item 246 draws four views at 1440 px: the specimen with a style selected, the grid of styles against marks with a gap selected, the table styles with a part selected, and the theme tokens. It was made before the document editor was built. Building that editor changed some of its answers, and the same reasons apply here:

- **A variant belongs to a mark in a style and is inherited per mark** (ADR 0006, ADR 0026). The document mockup showed a list of variants for a block, which the model does not have (ADR 0105, Object tab). The style mockup has the same kind of slip: it offers to declare Strong in Caption "as in Body", but Caption is based on Body, so if Body declares Strong, Caption has it already. A gap is only where no style in the chain says anything about the mark.
- **The model has `false` for a variant** that a style switches off (ADR 0006). The stylesheet can already say "not offered here", so "left undeclared on purpose" needs no new syntax.
- **The parts of a table style are those of the model:** the table, the header row, the banded rows, the borders and the cell style (ADRs 0040, 0059). The mockup shows "Body rows" and a "Rule below" the header, which the model does not have.
- **The inspector of ADR 0105** is 320 px, resizable, and folds into a rail below 1000 px. Its first tab is called Properties. The top bar never wraps and folds in a fixed order (item 271). The style editor follows both.
- **The breadcrumb.** ADR 0105 put the breadcrumb of the document editor in a path bar, not in the inspector, so that it stays when the inspector is closed. The mockup puts the style editor's breadcrumb at the top of the inspector.
- The mockup does not show adding, deleting or renaming a style, the label and the base, the built-in styles that a stylesheet may leave out (ADRs 0102, 0103), or how to go from the samples to the grid.

<!-- keimeno: #by7h4mj2w6 -->
## Decision

<!-- keimeno: #mwr0kqntpf -->
### Three regions

The top bar, the centre and the inspector, as in the document editor. The centre shows the view chosen in the top bar. The samples, the grid and the table samples are read-only; every change is made in the inspector, as an edit of the open text of the stylesheet (ADR 0037), so VS Code's undo takes it back.

The custom editor stays as ADR 0036 has it: it opens on the stylesheet that the project names, with "Open With" or Stanza: Edit Styles, it refuses other files, it follows the text, and a stylesheet with errors shows what is wrong and offers the text.

<!-- keimeno: #mpgqsnm5qw -->
### The top bar

From left to right:

- **Back to document,** when the style editor was opened from a document (below). Otherwise it is not there.
- **The views:** Styles, Page layout, Theme and Uses in project. The mockup called the first Specimen, a word of type foundries that the people who own a house style seldom use; the views are named after what they hold, and Word calls a page of style samples a gallery of styles. Theme is the name of ADR 0036; "tokens" is a word of the file.
- **Find,** a field that filters the view by the name or label of a style or token. In Page layout it is not shown.
- **The count of undeclared marks,** "3 undeclared marks", or nothing when there are none. A click opens the marks grid with Only gaps.
- **Unsaved changes and Diff,** while the stylesheet has changes that are not saved. The count is of the changes, compared with the saved file: a property set, changed or taken off, a token changed, a style added or deleted, each one. Diff opens VS Code's comparison of the file with its saved version. A variant declared from the document editor (ADR 0026) is counted too, since it is in the same open text until it is saved.

**Narrow:** the bar never wraps. It folds in this order: Find becomes a button that opens the field, then Diff goes into a More menu (`⋯`), then the views become a list. Back to document and the count of undeclared marks never fold.

<!-- keimeno: #wjjfqndp14 -->
### The inspector

- **320 px wide,** resizable by its left edge from 260 to 440 px, as in ADR 0105. Below 1000 px of editor width it folds into a rail with one button, and selecting something in the centre opens it as a drawer over the view; Escape closes it and the focus returns to what was selected. Its width is kept in the state of the webview, never in the project.
- **One panel, no tabs.** It shows what is selected in the centre: a style, a cell of the grid, a part of a table style, or a token.
- **The breadcrumb is its first line,** as the mockup has it: the family, the style and the part, each a link that selects that level (`Paragraph styles › Note`, `Paragraph styles › Caption › Strong`, `Table styles › table › Header row`, `Theme › Colours › harbour`). Unlike the document editor, the style editor needs no path bar: every level is a sample or a part that is visible and outlined in the centre, and the levels are at most three.
- **Under it, the style:** its label (ADR 0034) and name, its base, which can be changed, and Delete, under the rules of ADR 0053. A reserved style has no Delete, and says why.

For a style, the inspector then has these sections:

- **What it sets:** each property the style sets itself, with its value and a button that takes it off. Then **Set a property,** which lists the properties it does not set, grouped as ADR 0038 groups them for its family.
- **Inherited:** each property it gets from a base, with the value and the style it comes from, which is a link to that style.
- **The rest** behind one link: "Show the 14 properties nobody sets". Nothing is hidden for good, so a value can always be found (ADR 0038).
- **Colours and fonts are theme tokens,** picked from a list with a swatch or a sample (ADR 0066), with a link to the token in the Theme view (ADR 0067).
- **Marks in this style,** for a paragraph style: each of Strong, Emphasis, Code and Link, as one of: declared here (with what it changes, and its properties to edit); inherited, "as in body"; left off on purpose, here or in a base; or undeclared, with a link to its cell in the grid.
- **Uses in project:** how many blocks in how many documents use it (ADR 0052), with a link to the Uses in project view.

This replaces the panels of ADRs 0037 to 0040. What they decided about edits stays: a change is an edit of the open text, refused when the result has an error, and the panel follows the file without losing the focus. The collapsible groups of ADR 0041 go: the inspector shows little enough to need none.

(Built with item 261.) The inspector of ADR 0105 holds one panel. The rows of the three lists are built once per style and hidden or shown as the file changes, so the focus stays. A property chosen in Set a property, or with Set here on an inherited one, joins what the style sets with an empty field until it gets a value; it is forgotten when another style is selected. Whether the properties nobody sets are shown is kept from style to style. A link to a base selects that style in the Styles view. A mark row offers what fits its state: Declare (with the usual look of the mark), Change here (declared with no changes, its properties opened), Leave off, and × to take off what the style says. The host counts the uses with the usage index when it sends the samples: blocks and documents that use the style directly or by default, and the blocks that reach it only through a style based on it. Until the later items: the link of an undeclared mark to its cell comes with item 262 and the link to Uses in project with item 265; a built-in style the file leaves out says so and has no Delete.

<!-- keimeno: #hgfz8tm3bp -->
### Styles: the samples

- **Every paragraph and character style once,** in groups: Headings, Text, Lists, Figures and captions, Contents, Tables and Character styles. Each group can be collapsed and shows its count; which are collapsed is kept in the state of the webview.
- **The group of a style** follows from the model. The reserved styles have their group: `heading-1` to `heading-6` in Headings, the list styles in Lists, `figure` and `caption` in Figures and captions, the `toc` styles and `table-of-figures` in Contents, `body` and `code` in Text. Any other style is in the group of the first reserved style in its chain of bases, else in Text: a `note` based on `body` is Text, an `unnumbered-heading` based on `heading-1` is a Heading.
- **Each sample is labelled** with its label, its name and its base ("based on body"). A built-in style that the stylesheet leaves out (`figure`, `caption`, `table-of-figures`) is shown and marked "built in". The first change to it writes the whole built-in style into the stylesheet, with the change, so that it looks as before apart from that change.
- **The text of a sample is real content:** the first block that uses the style in the document the style editor was opened from, else in the project (ADR 0052), on one line. A style that nothing uses shows its label as its text. A character style is shown on a word inside `body`.
- **It is drawn** with the editor of ADR 0022 and the CSS of ADR 0021, read-only, as the sample document of ADR 0036 was, and drawn again when the text changes. A click on a sample selects the style; the selected sample is outlined.
- **Add a style:** each group of paragraph styles, Tables and Character styles has a "New style" button, which asks for the name and the base as the form of ADR 0053 did, and selects the new style. The rules of ADR 0053 stay.
- **Table styles** are in the Tables group as sample tables (below).

(Built with item 260.) The samples are drawn as plain elements with the classes of the CSS of ADR 0021, not with the editor, so that each can have its label beside it; the CSS of the stylesheet, built-in styles included, is put in the page once and serves the preview of Page layout too. The text of a sample is cut at a word to one line of 120 characters. A contents entry without real text of its own shows the text of its heading, and `table-of-figures` that of a caption; a figure shows a box for its picture. An empty group is left out, apart from Character styles, so that New style can be reached there. New style takes the first style of its group as the base. The host sends the text of the samples when the editor opens, when it learns the document it was opened from, and when a document is saved, read from the files on disk. Until the later items: Back to document and Uses in project come with item 265, the count of undeclared marks with item 262; the inspector shows the panels of ADRs 0037 to 0040, which item 261 replaces; the Theme view lists the tokens and edits them with the panel of ADR 0050, which item 264 makes the sheet with where each is used; Page layout chooses Cover page or Body pages above its preview, as its list did (ADR 0096).

<!-- keimeno: #25mn0et28j -->
### The marks grid

The Styles view has two parts, chosen at its top: **Samples** and **Marks**. The count in the top bar opens Marks with Only gaps.

- **One row per paragraph style** that can hold marks, so not `code` or `figure`, whose blocks take none (ADR 0026). **One column per mark:** Strong, Emphasis, Code and Link. Each cell draws the mark in that style, on a few words.
- **A cell is one of four things:** declared in this style; inherited from a base, which names it; left off on purpose, in this style or a base, drawn grey; or **undeclared**, when no style in the chain says anything about the mark, drawn striped. Only an undeclared cell is a gap and is counted.
- **A group filter and Only gaps,** which leaves the rows that have a gap. Find filters the rows.
- **Selecting a gap** shows three answers in the inspector, with a preview of the style's sample with the mark on:
  - **Declare it,** with the usual look: Strong bold, Emphasis italic, Link underlined, Code as the text around it, as Declare variant in the document editor writes it (ADR 0026).
  - **Declare it with changes:** declared, and its properties open in the inspector to be set.
  - **Leave it off:** written `strong: false` under `variants`. The mark stays unavailable in this style and in the styles based on it that do not declare it.
- **Where it is written.** When the style's bases have the same gap, the answer says where it goes: in this style only, or in the first style of the chain, where the gap starts, "Body, and the 9 styles based on it that say nothing about Strong". This style only is the default.
- **Apply, and Next gap,** which selects the next undeclared cell, row by row.
- A cell that is left off on purpose is selected like any other. It shows where it is switched off and offers to declare the mark in this style, which writes a variant over the `false` of the base.

<!-- keimeno: #2r7m8bt969 -->
#### "Left off on purpose" in the stylesheet

It is the `false` that ADR 0006 already reads: a variant switched off, here on a style that has no variant to switch off. The stylesheet format does not change. The `core` package gets a way to tell the three states apart for a style and a mark: declared (and where), switched off (and where), and undeclared (and the first style of the chain). Today resolution treats `false` and nothing the same, which stays true for what authors may do.

The document editor follows (ADR 0105, ADR 0026). When a mark is refused in a style that switches it off on purpose, the note at the selection says "Strong is left off in Caption on purpose" and offers Edit style, which opens this grid at the cell, in place of Declare variant. The diagnostic `mark-not-allowed` of such a use has no quick fix. Declare variant in the document editor stays for a mark that is only undeclared.

(Built with item 262.) In `core`, `markState` gives the state of a mark in a style: the nearest style of the chain that mentions the mark decides, as resolution does; `markGaps` lists the gaps of the styles whose blocks take marks, all but `code`, `figure` and the styles based on them. The grid has a row per such style, built-in styles included, with the label as a link that shows the style in the samples. A cell draws a few words in the style, with the mark on one of them, and says its state in words. Selecting a cell that is not a gap shows its style in the inspector with the mark as the third level of the breadcrumb and its row outlined: that row already offers Declare, Change here, Leave off and ×. Declare it with changes writes the usual look, as Declare it does, and then opens the variant's properties, so that the mark is never declared with no look at all. The preview of a gap draws the usual look with the page's own CSS, as the answer would. A refused mark carries where it is left off (`leftOff`) in place of the Declare variant fix; the top bar and the list of the block keep such a command enabled, "Heading 1 (strong left off)", so that the note can be reached, and Edit style opens the grid at the cell. The inspector of the document editor says "Strong: left off on purpose" with Edit style… in the same place.

<!-- keimeno: #7j8dktey5g -->
### Table styles

Each table style is a sample table in the Tables group of the samples, labelled as a paragraph style is: a header row and four body rows, so that banded rows show, with fixed text.

- **Its parts can be selected,** by clicking the sample or from a row of buttons under it: **Table** (the cell style and the cell padding), **Header row** (its background, repeat, and the text properties of its cells), **Banded rows** (the odd and even colours, ADR 0059), **Borders** (outer, inside horizontal, inside vertical) and **Cell text,** which selects the cell style in the samples.
- **The inspector shows that part:** what it sets, what it inherits and from where, and the other parts as links, each with what it sets in a few words ("Borders: inside horizontal 0.5 pt"). The breadcrumb is `Table styles › table › Header row`.
- What ADR 0040 decided about a border stays: it is written as one unit, and a derived style cannot take one off.

(Built with item 263.) A click in a header cell selects the header row, in a body cell the banded rows, within 4 px of the edge of a cell or on the table between cells the borders, and anywhere else in the sample the table; Enter selects the table. The buttons are under every sample table, the one of the selected part pressed. The chosen part is outlined in the sample: the header row, each banded row, or the table dashed for the borders. The table part is the style itself, so its breadcrumb is `Table styles › table` and the style's link in a longer breadcrumb selects it. The label, base and Delete of the style and its uses stay under the breadcrumb for every part. A link to another part says what it gives, set here or inherited ("Header row: repeat, bold"), or "nothing set"; Cell text names the cell style, through the bases, and selects it. The sample table is drawn in that cell style too.

<!-- keimeno: #y52f6mfpbc -->
### Theme

- **A sheet of the colour and the font tokens,** each with a swatch or a sample and how many styles use it. Find filters it.
- **The inspector of a token** shows its value, edited as ADR 0050 says, then **Used by:** every style and part that uses it, the banded rows and borders, and the cover, header and footer of each page layout, each a link to the place. A line says that a change reaches all of them, in every document of the project.
- **New token** is at the end of each kind, as the form of ADR 0050 was. Renaming and removing a token stay in the text (ADR 0050).

(Built with item 264.) `tokenUses` in `core` lists every use of a token in the stylesheet: a property a style sets itself (an inherited value is the base's use), a variant of a mark, the header row, banded rows and borders of a table style, the background of a row or area of a cover and of a header or footer grid, and the colours of diagrams. A token on the sheet says "2 styles · 1 page layout", or "Not used"; each style is counted once. "+ New colour" and "+ New font" end their kinds and open the form of ADR 0050 in that place; once the file has the token, the form closes and the token is selected. The inspector of a token has the breadcrumb `Theme › Colours › brand`, whose first two levels select no token; the value; and Used by, one line per place with the properties that use it there ("table › Borders: outer, inside horizontal"). A style opens at its sample, a variant at its cell in the marks grid, a part of a table style at that part, and a cover, header or footer at its layout in Page layout, on the cover page or the body pages. The colours of diagrams have no view, so they are named without a link. The last line says how many places a change of the value reaches, in every document of the project.

<!-- keimeno: #3myfweqytg -->
### Page layout

The view of ADR 0096, kept as it is: the layout chosen at the top, then Cover page and Body pages, each with its panel and its preview. Its panel is its inspector. It starts on the layout of the document the style editor was opened from.

<!-- keimeno: #1zr0dxhjhz -->
### Uses in project

The uses of the selected style, from the usage index (ADR 0052), by document, each with its kind (direct, default, or inherited through a named style) and a link that opens the document at the block. With no style selected it asks for one. It is there to look at before a change: the inspector's line "14 notes in 4 documents" opens it.

<!-- keimeno: #m07vj7r62w -->
### Between the editors

- **Edit style** in the document editor's Properties tab opens the style editor in the Styles view, on Samples, with the style selected and its sample in view; the sample shows the text of the block the person came from. The Style editor button of the top bar and Stanza: Edit Styles open it on the Styles view with the style of the block at the cursor selected.
- **Back to document** returns to that document editor and selects the node that its path bar showed (ADR 0105). It is not shown when the style editor was opened another way, or after that document was closed.

(Built with item 265.) Edit style, the Style editor button and Stanza: Edit Styles with a document editor in front all take the style of the level chosen in the path bar, or of the block above a chosen mark, with the text of that block on one line, at most 120 characters; the sample of a paragraph style shows that text in place of its first use. From the palette, the command asks the document editor in front for its style, which sends the command back with it and the document. Back to document is first in the top bar and never folds; it brings that document editor to the front, which keeps its state while hidden, so its selection and path bar are as they were. It goes when the tabs show no document editor on that file, and a style editor opened another way has none. Uses in project is the fourth view and has no Find. It shows the uses of the style selected in the Styles view, asked of the host each time the view is shown and again when a document is saved: per document, one line per block and kind ("named", "by default", "through note"), with the text of the block, cut as a sample is, and a click opens the document at its top-level block. The inspector's line of uses has Show every use, which opens the view, for a style that something uses. The host opens only a path inside the project that ends in `.stanza.md`.

<!-- keimeno: #eahead6qvz -->
## Consequences

- One place per decision in the style editor too: which view in the top bar, what to look at in the centre, what to change in the inspector. The layout table of the UX principles becomes true of it.
- A person sees every style at once and can find every gap in one grid before an author runs into it.
- A gap gets a decision written in the file. A stylesheet can now say that a mark is not offered in a style on purpose, with a form that Git shows, and the document editor stops offering to undo that decision in one click.
- The inspector is shorter than the panels: what the style sets first, the rest one click away. A property that nobody sets is no longer seen at a glance, which is the price.
- `core` needs the three states of a mark in a style, the group of a style, and a list of where each token is used (styles, parts, page layouts). The usage index of ADR 0052 gives the samples their text and the Uses in project view its list.
- The samples and the grid are drawn again when the text changes, so their cost counts against the budget of a change (ADR 0101). A stylesheet of 30 paragraph styles gives 30 samples and 120 cells.
- Tests: the group of each style; the states of a cell for declared, inherited, off here, off in a base, and undeclared; the count; each answer to a gap and where it is written; a built-in style written in full on its first change; the parts of a table style; the uses of a token; the inspector's sets, inherited and hidden lists; the top bar folding; Back to document; the document editor's note for a mark left off on purpose.

<!-- keimeno: #fz3wjya316 -->
## Alternatives considered

- **A new key for a mark left undeclared on purpose,** such as `undeclared: [code]` on a style. `false` already means "not offered here", is read everywhere, and inherits as authors expect. A second way to say it would leave two spellings to keep apart.
- **Counting every inherited gap, without saying where it starts.** A `body` without Code would show as one gap in each of 15 styles, and declaring it 15 times would give 15 variants where one in `body` does. The answer names the first style of the chain, so the choice is made once where it belongs.
- **A path bar, as in the document editor.** The selection in the style editor is always visible as an outlined sample or part, and it has at most three levels, so a row of its own would add height for nothing the centre does not show.
- **The grid as a fifth view in the top bar.** It is part of the specimen in the UX principles: the same styles, seen against the marks. A switch inside the Styles view keeps the views to the four kinds of thing a stylesheet holds.
- **Keeping a tab per family** (ADR 0036). It shows one family at a time, and a person comparing a caption with the body has to switch tabs.
- **An inspector with every property, as the panels have** (ADRs 0037, 0038). It shows a long list in which what the style actually decides is hard to find.
