---
stanza-format: 1
title: "Acceptance test of 0.7.0"
type: "acceptance-test"
---

<!-- stanza: #vcdjshd73q -->
# Acceptance test of 0.7.0

The acceptance test of release 0.7.0, whose focus is ease of use, the features an author expects where they expect them, and data sets that authors use without needing to know it. Each test says what to do and what to expect. Set its result when it is run; a test that fails gets a backlog item, named under Found. The Word spikes of B-420 and B-431 are tests here too: their findings go into `spike-findings`.

Run the tests in VS Code with the extension built from the branch of the release, on a new project made with Stanza: New Project, unless a test says otherwise.

```stanza-view
data: acceptance-tests
written: false
fields: [number, title, where, result, found]
sort: [number]
```

<!-- stanza: #yw4w33hkqj -->
## Title matter

<!-- stanza: #p0yt17k291 -->
### T-01: A new project has a title, on the page

- items: B-425, B-423
- where: VS Code
- result: Not run

Make a new project with Stanza: New Project, and open its first document. The page shows a title block with the document's title, and authors and a date where the template has them. Click the title on the page and type a new one; Tab goes to the next field, Escape puts back what was there. The front matter has the new title after the field is left, and one Ctrl+Z takes it back.

<!-- stanza: #th2bqkymb5 -->
### T-02: The cover is edited in place

- items: B-423
- where: VS Code
- result: Not run

In a project whose template has a cover, open a document and type into the title and the authors on the cover. Authors are typed with commas. The version and the page number are drawn and cannot be typed into; their tooltip says who sets them.

<!-- stanza: #zwfw7e386h -->
### T-03: Title matter typed by hand

- items: B-424, B-428
- where: VS Code
- result: Not run

In a new document, type a level 1 heading at the top, then lines such as "Author: Ann Example" and "Version: 2". A hint offers to make the heading the document's title, and one to move the lines into its properties; using them changes the front matter and takes the blocks away. In a project whose template has no title matter, the first block offers "Title and properties…", which opens the Properties tab at the title.

<!-- stanza: #tn3tpm7y52 -->
### T-04: A template without title matter

- items: B-429
- where: VS Code
- result: Not run

In the style editor, take the title block and the cover off a page template. The template gets the warning that documents on it show their title nowhere; Add title block puts one back.

<!-- stanza: #46yhp54gvq -->
### T-05: Version and date from Git

- items: B-29
- where: Command line
- result: Not run

In a project in Git with a header that shows version and date, build with `stanza build`: the header shows "draft", or the last tag and "draft", and the date of the commit. Tag the commit `v1.0`, with no changes, and build again: the header shows "1.0". `--doc-version 2.0` shows "2.0", and `--date 2027-01-02` that date. The document editor shows the same as the build. Nothing comes from the clock: two builds of the same commit give the same files.

<!-- stanza: #0n64jhj1yh -->
## Tables as data

<!-- stanza: #mbxezkw53v -->
### T-06: A table becomes data from a column

- items: B-411, B-430, B-433
- where: VS Code
- result: Not run

Type a table with a header row and three rows, a column of numbers and one of a few repeated words. Open the menu ▾ of a header cell and pick a type: the table becomes data at once, `stanza.yaml` gets a record type and nothing in `data`, and a notification offers Undo, which takes both back. A column of numbers is a Number and is aligned right; repeated words are a Choice. With no column that can be the ID, the rows get Stanza's own, which is not shown; Show keys draws it in the margin.

<!-- stanza: #gjqgz8ct69 -->
### T-07: Set column types, and an existing type

- items: B-411, B-412
- where: VS Code
- result: Not run

On another table, use Set column types… from the menu or from the hint on the table: the Properties tab shows the name, each column's type, Required and the ID before anything is written. Change some and write them. On a third table whose headers are the labels of a type that exists, Set column types offers that type, and asks whether the rows join its set or are a set of their own.

<!-- stanza: #ykfbypf408 -->
### T-08: Column alignment

- items: B-204
- where: VS Code
- result: Not run

Align a column right from its menu: the column is drawn aligned, the annotation gets `align="…"`, and the DOCX has the cells of the column aligned. Paste a pipe table from GitHub with `---:` markers: its alignment is kept, and Stanza: Format writes it as `align`.

<!-- stanza: #v9nweg4krp -->
### T-09: Table from a list

- items: B-427
- where: VS Code
- result: Not run

In a project with a list of records, use Insert ▸ Table from a list: the lists are named with their number of rows, and choosing one inserts a view that shows it as a table, selected, so the Properties tab changes its columns.

<!-- stanza: #7ywd8jfrym -->
### T-10: Record types in files of their own

- items: B-434
- where: VS Code
- result: Not run

Make a table data: its record type is written to `types/<name>.yaml`, not to `stanza.yaml`. Add a property to it from the Properties tab: the file in `types/` changes.

<!-- stanza: #bhkg9fxqty -->
## Writing

<!-- stanza: #azkjvh1pe0 -->
### T-11: Notes and warnings

- items: B-420
- where: VS Code
- result: Not run

At the start of a paragraph type `>` and a space: the five kinds of note are offered, Note first. Press Enter, or pick Warning: the paragraph is a note in a frame, and one Ctrl+Z takes it back. Type "> 100 users" in another paragraph: it stays text. Insert ▸ Note inserts one, and the Properties tab changes its kind. The file has `> [!WARNING]`, which reads as a note on GitHub.

<!-- stanza: #ft96wrcqp2 -->
### T-12: A typed web address becomes a link

- items: B-391
- where: VS Code
- result: Not run

Type "See https://example.com/a." and a space: the address is a link, the full stop is not part of it. Backspace straight after, or Ctrl+Z, takes the link back.

<!-- stanza: #8gk2say4wv -->
### T-13: References to other documents

- items: B-125
- where: VS Code
- result: Not run

In a project of two documents, use Make reference, or type `@`: the headings of this document come first, then those of the other one, under its title. A search keeps the documents with a match. Choose a heading of the other document: the reference goes to it, and the DOCX links to the other file.

<!-- stanza: #351x967apd -->
### T-14: References in the fields of records

- items: B-410
- where: VS Code
- result: Not run

In a document of records, type the key of another record into a field that links to its type: it is drawn as a link to the record. A link typed in full is written as its key by Stanza: Format.

<!-- stanza: #nx4fjp7n9n -->
## Hints

<!-- stanza: #yqcgrqsbp8 -->
### T-15: The Hints tab

- items: B-354
- where: VS Code
- result: Not run

Open a document written before this release, with bold lines and tables, without touching it. The Hints tab is there, with a count, its hints grouped by kind; choosing one goes to its block. Apply all of Headings makes them headings, and one Ctrl+Z takes them all back. Dismiss one, find it under Show dismissed, and Restore it. When no hints are left, the tab goes.

<!-- stanza: #xp7h1exh59 -->
### T-16: The hints of a project, and what is new

- items: B-416
- where: Command line
- result: Not run

Run `stanza hints` on a project: a line for each hint with its file and line, and how many; nothing changes, and it exits 0. Open a document of a project last opened with 0.6.0 that has a table: the Hints tab is marked until it is opened, then says once what is new in 0.7.0.

<!-- stanza: #tmwr3f2k4m -->
## The editor

<!-- stanza: #0qkjxnmegm -->
### T-17: Zoom with Ctrl and the wheel

- items: B-418
- where: VS Code
- result: Not run

Over the page, Ctrl and the mouse wheel, or a pinch on a touchpad, zoom the page by its steps; the point under the pointer stays where it is, and VS Code's window does not zoom. The status bar shows the zoom.

<!-- stanza: #kjk7bb6khv -->
### T-18: The words of the editor

- items: B-426
- where: VS Code
- result: Not run

Go through the Properties tab of a table of data, of a section of records and of a document: it speaks of rows, columns, properties, Checkbox, Choice, Link to and ID, not of records, fields, keys or data sets. The data editor and `stanza.yaml` keep the model's words.

<!-- stanza: #kg05msx9pz -->
### T-19: The style editor shows first what an author decides

- items: B-343
- where: VS Code
- result: Not run

In the style editor, select Body, then Heading 1, then a list style. + Set a property lists the usual properties first and the rest under More; under the properties nobody sets, More (n) holds the rare ones. Page break before is first on Heading 1 only. A property that a style sets is always shown.

<!-- stanza: #bq0zeq22rp -->
### T-20: The commands of the Command Palette

- items: B-53
- where: VS Code
- result: Not run

With unsaved changes in a document, run Stanza: Format: the document is formatted in its buffer, still unsaved, and one Ctrl+Z takes it back. Stanza: Assign IDs gives headings and tables IDs. Stanza: Build Project offers to save first, then writes `build/`. Stanza: Validate Project says how many errors and warnings there are, and Show Problems opens the panel.

<!-- stanza: #zqwj2g2jh2 -->
## Word

<!-- stanza: #bavv6q3whb -->
### T-21: The DOCX of the release

- items: B-213, B-204, B-29
- where: Word desktop
- result: Not run

Build a project that uses what this release adds: title block and cover, a table of data with numbers, aligned columns, notes, references to another document, a header with version and date. Open the DOCX files in Word: they open without repair, and the file properties name the authors, or no author, never "Un-named".

<!-- stanza: #s982gwxmvd -->
### T-22: Spike: the frame of a note in Word

- items: B-420
- where: Word desktop
- result: Not run

The spike of ADR 0157. Make a document with a note of a paragraph, one of two paragraphs and a list, and one long enough to cross a page, in two forms: a table of one cell in a table style of its own, with its row kept whole and left out of the list of tables, and paragraphs with borders and shading. Open both in Word desktop, Word online and LibreOffice. Which keeps the frame whole across a page, or breaks it well; which is edited without breaking the frame; how each reads with a screen reader. Write the findings in `spike-findings`; the exporter of B-420 follows them.

<!-- stanza: #sez4ad7rrz -->
### T-23: Spike: numbers with units, aligned on their decimal mark

- items: B-431
- where: Word desktop
- result: Not run

The spike of B-431. In a right-aligned table cell, write numbers with their unit after them, padded to the column's longest fraction with figure spaces (U+2007) and, for a whole number, a punctuation space (U+2008). Check in Word desktop, Word online and LibreOffice whether the spaces at the end are kept or hung past the margin; if they hang, try a no-break space, a decimal tab, or the padding before a zero-width no-break space. Check whether Calibri, Aptos, Arial and Cambria have both spaces and figures of one width. Write the findings in `spike-findings`.
