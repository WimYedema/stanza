---
stanza-format: 1
title: "Release 0.6.0 acceptance test, second run"
---

<!-- stanza: #j39s319r4c -->
# Release 0.6.0 acceptance test, second run

What to try again by hand after the first run of the acceptance test of 0.6.0. It covers the fixes B-379 to B-399, and the tests of the first run that failed or could not be run. B-389 (no space after a table in the editor) and B-398 (links in a protected DOCX go to the top) are postponed to a later release: do not report them again.

Run the tests in order. Each test leaves its changes behind, and later tests count on them: do not undo anything unless a step says so. The line "Leaves behind" says what stays. If a test goes so wrong that the next cannot start, run the setup again: it starts everything over.

Each test ends with a line "Result: not run". Change it to "pass", or to "fail" with what happened.

A step that changes a YAML file starts with "YAML change", names the file, and gives the exact lines in a box. Open the file as text (in the Explorer, click it; a `.yaml` file opens as text), type the lines exactly as shown, with the same spaces at the start of each line, and save with Ctrl+S. Spaces matter in YAML: use spaces, never tabs.

<!-- stanza: #pnkg5tapwz -->
# Setup

In a terminal in VS Code (PowerShell):

```powershell
Set-Location 'C:\Users\wimye\git\phrase'
npm run uat
```

It builds and installs the extension, and makes the folder `C:\Users\wimye\stanza-uat` with copies of `technical-note`, `risk-register` and `docs`, without their old DOCX files. Running it again removes that folder and makes it afresh. When it says "Ready", reload VS Code: Ctrl+Shift+P, "Developer: Reload Window".

Open a project with File, Open Folder, for example `C:\Users\wimye\stanza-uat\technical-note`. A `.stanza.md` file opens in the Stanza editor. To see one as text, right-click it in the Explorer and choose Open With, Text Editor.

<!-- stanza: #h1ajamhbzv -->
# Technical note

Open the folder `stanza-uat\technical-note`, then `documents\cache-design.stanza.md`. T-1 to T-7 work in this document.

<!-- stanza: #77vezz8y1x -->
## T-1: Marks with the keyboard

Retests T-1 of the first run (B-387).

1. In the first paragraph under "Summary", double-click the word "cover" and press Ctrl+B, then Ctrl+B again.
1. Press Ctrl+I.
1. Press Ctrl+E, then Ctrl+E again.
1. Open `stanza.yaml` (as text) and press Ctrl+B twice.

Expected: in the Stanza editor, Ctrl+B makes "cover" strong and takes it off again, Ctrl+I makes it emphasised, and Ctrl+E makes it code and takes it off again. VS Code's side bar does not open or close, and Ctrl+E opens no Quick Open. In `stanza.yaml`, Ctrl+B shows and hides the side bar as usual.

Leaves behind: "cover" emphasised.

Result: passed

<!-- stanza: #acbes3rvcs -->
## T-2: A selected figure

Retests T-2 of the first run (B-385, B-396, B-399).

Under "Design" is a picture of three boxes, figure 1, with its caption below it.

1. Click the picture, so that it is selected. Press Enter, and type "After the figure."
1. Click the picture again and type "Before the figure."
1. Put the cursor at the very start of the caption and press Backspace.
1. Click the picture and press Delete. Then press Ctrl+Z.
1. Under "Measurements", click in a cell of the table, then click "− Table" in the top bar. Then press Ctrl+Z.

Expected:

- Step 1: Enter makes a new paragraph after the caption, not between the picture and its caption, and the cursor is in it.
- Step 2: the first letter makes a new paragraph above the picture, and the text goes there, with the cursor after it.
- Step 3: nothing happens; the caption stays with its picture.
- Step 4: the picture and its caption go together, and Ctrl+Z brings both back. No empty paragraph is left between "Before the figure." and "After the figure."
- Step 5: the table and its caption go together, and Ctrl+Z brings both back.
- At no point can the cursor be put, or text typed, between the picture and its caption.

Leaves behind: "Before the figure." above the picture and "After the figure." below its caption.

Result: passed

<!-- stanza: #3pvs9qesyn -->
## T-3: A caption above its figure

Retests B-396 and B-399 with the caption on the other side.

1. YAML change in `styles\note.yaml`. Go to the very end of the file and add these lines, starting at the left margin (no spaces before `captions:`):

   ```yaml
   captions:
     figure:
       position: above
   ```

   Save the file and go back to `cache-design.stanza.md`.

1. Click the picture and type "Above the caption."

1. Click the picture and press Enter, then type "Right below the picture."

1. Put the cursor at the end of the caption of the picture and press Enter.

Expected: after saving the YAML, the captions of both figures (the picture and the diagram under "When a document is read again") are drawn above them. Step 2 puts the text in a new paragraph above the caption, not between the caption and the picture. Step 3 puts the new paragraph straight below the picture. Step 4 puts the cursor in a new paragraph below the picture, not between the caption and the picture.

Leaves behind: the YAML change (captions of figures above), and the order "Before the figure.", "Above the caption.", caption, picture, "Right below the picture.", an empty paragraph, "After the figure." Remove the empty paragraph with Backspace.

Result: passed

<!-- stanza: #ma0a0c422r -->
## T-4: The case of the label in a reference

Retests T-8 of the first run (B-395).

1. Under "Measurements", click at the end of the caption of the table, press Enter, and type: "Figure 1 shows the cache. The times are in table 1, and figure 2 shows how a build decides."

1. Use the light bulb of that paragraph and choose "Make reference" for each of the three: "Figure 1", "table 1" and "figure 2".

1. Look at the first paragraph under "Design": it already has references to a figure and a table.

1. YAML change in `styles\note.yaml`. In the lines you added in T-3, add the line `reference-case: label` straight under `captions:`, with two spaces before it. The end of the file must then read:

   ```yaml
   captions:
     reference-case: label
     figure:
       position: above
   ```

   Save the file and go back to `cache-design.stanza.md`.

1. YAML change in `styles\note.yaml` again: remove the line `reference-case: label`, so that the end of the file is as it was after T-3. Save.

Expected: after step 2, the reference at the start of the sentence shows "Figure 1", and the two inside the sentence show "table 1" and "figure 2", in lower case. Under "Design" the references inside the sentence are in lower case too. After step 4 all of them show the label as written, "Figure" and "Table". After step 5 they are as after step 2 again.

Leaves behind: the new paragraph with three references; `note.yaml` as after T-3.

Result: passed

<!-- stanza: #dceqpj4x12 -->
## T-5: Breaks in a collapsed section

Retests T-6 of the first run (B-386).

1. Click at the end of "After the figure." and press Enter twice.
1. Click the ▾ before the heading "Design", so the section collapses.
1. Click the ▸ to open it again.

Expected: the second Enter makes a break, drawn as a thin line. When "Design" is collapsed, everything under it is hidden, the break included; the heading shows "· N blocks". Opened again, the break is back.

Leaves behind: a break after "After the figure."

Result: passed

<!-- stanza: #2mrebgncw7 -->
## T-6: Check levels, the baseline, and the DOCX

Retests T-16 of the first run, and step 5 of T-11 (B-392). The first run's instruction for the YAML was unclear; this one gives the exact lines.

1. Click at the end of the paragraph of T-4 (it ends "how a build decides."), press Enter, and type "Not figure 9."

1. Open the Problems tab of the Stanza editor.

1. YAML change in `stanza.yaml` (the project file, in the folder `technical-note` itself). Go to the very end of the file and add these lines, starting at the left margin (no spaces before `checks:`, two before `typed-reference-no-target`):

   ```yaml
   checks:
     typed-reference-no-target: error
   ```

   Save the file and go back to `cache-design.stanza.md`.

1. Click Export DOCX in the top bar.

1. In a terminal (PowerShell), run:

   ```powershell
   Set-Location "$env:USERPROFILE\stanza-uat\technical-note"
   node C:\Users\wimye\git\phrase\packages\cli\dist\main.js validate . --update-baseline
   node C:\Users\wimye\git\phrase\packages\cli\dist\main.js validate .
   ```

1. Go back to the editor, and click Export DOCX again. Open the DOCX in Word when it offers to, or open `build\documents\cache-design.docx`.

Expected:

- Step 2: a warning `typed-reference-no-target` about "figure 9".
- Step 3: the same problem is now an error, with the error icon, in the Problems tab and in VS Code's Problems panel (Ctrl+Shift+M).
- Step 4: a message (not only the status bar) says the DOCX was not written, and why. There is no `build` folder yet.
- Step 5: the first command says "Wrote stanza-baseline.yaml with 1 entry." The second says "Checked 1 document: 0 errors, 0 warnings; 1 accepted by the baseline."
- Step 6: after a moment the error is gone from the Problems tab. Export DOCX writes the file and says so.
- In Word: the figures have their captions above them; the references read "Figure 1" at the start of the sentence and "table 1" and "figure 2" inside it; the break is drawn as the break style says. The references and the section numbers are links. If Word opens the document protected, a link may go to the top of the document: that is B-398, postponed. To check the links, stop the protection (Review, Restrict Editing, Stop Protection).

Leaves behind: "Not figure 9." in the document, `checks` in `stanza.yaml`, `stanza-baseline.yaml`, and `build\documents\cache-design.docx`.

Result: almost passed. The 3 stars of the break are another symbol: an "a"  with a small circle above and a small ' above that. When I paste that back here it does show up as the 3 stars.

<!-- stanza: #y0yn9wjnfy -->
## T-7: Checks in the Style editor

Retests T-24 of the first run (B-383).

1. Click Style editor in the top bar.

1. Choose the style `heading-2`. Set its size to 10.5, turn bold off, and set its colour to Ink.

1. Choose `heading-3` and turn italic on.

1. YAML change in `stanza.yaml`. Add one line under `checks:`, with two spaces before it, so that the end of the file reads:

   ```yaml
   checks:
     typed-reference-no-target: error
     heading-like-body: error
   ```

   Save the file and go back to the Style editor.

1. In the Style editor, press Ctrl+Z until the changes of steps 2 and 3 are all undone. Then save with Ctrl+S.

Expected:

- Step 2: a warning `heading-like-body` appears in the problems line of the Style editor, as a link to `heading-2`, and in the inspector of `heading-2`, at the property to change.
- Step 3: a warning `variant-invisible` appears for Emphasis in `heading-3`: italic text in an italic heading cannot be seen.
- Step 4: without closing the Style editor, `heading-like-body` becomes an error.
- Step 5: the warnings go away as the changes are undone. The stylesheet of the example shows no warnings.

Leaves behind: `heading-like-body: error` in `stanza.yaml`; `note.yaml` as after T-3.

Result: step 4 fails: the message stays with a yellow border

<!-- stanza: #y9v6aanyty -->
# Risk register

Open the folder `stanza-uat\risk-register`, then `documents\register.stanza.md`. T-8 to T-11 work in this project.

<!-- stanza: #az7997q2jr -->
## T-8: Following a reference to a row

Retests T-9 of the first run (B-388).

1. Under "Actions", click at the end of the paragraph after the table (or press Enter after the table to make one) and type "A-01 is late."
1. Use the light bulb and choose "Make reference: A-01".
1. Hold Ctrl and click "A-01" in that sentence.
1. Press the arrow keys.

Expected: "A-01" becomes a link, with the text kept. Ctrl+click scrolls to the actions table, and the cursor blinks in the first cell of row A-01. The arrow keys move the cursor from there, without clicking first.

Leaves behind: the sentence "A-01 is late." with a reference.

Result: passed

<!-- stanza: #q2an9h4dpf -->
## T-9: A typed table and its records

Retests T-14 of the first run (B-380, B-382, B-393).

1. Click in the cell "Raise the threshold of the basement door" of the actions table, and look at the Properties tab.
1. Look at the cell "A-01" in the first column.
1. With the cursor still in row A-01, click "+ Row" in the top bar.
1. In the new row, type "Order sandbags" under Action, "R-001" under Risk, "2027-03-01" under Due and "no" under Done. Save with Ctrl+S.
1. Click the first level of the path bar, which is the document itself, and look at the Properties tab.

Expected:

- Step 1: the Properties tab shows a Record section for the action A-01, with its fields in order (No., Action, Risk, Due, Done) and their values, and Edit record type and Show data set. Under the link back to the document is a link to each level between: the section "Actions", the table and the row.
- Step 2: "A-01" in its own row has no underline and no light bulb.
- Step 3: the new row has "A-02" in the first column at once, before saving.
- Step 5: "Data in this document" lists the actions table with 2 records.
- "R-001" under Risk gets no hint: the risks are kept in `data\risks.yaml`, not in a table of a document, so there is nothing in a document to link to. This did not change since the first run; say if you want it to.

Leaves behind: the action A-02.

Result: passed, although it would be nice if the "+ Row" would move to the first cell I need to edit.

<!-- stanza: #rddecx7fa5 -->
## T-10: Turn a table into a form

Retests step 3 of T-15 of the first run (B-380).

1. Under "Owners", click at the end of the paragraph after the table and press Enter, to get an empty paragraph.
1. Click Table in the top bar. It inserts a table of 3 columns and 2 rows. Click in the last column and click "− Column", so that 2 columns are left.
1. Type "Name" and "Dana Example" in the first row, "Team" and "Legal" in the second.
1. With the cursor in any cell of that table, look at the Properties tab.
1. In its Form section, choose "owner" and click Turn into a form.
1. Try to type over the label "Name", and click "+ Row".

Expected: step 4 shows the Form section from a cell, without choosing the table in the path bar. After step 5 the table is a form of the type owner: the labels of the record type in the first column (Name, Team, Budget (EUR)), with the values kept. The labels cannot be typed over, and rows cannot be added.

Leaves behind: the form of the owner Dana Example.

Result: failed in step 5. I accidentally hit "Turn into form" when the Risks was still chosen: nothing happened. Then I selected owner, but still nothing happened when I clicked "Turn into form". I tried several times.

<!-- stanza: #nrn3jv2pe5 -->
## T-11: Records written by hand, and Create data set

Retests T-10 and T-17 of the first run (B-379, B-382, B-390, B-397). T-17 was unclear, and B-397 changed how the lines of a record are edited, so the steps are new.

1. Run "Stanza: New Document" from Ctrl+Shift+P, with the title "Incidents" and no type.
1. Type `# I-901: Power cut` (the `#` and a space make the heading), Enter, then `- owner: Ann Example`, Enter, `status: open`. Press Enter twice to end the list.
1. In the same way, type `# I-902: Water leak` with the lines `owner: Ben Sample` and `status: closed`.
1. Click in the heading "I-901: Power cut", and use its light bulb: "Create records".
1. Look at the Create data set form in the Properties tab, then click Create data set.
1. Open `stanza.yaml` as text, then go back to the document.
1. Make the word "Power" bold with Ctrl+B.
1. At the end of the document, type `# I-903: Gas smell`, Enter, then `- deadline: 2027-03-01`, and press Enter.
1. With the cursor in the line "deadline: 2027-03-01", look at the Properties tab, and use Add field deadline. Confirm the type it proposes.
1. Under the record I-903, click the button "+ owner" and type "Cleo Demo".
1. In a line of fields, press Enter, and at the start of a value press Backspace.
1. Save with Ctrl+S, and open the document as text.

Expected:

- Step 4: the hint opens the Properties tab at Create data set, with the focus in its first field. Nothing changes in the text yet.
- Step 5: the form proposes the name "incidents" and the key prefix "I-", and says what it will do: add a record type, document type and set "incidents" to `stanza.yaml`, set `type: incidents` in this document, and make the 2 headings at level 1 records.
- Step 6: `stanza.yaml` has a record type, a document type and a set named incidents, with the fields owner and status, and is saved. The document's type is incidents. The record headings look like record headings: bold body text, not numbered. The lines of each record show the field as a label before the value; the label cannot be typed over.
- Step 7: no hint appears on "I-901" in its own heading.
- Step 8: the line "deadline: 2027-03-01" is shown as typed, as a line that names no field of the record type.
- Step 9: the type proposed is a date. `stanza.yaml` gets the field deadline, and the line now shows "deadline" as a label.
- Step 10: the new line for owner is shown whole, not cut off, with the cursor in it.
- Step 11: Enter moves to the next line, or after the list; it never adds a line. Backspace at the start of a value does not join it with the line above.
- Step 12: each record is a heading `# I-90n: Title` followed by a list `- owner: ...`, `- status: ...`, as typed.

Leaves behind: the document "Incidents" with three records, and the set incidents in `stanza.yaml`.

Result: passed, but at step 8 when I type "- " it immediately turns into a table, which would normally make me stop. Continuing to write "deadline: 2027-03-01" seems like filling in a value rather than creating a new field, better would be that the ":" would trigger a new field suggestion or something.

<!-- stanza: #5b4erqvmka -->
# The docs project

Open the folder `stanza-uat\docs`. T-12 and T-13 work in this project.

<!-- stanza: #cjm9ka6akj -->
## T-12: Moving a section of a document type

Retests step 3 of T-21 of the first run (B-384).

1. Open any document, click Data editor in the top bar, choose Document types, then "adr".
1. Click a section in its list of sections and press Alt+Down, then Alt+Down again.
1. Press Alt+Up once.
1. Click Cancel.

Expected: each Alt+Down moves the section one place down, and the selection and the focus stay on the moved section, so the second Alt+Down works without clicking again. Before it is kept, the editor says what the change does, with Keep the change and Cancel. Cancel leaves `stanza.yaml` as it was.

Leaves behind: nothing.

Result: partially passed. I need to select  the section again after the each Alt+Down/Up.

<!-- stanza: #a7x6as30e8 -->
## T-13: Editing records in a section

Retests T-22 of the first run (B-381, B-382, B-390, B-394, B-397).

1. Open `documents\backlog.stanza.md`. As soon as it is drawn, change the size of the first item with its list.
1. Try to type over the label "size". Click just after the list of size and type a few letters.
1. Click in the value of "depends-on" of an item that has one, and add ", B-1".
1. Click in the middle of a value and press Enter. At the start of a value, press Backspace; at the end of a value, press Delete.
1. Copy a few words from a paragraph and paste them into a value.
1. Put the cursor in an item under the first theme, and click Record in the top bar (Insert record). Type the title "Acceptance test item".
1. Make a word of that title bold with Ctrl+B.
1. Under an item that has no depends-on, click "+ Depends on".
1. Look at the Properties tab with the cursor in a line of fields.
1. Save with Ctrl+S, and open the document as text. Find "B-400".

Expected:

- Step 1: the list of size can be used at once, without changing anything near it first.
- Step 2: the label cannot be typed over; letters typed after the list go nowhere, and the size never shows "(not allowed)".
- Step 3: typing in a typed value works as before.
- Step 4: Enter moves to the next line, or after the list, and adds no line. Backspace and Delete never join two lines.
- Step 5: the words go into the value as one line of text.
- Step 6: Insert record adds a heading with the next key, "B-400: ", and a list of the fields of a backlog item.
- Step 7: no hint appears on "B-400" in its own heading.
- Step 8: the new line is shown whole, not cut off, with the cursor in it.
- Step 9: the Properties tab shows a Record section with the record type, the set, the fields and any problems.
- Step 10: the item is `### B-400: Acceptance test item` with its fields as `- name: value` lines, and the other items are as you left them.

Leaves behind: the item B-400 and the changes of steps 1 to 8.

Result: passed

<!-- stanza: #nffgs959kp -->
# Word

<!-- stanza: #mhm6hf2fkt -->
## T-14: The DOCX of the examples

Replaces T-26 of the first run, which could not be run.

1. In `risk-register`, open `register.stanza.md` and click Export DOCX. Do the same for `incidents.stanza.md` (in `documents`).
1. Open each in Word. If Word opens a document protected, stop the protection before you follow a link (Review, Restrict Editing, Stop Protection): links in a protected document are B-398, postponed.

Expected:

- Register: the views are tables with their table style and numbered captions, with the values as the stylesheet writes them (dates as 1/3/2027, money with a group mark). The action A-02 is in the actions table. The form of Dana Example from T-10 is drawn with its labels as a header column. "A-01 is late." links to the row A-01.
- Incidents: the record headings are bold body text, not numbered, each followed by its fields.

Leaves behind: the two DOCX files in `risk-register\build\documents`.

Result: passed, and surprisingly the links to A-0n do work...
