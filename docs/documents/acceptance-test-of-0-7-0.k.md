---
keimeno-format: 1
title: "Acceptance test of 0.7.0"
type: "acceptance-test"
---

<!-- keimeno: #vcdjshd73q -->
# Acceptance test of 0.7.0

The acceptance test of release 0.7.0, whose focus is ease of use, the features an author expects where they expect them, and data sets that authors use without needing to know it. It also covers the terms and the glossary of B-161. The Word spikes of B-420 and B-431 are tests here too: their findings go into `spike-findings`.

Each test says where to work, what to do step by step, and what to expect. When a test is run, set its result: Passed, Failed or Blocked. Under the test, write a paragraph that starts with "Result:" and says what happened when it is not what was expected. A test that fails gets a backlog item, named under Found. A test that builds on another says so at the top; the others start from the copies that Setup makes.

```keimeno-view
data: acceptance-tests
written: false
fields: [number, title, where, result, found]
sort: [number]
```

<!-- keimeno: #968px8n93f -->
## Setup

Work in copies, so that nothing in the repository changes. From PowerShell:

```powershell
Set-Location 'C:\Users\wimye\git\phrase'
npm run uat
$uat = "$env:USERPROFILE\stanza-uat"
$stanza = 'C:\Users\wimye\git\phrase\packages\cli\dist\main.js'
```

`npm run uat` builds and installs the extension, and fills the folder `stanza-uat` in your home folder again: copies of the example projects `technical-note`, `risk-register`, `classic-cover` and `imported-report` and of the project `docs`, an empty folder `new` for a new project, the sample files of the Word spikes in `spike`, and for T-16 a copy of `imported-report` named `old-imported-report-` and the time of the run. Run it again to start over; it empties the folder first. Close any DOCX from that folder in Word before you do.

Reload VS Code after the install (Ctrl+Shift+P, Developer: Reload Window). When a test names a folder, open it with File, Open Folder; a `.stanza.md` file then opens in the Stanza editor. The command line of the tests is `node $stanza`, in a terminal in the folder that the test names.

<!-- keimeno: #yw4w33hkqj -->
## Title matter

<!-- keimeno: #p0yt17k291 -->
### T-01: A new project has a title, on the page

- items: B-425, B-423, B-437
- where: VS Code
- result: Not run

Open the empty folder `new`.

1. Run Stanza: New Project, make the project in that folder, and open its first document.
1. Click the title on the page and type a new one, then press Tab.
1. Type in the next field, then press Escape.
1. Open the file as text (Reopen Editor With…, Text Editor), then go back to the Stanza editor and press Ctrl+Z once.

Expected: the page shows a title block with the document's title, and authors and a date where the template has them. Tab goes to the next field, and Escape puts back what was there. After the field is left, the front matter has the new title, and one Ctrl+Z takes it back.

<!-- keimeno: #th2bqkymb5 -->
### T-02: The cover is edited in place

- items: B-423, B-437
- where: VS Code
- result: Not run

Open the folder `classic-cover` and `documents\field-guide.stanza.md`.

1. Click the title on the cover and type a new one.
1. Click the authors and type two names, separated by a comma.
1. Point at the page number.

Expected: the title and the authors are typed in place, and the front matter has them after the field is left, the authors as a list. The page number is drawn and cannot be typed into; its tooltip says who sets it.

<!-- keimeno: #zwfw7e386h -->
### T-03: Title matter typed by hand

- items: B-424, B-428, B-454, B-485
- where: VS Code
- result: Not run

In the folder `new`, after T-01.

1. Run Stanza: New Document, with the title "Pump test". It has title matter from the start.
1. At the top, as the first block, type a level 1 heading "Pump test", the same as the title, then the lines "Author: Ann Example" and "Version: 2".
1. Use the hint on the heading, then the hint on the lines.
1. In the style editor, take the title block and the cover off the page template, as in T-04, and open the document again.
1. Click in the first block.
1. At the top, type a level 1 heading "Pump trials", which differs from the title.

Expected: at step 3 a hint offers to make the heading the document's title, and one to move the lines into its properties. Using them changes the front matter and takes the blocks away, "Version: 2" too, which becomes `version`. At step 5, with no title matter in the template, the first block offers "Title and properties…", which opens the Properties tab at the title. At step 6, as the template shows no title, the heading offers "Make this the document's title" although it differs from the title; using it sets the title and keeps the heading.

<!-- keimeno: #tn3tpm7y52 -->
### T-04: A template without title matter

- items: B-429, B-480
- where: VS Code
- result: Not run

In the folder `new`.

1. Open the style editor and select the page template.
1. Take the title block and the cover off it.
1. Use Add title block.

Expected: after step 2 the template has a warning, under its Layout, that documents on it show their title nowhere; the same warning on the problems line leads to the template. Add title block puts one back, and the warning goes.

<!-- keimeno: #46yhp54gvq -->
### T-05: Version and date from Git

- items: B-29, B-436
- where: Command line
- result: Not run

In PowerShell, in the folder `imported-report`. `$stanza` is the command line of Setup.

1. In `styles\report.yaml`, after `rev. [](stanza:version)`, add  `· [](stanza:date)`, so the header shows the date too. Then: `git init`, `git add .`, `git commit -m "UAT"`.
1. `node $stanza build .`, and open `build\documents\pump-test.docx`.
1. `git tag v1.0`, then build again.
1. `node $stanza build . --doc-version 2.0`, then `node $stanza build . --date 2027-01-02`.
1. Open `documents\pump-test.stanza.md` in VS Code.
1. Build twice more, and compare the files with `Get-FileHash build\documents\*.docx` after each.

Expected: at step 2 the header shows "rev. draft" and the date of the commit. At step 3 it shows "rev. 1.0", though the build of step 2 wrote the folder `build`. At step 4 it shows "rev. 2.0", then the date 2 January 2027, in the stylesheet's pattern. The document editor shows "rev. 1.0" and the date of the commit, as the build without options does. Nothing comes from the clock: the two builds give the same hashes.

<!-- keimeno: #kx23fr8aet -->
### T-33: Revision history from Git

- items: B-209
- where: VS Code
- result: Not run

In the folder `imported-report`, after T-05, so that it is in Git with the tag `v1.0`. In PowerShell there, and in VS Code.

1. In `documents\pump-test.stanza.md`, after the title, write a view: a line ` ```stanza-view `, then `data: revisions`, then `fields: [version, date, change]`, then ` ``` `. Look at the view in the editor, and at the Problems tab.
1. Commit the change, then `git tag -a v1.1 -m "Adds the revision history"`. Close the document and open it again.
1. `node $stanza build .`, and open `build\documents\pump-test.docx`.
1. `git checkout v1.0`, build again and open the DOCX, then `git checkout -` to come back.
1. Look at the file of the document after the builds.
1. In a copy of the folder outside Git, or with the tags deleted, open the document and build.

Expected: at step 1 the view is a table of Version, Date and Change with the row 1.0, the date of its commit and its subject. At step 2 the new row 1.1 comes first, with the date of the tag and "Adds the revision history". At step 3 the DOCX has the same table. At step 4 the DOCX built at v1.0 has only the row 1.0. At step 5 no rows are written under the view in the file. At step 6 the view is an empty table, and the Problems tab and the build say "No revisions: the project has no version tags in Git."

<!-- keimeno: #0n64jhj1yh -->
## Tables as data

<!-- keimeno: #mbxezkw53v -->
### T-06: A table becomes data from a column

- items: B-411, B-430, B-433, B-447, B-441, B-488, B-489
- where: VS Code
- result: Not run

In the folder `new`, in its first document.

1. Type a table with a header row and three rows: a column of names, a column of numbers, and a column of a few repeated words, such as "open" and "closed".
1. Open the menu ▾ of the header cell of the numbers and choose Number.
1. Look at `stanza.yaml` and at `types\`.
1. In the notification, choose Undo.
1. Choose Number again, press Ctrl+Z, and look at `types\`. Then press Ctrl+Y.
1. Put the cursor in the table, and in the Row section of the Properties tab tick Show keys.

Expected: at step 2 the table becomes data at once, and a notification offers Undo. The new record type is in `types\`, and `data` in `stanza.yaml` gets nothing. Undo takes both back, and leaves no file in `types\`; so does Ctrl+Z, and Ctrl+Y brings both back. None of this is shown as changed from outside. The numbers are a Number and aligned right, and the repeated words are a Choice. With no column that can be the ID, the rows get Stanza's own, which is not shown; Show keys, in the Properties tab and not in the menu ▾, draws it in the margin.

<!-- keimeno: #gjqgz8ct69 -->
### T-07: Set column types, and an existing type

- items: B-411, B-412, B-452, B-440
- where: VS Code
- result: Not run

In the same document as T-06.

1. Type another table, and use Set column types… from the menu ▾ of a header cell, or from the hint on the table.
1. Change the type of a column and Required, then write them.
1. Type a third table whose headers are the same as those of the table of T-06, and use Set column types… on it.
1. Move it to the end of the document, put the cursor after it and type a word.

Expected: at step 1 the Properties tab shows the name, each column's type, Required and the ID before anything is written. At step 3 it offers the type of T-06, and asks whether the rows join its set or are a set of their own. A menu ▾ opened near the bottom of the window opens upward, in sight. At step 4 the word starts a new paragraph after the table.

<!-- keimeno: #ykfbypf408 -->
### T-08: Column alignment

- items: B-204, B-483
- where: VS Code
- result: Not run

In the folder `new`.

1. In a table, choose Align right from the menu ▾ of a column.
1. Open the file as text.
1. Run Stanza: Build Project and open the DOCX in Word.
1. Open the file as text again, and at its end, after an empty line, paste the three lines `| Item | Price |`, `| :--- | ---: |` and `| Pump | 12.50 |`, one under the other. Go back to the Stanza editor.
1. Run Stanza: Format and open the file as text.
1. Copy the same three lines from a plain text editor, and paste them into the document in the Stanza editor.

Expected: the column is drawn aligned right, the table's annotation has `align="…"`, and in Word the cells of the column are aligned right. At step 4 the editor draws the column of prices aligned right, and at step 5 Stanza: Format keeps its `---:` as it was written. At step 6 the lines stay text, as three paragraphs with no empty paragraph between them; that they become a table is B-487, after this release.

<!-- keimeno: #v9nweg4krp -->
### T-09: One Table menu, and a table from a list

- items: B-427, B-448
- where: VS Code
- result: Not run

Open the folder `risk-register` and `documents\register.stanza.md`.

1. Put the cursor in an empty paragraph and open Table ▾ in the top bar, then From a list.
1. Choose a list.

Expected: Table ▾ offers Empty table and the lists under From a list, named with their number of rows; there is no separate Table from a list. Choosing one inserts a view that shows it as a table, selected, so that the Properties tab shows its columns and changes them.

<!-- keimeno: #7ywd8jfrym -->
### T-10: Record types in files of their own

- items: B-434, B-446
- where: VS Code
- result: Not run

In the folder `new`, after T-06 and T-07.

1. Open the file of the record type of T-06 in `types\`.
1. Click in the table of T-06 and use + Column in the Table group of the top bar.
1. Use + Column in the Row section of the Properties tab, then Undo in its notification.
1. If the third table of T-07 joined the set of T-06, use + Column in it.

Expected: the record type is in `types\<name>.yaml`, not in `stanza.yaml`. At step 2, as the table is the only use of its type, the file in `types\` gets a property "New column" and the table its column, at once, with Undo. At step 3 the column goes after the last one, and Undo takes back both the property and the column. At step 4 a dialog says that another table uses the type, with Add to the type and Cancel.

<!-- keimeno: #e47ptrw57g -->
### T-28: Enter and buttons in a table

- items: B-459, B-477
- where: VS Code
- result: Not run

In the folder `new`, in the document of T-06, whose table is data.

1. Click in a cell of the table. Look under the table.
1. In a cell of numbers, type a number and press Enter, twice. Then press Enter in the empty row it made, and look at the file.
1. Type a plain table of two columns elsewhere, with Table ▾, Empty table. In a cell, type a word and press Enter, then Enter again.
1. In the last cell of its last row, type a word and press Enter twice. Then press Enter again in the new empty row.
1. Use + Caption under the table, then press Enter in the empty caption.
1. Put an empty row in the middle of the plain table with + Row, then click in the text after the table.
1. Use + Column under the table of data.

Expected: at step 1 "+ Row", "+ Column" and "+ Caption" stand under the table in the look of the buttons under a record, and go when the cursor leaves the table. At step 2 Enter goes down a row in the same column at once, and from the last row adds a row with the cursor in its first cell to fill in; Enter in the empty row takes it away and puts the cursor in a paragraph after the table, and the file has no empty row. At step 3 the first Enter starts a second paragraph in the cell, and the second removes it and goes down a row. At step 4 a row is added, and the empty row goes as the cursor leaves the table. At step 5 the caption is added above the table with the cursor in it, and Enter takes it away again and puts the cursor in the first cell. At step 6 the empty row goes when the cursor leaves it, and Undo brings it back. At step 7 the column goes after the last one and its property is added to the type, as in T-10.

<!-- keimeno: #bhkg9fxqty -->
## Writing

<!-- keimeno: #azkjvh1pe0 -->
### T-11: Notes and warnings

- items: B-420, B-442, B-470, B-478
- where: VS Code
- result: Not run

In any document, such as the first document of `new`.

1. At the start of a paragraph, type `>` and a space.
1. Press Enter. Then press Ctrl+Z.
1. Type `>` and a space again, and pick Warning.
1. In another paragraph, type "> 100 users".
1. Choose Insert ▸ Note, and change its kind in the Properties tab.
1. Open the file as text.
1. Back in the Stanza editor, in the note, type `@` and choose a heading of the document. Click in that heading and look at the Properties tab. Then delete the heading and look at the Problems tab.
1. Put a note right after a table, at the end of the document. Go from the table to the note and past it with the right and down arrows, and back with the up arrow; type a word at each place. Then press Enter twice at the end of the note.

Expected: the five kinds of note are offered, Note first. Enter makes the paragraph a note in a frame, and one Ctrl+Z takes it back. "> 100 users" stays text. The file has `> [!WARNING]`, which reads as a note on GitHub. With the cursor in a note, the Properties tab and the toolbar offer only what applies to it: no Style section and no Paragraph menu whose choices do nothing. At step 7 the heading says Referred to by 1, and once it is deleted the Problems tab reports the broken reference in the note. At step 8 the cursor stops between the table and the note and after the note, and a word typed there starts a paragraph; the second Enter leaves the note for a new paragraph after it.

<!-- keimeno: #ezma88efnz -->
### T-35: Write before, after and between blocks

- items: B-497
- where: VS Code
- result: Not run

In the folder `new`, in a new document. Take away what is in it, so that it starts with the table of step 1.

1. With Table ▾, Empty table, add a table, and a caption with + Caption. Put the cursor at the start of the caption and press Up. Type a word.
1. Press Ctrl+Z until the word is gone. Put the cursor at the start of the caption and press Enter.
1. At the end of the document, make a code block with three backticks and Enter. Type a word in it and press Down. Type a word.
1. Make a list right after a table, with no paragraph between them. From the first item press Up, and type a word.

Expected: at steps 1, 3 and 4 a short blinking line shows where the cursor is, and the word becomes a paragraph there: before the caption, after the code block, and between the table and the list. At step 2 an empty paragraph comes before the caption, which keeps its text and the cursor. Nothing ever comes between the caption and its table.

<!-- keimeno: #ft96wrcqp2 -->
### T-12: A typed web address becomes a link

- items: B-391
- where: VS Code
- result: Not run

In any document.

1. Type "See https://example.com/a." and a space.
1. Press Backspace straight after it. Type it again, and press Ctrl+Z.

Expected: the address becomes a link, without the full stop. Backspace straight after, or Ctrl+Z, takes the link back and leaves the text.

<!-- keimeno: #8gk2say4wv -->
### T-13: References to other documents

- items: B-125, B-449, B-444, B-484
- where: VS Code
- result: Not run

In the folder `new`, after T-03, so the project has two documents.

1. In the first document, type `@`, or use Make reference.
1. Type a few letters of a heading of the other document.
1. Choose that heading.
1. Type `@` again and choose a row of the table of T-06. Click in the reference and look at the Properties tab.
1. Run Stanza: Build Project and open the DOCX in Word. Click the reference.

Expected: the list is grouped. This document comes first, with its headings, figures and tables, and the rows under their table; then each other document under its title. The arrow keys skip the group names. A search keeps the documents with a match. The reference to the row reads as the first text of the row, never a key such as `k7m2q9x4zb`, in the list, on the page and in the Properties tab. The reference goes to the heading of the other document, and in Word it links to the other file. The notification of Stanza: Build Project goes away when the build is done.

<!-- keimeno: #351x967apd -->
### T-14: References in the fields of records

- items: B-410, B-439
- where: VS Code
- result: Not run

Open the folder `docs` and `documents\backlog.stanza.md`.

1. In the list of an item, type the key of another item, such as B-207, into Depends on.
1. Point at it, then Ctrl+click it.
1. Open the file as text.

Expected: the key is drawn as a link to that item at once, without a step of its own. Pointing at it shows the item's title, and Ctrl+click opens the item. The file has the key as typed, not a link. While the key is being typed, no part of it becomes a link, and the cursor stays where the next letter goes.

<!-- keimeno: #yamaws1wb2 -->
### T-34: Records copied, numbered and built

- items: B-468, B-469, B-471, B-474, B-475, B-476
- where: VS Code
- result: Not run

Open the folder `docs` and `documents\backlog.stanza.md`. `$stanza` is the command line of Setup.

1. Look at the properties under the heading of an item.
1. Select a whole item, from its heading to the end of its text, copy it, and paste it at the end of the document. Look at its properties and at the Problems tab, then press Ctrl+Z.
1. Put the cursor in the heading of a theme, a level 2 heading, and look at the path bar.
1. Open `styles\default.yaml` as text. Under `heading-1:`, change `numbered: false` to `numbered: true`, and save. In the backlog, look at the headings, at the path bar with the cursor in an item, at the outline in the Explorer, and at Stanza: Go to Heading. Then put `numbered: false` back.
1. At the end of `stanza.yaml`, add the line `checks: { missing-id: error }` and save. In PowerShell in the folder, `node $stanza build .`. Then take the line out again.
1. In the folder `technical-note`, in `documents\cache-design.stanza.md`, select a reference that reads "figure" and its number, copy it, and paste it into another paragraph.

Expected: at step 1 the properties are a table as wide as the text, with no empty strip on the left and no frame past the right margin. At step 2 the pasted item has every property with its name, as the one copied, and the Problems tab names no missing required property; a duplicate key is expected. At step 3 the path bar ends at that heading's own theme, not at the theme before it. At step 4 the title and the themes are numbered and the items are not, and a theme has the same number in the editor, the path bar, the outline and Go to Heading. At step 5 the build succeeds, with no "This block has no ID" for the properties of the items. At step 6 the pasted text is the same reference, with its number, not the word "figure".

<!-- keimeno: #nx4fjp7n9n -->
## Hints

<!-- keimeno: #yqcgrqsbp8 -->
### T-15: The Hints tab

- items: B-354, B-445
- where: VS Code
- result: Not run

In the folder `technical-note`.

1. Open `documents\cache-design.stanza.md` as text, add two lines that are bold throughout, such as `**Results by size**`, and save.
1. Open it in the Stanza editor without changing anything, and open the Hints tab.
1. Choose a hint in the tab.
1. Use Apply all under Headings, then press Ctrl+Z once.
1. Dismiss a hint, find it under Show dismissed, and Restore it.
1. Use the remaining hints, or dismiss them.

Expected: the Hints tab is there, with a count, its hints grouped by kind. Choosing one goes to its block. Apply all makes the bold lines headings, and one Ctrl+Z takes them all back, with the Hints tab and its hints. A dismissed hint comes back with Restore. When no hints are left, the tab goes.

<!-- keimeno: #xp7h1exh59 -->
### T-16: The hints of a project, and what is new

- items: B-416
- where: Command line
- result: Not run

In PowerShell. `$stanza` is the command line of Setup.

1. In the folder `technical-note`: `node $stanza hints .`, then `$LASTEXITCODE`.
1. In VS Code, open the folder `old-imported-report-…` that Setup made, a copy of `imported-report` that no later version has opened, so it counts as last opened with 0.6.0. Open `documents\pump-test.stanza.md`.
1. Open the Hints tab.

Expected: step 1 prints a line for each hint with its file and line, then how many; nothing changes, and the exit code is 0. At step 2 the Hints tab is marked until it is opened; then it says once what is new in 0.7.0: a table that could have column types.

<!-- keimeno: #tmwr3f2k4m -->
## The editor

<!-- keimeno: #0qkjxnmegm -->
### T-17: Zoom with Ctrl and the wheel

- items: B-418, B-453
- where: VS Code
- result: Not run

In the folder `technical-note`, in `documents\cache-design.stanza.md`.

1. Over the page, hold Ctrl and turn the mouse wheel both ways, with the pointer on a word near the edge.
1. Pinch slowly on a touchpad, if there is one, and stop halfway between two steps.
1. Pinch with two fingers on a touchscreen, if there is one.

Expected: at step 1 the page zooms by its steps, and the word under the pointer stays where it is. At steps 2 and 3 the page follows the fingers as they move, at once and with no jumps, about the point between them, and the status bar shows the zoom as it changes; when the pinch ends it settles on the nearest step, which the status bar shows. It goes no smaller than 50% and no larger than 200%. VS Code's window does not zoom.

<!-- keimeno: #ehdghfpwzy -->
### T-32: Space to fill in by hand

- items: B-460
- where: VS Code
- result: Not run

In the folder `new`, in the document of T-06.

1. Under it, make a plain table with Table ▾, Empty table, with the header Name, Role, Signature and Date, and one row with a name and a role.
1. Open the menu of the column Signature and choose Space to fill in, then do the same for Date. Look at the file.
1. Open the menu of Signature again.
1. Add a second row with + Row and leave it empty. Click in the text after the table. Then put the cursor in the Name cell of the first row and press Enter twice.
1. Type a date in the Date cell of the first row.
1. Open `styles\default.yaml` as text. Under `table-styles:`, in the style `table:`, add the line `fill-height: 40`, indented as `cell-padding` is, and save. Look at the table, and at the style Plain table in the style editor.
1. Build the document and open the DOCX in Word.

Expected: at step 2 the empty cells of Signature and Date are light areas, taller than the others, with no text in them, and the annotation of the table reads `fill="- - by-hand by-hand"`. At step 3 "Space to fill in" is checked, with the tooltip "Leave the empty cells of this column to be filled in by hand, as for a signature."; choosing it again takes it off. At step 4 the empty row stays, and Enter goes down a row and does not leave the table. At step 5 the cell with the date is an ordinary cell. At step 6 the cells to fill in are taller, and the style editor shows Fill height 40. At step 7 the rows with space to fill in are at least that tall in Word, and their cells are empty.

<!-- keimeno: #24kh3shaxa -->
### T-29: The Properties tab shows first what the selection is

- items: B-461, B-481, B-482
- where: VS Code
- result: Not run

In the folder `risk-register`, in `documents\register.stanza.md`.

1. Click in a paragraph of body text. Look at the Properties tab.
1. Click in a cell of the table of risks.
1. Click the heading Style in the tab, then click in another paragraph, then close and open the document again.
1. Open More, then click in another block.
1. In a paragraph whose style does not offer Strong, press Ctrl+B.
1. Click in a heading that is referred to, then on "Referred to by".
1. Make a problem in a block, such as a required property left empty, and click in it.
1. Click a figure that has no caption, then a view that has none. Use + Caption under each.

Expected: at step 1 the tab has, in this order, the way up on one line (`↑ Risk register`), the name of the block, Style with Edit style beside it, on one line and of one height, the character styles if the stylesheet has any, and More (2) with the full list of marks and Appearance under it. There is no Hint, no Checks and no "Nothing to report here.". At step 2 the way up reads `↑ Risk register › … › Table … › Row … › Cell …`, each name a button, and Row comes first. At step 3 Style folds, stays folded in the other paragraph, and is still folded after the document is opened again. At step 4 More stays open. At step 5 More opens by itself at "Strong: not offered" with Declare variant…. At step 6 the line reads Copy reference and Referred to by n; the button opens More at the list. At step 7 "Problems here (1)" is the first section. At step 8 "+ Caption" stands under the selected figure and view, as under a table, and adds a caption with the cursor in it, which shows its number and a grey "Caption" until it is typed; the tab has Caption under More for a table, a figure and a view.

<!-- keimeno: #as966qvgz9 -->
### T-30: Character styles from the top bar and the Command Palette

- items: B-461, B-258
- where: VS Code
- result: Not run

In the folder `technical-note`, in `documents\cache-design.stanza.md`. Its stylesheet has no character styles, so first open `styles\note.yaml` as text and, just before the line `table-styles:`, add the four lines `character-styles:`, `term:`, `label: 'Term'` and `italic: true`, one under the other, each indented two spaces more than the one before (the last two alike), and save.

1. Select a word in a paragraph. Open Aa ▾ in the top bar, after Link, and choose a style. Hover it first.
1. Open the menu again.
1. Select another word. Ctrl+Shift+P, Stanza: Apply Character Style…, and choose the style.
1. Put the cursor in a paragraph. Ctrl+Shift+P, Stanza: Apply Style…, and choose a style.
1. In `keybindings.json` add `{ "key": "ctrl+alt+m", "command": "stanza.applyCharacterStyle", "args": "term" }`, then select a word and press Ctrl+Alt+M. Change the name in `args` to one the stylesheet does not have, and press it again.
1. Make the window narrow, so that the marks fold into ⋯.

Expected: at step 1 the tooltip reads "Character style: apply one to the selection", the menu lists the character styles by their labels, and the chosen one is applied to the word. At step 2 it is marked as on, and choosing it again removes it. At step 3 a list of the character styles opens and the style is applied. At step 4 a list of the paragraph styles opens and the paragraph takes the style. At step 5 the key applies the style with no list; with an unknown name a message names it and nothing changes. At step 6 the ⋯ menu lists the character styles with the marks. The Command Palette has the two commands, not one per style.

<!-- keimeno: #54b95j62jn -->
### T-31: The Properties tab from the keyboard

- items: B-461
- where: VS Code
- result: Not run

In the folder `risk-register`, in `documents\register.stanza.md`.

1. Put the cursor in a paragraph and press Alt+Enter.
1. Press Tab a few times, then Escape.
1. Make the window narrow, so that the inspector is a drawer, and do steps 1 and 2 again.
1. Ctrl+Shift+P, and look for Stanza: Show Properties.

Expected: at step 1 the Properties tab opens with the focus on the first control of the First band, the style list, and a screen reader names it. At step 2 Tab goes through the controls of the tab, and Escape puts the focus back in the text where it was. At step 3 the drawer opens with the focus in it, and Escape closes it with the focus back in the text. At step 4 the command is there, with Alt+Enter beside it.

<!-- keimeno: #kjk7bb6khv -->
### T-18: The words of the editor

- items: B-426, B-443
- where: VS Code
- result: Not run

In the folder `new`, after T-06, and in the folder `docs`.

1. Click in the table of T-06 and read the Properties tab.
1. In `docs\documents\backlog.stanza.md`, click in an item and read the Properties tab.
1. Click the root of the path bar and read the document's properties.
1. Open the data editor and `stanza.yaml`.

Expected: the Properties tab speaks of rows, columns, properties, Checkbox, Choice, Link to and ID, not of records, fields, keys or data sets. The path bar and the document's properties use the same words, with no `recordField` or `recordChoice`. The data editor and `stanza.yaml` keep the model's words.

<!-- keimeno: #kg05msx9pz -->
### T-19: The style editor shows first what an author decides

- items: B-343
- where: VS Code
- result: Not run

In the folder `technical-note`.

1. Open the style editor and select Body, then Heading 1, then a list style.
1. On each, open + Set a property.

Expected: + Set a property lists the usual properties first and the rest under More. Under the properties nobody sets, More (n) holds the rare ones. Page break before comes first on Heading 1 only. A property that a style sets is always shown.

<!-- keimeno: #bq0zeq22rp -->
### T-20: The commands of the Command Palette

- items: B-53
- where: VS Code
- result: Not run

In the folder `technical-note`.

1. Type something in `documents\cache-design.stanza.md` and leave it unsaved.
1. Run Stanza: Format, then press Ctrl+Z.
1. Run Stanza: Assign IDs.
1. Run Stanza: Build Project.
1. Open the document as text (Reopen Editor With…, Text Editor). At the start of the paragraph under Summary, type `See [the missing section](#missing-section).` and a space, save, and go back to the Stanza editor.
1. Run Stanza: Validate Project and use Show Problems.

Expected: Stanza: Format formats the document in its buffer, still unsaved, and one Ctrl+Z takes it back. Stanza: Assign IDs gives headings and tables IDs. Stanza: Build Project offers to save first, then writes `build\`. Stanza: Validate Project says how many errors and warnings there are, at least the error of the broken link, and Show Problems opens the panel with it.

<!-- keimeno: #zqwj2g2jh2 -->
## Word

<!-- keimeno: #bavv6q3whb -->
### T-21: The DOCX of the release

- items: B-213, B-204, B-29
- where: Word desktop
- result: Not run

After T-01 to T-13, in the folders `new` and `classic-cover`.

1. In each, run Stanza: Build Project.
1. Open every DOCX in `build\documents` in Word desktop.

Expected:

- The files open without a repair.
- The title block and the cover show the title and the authors.
- The table of data has its numbers aligned right, and the aligned column of T-08 is aligned.
- A note is a frame: a table of one cell with its label, kept whole on a page.
- The reference of T-13 opens the other file.
- The file properties name the authors, or no author, never "Un-named".

<!-- keimeno: #s982gwxmvd -->
### T-22: Spike: the frame of a note in Word

- items: B-420
- where: Word desktop
- result: Not run

In the folder `spike`, made by Setup.

1. Open `notes-as-tables.docx` and `notes-as-paragraphs.docx` in Word desktop, Word online and LibreOffice.
1. In each, type in a note, and look at the note that crosses a page.
1. Compare them with a note in the DOCX of T-21.

Expected, to write down in `spike-findings`: which of the two keeps the frame whole across a page, or breaks it well; which is edited without breaking the frame; how each reads with a screen reader. The note of T-21 looks like `notes-as-tables.docx`, the form that B-420 chose.

<!-- keimeno: #sez4ad7rrz -->
### T-23: Spike: numbers with units, aligned on their decimal mark

- items: B-431
- where: Word desktop
- result: Not run

In the folder `spike`, made by Setup.

1. Open `numbers-with-units.docx` in Word desktop, Word online and LibreOffice.
1. In each, look at every form and font: whether the decimal marks and the units line up, and whether the spaces at the end are kept or hung past the margin.

Expected, to write down in `spike-findings`: which forms line up where, and whether Calibri, Aptos, Arial and Cambria have both spaces and figures of one width. The form with the padding before a zero-width no-break space, then the unit, lines up in all three.

<!-- keimeno: #jf4pnkj5hm -->
## Terms and the glossary

<!-- keimeno: #1kscmx062r -->
### T-24: Define term in place makes the terms document

- items: B-161, B-450
- where: VS Code
- result: Not run

Open the folder `technical-note`, which has no list of terms yet, and `documents\cache-design.stanza.md`.

1. Select the word "cache" in a paragraph, and use Define term in the Reference group of the top bar.
1. In the field under the word, type a short definition, and press Enter.
1. Look at `documents\terms.stanza.md` as text, and at `stanza.yaml`.
1. In `cache-design.stanza.md`, point at the word.

Expected: a notification says that "cache" is the first term of `documents/terms.stanza.md` and that `terms: terms` in `stanza.yaml` names it, with Undo and Open. The editor stays in `cache-design`; the terms document does not open. The row of the term holds the definition typed. Its front matter has `holds: "terms"`, and its table is a `stanza-table` with Term, Definition and Forms. `stanza.yaml` has the record type `term` and `terms: terms`. The word in `cache-design` is now a reference, and pointing at it shows the term and its definition first, then how to open it.

<!-- keimeno: #bzfw7h19jc -->
### T-25: More terms, in their places

- items: B-161, B-479
- where: VS Code
- result: Not run

In the folder `technical-note`, after T-24.

1. In `cache-design.stanza.md`, type the paragraph "The index, the build and the worker share it."
1. Define term on "index", "build" and "worker", one after another, each with a short definition.
1. Define term on another "cache".
1. In the notification of "worker", choose Undo.
1. Open `documents\terms.stanza.md` as text.

Expected: each term goes into the terms document in its place in the order of the alphabet, whatever its case: build, cache, index, worker. The second "cache" becomes a reference at once, with no field for a definition: the notification says that it is there already, without Undo. Undo takes back the row of "worker" and the reference to it, and leaves the text "worker".

<!-- keimeno: #ctrc22v4bb -->
### T-26: The glossary, and terms in the build

- items: B-161, B-451, B-438
- where: VS Code
- result: Not run

In the folder `technical-note`, after T-25.

1. In `cache-design.stanza.md`, put the cursor in an empty paragraph at the end and choose Contents ▸ Glossary.
1. Run Stanza: New Document. Type "Clear the cache." and use Define term on "cache".
1. Run Stanza: Build Project and open the DOCX files in Word.
1. Look at the Problems tab and at `build\documents`.

Expected: the glossary lists only the terms that `cache-design` uses, in the order of the alphabet, with their definitions. It looks like a glossary, in the editor and in Word: no grid, the terms in bold, the definition beside each. In the new document, Define term on "cache" adds only the reference. In Word, each use in `cache-design` links to its row of the glossary; in the new document, which has no glossary, "cache" is plain text. There is no `terms.docx`, and no warning about a document that is not built or not listed.

<!-- keimeno: #t23yjteye0 -->
### T-27: stanza format sorts the terms

- items: B-161
- where: VS Code
- result: Not run

In the folder `technical-note`, after T-25. `$stanza` is the command line of Setup.

1. Open `documents\terms.stanza.md` as text. Move the three lines of the row of "build" (from `- - build` on) to the end of the table, before its closing three backticks, and save.
1. In PowerShell in the folder: `node $stanza format .`, then look at the file again.
1. Run the same command a second time.
1. Change `holds: "terms"` to `holds: "words"`, save and look at the Problems tab; then put it back.

Expected: `stanza format` puts the rows back in the order of the alphabet, and the table stays a `stanza-table`. The second run changes nothing. With `holds: "words"` the Problems tab has the error "The field "holds" can only be "terms".".
