---
keimeno-format: 1
title: "UX and Design Principles"
---

<!-- keimeno: #3hecnansk4 -->
# UX and Design Principles

<!-- keimeno: #az0p39fedh -->
## Purpose

Stanza's interface should follow from its document model. What something is gets chosen in the content, how it looks is decided once in the stylesheet, and each has its own place on screen.

These principles guide the user interface of Stanza: the document editor and the style editor, as they first ship inside VS Code. New screens and features are judged against them. They build on the product principles in the Product Vision, especially "Meaning before appearance", "No silent direct formatting" and "Constraint is a feature".

This note sets the direction for the editors. The ADRs describe the editors as they are built, for example 0026, 0027, 0029, 0054, 0055, 0080 and 0086 for the document editor and 0036 to 0041 for the style editor. Where an ADR and this note differ, the ADR stays as it is and describes what is built, and a new ADR will supersede it. The way there is first a mockup of each editor (backlog items 245 and 246), then the new ADRs, screen by screen. "Where the editors are today" lists the differences.

<!-- keimeno: #y6fwcwafrb -->
## Principles

<!-- keimeno: #xbk60t2dq1 -->
### 1. The interface mirrors the document model

A Stanza node has a type, a style, an optional variant, inline marks and a stable identity. Each of these gets one clear home in the UI, so the screen teaches the model instead of hiding it.

- Type (paragraph, heading, list, table, code block) and style are chosen in the block list of the top bar.
- Variant, marks and identity are in the inspector; the most used marks are also on keys and in the top bar.
- Appearance lives in the stylesheet and is edited in the style editor.

*Why:* Word blends these into one ribbon, which is a large part of why its documents drift into direct formatting. If the UI keeps the concepts apart, users keep them apart too.

<!-- keimeno: #z96mzn2852 -->
### 2. Show what something is, not knobs for how it looks

The inspector shows a node's computed appearance read-only, with its inheritance chain, and offers "Edit style" as a deliberate jump to the style editor. No font, size or colour control ever appears in the writing view.

*Why:* an editable font field in the inspector would look like direct formatting even if it changed the stylesheet. Users would expect to change one paragraph and change forty documents instead. Making style edits a visible change of place keeps the consequence clear.

<!-- keimeno: #3t4gtd25t9 -->
### 3. Fixed vocabulary in a fixed order, project vocabulary after it

The core block types are the same in every project, so they come first in the block list of the top bar, always in the same order, and users learn them once. The paragraph styles of the project follow in the same list, since choosing a style is about as frequent as choosing a block type. Variants and character styles also come from the stylesheet; they appear in the inspector and change with the selection.

*Why:* stable controls build muscle memory; contextual controls stay short because they list only what applies. One list for the block, with the fixed part first, keeps both: the same place in every project, and the project's own styles where they are chosen.

<!-- keimeno: #vxcb1ywv54 -->
### 4. Offer only what is valid here, and explain what is missing

The inspector lists the marks and variants the stylesheet defines for the current style. If an author asks for one that does not exist (Strong in a caption), the editor applies nothing, says why, and offers a way forward: add the variant, use another mark, or cancel.

*Why:* hiding an option silently makes the product feel broken; inventing formatting breaks the core principle. A short explanation with an explicit next step turns a constraint into guidance.

<!-- keimeno: #pt48754h86 -->
### 5. Frequency decides distance

The actions people use most sit closest to the hands. Strong, emphasis, code and link are on keys first, and in the top bar. Block type and style are one click away in the top bar. Less frequent, deliberate edits such as variant and references live in the inspector.

*Why:* the inspector is far from the cursor. It is the right place for considered changes and the wrong place for something applied every few sentences. Keys are closer than any toolbar, and work the same for a person who does not use a mouse.

<!-- keimeno: #c4hynwn7f3 -->
### 6. Make structure visible on the page

The selected block is outlined and tagged with its style in the margin (for example ¶ body). The inspector opens with a breadcrumb such as § Vision › ¶ body › strong, and each level can be clicked to re-target the inspector (backlog item 192 for the headings).

*Why:* in a semantic editor the structure is the content. Selection is nested, so users need to see and choose which level they are acting on, without opening the source.

<!-- keimeno: #5f7vpt8jsw -->
### 7. Identity and relationships are first-class properties

Every referenceable node shows its stable ID, what references it, and a way to copy a reference to it. Broken references appear under Checks and in the Problems tab. A reference can be looked at without leaving the place (backlog item 195).

*Why:* structural references are a core promise of the product. If IDs and links are only visible in the source file, authors will not trust or use them.

<!-- keimeno: #p3858th297 -->
### 8. Review comments are data to resolve, not edits

Comments imported from Word appear in a Review tab, anchored to the content they refer to, with margin markers on the page. Comments whose anchor no longer exists are reported with a way to reattach them. Tracked changes from Word are listed but never applied automatically.

*Why:* this follows the publication model, where content flows one way and comments flow back. Treating comments as a queue the author works through keeps the source the single source of truth.

<!-- keimeno: #j5mb7h5n37 -->
### 9. Fit the host before inventing

Inside VS Code, the editor uses VS Code's tabs, colours, focus styles and status bar, and leaves Git to VS Code's own views, where developers expect it. The layout is a top bar plus a right-hand panel because both fit naturally into an editor tab next to VS Code's own sidebars.

*Why:* the first users are developers who live in VS Code. The editor should feel like part of their tool, not a separate app squeezed into a tab.

<!-- keimeno: #fxxcftd8tf -->
### 10. Every constraint has an exit

When the editor says no, it also says what the author can do instead, and that is usually one click away. The style editor is the place to widen the vocabulary on purpose.

*Why:* "Constraint is a feature" only holds if users can see the reasoning and the way forward. A dead end teaches people to work around the tool.

<!-- keimeno: #kyd044fjpn -->
### 11. Render what is being edited

In the document editor the page is the content, so it is the editing surface. In the style editor the subject is the stylesheet, so the centre shows a specimen generated from it: every style once, labelled with its name and what it is based on, and read-only. Clicking a sample selects its style, and the inspector edits it.

*Why:* this is how browser devtools work. You select on the rendered page and edit the rule, never the element. A real document in the centre would look editable and would show only the styles it happens to use.

<!-- keimeno: #jjwwa2qn2t -->
### 12. Show the whole vocabulary and its gaps

The specimen includes a grid of styles against marks. Each cell renders the mark inside that style. Combinations the stylesheet does not declare are marked, and selecting one offers the choice: declare the variant, the same as the base style or with changes of its own, or leave it undeclared, so that the mark stays unavailable in that style (ADR 0026).

*Why:* otherwise a missing variant only shows up when an author runs into it. The person who owns the stylesheet can fix every gap in one place.

<!-- keimeno: #52tng2hdk5 -->
### 13. Show what a style sets, then what it inherits

The inspector lists the properties a style sets itself, each with a reset. Inherited values follow, each with its source. Properties nobody sets are hidden behind one link. Colours and fonts appear as theme tokens, not raw values.

*Why:* a form with every property, most of them "(not set)", hides the few decisions that matter and makes inheritance hard to follow.

<!-- keimeno: #y408gmwdhn -->
### 14. Context travels between modes

"Edit style" in the document editor opens the style editor on real content near where the author was. "Uses in project" shows every use of a style before a change is committed. "Back to document" returns to the same place.

*Why:* styling is usually prompted by something seen in a document, and checking a change needs real content, not only the specimen.

<!-- keimeno: #6q4h78zydh -->
### 15. Everything works from the keyboard and is announced

Every action can be reached and run with the keyboard, focus is always visible, a control that is on says so (`aria-pressed`), and what the editor says, such as a refusal and its reason, goes to a live region that a screen reader reads out. The chrome follows VS Code's themes, including light and high contrast.

*Why:* the editors already work this way (ADRs 0027, 0029); writing it down keeps new screens from losing it. A documentation tool is used for hours a day, by people who work in many ways.

<!-- keimeno: #7sv6hksd94 -->
### 16. Respond at once

An action shows its result within 100 ms, a document opens visible at once and becomes editable soon after, and work that takes longer never holds up typing (ADR 0101).

*Why:* an editor that lags teaches people to type ahead of it and to distrust what it shows. The budgets of ADR 0101 make the promise measurable.

<!-- keimeno: #wsz2hr1n7h -->
### 17. Never surprise with the files

Opening a document never rewrites it. A change from outside, by Git, another editor or an agent, is shown as such on the page (ADR 0062). The editor saves only what the author did.

*Why:* the files are the product, in Git and in review. People trust an editor that leaves their files alone, and stop trusting one that touches them unasked.

<!-- keimeno: #s034cepaak -->
### 18. One kind of thing, one look

Something that is the same kind of thing looks and behaves the same in every editor and every view. A page always lies on the same grey desk, whatever the theme, and nothing else lies there. Controls are always in bars and panels in the colours of the VS Code theme. The inspector is always on the right, with the same headings, rows and buttons. Selection, a gap and "left off on purpose" are always drawn the same way. A view that has nothing of a kind leaves it out; it never draws it differently.

This does not make the views alike. Each keeps its own content: the samples are a list, the marks grid is a grid. Only the shared pieces must match: the desk, the page, the bars, the inspector, selection and states.

*Why:* the views (the document, the samples, the marks grid, the page layout, the theme) are ways of looking at one model. When the same thing looks different in two places, people wonder whether it is a different thing. A shared look also means a new view needs no design decisions of its own.

<!-- keimeno: #dhmn2n3tyr -->
### 19. The author's words, not the model's

Where an author writes, the interface uses the words they already have for a thing; the precise words of the model stay where the model itself is edited, the data editor and `keimeno.yaml`. Principle 1 still holds for the structure: each concept keeps one home on screen. Only its name is the author's.

- **Name before category.** A thing is called by its own label wherever it has one: "New Risk", "Show all Risks", "Table of Risks". A general word is used only where no label fits.
- **Borrow before inventing.** A general word is the one that Word, Excel, Notion or Airtable use for the same thing. Where they differ, the one that matches what the author sees on the page wins: a yes or no that is drawn as a check box is a "Checkbox".
- **One word, one thing.** A word that the document editor already uses for something else is not used again: "list" is a bulleted list, so several values are "Multiple values". When an author's word is taken by something internal, the internal thing gives way: a key is an "ID", so a block's ID is shown as its "Bookmark", as Word calls it.
- **An action says what it does.** A button or hint starts with a verb and names its result ("Set column types…", "Add properties to these sections…"). A message says what happened and how to put it right.
- **Whole sentences.** A message is a sentence written around a label, never one put together from pieces, so that a label of any shape reads well and the text can be translated.
- **The model can be found.** An action that writes `keimeno.yaml` says so in a line, in the same plain words, so that an author who wants the model finds it.

The words in use:

<!-- keimeno: #qc6gnzbqpm -->
| The model | The document editor |
| --- | --- |
| data set | its label in the plural ("Risks"); "data" only in "Open in data editor" |
| record type | no word of its own: "Each row is a Risk", "Edit columns…", "Edit properties…" |
| record | a row of a table; a section with properties |
| field | a column of a table; a property of a section or a document |
| type of a field | Type: Text, Number, Date, Month, Checkbox, Choice, Multiple values, Link to… |
| key | ID |
| ID of a block | Bookmark |
| view | "Table of Risks", inserted from "Table of" |
| form | form |

*Why:* release 0.7.0 aims at authors who use data without needing to learn its model (product owner, 2026-12-16). Authors come with a vocabulary from the tools they know; a word they must learn first is a reason not to try a feature, and a word that means two things makes them doubt both. The model's words are precise and stay right for those who edit the model. Chosen with the product owner on 2026-12-16 (B-426), after a review of the words of Word, Excel, Notion and Airtable.

<!-- keimeno: #g7yv7rch1z -->
## Layout

Both editors share one shape: a top bar, a rendered surface in the centre and an inspector on the right. Each region holds one kind of decision, so a new control's home follows from what it changes.

<!-- keimeno: #bn3epwkhpg -->
### Document editor

The writing view has four regions.

<!-- keimeno: #sxdfsb32x4 -->
| Region | Holds | Changes with selection | Principles |
| --- | --- | --- | --- |
| Top bar | The block list (Paragraph, Heading 1 to 6, then the project's paragraph styles); List, Table, Code block, More; Strong, Emphasis, Code, Link; Reference, Contents; Export DOCX, Style editor | Only which entries are highlighted | 1, 3, 5, 9 |
| Page | The rendered document, selected-block outline, style tag in the margin, comment markers | Yes | 6, 8 |
| Inspector: Object tab | Breadcrumb; style and variant; text marks defined for this style; ID; read-only appearance with Edit style; references; problems of this node. What the node holds and its problems come first, the rest under More (ADR 0167) | Yes, fully | 2, 3, 4, 6, 7 |
| Inspector: Review and Problems tabs | Imported Word comments, orphaned anchors, ignored tracked changes; validation issues | Follows the selection, but lists the whole document | 7, 8 |

Figure joins the block types once figures are built (backlog item 163). The status bar is VS Code's own: the branch and the problem count are there today; the active stylesheet and the current selection path are to be added.

<!-- keimeno: #yyhay36hdt -->
### Style editor

<!-- keimeno: #r0zwhdska4 -->
| Region | Holds | Changes with selection | Principles |
| --- | --- | --- | --- |
| Top bar | Views: Styles, Page layout, Theme, Uses in project (named in ADR 0107); find a style; count of undeclared marks; unsaved changes and Diff; Back to document | No | 3, 12, 14 |
| Specimen | Every style once, grouped by kind, read-only; the grid of styles against marks | Highlights the selection | 11, 12 |
| Inspector | Breadcrumb; what the style sets; what it inherits and from where; marks in this style. For a grid cell: the choice of what that mark means there, with a preview | Yes, fully | 2, 4, 13 |

Page layout and theme tokens get specimens of their own: a page with its margins, header, footer and cover areas, and a sheet of tokens with where each is used.

<!-- keimeno: #esbjagv1x5 -->
## Where the editors are today

The differences between this note and what is built, with the ADR that describes the built part. Each is settled by the mockups (backlog items 245 and 246) and a new ADR that supersedes the one named here.

<!-- keimeno: #4vkm0xgkeh -->
### Document editor

- **No inspector yet.** The style at the cursor is shown in a panel under the toolbar, with a card per style, its resolved properties, where it is used and Edit style (ADRs 0054, 0055). The document's properties are at the top of the page (ADR 0080). Variant, ID, references and checks of the selection have no place of their own.
- **Review comments are beside the text,** as cards in the right margin, or numbered markers when the editor is narrow (ADR 0086), not in a tab. An inspector on the right has to share that side with them, which the mockup settles. A comment whose anchor is gone is listed above the page and cannot be reattached yet.
- **No breadcrumb, no style tag in the margin, no outline of the selected block.** One line under the toolbar tells the block, its style and its marks (ADR 0055).
- **IDs are not shown,** and a reference to a block is made from the list of headings (ADRs 0069, 0071) rather than copied from the block.
- **The top bar** already has the block list with the project's styles (ADR 0029), the marks, the lists, the insert group and the keys of ADR 0027.

<!-- keimeno: #czvxxe0ffs -->
### Style editor

- **No specimen yet.** The editor has a tab per family (paragraphs, headings, lists, tables, character styles, pages, theme) with a list of entries, a panel for the selected one and a sample document made from the stylesheet (ADRs 0036, 0037, 0038, 0041).
- **No grid of styles against marks.** The marks a style allows are set in its panel, as allowed or not, with the variant of an allowed one (ADR 0037).
- **The panel shows every property,** grouped and collapsible (ADRs 0037, 0041), rather than what the style sets first; tokens are picked and linked (ADRs 0066, 0067).
- **No "Back to document".** Edit style opens the style editor at the style (ADR 0055).

<!-- keimeno: #snm8hg3y5m -->
## Open questions

These are the trade-offs to test in the mockups, before the layout settles. ADR 0105 answers those of the document editor.

- **A floating toolbar at the selection?** It would bring the marks next to the text, but it covers what is being edited, competes with the comment cards in the margin, and is harder to reach for keyboard and screen-reader users than keys and the top bar.
- **Inspector width and collapse.** VS Code windows are often split. Decide the minimum useful width, and whether a collapsed inspector still shows the breadcrumb.
- **The inspector and the comment cards.** Both want the right-hand side. One can give way to the other, the cards can move into the Review tab, or the inspector can float over the margin.
- **Where the missing-variant message lives.** A popover at the button is immediate; a line in the inspector's mark list is calmer and consistent. Possibly both: the inspector as the record, a brief note at the cursor.
- **Keyboard shortcuts for styles.** Block types have keys (ADR 0027); the project's styles could get a Command Palette entry each.
- **Lists and tables.** Their nested selection (list item in list, cell in row in table) needs the breadcrumb to work at more levels.
- **The specimen at scale.** With 25 paragraph styles or many character styles, the marks grid may need a filter by group or a view of only the gaps.
- **Table styles in the specimen.** Each table style needs a sample table, with the header row, borders and cells selectable as parts.
- **Beyond VS Code.** If Stanza later runs as its own app, check which of these choices come from the host and which come from the model.
