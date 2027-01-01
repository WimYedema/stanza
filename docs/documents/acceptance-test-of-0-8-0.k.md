---
keimeno-format: 1
title: "Acceptance test of 0.8.0"
type: "acceptance-test"
---

<!-- keimeno: #2g95fga9kk -->
# Acceptance test of 0.8.0

The acceptance test of release 0.8.0, in which data takes the shape the author needs: records under any heading, tables that group and move, and views that can be sorted, filtered and changed on the page. It also covers the Link button, the buttons of a table, the start of a project and the new hints.

Each test says where to work, what to do step by step, and what to expect. When a test is run, set its result: Passed, Failed or Blocked. Under the test, write a paragraph that starts with "Result:" and says what happened when it is not what was expected. A test that fails gets a backlog item, named under Found. The numbers go on from those of `acceptance-test-of-0-7-0`. A test that builds on another says so at the top; the others can be run in any order, though some work in the same document. Close it without saving, or run Setup again, to start clean.

Five items have no test here, as an author cannot see them: B-457 and B-458 are about how Stanza is built, and B-127, B-205 and B-491 were research or were checked in Word before. B-250, images too large together, needs a document that is not worth making by hand.

```keimeno-view
data: acceptance-tests
written: false
fields: [number, title, where, result, found]
filter: { release: '0.8.0' }
sort: [number]
```

<!-- keimeno: #ngesc3r9ne -->
## Setup

Work in copies, so that nothing in the repository changes. From PowerShell:

```powershell
Set-Location 'C:\Users\wimye\git\phrase'
npm run uat
$uat = "$env:USERPROFILE\stanza-uat"
$stanza = 'C:\Users\wimye\git\phrase\packages\cli\dist\main.js'
```

`npm run uat` builds and installs the extension, and fills the folder `stanza-uat` in your home folder again. This test uses the example projects `risk-register` and `technical-note`, the empty folders `new` and `first`, the folder `other-files`, which has files and no project, and the project `samples`, made for this test and with its DOCX files built. The other folders are for the test of 0.7.0. Run it again to start over; it empties the folder first. Close any DOCX from that folder in Word before you do.

Reload VS Code after the install (Ctrl+Shift+P, Developer: Reload Window). When a test names a folder, open it with File, Open Folder; a `.stanza.md` file then opens in the Stanza editor. The command line of the tests is `node $stanza`, in a terminal in the folder that the test names.

<!-- keimeno: #ad7wbxsrqf -->
## Starting

<!-- keimeno: #xv84qtrxvk -->
### T-36: New Document with no folder open

- release: 0.8.0
- items: B-496
- where: VS Code
- result: Not run

Close the folder first (File, Close Folder), so that VS Code has none open.

1. Run Stanza: New Document and pick the empty folder `first` of `stanza-uat`.
1. Type the title "Pump test".

Expected: the box for the title says that there is no project in `first` yet, so one is made there. The folder opens, with the document `pump-test` in front in the Stanza editor and its title on the page. Nothing needs to be opened by hand. The folder has `stanza.yaml`, `styles\default.yaml` and `documents\pump-test.stanza.md`.

<!-- keimeno: #j8hpnrg9af -->
### T-37: New Project opens the stylesheet

- release: 0.8.0
- items: B-496
- where: VS Code
- result: Not run

Open the empty folder `new`.

1. Run Stanza: New Project, make the project in that folder, with the title "Pump station".
1. Look at which editor is in front.
1. Click Back to document.

Expected: the style editor is in front, with the styles of `styles\default.yaml`, and the document has a tab behind it. Back to document leads to the first document, `pump-station`, which says "Start writing here."

<!-- keimeno: #7k9wz759z3 -->
### T-38: A Markdown file starts a project in a folder with other files

- release: 0.8.0
- items: B-496
- where: VS Code
- result: Not run

Open the folder `other-files`, which has a Markdown file and a script and no project.

1. Run Stanza: Adopt Markdown File and choose `notes.md`.
1. Cancel the question that follows with Escape, and look at the folder.
1. Run the command again, and now choose Make the project in other-files.

Expected: after the file is chosen, a question says that there is no project in the folder yet and that it has other files, with Make the project in other-files and Choose another folder…. After Escape nothing is written. After step 3 the project is there, `notes` opens as its first document, and `notes.md` and the script are as they were.

<!-- keimeno: #z0asz73r8g -->
## The top bar and the buttons of a table

<!-- keimeno: #2dfkatdmsa -->
### T-39: The Link button

- release: 0.8.0
- items: B-502
- where: VS Code
- result: Not run

Open the folder `samples` and `documents\requirements.stanza.md`.

1. Look at the top bar for Reference and Define term.
1. Under Background, select "three pumps" and click Link. Type `https://example.com/pump` over what is there, and press Enter.
1. Click in the new link and press Ctrl+Shift+K. Type `Risks` and press Enter.
1. Click in the link again, click Link and choose Remove link.
1. Select "power" under Risks, click Link and type `javascript:alert(1)`. Then press Escape.
1. Click at the end of a paragraph, with nothing selected, and click Link.

Expected: there is one button, Link; Reference and Define term are gone. At step 2 the list opens with the selected text in its field, and the address comes first, under Web address; the text stays "three pumps" and is a link. At step 3 the field shows where the link goes, and after it the same text goes to the heading Risks. At step 4 the link is gone and the text stays. At step 5 a line says why the address is not allowed, and nothing offers it. At step 6 the last line is grey and says "Select a word to define it as a term".

<!-- keimeno: #n31ztffjyv -->
### T-40: Define a term from Link

- release: 0.8.0
- items: B-502
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\requirements.stanza.md`.

1. Under Background, select "station" and click Link. Choose the last line.
1. Type a short definition and press Enter.
1. Select "station" in "What the station must do." and click Link.
1. Press Escape. Select "message", then right-click it and choose Stanza: Define Term. Press Escape.
1. With "message" selected, press Ctrl+Shift+P and look for Stanza: Define Term and for Stanza: Link.

Expected: the last line at step 1 reads `+ Define "station" as a new term…`. After step 2 a notification says that it is the first term of `documents/terms.stanza.md`, and the word is a link. At step 3 the term is the first line, and there is no line to define it again. At step 4 the field for a definition opens, and Escape writes nothing. Both commands are in the Command Palette.

<!-- keimeno: #rkw2y15tjy -->
### T-62: The simpler top bar

- release: 0.8.0
- items: B-521
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\requirements.stanza.md`, with the window as wide as the screen.

1. Click in a paragraph and look at the top bar. Rest the mouse on each of the four icons after Link.
1. Open Table, Figure, Other and ⋯, one after the other.
1. Choose Other, then Note. Press Ctrl+Z.
1. Click in a paragraph without bold text or links, and choose Code block in the list at the left end. Then choose Paragraph there.
1. Press Tab from the title of the document tab until the focus is in the top bar, then use Right, Left, Home and End. Press Down on Figure, then Escape.
1. Make the window narrower, a bit at a time.
1. Close the document without saving.

Expected: the bar has the block list, B, I, code and Link, four icons for lists, "Insert:" with Table, Figure and Other, and at the right Export DOCX and ⋯. The tooltips name the icons. Figure has Image… and Diagram…; Other has Note, Break, the kinds of contents and, in a project with types, the forms; ⋯ has the Style editor and the Data editor. The paragraph becomes code and a paragraph again. Tab stops at the bar once; the arrow keys skip what cannot be used here, and Escape goes back to Figure. In a narrow window Export DOCX goes into ⋯ first, then the three menus become one, Insert, and then the lists go into ⋯.

<!-- keimeno: #0cjwb0e9bw -->
### T-41: Text or Table in the top bar

- release: 0.8.0
- items: B-499
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\tables.stanza.md`, with the window as wide as the screen.

1. Click in a cell of the second table, and look at the top bar and at the list at its left end.
1. Choose Text in the switch, then click in a cell of the first table.
1. Choose Table again.
1. Click in the text after the tables.
1. Click in a cell and make the window narrower, a bit at a time.

Expected: in a table a switch, Text and Table, stands after the marks, with Table chosen, and the list at the left says "Table: default". The middle of the bar has + Row below, + Column after, Group row, Footer row, − Row, − Column and − Table. With Text it has the lists and what can be inserted, and so it does in the first table too, until Table is chosen again. Outside a table there is no switch. In a narrow window the buttons go into ⋯ one by one; the switch stays, and + Row below and − Row stay the longest.

<!-- keimeno: #r10sg9xqjn -->
### T-61: The top bar for a figure, a diagram and a view

- release: 0.8.0
- items: B-500, B-501
- where: VS Code
- result: Not run

In the folder `technical-note`, in `documents\cache-design.stanza.md`; then in the folder `risk-register`, in `documents\register.stanza.md`, with the window as wide as the screen.

1. In `cache-design`, click the first figure, and look at the top bar. Choose Half width, then Full width.
1. Choose Alt text…, and press Escape.
1. Choose Text in the switch, then click the diagram below it, and choose Edit diagram….
1. Click the first figure again, and choose Figure in the switch.
1. In `register`, click the table under Risks dealt with, and choose Columns…, Filter… and Sort… one after the other.
1. Choose Unlock, then Lock, then Open data.
1. Close the documents without saving.

Expected: for the figure the switch says Text and Figure, and the middle of the bar has Replace image…, Full width, Half width and Alt text…; the width that the figure has is on, and the figure changes with it. Alt text… goes to the field with the text in the Properties tab, and Escape goes back to the page. For the diagram the switch says Text and Diagram, with Diagram chosen, although Text was chosen for the figure; Edit diagram… opens the text under the drawing. The figure still shows the buttons for text until Figure is chosen. For the table of risks the switch says Text and Table; the three buttons go to their places in the Properties tab. Unlock lets the cells be changed and becomes Lock, and Open data opens the risks in the data editor.

<!-- keimeno: #w2kzym6rkc -->
### T-42: The round buttons over tables, views and figures

- release: 0.8.0
- items: B-498
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\tables.stanza.md`; then in the folder `risk-register`, in `documents\register.stanza.md`; then in the folder `technical-note`, in `documents\cache-design.stanza.md`.

1. In `tables`, click in the first table and then in the text after the tables, a few times. Watch the text below the first table.
1. Click in the first table, then on the row "Pipes" of the second.
1. Click the round + left of the first table, then press Ctrl+Z. Do the same with the one at its right, and with + Caption.
1. In `register`, click the table under Risks dealt with, and in `cache-design` the first figure.

Expected: a round + stands at the bottom left of the table, in the margin, for a row; one at the right of the header row for a column; and + Caption above the top right corner. No text moves when they come or go, and the click at step 2 lands on "Pipes". Each button does what it says, and Ctrl+Z takes it back. At step 4 + Caption stands left of Unlock. The figure has a caption already, so it has no button, and nothing moves.

<!-- keimeno: #88zhqsxpnf -->
## Tables

<!-- keimeno: #hcqjn2tmp9 -->
### T-43: A pasted Markdown table becomes a table

- release: 0.8.0
- items: B-487
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\requirements.stanza.md`.

1. In Notepad, type the four lines `| Item | Price |`, `| :--- | ---: |`, `| Pump | 12.50 |` and `| Pipe | 3.10 |`, one under the other, and copy them.
1. In the Stanza editor, press Enter at the end of a paragraph and paste with Ctrl+V. Then type a word.
1. Press Ctrl+Z until the table is gone, and paste with Ctrl+Shift+V.
1. Press Ctrl+Z. In Notepad, type a sentence above the table, copy all of it and paste it.
1. Press Ctrl+Z. Type the four lines in a text file in VS Code, copy them from there and paste them.

Expected: at step 2 a table stands there at once, with the prices aligned right, and the word goes into its last cell. At steps 3 and 4 the lines stay text. At step 5 it is a table again, although VS Code copies its colors along.

<!-- keimeno: #pc37kyqya9 -->
### T-44: Rows and columns are moved

- release: 0.8.0
- items: B-462
- where: VS Code
- result: Not run

In the folder `risk-register`, in `documents\register.stanza.md`, in the table under Actions.

1. Click in the row A-01 and press Alt+Down, then Alt+Up.
1. Point at the row A-03 and drag its handle ⠿, left of the row, to the top. Press Escape during a second drag.
1. Click the handle of the first row, then hold Shift and click that of the second, and press Alt+Down.
1. In the menu ▾ of the column Due, choose Move left.
1. Click the reference A-02 in the text under the table, and look at the view under it.
1. Click in the view and press Alt+Up.

Expected: at step 1 the row moves with the cursor in it. At step 2 a line shows where the row lands, the row stays under the header row, and Escape stops the drag. At step 3 both rows move. At step 4 the column moves with its values. References still go to the right row. The view has no handles, and Alt+Up says "This table follows its data. Change its order under Sort."

<!-- keimeno: #ek8v2za8y2 -->
### T-45: Group rows and a footer row

- release: 0.8.0
- items: B-206
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\tables.stanza.md`, in the second table.

1. Click in "Pumps" and use Group row in the top bar.
1. Click in "Total" and use Footer row.
1. Use + Row below, type "Valve" and "75".
1. Click in "Inlet pump" and look at Group row in the top bar.
1. Open the file as text, then go back.

Expected: at step 1 "Pumps" and "Pipes" both become rows across the table, on light blue, and a message says that two rows are group rows now. At step 2 "Total" is bold on grey. At step 3 the new row comes above "Total". At step 4 Group row is grey, as the row has text in its other cell. The file is an ordinary table with `group-rows footer-row` in the line above it.

<!-- keimeno: #q86erftdnz -->
### T-46: Numbers with a unit

- release: 0.8.0
- items: B-431
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\tables.stanza.md`, in the first table.

1. Open the menu ▾ of the column Mass and choose Number in kg.
1. Go through the numbers with the arrow keys, and click on the 8.
1. In the cell with 8, type "8.5 kg" in its place and press Enter.
1. In another cell, type "9 lb" in place of the number and press Enter. Then press Ctrl+Z.
1. Open the file as text.

Expected: at step 1 the unit goes from the cells to the header, "Mass (kg)", the numbers are aligned on their decimal mark, and a message offers Undo. Nothing stays above the page saying that the table is being set up. The cursor stops only in the numbers. At step 3 the cell becomes 8.5. At step 4 the value is marked as one that does not fit, and is not changed into another number. The file has the plain numbers.

<!-- keimeno: #fy5khxee1q -->
### T-47: A look for a value

- release: 0.8.0
- items: B-99
- where: VS Code
- result: Not run

In the folder `risk-register`, in `documents\register.stanza.md`.

1. Open the style editor and look for Cell styles. Use New style there twice, for `alarm` and `settled`, and give each a background.
1. Open the data editor, Record types, risk, and the field impact.
1. Give the value high the cell style alarm, and low the style settled. Save with Ctrl+S.
1. Go back to the document and look at Impact in the table "Risk R-001".

Expected: the data editor shows a list of cell styles beside each value of the choice, and draws the value in the one chosen. In the document the cell of "high" has the background of alarm, and only that cell. The file of the document does not change.

<!-- keimeno: #6hzccqf6jq -->
## Views

<!-- keimeno: #dm2yz82a3h -->
### T-48: Sort and filter a view on the page

- release: 0.8.0
- items: B-465
- where: VS Code
- result: Not run

In the folder `risk-register`, in `documents\register.stanza.md`, with the table "The open risks". Until now this was tried in a browser only, not in VS Code on Windows.

1. Click the heading Risk, then again, then a third time.
1. Click the heading Owner, then hold Shift and click Next review.
1. Open ▾ in the heading Likelihood and tick medium.
1. Look at the tab of the document, then use Reset.
1. Click the heading Owner twice and use Save to document. Then press Ctrl+Z.

Expected: the arrow in the heading goes up, then down, then away, and the rows are sorted in their groups. At step 2 both headings have an arrow, with their place in the sorting. The filter lists the values with their counts. A line under the table says that it is sorted and filtered here only. The document is not marked as changed until step 5, when the view keeps the order; one Ctrl+Z takes that back.

<!-- keimeno: #dbr938k4sm -->
### T-49: Change data from a view

- release: 0.8.0
- items: B-464
- where: VS Code
- result: Not run

In the folder `risk-register`, in `documents\register.stanza.md`, with the table "The open risks". Until now this was tried in a browser only, not in VS Code on Windows.

1. Click the table and type a letter.
1. Use Unlock. Click "2 other places".
1. Double-click the likelihood of R-002, choose high and press Enter. Look at the left edge of the row.
1. Press Ctrl+Z, then Ctrl+Y.
1. Double-click the next review of R-001, type "soon" and press Enter. Then press Escape.
1. Double-click "R-001".
1. Use Lock, and look at `data\risks.yaml`.
1. Click the table under Owners and point at Unlock.

Expected: at step 1 nothing changes, and a message says "This table shows risks. Unlock it to change them here." At step 2 a line above the table says that you are changing the risks themselves, and lists the two other tables. At step 3 a list of values opens, a line under the table says "Changed Likelihood of R-002 in risks.yaml." with Undo and Open, and the row stays, with a mark that says it moves when you lock the table. Ctrl+Z puts "low" back and Ctrl+Y "high". At step 5 the cell says why "soon" does not fit, and Escape brings the date back. The ID at step 6 cannot be changed here, and the line says why. At step 7 R-002 is first in its group, and the file has `likelihood: high`. The owners cannot be unlocked: they come from `owners.csv`, which another tool writes.

<!-- keimeno: #8w14q9hb9c -->
### T-50: A view in groups

- release: 0.8.0
- items: B-463, B-208
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\word-check.stanza.md`, with the first table under "The same pumps in groups".

1. Click the table and open More in the Properties tab.
1. Under Group by, choose Status, then Station again.
1. Under Show groups as, choose Merged cells. Compare it with the second table.
1. Look at the numbers of Power in both tables.

Expected: the groups follow the property chosen, in the order of its values, with a row across the table for each. With Merged cells the table looks as the second one does: a first column with one cell for the two pumps of North. The numbers of Power are aligned right on their decimal mark in every row, also in the second row of a group.

<!-- keimeno: #39gs2p3350 -->
## Sections and references

<!-- keimeno: #bqg5ftk50a -->
### T-51: Properties under a heading

- release: 0.8.0
- items: B-413, B-414, B-361
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\requirements.stanza.md`.

1. Click in the heading "Stop by itself" and use + New property in the Properties tab.
1. Type the name Owner and read the lines under it, then use Add property.
1. Type a name, without clicking first.
1. Click in "Report a failure" and use + Priority under it.
1. In the notification, use Undo. Do steps 1 and 2 again.
1. Click in the heading Background.

Expected: the form says that the 3 sections under "Requirements" get the property, that Priority was found in one of them, and which file is written. After step 2 the section "Stop by itself" has an empty line Owner with the cursor in it, so what is typed at step 3 is the owner and not part of the heading. The properties are drawn as lines, and the headings of the three sections have no number. Undo takes the property and the file in `types\` away again. Background has no + New property.

<!-- keimeno: #ent27yfsb9 -->
### T-52: A table becomes sections, and a table again

- release: 0.8.0
- items: B-415
- where: VS Code
- result: Not run

In the folder `risk-register`, in `documents\register.stanza.md`, with the table under Actions.

1. Click in the table. In the Properties tab, open More and use Turn into sections….
1. Read the form, then use Turn into sections.
1. Click the reference A-02 in the text, and look at the view of the actions still to do.
1. Click in the heading Action. Under More, use Turn into a table…, then Turn into a table.

Expected: the form asks which column is the heading and which the text, and says that 1 reference follows. After step 2 there is a heading "Action" at the end, with a section for each action: its number and title in the heading, and Risk, Due and Done under it. The reference goes to the heading of A-02 and the view shows the same rows. After step 4 the three rows are a table again, under the heading "Action", and the reference goes to its row.

<!-- keimeno: #r95sy6zay2 -->
### T-53: A reference shows a property

- release: 0.8.0
- items: B-408
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\word-check.stanza.md`, under "References that show a value".

1. Click "broken". In the Properties tab, change Shows to Title, then to Text you typed, then back to Status.
1. In the table under "Values with a color, and units", change the status of P-02 to worn, and look at the reference.
1. In an empty paragraph, type `@` and choose Title under Properties of this document. Then change the title at the top of the page.

Expected: the reference shows "Drain pump", stays that as an ordinary link, and then shows "broken" again. It follows the table and says "worn". The title in the text follows the one at the top. None of them can be typed in.

<!-- keimeno: #2ab4es4b95 -->
### T-54: Sections beside, and a certain new page

- release: 0.8.0
- items: B-417, B-419
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\word-check.stanza.md`.

1. Click in "Keep the valve closed." and open ▾ beside the section in the path bar. Choose the last one.
1. Look above that heading.

Expected: the list has the ten sections of the document, the one with the cursor marked, and choosing one puts the cursor in its heading. Above "A chapter on a new page" a line goes across the page, with "New page" in the right margin.

<!-- keimeno: #5h0bbf0c05 -->
## Hints

<!-- keimeno: #xyhk85aa9y -->
### T-55: Hints for typing habits

- release: 0.8.0
- items: B-333, B-347, B-351, B-349, B-345
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\typing-habits.stanza.md`.

1. Open the Hints tab.
1. Use Apply on each of the four hints, and look at the page after each.
1. Press Ctrl+Z four times.

Expected: the hints are Remove number for the heading "1. Results", Make caption for "Table 4:", Make list for the lines with •, and Use the style "Terms" for the list with bold words. After them the heading has one number, the table a caption that numbers itself, the lines are a list, and the bold words at the start of the last list are blue. Each Ctrl+Z takes one back.

<!-- keimeno: #86dn4wm4kr -->
### T-56: A larger line pasted from Word

- release: 0.8.0
- items: B-376
- where: VS Code
- result: Not run

In the folder `samples`, in `documents\requirements.stanza.md`, and in a new document in Word.

1. In Word, type "Maintenance" and two short paragraphs under it, all in the style Normal. Give "Maintenance" the size 18, not bold.
1. Copy the three paragraphs and paste them at the end of the document in the Stanza editor.
1. Look at the Hints tab, and use the hint for "Maintenance".

Expected: the pasted text has the look of the document, with no size of its own. "Maintenance" gets the hint Make heading, and using it makes a heading one level below the one above it.

<!-- keimeno: #8ezmt9seaw -->
## The data editor, the outline and the command line

<!-- keimeno: #986kjvxygk -->
### T-57: Sort, filter and move records

- release: 0.8.0
- items: B-465, B-462
- where: VS Code
- result: Not run

In the folder `risk-register`. Open the data editor from the top bar or with Stanza: Open Data Editor, and choose the set risks.

1. Click the heading Status, then again. Hold Shift and click Risk.
1. Open ▾ in the heading Status and tick open. Use + New record, then Remove record in the panel at the right.
1. Use Clear sorting and Clear filters, where they show.
1. Drag the row R-003 by its handle to the top, or select it and press Alt+Up. Save with Ctrl+S, and look at `data\risks.yaml`.
1. In the folder `samples`, open Stanza in the Explorer, and in the document "Word check of release 0.8.0" drag the heading C-2 onto C-1.

Expected: a line above the records says how they are sorted and how many are shown, and that the sorting must be cleared to move records. A new record clears the filter, and a message says so. At step 4 only the order in the file changes. At step 5 the section C-2 comes before C-1 in the document, whole.

<!-- keimeno: #fag0jzr87d -->
### T-58: Records from the command line

- release: 0.8.0
- items: B-466
- where: Command line
- result: Not run

In PowerShell, in the folder `risk-register`. `$stanza` is the command line of Setup.

1. `node $stanza records list risks --filter status=open --sort=-impact,number`
1. `node $stanza records get risks R-002`
1. `node $stanza records set risks R-002 likelihood=never`, then `$LASTEXITCODE`
1. `node $stanza records set risks R-002 likelihood=medium`
1. `node $stanza records new risks title="The lift stops" likelihood=low impact=low status=open`

Expected: step 1 lists the open risks, those with a high impact first. Step 2 shows one risk with its fields and text. At step 3 the value is refused with the values that fit, nothing is written, and the exit code is 1. At step 4 the file `data\risks.yaml` has the new value and no other change. Step 5 adds R-005. Steps 4 and 5 also write the rows of the views in `documents\register.stanza.md` again, and say so.

<!-- keimeno: #v925rvazm9 -->
## The style editor

<!-- keimeno: #wttsqxg472 -->
### T-59: New styles and properties in the style editor

- release: 0.8.0
- items: B-435, B-345, B-348, B-472, B-236, B-361
- where: VS Code
- result: Not run

In the folder `new`, after T-37. Open the style editor.

1. Under Notes, select Warning, change its background, and go to a document with a warning (type `>` and a space, and pick Warning).
1. Select list-bulleted and use Turn on beside Lead-in. Look at the sample.
1. Select heading-1 and set Capitals, with + Set a property.
1. Select body and set Space between paragraphs of this style to off.
1. Select Plain table and set Label column.
1. Under the tables, at Properties of a record, change Draw properties as to Lines.

Expected: the five kinds of note are drawn in their frames, and the warning in the document takes the new background. The sample of the list starts with "Lead-in." in bold. Level 1 headings are drawn in capitals, and the text of the document keeps its letters. Two paragraphs of body in a row stand close together. Label column offers Automatic, Percent and Points. The sample of the properties turns from a table into lines, with two styles that can be edited.

<!-- keimeno: #845fc6bezg -->
## Word

<!-- keimeno: #68rch3knsa -->
### T-60: One Word document with every new look

- release: 0.8.0
- items: B-99, B-206, B-208, B-236, B-345, B-348, B-361, B-408, B-431, B-463, B-472
- where: Word desktop
- result: Passed

Setup has built it: `samples\build\documents\word-check.docx`. Every look of the release that Word draws is in this one file.

1. Open it in Word desktop and answer the questions in it, from 1a to 10b, with yes or no.
1. Open it in Word online too, and note only what differs.

Expected: yes to every question.

Result: run by the product owner on 2026-12-27. Everything was as expected but 7b: the two lines, pasted as text only, read "KEEP THE VALVE CLOSED." twice. That is Word and not Stanza: the DOCX holds "Keep the valve closed." for both, and only their styles have the capitals (ADR 0186). The question expected the wrong thing. It now asks to give the lines the style Normal, which shows the letters that the file holds.
