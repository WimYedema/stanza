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

<!-- stanza: #ebw8tym6e1 -->
### B-436: The version of a build counts the build output as a change

- size: XS
- depends-on: B-29
- done: 2026-12-20

T-05: after `git tag v1.0` the header showed "1.0 draft", not "1.0". The version is the tag only when the project's files have no changes (ADR 0153), and `git status` counted the folder `build/` that the first build wrote, untracked. Leave the output folder out of the check, and have a new project ignore it in a `.gitignore`.

Built: the command line asks `git status` with the output folder excluded, and the editor's Git leaves out the changes under it, so a tagged commit builds as its tag however often it is built. `stanza new project` and Stanza: New Project write a `.gitignore` with `build/` when the folder has none.

<!-- stanza: #7yneqp3vdb -->
### B-437: Typing in the fields of the title block and the cover does nothing

- size: S
- depends-on: B-423
- done: 2026-12-20

T-01 and T-02: a click on the title of the title block or the cover marks it, but what is typed does not appear. The fields of ADR 0143 take no keys in the editor as built.

Built: the sheet is drawn before the project is ready, and its fields kept `contenteditable="false"` from then on; they now open when the document can be edited. A field also stays open while the write of the one before it is on its way to the host, and what is typed in it is written when the answer comes, so a quick Tab loses nothing.

<!-- stanza: #dzx5zs9y42 -->
### B-438: Uses of a term are plain text in the DOCX

- size: S
- depends-on: B-161
- done: 2026-12-20

T-26: in Word, the uses of a term in a document with a glossary are plain text, not links to its row of the glossary (ADR 0158).

Built: Contents ▸ Glossary inserts the glossary without an ID, and the build gave bookmarks only to the rows of a glossary with one, so each use, whose list is in the terms document that is not built, became plain text. A glossary without an ID now gets one for the build that no block of the document has.

<!-- stanza: #k42f4tf71v -->
### B-439: A key typed in a field becomes a link before it is finished

- size: S
- depends-on: B-410
- done: 2026-12-20

T-14: typing B-207 into Depends on made "B-2" a link at once, as B-2 is an item, and put the cursor at the start of the field. A key typed in a field becomes a link when the word is done, at a comma, a space or when the cursor leaves it, and the cursor stays where it was.

Built: the key that the cursor is in or at the end of is not drawn as a link, so it becomes one at a comma, a space, or when the cursor leaves it, and nothing changes under the cursor while it is typed. The jump of the cursor did not happen in a browser outside VS Code; it came with the link drawn under it, which is now not done.

<!-- stanza: #r8aqxxvsh6 -->
### B-440: No paragraph after a table at the end of the document

- size: S
- done: 2026-12-20

T-07: after a table that ends the document, the cursor stands to its right but typing there does nothing; only `#` adds a caption. Typing after the last table adds a paragraph. The label "Table 1: " of a caption could also be deleted with the block left a caption; deleting it should make the block a paragraph.

Built: ProseMirror's gap cursor put typed text into the first block that holds text, which after a table is its caption, so text typed after the last table became "Table 1. …". Typing and Enter at the gap cursor now make a paragraph; a caption is added with Add caption. Backspace at the start of a caption makes it a paragraph with its text, after or before its block, since its label is drawn and not typed.

<!-- stanza: #b0mexa8afd -->
### B-441: Undo of a column type leaves the file in `types/`

- size: XS
- depends-on: B-434
- done: 2026-12-20

T-06: Undo after a table became data took back the table but left `types/<name>.yaml`, so choosing a type again made a second file with another name. Undo removes the file that the step wrote.

Built: Undo in the notification removed the file already, but it had no test, and the notification goes out of sight after a few seconds; Ctrl+Z then takes back only the document. A type that nothing uses is now no taken name: making a table data again gives it the same name and writes its file again, and Undo puts back what was there. The host checks that nothing in the project uses it (`recordTypeUses`).

<!-- stanza: #7h51mcfyst -->
### B-442: The Properties tab of a note offers what does not apply

- size: S
- depends-on: B-420
- done: 2026-12-20

T-11: in a note, the Properties tab has a Style section and the toolbar a Paragraph menu whose choices do nothing. A code block in a list in a note is reported as not allowed in a table. Show only what applies in a note, and name the note in the message.

Built: the editor's context says when the cursor is in a note. There the block menu of the toolbar shows "Note" and cannot be opened, the Properties tab has no Style section for the paragraph, and Code block is refused, as a note holds paragraphs and lists only. The check of a block in a note says "A note holds paragraphs and lists, not code blocks." and "A block in a note takes the style of the note and has no ID.", with the code it had.

<!-- stanza: #ppcv8c9ev7 -->
### B-443: The model's words left in the editor

- size: XS
- depends-on: B-426
- done: 2026-12-20

T-18: views in the Properties tab still say record and field, the path bar shows `recordField` and `recordChoice`, and the document's properties say "Known fields not set". Use the words of ADR 0146.

Built: the Properties tab of a view says "Table of", "Columns", "Grid: a row each", "Key-value: one row", "Filter: show the rows with", and the view is "Table" in its heading and the path bar; its source reads "A table of actions, drawn from its rows. Change a row where it is written to change it." The path bar names a line of properties by its property, and the list of them "properties". The document's properties say "More properties" for the ones not set.

<!-- stanza: #aka43j1yfm -->
### B-444: The notification of Build Project does not go away

- size: XS
- depends-on: B-53
- done: 2026-12-20

T-13: after Stanza: Build Project in a project whose documents refer to each other, the notification of the build stayed. In T-20 it went.

Built: the build waited inside its progress for the answer to the message that said what it built, so the progress stayed until that message was answered, and a message that VS Code hides after a while is never answered. The progress now ends with the build, and the message comes after it.

<!-- stanza: #mv7smfjwt3 -->
### B-445: The Hints tab does not come back after Undo

- size: XS
- depends-on: B-354
- done: 2026-12-20

T-15: after Apply all the Hints tab goes, as it has no hints left, but Undo puts the blocks back without the tab.

Built: VS Code's Undo comes to the webview as text from outside, which did not look at the hints again until the next edit. The webview now looks at the hints when such a text comes in, so the tab comes back with the blocks.

<!-- stanza: #q0508w8cb4 -->
### B-446: + Column on a table of data adds a property to its type

- size: S
- depends-on: B-411
- done: 2026-12-20

T-10: on a table with a type, + Column added a column that the type does not have, and the Properties tab has no visible way to add a property. When the table is the only use of its type, + Column adds a property to the type, as one step for Undo; when other tables or sections use it, a dialog says how many and offers to add it to the type or to cancel. The Properties tab of such a table gets Add property. Refines ADR 0145.

Built (ADR 0160): + Column on a table of data asks the host, which adds the property "New column" to the type after the column at the cursor and the column to the table, with Undo for both. When other tables, forms, sections or files of data use the type, a dialog asks first. The Row section of the Properties tab has + Column, which adds it after the last property.

<!-- stanza: #24k5nq2szx -->
### B-447: Show keys in the Properties tab

- size: XS
- depends-on: B-430
- done: 2026-12-20

T-06: Show keys is in the column menu, among the types of the column, where it was hard to find; the Properties tab of the table is where it was looked for. Move it there.

Built: ADR 0161 (proposed), which refines ADR 0145. Show keys is a checkbox in the Row section of the Properties tab, for a table of data whose type has no key of its own, with the cursor in any row of it. It is no longer in the column menu, which keeps the alignment of the column. It is still kept per person, by the host.

<!-- stanza: #49gg1rwgwv -->
### B-448: One Table menu in the toolbar

- size: XS
- depends-on: B-427
- done: 2026-12-20

T-09: the toolbar has Table and, under Insert, Table from a list. Make one menu, Table ▾, with Empty table and From a list….

Built: the insert group starts with one menu, Table ▾. It offers Empty table, then the lists of the project under the heading From a list, each by its name and number of rows. In a project without lists, From a list… is in the menu, disabled, with its reason. When the insert group is folded, the Insert menu offers Empty table and, as before, the lists.

<!-- stanza: #qkycv853pe -->
### B-449: The `@` list grouped by document and kind

- size: S
- depends-on: B-125
- done: 2026-12-20

T-13: the list of `@` shows the documents, sections, tables and rows of the project at one level, which makes it long. Group the targets under their document, and rows under their table.

Built: the list has two levels. Each document, and the terms, have a heading of their own; in this document, the headings, figures and tables are one group and the rows of each table another, indented under "This document". A table's rows are a group of their own, named by the table's number and caption, or by its record type when it has none; before, the rows of all tables of a type were one group. The headings of the groups are drawn smaller and dimmer than the targets, so they no longer look like targets. Typing still filters the list, and the arrows go from target to target over the headings.

<!-- stanza: #z55rs1aky2 -->
### B-450: A term shows its definition, and is defined where it is used

- size: S
- depends-on: B-161
- done: 2026-12-20

T-24 and T-25: pointing at a use of a term shows the link, not the definition, which is only in the Properties tab. Show the term and its definition on hover. Define term asks for a short definition in place and stays in the document, rather than opening the terms document.

Built: Proposed ADR 0163. The hover of a use of a term said only how to follow the link, because that hint replaced the title with the definition; now the term and its definition come first and the hint after them. Define term, for a list in the terms document or for none yet, opens a small field under the selected term for a short definition on one line. Enter adds the term with it to the terms document, or makes that document, and the author stays in the document; Escape gives it up. The message after it offers Undo and Open.

<!-- stanza: #y7apcf22zf -->
### B-451: A glossary that looks like one

- size: XS
- depends-on: B-161
- done: 2026-12-20

T-25: the glossary is drawn as a plain table. Give the default stylesheet a glossary style: terms in bold, no grid, the definition beside or under the term.

Built: Proposed ADR 0162. A glossary with no table style of its own takes the table style `glossary` when the stylesheet has one, else `table`, in the editor, the build and the list of where styles are used. The term of each row is strong. The default stylesheet, and so a new project, has a `glossary` style with no lines and a bold header row without shading; the definition is beside the term.

<!-- stanza: #4ad3fda5ga -->
### B-452: The column menu opens upward near the bottom of the screen

- size: XS
- depends-on: B-411
- done: 2026-12-20

T-07: the menu ▾ of a header cell near the bottom of the window opens below it, out of sight. Open it upward when there is no room below.

Built: the menu is measured once it is shown. It opens under the button when it fits there, and above it when it does not and there is more room above. It stays inside the window from side to side. A menu taller than the window starts at its top and scrolls.

<!-- stanza: #qfvz2a9957 -->
### B-453: Pinch zoom is smooth, also on a touchscreen

- size: S
- depends-on: B-418
- done: 2026-12-21

T-17: pinching on a touchpad zooms by steps and late; on a touchscreen it does nothing. Follow the pinch as it moves, and settle on a step when it ends.

Design: the page follows the fingers, on a touchpad and on a touchscreen, about the point between them (principle 16), as image viewers and browsers do (principle 9). It stops following at 50% and 200%, the ends of the steps. The status bar shows the zoom as it changes. When the pinch ends it settles on the nearest step, which the status bar then shows; a notch of the wheel still takes one step. Nothing is written to a file: the zoom is kept per person, as before (principle 17). The keyboard keeps Zoom In, Zoom Out and Reset Zoom. ADR 0169, proposed.

Built: a pinch on a touchpad, Ctrl and the wheel in events under 50 pixels, scales the page by e^(−delta/100) per event, about the pointer; two fingers on a touchscreen scale it by how far apart they are, about the point between them. The page follows between 50% and 200%, and settles on the nearest step 200 ms after the last event of a touchpad, or when a finger is lifted. A notch of the wheel still takes one step. The desk has `touch-action: pan-x pan-y`, so the browser does not zoom it. In `view.ts` (`wheelZoom`, `nearestStep`, `clampPinch`, and `follow` and `settle` on the zoom) and `main.ts`.

<!-- stanza: #fhe7trpzy8 -->
### B-454: A level 1 heading becomes the title where the template shows none

- size: XS
- depends-on: B-424, B-428
- done: 2026-12-20

T-03: in a document whose template shows no title, a level 1 heading at the top that differs from the document's title gets no hint, and "Title and properties…" opens an empty form. Offer "Make this the document's title" there too, which sets the title and keeps the heading, as the template shows no other.

Built (ADR 0164, proposed): where the page template shows no title, the hint "Make this the document's title" is offered on a level 1 heading at the top also when the document has another title. Its reason names that title. Using it sets the title and keeps the heading; "Title and properties…" is not offered on the block then. Where the template shows the title, a heading that differs from it still gets no hint.

<!-- stanza: #5p9tqe5xbm -->
### B-455: The acceptance test of 0.7.0, its own faults

- size: XS
- done: 2026-12-20

T-03 starts from a document whose title differs from the heading, so the hint it tests cannot appear; T-08 expects `stanza format` to rewrite `---:`, which it keeps as the author wrote it (product owner, 2026-12-20); T-16 opens a folder that `npm run uat` does not make; T-20 has no step that gives the project a problem for Show Problems. Fix the steps, and make Setup give a project that looks last opened with 0.6.0.

Built: T-03 makes the document with the title "Pump test" and types the same heading as its first block, so the hint can show. T-08 expects Stanza: Format to keep `---:`. Setup copies `risk-register` to `old-risk-register-` and the time of the run. VS Code keeps in the workspace's state which version last said a document's new hints, and a document with no record counts as opened by 0.6.0, so a folder with a new name each run always looks last opened with 0.6.0; T-16 opens it. T-20 breaks a link in the text before Validate Project, so Show Problems has an error to show.

<!-- stanza: #fef7463psj -->
### B-461: A Properties tab that shows first what the selection is

- size: M
- depends-on: B-459
- done: 2026-12-23

An author found the Properties tab too crowded to find what they needed, and the product owner agreed (2026-12-21). The tab draws up to 18 sections in one fixed order. The style comes first and what the selection holds comes later. Sections with nothing to say take as much room as those that do. Character styles can be applied only there. Not found by the acceptance test, but part of 0.7.0 (product owner, 2026-12-21).

Design: `design-properties-tab`. Every selection gets three bands: the way up on one line, then a First band with the node's problems and what it holds, then More (n) with the rest, as in the style editor (ADR 0155). Checks become "Problems here", drawn only when there is a problem. The Hint section goes. Appearance moves under More, and Edit style moves next to the style. Character styles get a menu in the top bar and a command each. Stanza: Show Properties (`Alt+Enter`) opens the tab from the keyboard. Agreed with the product owner on 2026-12-21, character styles included, and recorded in ADR 0167.

Built: in three parts. (a) `object-tab.ts` draws the way up on one line, the First band by the kind of selection (`firstKeys`), and More (n); each First-band heading folds its section, kept per person in the webview state; More opens for a refused mark and for a hint's action under it. "Problems here" replaces Checks; the Hint section is gone; Edit style is next to the style; Reference is one line, with the Bookmark under More. A selected figure or view without a caption has "+ Caption" under it, as a table has, and Caption is under More for all three (ADR 0170). (b) The top bar has `Aa ▾`, the Character style menu, after Link (ADR 0171), and the commands Stanza: Apply Style… and Stanza: Apply Character Style… (ADR 0168). (c) Stanza: Show Properties, on Alt+Enter while a Stanza editor is in front, opens the Properties tab with the focus on the first control of its First band; Escape there puts the focus back in the text.

<!-- stanza: #z8f83b71se -->
### B-467: The data editor can edit or remove another record than the one shown

- size: S
- done: 2026-12-23

The page named a record of an owned data file by its place. When R-001 was removed and R-002 changed before the list was drawn again, the change went into R-003, with no message: about half a second in a project as large as `docs`. A removal that waited for Keep the change also passed to the next record when another program took a record out. Not found by the acceptance test, but while writing the contract principles; it was there in 0.6.0, and was reproduced on 2026-12-23.

Built: an edit and a removal name the record by its key, with its place and the count of records for a record whose key is missing or not its own. The host finds it in the file as it is by then, and refuses with a message when it is gone or cannot be told apart. The selection and a removal that waits stay with their record when others come or go. The tests cover it; by hand it is a matter of being quick.

<!-- stanza: #t99bew78t8 -->
### B-468: A copied record loses the names of its properties

- size: XS
- done: 2026-12-24

Copying a section with properties and pasting it, in the same document or another, wrote the values of typed properties without their names: `- 3` where `- number: 3` was copied. Properties chosen from a list kept theirs. No message said so, and the pasted section then missed its required properties. Not found by the acceptance test, but while building W-12 for release 0.8.0; reproduced on 2026-12-24.

Built: a line of properties is pasted as the file writes it, `name: value`. A part of one value, copied alone, is still pasted as only that text. To check by hand: copy a whole item of a backlog and paste it at the end of the document.

<!-- stanza: #w76k4j9cjm -->
### B-476: The path bar in a heading that groups records names the document twice

- size: XS
- depends-on: B-471
- done: 2026-12-24

T-34, second run of the acceptance test: with the cursor in the heading of a theme of the backlog, a level 2 heading that groups records, the path bar read "Backlog › Backlog". Just after the heading it showed the theme, as it should. B-471 put right the path bar on an ordinary heading, not on a group heading. The path bar in a group heading ends at that heading.

Built: with the cursor in a heading, the path bar ends at `§` and the name of that heading, with its number when it has one, in place of its style.

<!-- stanza: #cfa3xx09ah -->
### B-477: Enter in the last cell of a plain table does nothing when the cell has text

- size: XS
- depends-on: B-459
- done: 2026-12-24

T-28, second run: in a table without a type, Enter in the last cell after its text, then Enter again, does nothing, and the cursor stays where it is. ADR 0166 has the first Enter start a second paragraph in the cell and the second remove it and go down a row, from the last row by adding a row. It works in a table of data and in an empty cell.

Built: the empty paragraph that the first Enter made is taken away, and the row is added to the table the cursor is in. With a note or a paragraph after the table the second Enter did nothing; with another table there, it added the row to that one.

<!-- stanza: #8zg5s6vfx2 -->
### B-478: No way past a note at the end of the document, or between a table and a note

- size: S
- depends-on: B-420, B-440
- done: 2026-12-24

T-32, second run: with a note as the last block of the document, neither Enter in an empty paragraph of the note nor the arrow keys move the cursor after it, so nothing can be typed there. Between a table and a note right after it the cursor cannot stand either. B-440 put a paragraph after a table that ends the document; a note needs the same, and a place for the cursor between two blocks that have no text of their own between them, as a table and a table have.

Built: the cursor can stand before a note, after it, and between it and a table, as it can around a table, with the arrow keys or a click; typing or Enter there starts a paragraph. Enter in an empty paragraph at the end of a note leaves the note.

<!-- stanza: #n9sgbjw9p4 -->
### B-479: Define term on a term that is defined asks for a definition it then ignores

- size: XS
- depends-on: B-450
- done: 2026-12-24

T-25, second run: Define term on a second "cache" still opened the field for a definition. The definition typed there was ignored, the word became a reference to the first row, and no row was added. ADR 0159 has a term that is in the terms document already become a reference at once, with a notification that says so and no field.

Built: a term that the list has becomes a reference at once, without the field.

<!-- stanza: #j1nq9na1cn -->
### B-480: No warning on a page template without title matter

- size: XS
- depends-on: B-429
- done: 2026-12-24

T-04, second run: after the title block and the cover were taken off the page template of a new project, the style editor showed no warning that documents on it show their title nowhere. Add title block worked. The check `no-title-matter` of ADR 0144 is to be shown on the template in the style editor, as other checks of the stylesheet are.

Built: the check was on the problems line at the top, out of sight when the inspector is scrolled, and its link did nothing. The panel of a page template now shows its own checks under Layout, as that of a style does, and the link opens the template.

<!-- stanza: #w0tjd7z91c -->
### B-481: The Properties tab forgets a folded section, and Edit style stands out of line

- size: XS
- depends-on: B-461
- done: 2026-12-24

Two faults of the Properties tab of B-461. T-29, second run: a section folded with its heading, such as Style, stays folded in another block but opens again when the document is closed and opened, which ADR 0167 has kept per person. GitHub issue #161: the button Edit style is not in line with the list of styles beside it, and not as tall.

Built: the folded sections are kept for the person in the workspace, for every document, and Edit style stands on the line of the style list, at its height.

<!-- stanza: #r16tph6yqz -->
### B-482: An empty caption shows nothing of what to type

- size: XS
- depends-on: B-461
- done: 2026-12-24

T-29, second run: + Caption adds an empty centred line with the cursor in it, and "Table 3" or "Figure 2" only shows once something is typed, so the author has to guess what the line is for. The empty caption shows its label and number at once, and a placeholder such as "Caption" after them, as the empty fields of the title block do.

Built: an empty caption shows its label and number, and a grey "Caption" until text is typed. The captions after it keep their numbers until then, as an empty caption is not in the document.

<!-- stanza: #b2hqrvr5fy -->
### B-483: Text pasted from a plain text editor gets empty lines between its lines

- size: XS
- done: 2026-12-24

T-08, second run: three lines of a Markdown table, copied from a plain text editor on Windows and pasted into the Stanza editor, stayed text, with an empty paragraph between each line. The empty paragraphs come from the Windows line ends of the copied text: plain text is pasted one paragraph per line, without the empty ones. That a pasted Markdown table stays text is not a fault but a feature not yet built, B-487, after this release.

Found: the editor already makes one paragraph of each line, with either line end, and no empty ones; tried in Chrome with text of Windows and with the HTML that VS Code puts on the clipboard. The empty lines seen in the file are those that Markdown has between two paragraphs. A test holds it.

<!-- stanza: #d8bhtkn036 -->
### B-484: A reference to a table shows its ID

- size: XS
- depends-on: B-449
- done: 2026-12-24

T-13, second run: a reference to a table, chosen with `@`, showed Stanza's key instead of something an author can read. Which it was is still to be found: a table, whose reference is "Table" and its number (ADR 0102), or a row of the data table of T-06. Those rows have Stanza's own key, which is not shown, and the picker names such a row by its title, or by the key when the title is empty (ADR 0145), which matches what was seen. A reference never shows a key that the page does not show: a row with Stanza's own key and no title is named by its first cell that has text, or by its table and place.

Built: it was a row with Stanza's own key. Such a row is named by its first cell that has text, or by its table and place, such as "Risk, row 3", in the `@` list, in the text of a new reference and in the Properties tab. A reference made before keeps the text it was given.

<!-- stanza: #b3djte3xgr -->
### B-485: The hint on "Version: 2" under a typed title does nothing

- size: XS
- depends-on: B-424
- done: 2026-12-24

T-03, second run: of the lines "Author: Ann Example" and "Version: 2" under the typed title, the hint to move the lines into the properties left "Version: 2" where it was, with no message. The front matter has a property `version`, which the build fills from Git (ADR 0153). Either the line becomes that property, or the hint says why it stays.

Built: a typed "Version:" line becomes `version` in the front matter, the document's own version (ADR 0153), which no longer has to be declared in the project.

<!-- stanza: #kn3hxr9gsa -->
### B-486: The acceptance test of 0.7.0, faults of its second run

- size: XS
- done: 2026-12-24

T-16 opens a copy of `risk-register`, which has no hints, so the Hints tab cannot show what is new in 0.7.0: Setup copies `imported-report` in its place, whose table has the hint of B-412. T-03 says to make a document "without a type", which reads as without title matter. T-08 pastes a Markdown table into the Stanza editor, which reads no Markdown (B-487): it pastes the lines into the file as text instead, and checks that the editor then draws the column aligned. T-30 and T-32 did not say how to add a character style and `fill-height`. The checks of B-467 to B-475, which went to release 0.7 during the test, have steps: T-34 and step 7 of T-11.

Built: as above, and the tests that found B-476 to B-489 name them and expect the fix. All results are Not run again.

<!-- stanza: #4wfqgh54nn -->
### B-488: Undo and Stanza's own edits are shown as changes from outside

- size: S
- done: 2026-12-24

GitHub issue #112, 2026-12-18; not found by the acceptance test. An undo, or an edit that Stanza makes itself, can show the banner of changes made outside the editor. The editor marks every new text from the host as changed from outside (ADR 0062), unless the host says it is undoing. Edits that Stanza makes through the host, such as a column type, a term, Apply all of the Hints tab, Format and Assign IDs, and the Undo of their notifications, come back as such a text, marked. Only text from another editor or tool is marked; what the author did or undid in Stanza is not.

Built: the host tells its own edits from others while VS Code applies them, and looks only at events that change the text: VS Code sends one more after an undo, when the file becomes saved or unsaved, which marked the undo as from outside.

<!-- stanza: #g4g7xkmyvd -->
### B-489: Ctrl+Z after a table becomes data leaves its type in `types/`

- size: S
- depends-on: B-441
- done: 2026-12-24

T-06, second run: after a table became data from its column menu, Ctrl+Z took back the table but left the file of the new record type in `types/`, used by nothing. Undo in the notification takes back both (B-441). Ctrl+Z takes back the file too, as the notification does.

Built: Ctrl+Z takes back the file, and Ctrl+Y writes it again; so too, in 0.8, when sections get properties (ADR 0177). The file stays when another table or document uses the type by then, or, with a message, when it changed since.

<!-- stanza: #kpf2zpj1kv -->
### B-497: No way to write before a captioned table, a list or a code block at the start

- size: S
- depends-on: B-440, B-478
- done: 2026-12-26

Found by the product owner on 2026-12-26, after the second run: in a document that starts with a table with a caption, the cursor cannot go before the caption, so nothing can be written there. The same held before a list and a code block at the start of the document, after a code block at its end, and between a table and any of these. B-440 and B-478 put it right for one kind of block each. An author can write before, after and between blocks of every kind, and one test holds that for the kinds to come.

Design: who and when: an author who adds an introduction above a table, or goes on after a code block. Where: in the page, at the place itself, with the keys that move the cursor everywhere else (principles 5 and 15); no new control and no new words. The place is drawn as the short line that tables have already, and typing or Enter there makes a paragraph. Enter at the start of a caption above its block makes a paragraph before it, as at the start of a heading; it moved the text of the caption to below the block. The file changes only when a paragraph is made (principle 17). ADR 0198.

Built: the cursor can stand beside every block of the schema but a paragraph and a heading, where Enter makes a paragraph. The test tries the start, the end and each pair of blocks, and fails for a kind of block without a sample.

<!-- stanza: #d08cs4pqwe -->
## Theme: Working in components

The code has grown so that a change costs reading far more of it than the change touches. Asked by the product owner for release 0.8.0, on 2026-12-21.

<!-- stanza: #bc6t10gcrb -->
### B-456: An architect and a UX designer

- size: S
- done: 2026-12-21

Two roles as Claude skills (ADR 0165): an architect who turns the backlog items of a release into tasks per component and keeps the contracts between them, and a UX designer who designs each change to the interface against `ux-principles` before it is built. The task backlog of a release is a document of the type `task-backlog`.

Built: the skills `.claude/skills/architect` and `.claude/skills/ux-designer`; the types `task` and `task-backlog` in `docs/stanza.yaml`, a task backlog per component and release with an overview view across them; and CLAUDE.md naming the roles.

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

<!-- stanza: #sz9f6nmnxc -->
### B-427: Insert a table of a list from the project

- size: S
- done: 2026-12-17

A view (ADRs 0111 and 0120) shows the items of a list of the project as a table, but there is no button for one: an author must know the block. Add "Table from a list…" to the insert group of the top bar (ADR 0105), which lists the lists of the project by their plain names (B-426), with how many items each has, and inserts a view of the chosen one with its columns as they are, which the Properties tab then changes. This is where an author meets data from the other side: the list of risks from the risk sections, shown as a table in the summary.

Built: "Table from a list ▾" in the insert group of the top bar, and in the Insert menu when the group is folded, shown in a project with named lists. It lists each list a view can show (one the catalogue names, or a set named by its tables, ADR 0151) by its name with its number of rows, and inserts a view with `data: <name>` and the columns of its type, selected so that the Properties tab changes it. A list's name is the name of its set, as "Show all risks" uses it (ADR 0146).

<!-- stanza: #kpw5jtjg5q -->
### B-99: Cell styles chosen by the content of the cell

- size: M
- release: 0.8.0
- done: 2026-12-24

Cell styles chosen by the content of the cell: named cell styles (background, and text properties such as bold) and rules on a table style, "a cell whose whole text equals X (trimmed, case-insensitive) gets cell style Y", resolved when rendering and exporting, so the document stays plain text. Compiled to the browser CSS and to cell shading in DOCX (generated output, centralised). ADR first, including whether a value without a rule is reported. Added at the request of the product owner. Weigh first a cell style per value of a choice field (ADR 0108), which fits the record types better, with matching on the text only for plain tables (product owner, 2026-12-06).

23-12-2026: Decided: a cell style per value of a choice field first, such as the status of a backlog item; matching on the text only for plain tables, after it.

Built: a stylesheet has `cell-styles`, each with a label, a base, a background and a character style for its text; a choice field of a record type gives a value one of them, `styles: { high: critical }`. The cell of the value has the look in a table of data, a form, a view and the properties under a heading, in the editor and in the DOCX; where properties are drawn as lines, the text alone has it. The style editor has a group Cell styles, which also says which values have a style; the data editor has a cell style beside each value of a choice. A new project starts with Positive, Attention and Critical. A style the stylesheet lacks is an error in the file of the type.

<!-- stanza: #ze32acragw -->
### B-204: Tables, column alignment

- size: S
- done: 2026-12-17

Tables, column alignment: a per-column alignment (`left`, `right`, `center`) as an attribute of the table in its annotation (ADR 0048), working in both forms of a table, not as per-cell formatting. Check first whether the dialect keeps the alignment markers of a GFM pipe table; if it does, those are the form to use. Compiled to the browser CSS and to the paragraph alignment in DOCX cells, centralised in the exporter. Numbers aligned right is the main use. Typed columns (item 207) can derive it from the type later, and a view (item 280) can set it. Added after the table discussion of 2026-11-13.

Built (ADR 0154): `align="…"` in the annotation of a table, a word per column (`left`, `center`, `right`, or `-` for the paragraph style), in both forms of a table; a count that is not the count of columns is reported. The markers of a pipe table (`:--`, `--:`, `:-:`) are read into it, and `stanza format` writes them as `align` with plain `---`; the warning `table-alignment-unsupported` is gone. A column of a number field of a typed table is right unless `align` says otherwise, in the editor and the build. The editor draws it with a class per table and rules per column; the DOCX aligns the paragraphs of each cell of the column, not its lists. The column menu has Align left, center and right, and Align as the style does, on every table with an ID, typed or not, and marks the one the column has.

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

<!-- stanza: #1fxzja0fmj -->
### B-459: Enter and buttons in a table, ADR first

- size: M
- done: 2026-12-21

Tables work like lists and the properties of a record (ADR 0166, accepted 2026-12-21): "+ Row", "+ Column" and "+ Caption" under a table while the cursor is in it; Enter in a cell goes to the next row and adds one at the end, at once in a cell of text alone, and from an empty paragraph in a cell of rich text, as in a list; Enter in an empty row leaves the table, to a caption below it or the paragraph after; Enter in an empty caption removes it; an empty row goes when the cursor leaves it. Asked for by the product owner on 2026-12-21.

Design: the buttons are the record section's buttons in look and place (principle 18), shown only while the cursor is in the table so the page reads as the document (principle 11). Their titles say they add at the end ("Add a row at the end", "Add a column at the end", "Add a caption"), since the Table menu adds after the cursor; on a table of data "+ Column" keeps the title of ADR 0160. Each is a button in the tab order after the table, and a screen reader announces it by its title (principle 15). Removing an empty row is a change the author sees as it happens, at the cursor, and Undo brings it back (principle 17). Enter does not make an empty caption: a table caption is drawn above the table by default, and an empty one would renumber the tables after it while the cursor passed.

Built: `table-enter.ts` in the editor. Enter goes down a row in the same column, at once in a column of a table of data whose property is not rich text, and from an empty paragraph in a cell of rich text, which it removes when the cell has more; from the last row it adds a row as + Row does, in one change. Enter in an empty row removes it, unless it is the only body row, and leaves the table, to a caption below or to the paragraph after it, made when there is none. A form adds no row and is left from its last. Enter in an empty caption of a table removes it. An empty row goes when the cursor leaves it, in a change appended to the one that moved the cursor. A row is empty when no cell but the key column holds text or a picture. The buttons are a widget under the table at the cursor, in the look of the record section's; + Column on a table of data asks the host to add the property after the last one (`add-table-column`).

<!-- stanza: #zh2fzea5xk -->
### B-460: Space to fill in, in a table

- size: M
- done: 2026-12-23

A cell marked as space to fill in by hand, such as the signature rows of a sign-off table: not empty, so it is kept (B-459) and passes the checks, drawn in the editor as a light area and in the DOCX as the cell with its height. How it is written, and whether it is a style of cell or a mark, needs an ADR first. Named by the product owner on 2026-12-21.

Design: who and when: an author writes a sign-off table, or a list of attendees, whose cells are meant to be filled in on paper. Where: the column menu of the table (ADR 0145), next to Align, because it is about a column, as alignment is (principle 1); a sign-off table is set up once, so a menu is near enough (principle 5). It writes `fill="- - by-hand by-hand"` in the table's annotation, which the author sees in the file (principle 17). The words: the menu entry "Space to fill in", checked or not, with the tooltip "Leave the empty cells of this column to be filled in by hand, as for a signature." In each state: an empty cell of such a column is a light area, as tall as the table style's `fill-height`, with no placeholder text, so it does not look like text to delete (principle 4); a screen reader reads it as "To fill in by hand". A cell of the column with text in it is an ordinary cell. The header row never is. The keys: the column menu is reached as it is today; Enter in a row of such cells goes down a row and does not leave the table (ADR 0166). Not allowed: a single cell to fill in, in a column that is not; and a line or a box drawn by Stanza in the cell, which would be direct formatting; the table style's borders draw that. ADR 0172, accepted on 2026-12-23.

Built: as ADR 0172 decides. `fill="- - by-hand"` in a table's annotation is read and written by `format`, in both forms of a table; a word that is not `by-hand` or `-`, or a count that is not the count of columns, is reported. In `core`, `Table.fill`, `isSpaceToFill`, and `byHand` on a record, whose required check then passes; a column to fill in needs no field while it is empty. The table style's `fill-height`, 28 pt by default, gives a row with space to fill in its least height in the DOCX and in the CSS; the style editor and the Appearance section show it. In the editor, an empty body cell of such a column is a light area with the label "To fill in by hand", a row of them is not empty for B-459, and the column menu has "Space to fill in" (`set-column-fill`). T-32 tests it by hand.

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

<!-- stanza: #3ww79hdc84 -->
### B-496: New Document makes a project, and New Project opens the stylesheet

- size: M
- release: 0.8.0
- done: 2026-12-26

Asked by the product owner on 2026-12-26. New Document stops when there is no project, and New Project opens a page to write on although it is about setting up. New Document, Import Word Document and Adopt Markdown File make a project when there is none, and New Project opens the style editor in front of the first document. Decided in ADR 0196 with the product owner on 2026-12-26, which holds the design. Also change Getting started in the README of the extension and in the one of the repository, which follow New Project today.

Built: as ADR 0196 decides. `createProjectAround` in `project` makes a project with a document that is brought in, and writes nothing unless that succeeds. A folder that is picked and turns out to have a project gets the document added to it. A folder that is not in the window opens in this window when it is empty, else in a new one; the document waits for it in the state of the extension, which now also starts when the opened folder has a `stanza.yaml`.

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
- release: 0.8.0
- done: 2026-12-24

GitHub issue #47, 2026-12-09. Each heading in the path bar (ADR 0105) gets a ▾ that lists the headings at its level under the same parent, the one shown marked, and the first level lists the top-level headings; choosing one goes to it, by its ID. B-192 was closed with this left out on 2026-12-13; the issue asks for it. The group and the document of the project in the path stay out, as B-192 has them.

Built: a ▾ beside each heading in the path bar that has others beside it, also when the cursor is on the heading. Down on the level opens the same list, with the focus on the section it is in. Choosing one puts the cursor in its heading. A menu that is higher than the window scrolls.

<!-- stanza: #ew7bmb0kcz -->
### B-418: Ctrl and the mouse wheel zoom the page

- size: XS
- done: 2026-12-17

GitHub issue #45, 2026-12-09. Ctrl and the mouse wheel, and a pinch on a touchpad, which the webview gets as the same event, zoom the page by the steps of Zoom In and Zoom Out (ADR 0106), in place of VS Code's zoom of the window, which the webview does not get. ADR 0106 has commands only; a short ADR refines it.

Built (ADR 0156): Ctrl and the wheel over the desk of the document editor, and a pinch, which the webview gets the same way, zoom the page by the steps of Zoom In and Zoom Out and keep VS Code's window as it is. A notch of a mouse wheel is one step; the small deltas of a pinch add up to a step every 50 pixels; one event takes at most one step. The point under the pointer stays where it is. Outside the desk, Ctrl and the wheel do as before.

<!-- stanza: #mqrqxz1w86 -->
### B-419: Page breaks that are certain, in the editor

- size: S
- release: 0.8.0
- done: 2026-12-24

GitHub issue #46, 2026-12-09. Some page breaks need no page model: before a heading whose style has `page-break-before`, after a cover, and where a page template changes. Draw a line across the sheet there, with "New page" in the margin, so the author sees where a page starts for certain. Approximate guides every page height, with page numbers, are the open decision of B-173 (ADR 0058) and stay there; this item does not wait for it.

Design: a solid line across the sheet, in the space above the block, with "New page" above it in the right margin; the left margin holds the tag of the selected block and its hints. It is solid because the break is certain, so that approximate guides (ADR 0058) can be dashed. It is part of the page's look, not of the text, and changes no file.

Built: the line is above every heading, paragraph, code block and figure of the text whose style has `page-break-before`, its own or inherited, as in the DOCX. The first block has none, unless a title block stands before it. A style with less than 14 pt of space above gets that much in the editor, so that the line touches no text. The cover needs no line, as it is a sheet of its own, and a document has one page template, so none changes inside it. A list item whose style starts a new page has no line yet.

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
- release: 0.8.0
- done: 2026-12-24

The style editor shows paragraph, character, table and break styles; note styles (ADR 0157) are edited in the stylesheet's text. Show them as a family of their own, with a sample of a frame per kind, their border, background, padding, label and the two styles, and + Add; a token that a note style uses opens it. In the document editor, the paragraphs of a note take the note style's paragraph style, as they do in the DOCX.

Built: Notes are a group of the Styles view, with the five kinds in their frames and any other note style. A kind that the stylesheet has no style for is shown as `note` draws it, and its first change writes a style for it. Edit style is beside the kind of a note in the Properties tab. In the document editor the paragraphs of a note and its label are in the note style's paragraph style, and a style that a note names is drawn. The uses of a style now count notes and what is in them, which they left out.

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
- done: 2026-12-23

Revision history table from Git: version, date and change, taken from the tags of the repository and their messages (or from a file in the project), as a typed table, so that nobody types it by hand and a tagged revision reproduces it. The date is the date of the tag, never the clock. Depends on item 29 (build info) and items 207 and 280. ADR first. Added after the table discussion of 2026-11-13.

Design: who and when: an author who wants a revision history at the front of a document, kept in step with the releases. Where: a view, as any table drawn from data (principle 1): the author writes ` ```stanza-view ` with `data: revisions`, and the menus get no new entry. It is drawn read-only, with the version, date and change columns named "Version", "Date" and "Change", and its rows link to nothing, as they are not in the project. In each state: in Git with tags, the rows; with none, the empty table and the note "No revisions: the project has no version tags in Git."; while Git is read, the view as last drawn. The keys: as for any view. Nothing is written to a file (principle 17); to change a row, the author changes the tag's message in Git. ADR 0173, accepted on 2026-12-23.

Built: as ADR 0173 decides. When a document has a view with `data: revisions` and the project has no set of that name, loading the project asks its storage for the tags of Git (`versionTags`, a new optional method of the storage port) and makes the set `revisions`, of the type Revision, with `revisionRecords` in `core`. The command line and the extension host both run `git for-each-ref --merged=HEAD` on the project's folder (`VERSION_TAG_ARGS`, `parseVersionTags`), so only the tags in the history of the commit built count, and an annotated tag gives its own date and message. A view of the revisions never has its rows written in the file. Outside Git, or with no version tag, the set is empty and a note says so. T-33 tests it by hand.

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

<!-- stanza: #ywzjqjm2v1 -->
### B-469: The outline numbers the headings of records

- size: XS
- done: 2026-12-24

The project outline in the Explorer numbers every heading by its level. A heading of a record has no number in the document, the DOCX and the path bar (ADR 0126), so with a stylesheet that numbers headings the outline shows numbers there that nothing else has, and the headings after them can get another number than in the document. Found by reading `headings.ts` while building W-13, not seen on screen. It is so for documents of a type with records and for records under a heading.

Built: `withStyledRecordHeadings` in `core` gives a document with its record headings in `record-heading`, and everything that numbers headings takes that one. It was more than the outline: Go to Heading, the picker of references, the contents drawn in the editor, which listed records that the DOCX leaves out, and the check of a typed "section 2.3", which counted records.

<!-- stanza: #8vjry14kbz -->
### B-470: References in a note are checked too

- size: XS
- done: 2026-12-24

A reference in a note is not among the references of its document, so a broken one is not reported, the block it points at does not say that it is referred to, and a path to a document that moved is not put right. The last also holds for a reference in a caption. Found while building B-415.

Built: the references of a document hold those in notes, and paths are put right in notes and in captions.

<!-- stanza: #k31s5mqc6k -->
### B-471: The path bar on headings, and pasted numbers of figures

- size: XS
- done: 2026-12-24

Three small faults of the document editor, found and put right while building release 0.8.0:

- With the cursor on a heading, the path bar showed the section before it, at the same level, as if it held the heading.
- The path bar gave the heading of a record a number, which the document does not (ADR 0126), and counted it for the headings after it.
- A copied reference such as "figure 1" was pasted as the word "figure" instead of the reference.

<!-- stanza: #d825cycqht -->
### B-474: The properties of a record stay within the margins in the editor

- size: XS
- done: 2026-12-24

The document editor drew the properties under a heading with the indent and the space a browser gives a list: an empty strip on the left, and the frame past the right margin. The table is now as wide as the text, as in the DOCX. Found while building B-99.

<!-- stanza: #7t2gqp1d15 -->
### B-475: A build does not ask for the ID of a table it draws

- size: XS
- done: 2026-12-24

A build warned "This block has no ID" for the properties of each record, which it draws as a table and which cannot have one; a project that sets `missing-id` to error could not build. Missing IDs are now only reported for the blocks of the file. Found while building B-99.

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
- done: 2026-12-21

To reassess, low priority (product owner, 2026-12-03): what the Command Palette should do for styles. ADR 0105 asks for an entry per paragraph style, "Stanza: Apply Style › Note", so that people can bind their own keys in VS Code, with no default keys for project styles. The Command Palette only lists commands fixed in the package.json of the extension, so it cannot list the styles of a project one by one. One "Apply Style…" command with a list of the styles, which takes a style name as its argument for a key binding, is the nearest that VS Code allows.

Built: as ADR 0168 decides. Stanza: Apply Style… and Stanza: Apply Character Style… list the styles of their family, by label, in the stylesheet of the editor in front (the webview tells the host its styles, `styles-shown`), and apply the one chosen (`apply-style`), as the block list and the Character style menu do. Each takes a style name, or a label, as the argument of a key binding; an unknown one is named in a warning and changes nothing. In `host/style-commands.ts`.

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

<!-- stanza: #yw97p198fg -->
### B-161: Glossary of referenceable terms

- size: M
- done: 2026-12-18

Glossary of referenceable terms, refined on 2026-12-16 with GitHub issue #44. A glossary is a data set of a record type that the project marks as its glossary: a term, its definition (rich text) and other forms, in a table (B-411) or in sections (B-413), so it needs no model of its own. In the editor: "Add to glossary" on a selection adds a record with the selected text as its term and puts the cursor in its definition; the definition of a term shows on hover and in the Properties tab. A use of a term is a reference to its record (ADR 0121), so it goes to the definition, and B-408 can show its text. Making links of the uses automatically, and checks of deprecated forms, are B-147; an index of the pages where terms are used is for later, after page numbers of targets (B-377).

22-12-2026: what is the work in this?

23-12-2026: None left: built in ADR 0158 and ADR 0159 (pull requests #106 and #108) and checked in the acceptance test of 0.7.0, so it is done.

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
