---
stanza-format: 1
title: "Release 0.6.0 acceptance test"
---

<!-- stanza: #q1bnd16f57 -->
# Release 0.6.0 acceptance test

What to try by hand in VS Code and Word before 0.6.0 is released, and what should happen. It covers what was built since 0.5.0 (4 December 2026): data in documents and the data editor, records in sections, editing habits, hints, references, and long documents. The refactors of B-277 and B-367 to B-375 have no test of their own; any test here would show if they broke something.

Each test ends with a line "Result: not run". Change it to "pass", or to "fail" with what happened, and say which test failed when you report it.

<!-- stanza: #7yfg3ydkcp -->
# Setup

Work in copies, so that nothing in the repository changes. From PowerShell:

```powershell
Set-Location 'C:\Users\wimye\git\phrase'
npm run package
code --install-extension packages/vscode/stanza.vsix --force
$uat = "$env:USERPROFILE\stanza-uat-0.6"
Copy-Item examples\risk-register "$uat\risk-register" -Recurse
Copy-Item examples\technical-note "$uat\technical-note" -Recurse
Copy-Item docs "$uat\docs" -Recurse
node scripts/bench/make-corpus.mjs "$uat\corpus"
```

Reload VS Code after the install. Open each folder with File, Open Folder when a test names it. A `.stanza.md` file opens in the Stanza editor.

<!-- stanza: #mpkppkvzca -->
# Long documents

<!-- stanza: #djsnjamf0z -->
## T-1: Typing in a long document

1. Open `corpus\documents\long.stanza.md` (3,000 blocks).
1. Click in a paragraph halfway down and type a sentence at normal speed.
1. Press Enter a few times, then make a paragraph a heading with the style list, and back.
1. Select a word and press Ctrl+B twice.

Expected: the letters appear as you type, with no visible lag; Enter, the style change and Strong feel immediate. Save, close and open the file again: what you typed is there. Opening takes about a second.

Result: passed, but as always Ctrl+B also opens the explorer side-panel.

<!-- stanza: #amgje2eq9g -->
# Typing and pasting

<!-- stanza: #dkc7bxy96t -->
## T-2: Typing shortcuts

In `technical-note\documents\cache-design.stanza.md`, at the start of a new empty paragraph:

1. Type `-`  then text: a bulleted list. Type `1.`  in a new paragraph: a numbered list.
1. Type `##`  then text: a heading of level 2.
1. Type three backticks and Enter: a code block.
1. Type `***` and Enter: a break.
1. Type `**bold**`, `*em*` and `` `code` `` in running text.
1. After one of these, press Ctrl+Z once.

Expected: each becomes what it says as you finish typing it; the characters are gone. One Ctrl+Z puts the typed characters back, and a second removes them. Backspace straight after a list marker also puts it back.

Result: passed, with a new bug: typing enter when a figure is highlighted breaks the caption and allows you to type text between figure and caption.

<!-- stanza: #hb2s52pbz9 -->
## T-3: Paste from Word

1. In Word, write three paragraphs with two empty paragraphs between the first and the second, and indent the third with spaces.
1. Copy all three and paste them into a Stanza document.

Expected: the two empty paragraphs become one break (a thin line in the editor), with a short notice that says so; the spaces at the start of the third paragraph are gone.

Result: passed

<!-- stanza: #ajj7edh0sp -->
## T-4: Breaks

1. In an empty paragraph, press Enter.
1. Press Enter a third time in a row.
1. Choose the break and open the Style editor from its Edit style.

Expected: Enter in an empty paragraph makes a break, shown as a thin line, not an empty line. The third Enter gets a note at the cursor. The Style editor shows the break styles in the Styles view as samples, the chosen one selected, and its inspector edits the label, paragraph style, text and rule.

Result: passed, but I don't see the note I think

<!-- stanza: #80w60qvn6s -->
# Structure

<!-- stanza: #2s04a875fy -->
## T-5: Promote and demote

In `cache-design.stanza.md`:

1. Put the cursor in "Design" (level 1) and press Alt+Shift+Right.
1. Press Ctrl+Z, or Alt+Shift+Left.
1. Put the cursor in "When a document is read again" (2.1) and press Alt+Shift+Right.
1. In a nested list item, press Alt+Shift+Left and Alt+Shift+Right.

Expected: at step 1 "Design" goes to level 2 under "Summary", and its two headings go to level 3 with it; one Ctrl+Z undoes all of it. Step 3 is refused with a notice: the first heading under another cannot go two levels deeper than it. A list item moves with its nested items.

Result: passed

<!-- stanza: #3wdgf6xb25 -->
## T-6: Collapse sections

1. Click the ▾ before "Design".
1. Press Ctrl+K Ctrl+0, then Ctrl+K Ctrl+J.
1. Collapse "Design" again and click in the text of the heading, then press Down.
1. Close the editor and open it again.

Expected: a collapsed section shows ▸ and "· N blocks" after its heading, and its blocks are hidden; the tooltip says that find does not search collapsed sections. Collapse All and Expand All work on every section. Moving the cursor into a collapsed section opens it. The collapsed sections are still collapsed after reopening. The file does not change.

Result: passed except that the breaks that were added stay visible

<!-- stanza: #08a4h6c664 -->
# Hints

<!-- stanza: #0yw6xefwwp -->
## T-7: A bold line becomes a heading

1. In `cache-design.stanza.md`, under "Measurements", type a short line and make it bold throughout, such as "Results by size".
1. Click the light bulb in the left margin, or press Ctrl+. in the line.
1. Choose Make heading 2.3.
1. Press Ctrl+Z, open the hint again and choose Dismiss.

Expected: a blue light bulb appears beside the line, faint while the cursor is elsewhere. The menu says why and offers "Make heading 2.3" and Dismiss. The line becomes a heading numbered 2.3, without its bold, and Ctrl+Z takes it back. After Dismiss the hint stays away, also after closing and reopening the document. Opening a document never shows hints until you edit a block.

Result: passed

New bug: adding text immediately below a table is *very* close to the table, there seems to be no margin.

<!-- stanza: #3xqnz7xq5m -->
## T-8: Typed numbers become references

In `cache-design.stanza.md`, type in a new paragraph: "See figure 1 and section 2.2, and table 1 in chapter 2. Not figure 9."

Expected:

- "figure 1", "section 2.2", "table 1" and "chapter 2" get a faint dotted blue underline; "figure 9" does not.
- The block has one light bulb, whose tooltip says "4 hints". Its menu lists "Make reference: figure 1" and the others, each with its own Dismiss.
- Ctrl+. with the cursor in "section 2.2" focuses that hint in the menu.
- Make reference on "figure 1" replaces the text with a reference that shows "Figure 1" and links to the figure. On "section 2.2" only the number becomes a reference; "section" stays as typed.
- The Problems tab warns about "figure 9": `typed-reference-no-target`. Change it to "figure 9 of the old design" and the warning goes.

Result: passed.

Small bug: Figure and Table are always capitalized even where they shouldn't be.

<!-- stanza: #p22hh226da -->
## T-9: Typed keys become references

1. In `risk-register\documents\register.stanza.md`, type in a paragraph under "Actions": "A-01 is late." (A-01 is a key of the actions table.)
1. Use the hint.

Expected: "A-01" is underlined and offered as "Make reference: A-01". Using it keeps the text and makes it a link; Ctrl+click on it puts the cursor in the first cell of that row. Typing "a-01" or "low" offers nothing.

Result: mostly pass. Ctrl+click moves the window, but the cursor is nowhere to be seen.

<!-- stanza: #8tg53xpn7f -->
## T-10: Hints for records written by hand

1. Create a new document in `risk-register` ("Stanza: New Document"), without a type.
1. Type two headings at level 1, "R-901: Power cut" and "R-902: Water leak", each followed by a bulleted list with lines such as "owner: Ann Example" and "status: open".
1. Use the hint on one of the headings.

Expected: a heading that starts with a key gets the hint "Create records". Using it changes nothing in the text: it opens the Properties tab at Create data set, with the cursor in the heading and the focus on the first field. See T-17 for creating the set.

Result: failed. It is surprising that the create record hint doesn't seem to do anything, also after reading this I clicked the "Create records..." in the properties and still nothing seemed to happen.

<!-- stanza: #q4drsyfvb4 -->
# References

<!-- stanza: #fm0bpdege3 -->
## T-11: References to numbered headings

1. In `cache-design.stanza.md`, type "section " in a paragraph.
1. Type "2.2", then press Enter.
1. Type "Chapter " and choose a heading with the arrow keys and Tab.
1. Change the level of a heading above, so the numbers change.
1. Export DOCX and open it in Word.

Expected: after "section " a list of the numbered headings of levels 2 and lower opens, shown as "2.1 When a document is read again"; after "Chapter " only level 1. The typed word stays as you typed it, and the reference shows only the number, "2.2". The number follows when the headings change. In Word the number is a link to the heading.

Result: failed at step 5. the links in word navigate to the top of the document. I also get a warning that some links are outside the document.

<!-- stanza: #dcpjh4nysa -->
## T-12: The reference picker and the link at the cursor

1. Press Ctrl+Shift+K and type "2.2".
1. Put the cursor in a reference, then in a web link.
1. In `register.stanza.md`, press Ctrl+Shift+K and type "A-0".

Expected: the picker lists headings with their numbers, and "2.2" finds the heading. With the cursor in a link, the Properties tab has a Link section that says where it goes in words ("The heading 2.2 Measurements"), with the address in a field, Remove link and Follow. In the register, the rows of the actions table are a group of their own, found by key.

Result: passed

Note: typing a URL does not automatically turn it into a link.

<!-- stanza: #9tbph6rhze -->
# Data in documents

Open the folder `risk-register` for T-13 to T-21.

<!-- stanza: #e83rc3vfnd -->
## T-13: Views

1. Open `register.stanza.md`.
1. Click in the table under "Open risks", then look at the Properties tab.
1. In another editor, open `data\risks.yaml` as text, change the title of R-001 and save.
1. Save the register and look at it as text.

Expected: the views are drawn as read-only tables in one look for content that is not typed in the document; hovering says where they come from. The Properties tab shows the view as a form: its set, fields, filter and sort. After the change in `risks.yaml` the views are drawn again with the new title. On save, the rows of each view are written into the file under the view, marked `written`.

Result: passed

<!-- stanza: #76c8yazxfb -->
## T-14: A typed table and its records

1. Click in a row of the table under "Actions".
1. Add a row with "+ Row" and fill it in.

Expected: the Properties tab has a Record section with the fields of the action in order, their values, the values a choice allows, any problems, and Edit record type and Show data set. A new row without a number gets the next key of the sequence when you save (A-0n). The document's properties (the root of the path bar) list "Data in this document" with each table, form and view and its count of records.

Result: failed. I don't see the record in the properties side-panel, and the key gets no value on save. Also I get a hint on the key column values for A-0n which I shouldn't get, and I don't get a hint on R-00n, which I would expect (although not sure what to link to, but at least there is limited choice here...)

<!-- stanza: #d5wgh474xq -->
## T-15: Forms

1. Insert a form of the type "owner" from the Form menu of the top bar.
1. Fill in the values, and try to type over a label.
1. Choose a table of two columns and use Turn into a form in the Properties tab.

Expected: the form has the labels of the record type in its first column, which cannot be typed over; a choice gets a list, yes and no a check box, a date is checked as you type, and a required empty field is marked. Rows cannot be added or removed.

Result: failed at 3. When I'm in the table I see the properties of the table cell and I don't see the turn into a form option.

<!-- stanza: #f6pwhgt92m -->
## T-16: Check levels

In the copy of `technical-note`, after T-8 (the line with "figure 9" is still there):

1. In `stanza.yaml`, add the lines `checks:` and   `typed-reference-no-target: error`, and save.
1. In a terminal in that folder: `node C:\Users\wimye\git\phrase\packages\cli\dist\main.js validate . --update-baseline`, then the same without `--update-baseline`.

Expected: after step 1 the problem about "figure 9" is an error, with the error icon, in the editor's Problems tab and in VS Code's Problems panel. After step 2, `stanza-baseline.yaml` lists it, it is no longer shown, and the summary counts one accepted.

Result: failed I think, but maybe I'm doing something wrong...

<!-- stanza: #9yrnztvy05 -->
## T-17: Create a data set from headings

Continue in the document of T-10.

1. In the Properties tab, at Create data set, keep or change the name and key prefix, and confirm.
1. Look at `stanza.yaml` and at the document.
1. Under one record, add a line "deadline: 2027-03-01" to its list, then use the hint "Add field deadline…", or Add field in the Properties tab.

Expected: the line before confirming says what will change. `stanza.yaml` gets a record type, a document type with the key in the heading, and a set, in one edit, and is saved. The document gets the type, and each heading at the level gets a key if it had none, as one edit that Ctrl+Z undoes. The record headings look like record headings (bold body text, not numbered). Add field proposes a type from the value (a date here) and writes the field into the record type.

Result: instructions unclear

<!-- stanza: #9tb63fzrea -->
# The data editor

<!-- stanza: #2521nwm1k1 -->
## T-18: Opening it, and Data sets

1. In `register.stanza.md`, click Data editor in the top bar.
1. Look at Data sets, select a set and a row.
1. Click the key of a row; then double-click a row.
1. Click Back to document.

Expected: the data editor opens with a top bar of three views, Find and a problem count. Data sets lists the sets by where they are kept; a selected row shows in the inspector. A click on a key, a double click on a row, or Enter on the selected row opens the record where it is written. "Shown in" lists the views by document and caption. Back to document returns to the register.

Result: passed

<!-- stanza: #4pywd5w0vv -->
## T-19: Record types

1. In Record types, select "risk" and then its field "impact".
1. Remove the value "medium" from the choice.
1. Move a field with Alt+Up.

Expected: the fields are a read-only table with "Used by". A selected field is edited in the inspector. Before a change is kept, the editor shows what it does: how many records would no longer fit, and the views it changes (the view that sorts on impact). Nothing is written until you confirm. `stanza.yaml` keeps its comments.

Result: passed

<!-- stanza: #q05qf4knpp -->
## T-20: Records of an owned file

1. In Data sets, select "risks", then a record.
1. Change its status in the inspector.
1. Add a record with "+ New record", then remove it with Remove record.
1. Save with Ctrl+S.

Expected: the change stays unsaved, counts among the unsaved changes and shows in Diff, and is written with `stanza.yaml` on Ctrl+S, in the file's normal form. A new record gets the next key, R-00n. Remove record asks first and names the records that refer to the key (the actions that refer to the risk).

Result: passed

<!-- stanza: #vphph2xd9j -->
## T-21: Document types and their records

Open the folder `docs` (the copy) for this test.

1. Open the data editor and choose Document types, then "backlog".
1. Choose Record types, "backlog-item", and select the field "theme".
1. Add a section to a document type with "+ Add a section", and move it with Alt+Down.

Expected: "backlog" has a Records part: the record type as a link, level 3, the body field, the group (theme, from the heading at level 2) and the heading pattern `{number}: {title}`; its row of `record` is called "Metadata record type". The field "theme" says where its value comes from in each document type, and that in `backlog-done` it comes only from the record's own list. Adding and moving a section shows what it does before it is kept.

Result: failed in 3, only Alt+Down on a section did not move it, dragging does move it and asks to keep the change.

<!-- stanza: #1xcgbjvv98 -->
# Records in sections

In the `docs` copy.

<!-- stanza: #zkns52kpz7 -->
## T-22: Editing a record in a section

1. Open `documents\backlog.stanza.md` and click in the list of fields of an item.
1. Try to type over "size", then change the value of size.
1. Click Insert record in the top bar.
1. Make a record heading bold, emphasised and coded with the buttons.

Expected: the list shows the labels of the fields and hides the names, which cannot be typed over; size is chosen from a list. Missing fields of the record at the cursor are offered under it. Insert record adds a heading "B-379: " with the next key and the list of fields. The Properties tab shows a Record section with the record type, set, fields and problems. The marks offered on a record heading are those of the style `record-heading`.

Result: failed, I cannot change the size somehow, it is greyed out. Making some changes around that table seems to make it editable again, typing a letter after the size drop down is possible and causes corruption, adding a new row from the button doesn't extend the height far enough for it to be visible. Editing Depends-on does work. Typing in the record heading again or making bold trigger a hint for the Key, even though this is the record for that key.

<!-- stanza: #8sg2wkxhpd -->
## T-23: New document of a type

1. Run "Stanza: New Document" and choose the type "adr".

Expected: it asks for the type, fills `type` and the next number, writes the required sections as headings, and names the file as the type says (`NNNN-slug.stanza.md`).

Result: passed

<!-- stanza: #t31nb7q3zy -->
# Styles

<!-- stanza: #ndbxpp1zek -->
## T-24: Stylesheet checks

1. In the copy of `technical-note`, open the Style editor.
1. Make `heading-2` look like body text: the same size and weight, not bold.
1. Make `heading-3` italic and look at Emphasis in it.

Expected: warnings appear at the property to set: `heading-like-body` for step 2 and `variant-invisible` for step 3, in the Problems tab and the style's inspector. Undo the changes and they go. The project's own stylesheets show no warnings.

Result: failed, I made heading-2 size 10.5, not bold, color Ink. I did not encounter or I missed a warning.

<!-- stanza: #syrrw887kf -->
## T-25: Diagrams

1. In `cache-design.stanza.md`, double-click the Mermaid diagram and add a node with a colour, such as `classDef hot fill:#ffd7d7` and `class B hot`.

Expected: the drawing follows the text as you type, with the colour. No check complains about the colour. Saved, the picture in `assets/diagrams` is drawn again and looks the same in Word.

Result: passed

<!-- stanza: #br17sr82th -->
# Word

<!-- stanza: #2a71c7t9xs -->
## T-26: The DOCX of the examples

1. Export DOCX from `register.stanza.md`, from `cache-design.stanza.md` after T-8 and T-11, and from the document of T-17.
1. Open each in Word.

Expected:

- The views are tables with their table style and numbered captions, with the values as the stylesheet's `values` write them (dates as 1/3/2027, money with a group mark).
- A form is drawn with its labels as a header column.
- A reference to a row jumps to that row; references to figures, tables and headings show their numbers and jump to them.
- Breaks are drawn as the break style says.
- Record headings are bold body text, not numbered, and not in the table of contents.

Result: not run, badly placed test, I don't have those versions anymore
