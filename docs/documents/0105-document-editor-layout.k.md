---
keimeno-format: 1
title: "The document editor's layout"
type: "adr"
decided: "2026-12-01"
items:
  - "B-251"
  - "B-252"
  - "B-253"
  - "B-254"
  - "B-255"
  - "B-256"
  - "B-257"
  - "B-258"
  - "B-268"
number: "0105"
packages:
  - "vscode"
  - "editor"
refines:
  - "0027"
  - "0054"
  - "0055"
  - "0080"
  - "0086"
status: "Accepted"
summary: "The layout of the document editor: top bar, path bar, inspector, review markers (read first for the editor around the page)."
topic: "VS Code extension"
---

<!-- keimeno: #6yc1np5fsf -->
# The document editor's layout

Backlog item 251, done 2026-12-01, with items 252 to 258 after it; item 268 builds on it. From the mockup of item 245 (https://claude.ai/artifact/C7K7FUHkj3HMEVQLBCp8qr, page "Document editor"). Supersedes ADRs 0054, 0055, 0080 and 0086 where they differ, and refines ADR 0027.

<!-- keimeno: #72bpf6smka -->
## Context

The UX principles (`ux-principles`) give both editors one shape: a top bar, a rendered surface in the centre and an inspector on the right, each region holding one kind of decision. The document editor is not built that way yet. The style at the cursor is in a panel under the toolbar, with a card per style (ADRs 0054, 0055). The document's properties are in a panel above the page (ADR 0080). Review comments are cards in the right margin, or numbered markers when the editor is narrow (ADR 0086). The variant, the ID, what refers to a block and the checks of a block have no place at all. Nothing on the page shows which block is selected or what style it has, and a nested selection, a cell in a row in a table, cannot be chosen level by level.

The mockup of item 245 draws the editor at 1440 px with the Object tab and with the Review tab, and at 760 px in a table cell. It proposed answers to the open questions of the UX principles. This ADR records them.

<!-- keimeno: #8jwk85vqx9 -->
## Decision

<!-- keimeno: #14zz4c8tcd -->
### Four regions

From top to bottom and left to right: the top bar, the path bar, the page, and the inspector. Each holds one kind of decision:

- **The top bar** holds what is applied often or chosen once per block: the block list (ADR 0029), Strong, Emphasis, Code and Link, the lists, the insert group (Table, Figure, Code block, Contents), Reference, Export DOCX, Style editor, and a button that shows or hides the inspector. Its keys stay as ADR 0027 has them. When the editor is narrow, the insert group folds into an Insert menu and the rarest actions into a More menu (`⋯`); the block list and the marks never fold. (Built with item 271: the bar never wraps, and folds in a fixed order, first Export DOCX and Style editor, then Reference, the lists, the insert group and the table buttons. The review buttons and Show resolved comments moved to the Review tab with item 254. The zoom is in VS Code's status bar, ADR 0106.)
- **The path bar** is the breadcrumb of the selection (below).
- **The page** is the document as it is now (ADR 0028), with the node chosen in the path bar outlined and its style tag in the left margin, and the review markers in the right margin.
- **The inspector** is a panel on the right with three tabs: Object, Review and Problems. (Renamed with item 257, decided with the product owner on 2026-12-03: the Object tab is called Properties, with the icon ⓘ, the name that other editors use for the properties of what is selected. The rest of this ADR keeps the old name.)

There is no floating toolbar at the selection. It would cover the text being written, compete with the review markers, and be harder to reach from the keyboard than keys and the top bar.

<!-- keimeno: #377bhgsdp3 -->
### The path bar

- **One row under the top bar, at every width.** It never folds into the inspector, so the selection can be read and changed when the inspector is closed.
- **One level per node,** from the document down to the mark at the cursor. The first level is the document, by its title. Then the section, by its heading (`§ 2.1 Measurements`), then each container: list, list item, table, row, cell, figure. Then the block, by its style (`¶ caption`, `¶ table cell`). Last, the mark or character style at the cursor, if there is one (`emphasis`). For example `Report › § 2.1 Measurements › Table 1 › Row 2 › Cell 3 › ¶ table cell`.
- **Each level is a button.** Choosing it selects that node on the page and shows it in the Object tab. The section selects its heading. A figure is the level above its caption, as the reader sees them together, although the caption is a paragraph of its own in the file (ADR 0102).
- **Narrow:** the levels at the start fold into `…`, which opens them as a menu. The block and the levels next to it stay.
- **Keyboard:** `Ctrl+Shift+.` (`Cmd+Shift+.` on a Mac), as for VS Code's own breadcrumbs, moves the focus to the path bar, on the level of the block. Left and Right move between levels, Enter or Space chooses one, and Escape returns the focus to the text.
- It replaces the state line of ADR 0055.

<!-- keimeno: #c5fyy8gxpt -->
### The selection on the page

- **The page outlines a node only when the cursor does not already show it:** the level chosen in the path bar, until the selection moves, and the level that has the focus in the path bar, so that moving through the levels shows each one. A container (a table, a list) is outlined as a whole. While the person only types, nothing is outlined and no tag is shown; the path bar names the block and its style. (Changed on 2026-12-01 with item 252: at first the block at the cursor was always outlined and tagged, which was noisy while typing.)
- **The style tag of the top-level block** that holds the outlined node is in the left margin, beside its first line: `¶ body`, `¶ caption`, `▦ table`. The tag is a label, not a control; the style is changed in the block list or the Object tab.
- The outline and the tag are a view, as the page template is (ADR 0028): not in the source, the DOCX or the undo history.

<!-- keimeno: #v56mnkcm48 -->
### The inspector

- **320 px wide,** resizable by its left edge from 260 to 440 px.
- **Below 1000 px of editor width it folds into a rail** of three tab buttons on the right, each with an icon and a count. A button opens its tab as a drawer over the page; Escape or a second click closes it, and the focus returns to where it was.
- **The Inspector button** of the top bar shows or hides it, wide or narrow. Whether it is shown, its width and its tab are kept in the state of the webview, per editor, and never written to the project (principle 17).
- **It follows the selection,** after the pause that the top bar waits (ADR 0027), so that typing never waits for it (ADR 0101).

<!-- keimeno: #vkntm8x0tn -->
### The Object tab

It shows the node chosen in the path bar, in sections, each only where it applies:

- **Style:** the style, as a list where it can be changed: for the block at the cursor and for its table. Elsewhere it is named. A block has no variant of its own: a variant belongs to a mark in a style (ADR 0026), so the variants are under the marks. (Changed with item 253: the mockup showed a list of variants, which the model does not have.)
- **Marks in this style:** each mark and character style the style offers, whether it is on, and its key; the marks it does not offer, with Declare variant (ADR 0026). A character style is applied and removed here, not in the top bar; one that has no place at the selection is disabled with the reason. (Item 272.)
- **Identity,** for a referenceable node: its ID, Copy reference, and what refers to it, each a link to the place. For a figure, also its picture (image or diagram), alt text, decorative and size, with Replace image. What refers to it is looked for in this document; references from other documents are left for later.
- **Caption,** for a figure or a table: Add caption when it has none, which puts the caption where the stylesheet puts captions of its kind, or Go to caption. Without a caption it has no number (ADR 0102). It is here and not in the top bar, as a considered change rather than one made every few sentences. (Item 272.)
- **Appearance:** what the style looks like, in one or two sentences, read-only, with Edit style (ADR 0055). No font, size or colour can be set here (principle 2).
- **Checks:** the diagnostics of this node, or that there is nothing to report.
- **The document,** when the first level of the path bar is chosen: its metadata, with what is explicit, inherited from the project, missing or set by the system, edited as ADR 0080 says. The panel above the page goes. (Built with item 257: the same panel, so that a draft is kept while other nodes are chosen. The path bar is far from the tab, so there are three more ways to the document, decided with the product owner on 2026-12-03: a click on the desk around the sheet, as in other design tools; a click on the cover, title block, header or footer, which show its properties, with the focus on the title; and a link "Document:" with the title and › at the top of the tab whenever another node is shown.)

It replaces the style cards under the toolbar (ADRs 0054, 0055). The usage of a style moves to the style editor (`Uses in project`, item 259); the document editor no longer works it out. A figure that is in the document is edited here; the figure prompt stays only for inserting one, because a new figure needs its alt text before it is in the document. (Changed with item 253.)

<!-- keimeno: #5sb1jvyby5 -->
### The Review tab

- The threads of the document's reviews (ADR 0086), the selected one open, with Resolve and Open review. At the top, the round's status with Pull and Push. Resolved threads are folded under a count. Threads whose text is gone are listed with Reattach to selection. Changes made in Word are listed and never applied.
- **On the page, a numbered marker** in the right margin beside each commented passage, at every width. Choosing a marker opens the Review tab at its thread and highlights the passage; selecting a commented passage selects its thread.
- The margin cards of ADR 0086 go. The right side of the page belongs to the inspector alone.
- (Built with item 254.) Only open comments are placed on the page; resolved threads and changes made in Word have no marker. A thread whose quote is no longer in the text, or whose block is gone, is listed under Text gone. Reattach to selection writes the place paragraph of the thread again, in a form that `review pull` writes (ADR 0084), so the review document keeps its layout. The place is the block with an ID that holds the selection, else the nearest one at the top level before it, then after it; the position is added only when the quote alone would find another occurrence, and a passage that cannot be found again from its place is refused with the reason.

<!-- keimeno: #3x360q7207 -->
### The Problems tab

The diagnostics of the document, those of the selected node first, each a link to its place, with the quick fixes that VS Code's Problems panel offers. The count is on the tab and on the rail. VS Code's own Problems panel stays as it is.

(Built with item 255.) The tab lists "At the selection" and then "Elsewhere", or "In the document" when nothing is at the selection. Within each, the problems follow the order of the document, and those about no block, such as the metadata, come last. The quick fixes of a document's checks are Declare variant and the update of a moved reference path; the host runs the same command as VS Code's Problems panel, which checks again that the fix applies.

<!-- keimeno: #g5ztea6hgv -->
### The missing-variant message

When a mark is refused because the style does not offer it, two things happen:

- **At the selection,** a short note, read out by a screen reader: "Strong is not offered in Caption, so nothing was changed.", with Declare variant and Dismiss. It goes on the next key or click elsewhere. It replaces the notice line for this refusal; other notices stay on the notice line.
- **In the Object tab,** the mark's line says "not offered" with Declare variant, and stays as long as the style is the same.

(Built with item 256.) The note is under the cursor. The key or click that refused the mark does not close it. Tab moves the focus into the note, so that Declare variant can be reached from the keyboard, and Escape closes it and gives the focus back to the text. The line in the Object tab was already there (item 272).

<!-- keimeno: #s834q381nr -->
### Keys for styles

Each paragraph style of the stylesheet gets a Command Palette entry, "Stanza: Apply Style › Note", so that people can bind their own keys in VS Code. Project styles get no default keys. Block types keep the keys of ADR 0027.

<!-- keimeno: #c6nd57s0te -->
## Consequences

- Each kind of decision has one place: what is applied often in the top bar, what is selected in the path bar and on the page, what a node is in the Object tab. The UX principles' layout table becomes true of the document editor.
- The page loses three things above it (the style panel, the state line, the properties panel) and gains one row, the path bar.
- The right margin holds only markers, so the inspector and the comments no longer compete for the side of the page. A thread is read in the tab, not beside its text, which is one click further than a card at a wide width.
- The editor needs a model of the selection path: the nodes from the document to the cursor, with sections from the headings. The Object tab, the outline and the Problems order all use it.
- The figure prompt is only for inserting a figure (item 253).
- The style editor (ADR of item 259) gets `Back to document`, which returns to the node the path bar showed.
- Tests: the path for paragraphs, headings, list items, table cells, figures and captions; choosing a level selects and outlines it; the bar folds when narrow; the inspector folds below 1000 px and the drawer closes with Escape; the Object tab for each kind of node; markers and threads select each other; the missing-variant note and its line; one command per style.

<!-- keimeno: #gwwy5d89a6 -->
## Alternatives considered

- **A floating toolbar at the selection.** Brings the marks next to the text, but covers it, competes with the markers, and is harder to use from the keyboard and with a screen reader.
- **Comment cards beside the text when wide, as now.** Word does this, but then the inspector and the cards both want the right side. Putting the inspector over the margin hides the cards; putting the cards in a second column leaves too little page in a split window.
- **The breadcrumb in the inspector.** It would disappear when the inspector is closed or folded, which is when the editor is narrow and the selection is hardest to see.
- **The breadcrumb in VS Code's status bar.** It is far from the text, and its items cannot be reached from the webview by keyboard.
- **The missing-variant message in one place only.** A note at the selection alone is lost once dismissed; a line in the inspector alone is not seen when the inspector is closed.
- **Default keys for project styles.** Each project has other styles, so a key would mean something else in each, and would clash with the keys of VS Code and of the person's own extensions.
