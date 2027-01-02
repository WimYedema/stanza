---
keimeno-format: 1
title: "Backlog"
type: "backlog"
---

<!-- keimeno: #va1b3r3txn -->
# Backlog

Prioritized, highest first. Each item is a section: its heading is its key and its title, `B-158: Title` (ADR 0126), a list of fields comes first (its size and the items it depends on), and its text follows. Its theme is the heading above it (ADR 0118).

Sizes are relative effort: XS, S, M, L, XL. They are not time estimates.

<!-- keimeno: #gyenkk8ey8 -->
## Done

Finished items are in `backlog-done`, in the order they were finished. Item numbers are kept.

<!-- keimeno: #7m45jphkp1 -->
## Current priorities

The goal of release 0.9.0, set by the product owner on 2027-01-01: ready for a beta test, so that a proper release can follow and Stanza can go public. An item belongs in it when someone new would get stuck, lose work or lose trust without it. Its content is the items with `release: 0.9.0`, settled by the product owner on 2027-01-02. A proposed order: the first run of B-549, a test by someone new, since it may change the rest; what is hard to change later, B-561 first, since it changes every document, then B-490, which adds to the format, and B-562, B-537, B-538 and B-197; B-563, the review through SharePoint, which needs B-538, and then B-564, the comments of all documents at once; the bugs of the stress test, B-515 to B-519, which stop a save or make a file refused; B-539 and B-540, for those who come with a Markdown file, and B-353, for those who come with a Word file; the style editor, B-552 to B-556, where the sketch comes first; B-551, the house style and the logo, and then B-550, the tutorial, which is drawn in it; B-339, the warning for fonts that Word may not have; the gaps in the editor, B-523 to B-528; and B-546, page breaks drawn as separate sheets. Charts (B-185) and PDF (B-159) come after 0.9.

The focus of release 0.7.0, set by the product owner on 2026-12-16: ease of use, the features an author expects, where they expect them, and data sets that authors use without needing to know it; and a title on every new document, by default and written where it is drawn (B-423, B-425). A proposed content, for the product owner to decide, in this order: B-423, B-424 and B-428; B-411, B-430 and B-412; B-433; B-354 and B-416; B-427, B-204 and the spike B-431; B-29 and B-213; B-125, B-391, B-53, B-418 and B-343; B-308 and B-422. If there is time: B-420, B-209 and B-161. Then what the acceptance test found, B-436 to B-455, all before the release (product owner, 2026-12-20), and B-461, a less crowded Properties tab (product owner, 2026-12-21). What the second run found, B-476 to B-486 and B-489, and B-488 of GitHub issue #112, before the release too (product owner, 2026-12-24). Agreed with the product owner on 2026-12-16: tables as data first; records under one section (B-413, B-414) and references that show a property of their target (B-408, B-409), a new feature of their own, after the release. It would move B-151, B-338, B-339, B-341, B-154, B-185, B-196, B-197 and B-250 to after the release.

The content first set for the next release, by the product owner on 2026-12-13, after those: B-354, B-343, B-391, B-125, B-308, B-29, B-209, B-53, B-213, B-151, B-338, B-339, B-341 and B-154, in that order. If there is time: B-185, B-196, B-197, B-250, and B-408 with B-409. After them the themes below, in their order.

The content of release 0.8.0 is the items with `release: 0.8.0`, agreed with the product owner on 2026-12-23. The goal, proposed on the same day: data takes the shape the author needs. Records live under any section, not only in whole documents (B-413, B-414, B-415, B-361); tables and views group, merge, sort and reorder without hand formatting (B-99, B-205, B-206, B-208, B-236, B-431, B-462, B-463, B-465); and a view can be unlocked to edit the data it shows (B-464). A smaller goal next to it: Stanza recognises more of the habits people bring from Word (B-345, B-349, B-351, B-333, B-347, B-348, B-376). B-457 comes first, since it splits `vscode`, which most of the release changes. B-127, B-159, B-185, B-197 and B-408 are refined in 0.8 and built later. B-466, records on the command line, is tooling that the later releases use too.

<!-- keimeno: #6g7nbwg1k8 -->
## Theme: Found by the acceptance test of 0.7.0

What the acceptance test of 0.7.0 found, run by the product owner on 2026-12-20, who asked on the same day that all of it be fixed before the release. The second run, on 2026-12-24, found B-476 to B-486 and B-489, also to fix before the release. The bugs come first, then what works as written but was hard to find or use, then the test's own faults.

<!-- keimeno: #d08cs4pqwe -->
## Theme: Working in components

The code has grown so that a change costs reading far more of it than the change touches. Asked by the product owner for release 0.8.0, on 2026-12-21.

<!-- keimeno: #ren5cydk5e -->
## Theme: Data: records, tables and forms

The rest of the work on data. The note `data-model` sets the model: records, record types, keys, the catalogue, document types and views, kept apart from the data. ADRs 0108 to 0114 are built, as are records in sections (ADRs 0118 and 0126), released in 0.6.0. What is left: table items, which are later properties of a view (ADR 0111), and what the acceptance test of 0.6.0 asked for. Proposed on 2026-12-16, first: turning a table or the subsections of a section into a data set (B-410 to B-415, GitHub issues #67, #68 and #70).

<!-- keimeno: #b683f8apd8 -->
### B-149: Review dates: a `review-by` date in the front matter and a diagnostic when

- size: S
- depends-on: B-145, B-148

Review dates: a `review-by` date in the front matter and a diagnostic when it has passed, compared with a date given to the command (`--date`, as for build) and never with the clock. Depends on items 145 and 148.

<!-- keimeno: #60p3hptpvm -->
### B-168: Tables, header rows and columns

- size: S

Tables, header rows and columns: more than one header row, and header columns, as attributes of the table in its annotation (ADR 0048), working in both forms of a table.

22-12-2026: Is this still necessary with the data-driven tables we have now? I can conceive of multi-level columns and indices, but that's a bigger item than this.

23-12-2026: Mostly covered: forms and the key-value layout of views draw a header column already. Proposed: close it, and write a new item, of size L, for column headings of more than one level and indices when they are needed.

<!-- keimeno: #rwxj88jmwr -->
### B-181: Example of data from a script

- size: S
- depends-on: B-170

Example of data from a script: a fixture project in which a script writes a CSV (a Makefile or an npm script runs it) and a table takes it as a data file of the catalogue (item 170), with a short description of the pattern. `stanza build` runs no code. This is the first step of the extension idea (item 183): it shows what a script cannot give, before a protocol is designed. Depends on item 170.

<!-- keimeno: #e4z1xpaq41 -->
### B-473: Cell styles by the text of a plain table

- size: S
- depends-on: B-99

A table that is no table of data has no choice fields, so its cells get no cell style (B-99, ADR 0181). A rule on a table style could give one to a cell by its text: a cell whose whole text is X, trimmed and in any case, is drawn in cell style Y. The document stays plain text, and the look is worked out when it is shown and built. Needs an ADR, which also weighs whether to turn the table into data instead, which gives the same look today.

<!-- keimeno: #6naw95319d -->
## Theme: Editor and review

Placed before the themes "Pipeline (CLI, no editor)" and "Collections and references" by the product owner.

<!-- keimeno: #fb39vx37ja -->
### B-240: The host is busy while a large project loads

- size: M

The host is busy while a large project loads (ADR 0101, found with item 191): since item 238 reads the files with Node, the corpus of 500 documents loads in the extension in about 0.85 s after the document is sent, close to the 0.76 s of `npm run bench`, but the host answers no message from any editor until it is done, so a click or a change made meanwhile waits. Keep the host responsive during the load, for example by giving way between documents, and check that the cold open until editable stays within 2 s on the corpus with `scripts/bench/responsiveness.mjs`. Keep the wait for project IDs (ADR 0078). Added at the request of the product owner; rewritten on 2026-11-27 after item 238.

<!-- keimeno: #bh4vxjc616 -->
### B-378: Faster style changes and opens of a long document

- size: M
- depends-on: B-242

What B-242 left in a document of 3,000 blocks (ADR 0101), measured with `scripts/bench/responsiveness.mjs` on the corpus in VS Code 1.150: a style change takes p50 104 ms and p95 122 ms against 100 ms, the cold open until visible p95 1084 ms against 500 ms, and the warm open p95 966 ms against 300 ms. On each update ProseMirror looks up the decorations of every top-level block by scanning all of them, and context-classes gives every block one, so the work grows with the square of the length. Write the style class of a block that needs no context into its own HTML, and keep decorations for record headings, cells and list items. The heading numbers and the sections are also computed again for the whole document on each change. The benchmark itself: Enter changes the document in 3 of 20 runs and the style in 0 of 20 in the short document, so those rows measure little.

<!-- keimeno: #6ytvxk1qaq -->
### B-334: Signature and address block, design and ADR first

- size: M

Signature and address block, design and ADR first: authors make the sign-off, the sender's address and label-and-value lines with tabs and spaces. A named block whose layout the stylesheet defines, as for the cover (ADR 0019), not a table and not formatting on the block. The ADR decides which blocks are needed; start from a memo and a letter. Most pages need no special layout; the exceptions are covers, headers and footers, and these blocks (product owner, 2026-12-09). Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- keimeno: #2m018tjfjt -->
### B-335: Hint: spaces and tabs align text

- size: M
- depends-on: B-330, B-334

Hint: paragraphs with several spaces or tabs between parts, in the same columns, get the hint "Make table". A line with one wide gap and a short right part, such as a date, gets "Make layout block" when item 334 has a block for it. Typed spaces and tabs for alignment are the most common way to imitate a table. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- keimeno: #8ktdm2mk7n -->
### B-490: Subscript and superscript

- size: M
- release: 0.9.0
- done: 2027-01-02

H₂O, m² and x¹ are content, not style: they must survive without a stylesheet, so they are marks of the dialect and need an ADR on their syntax, since Markdown has none: `<sup>`, or a form such as `^2^`. Split from B-348, where the product owner asked for them on 22-12-2026. Proposed on 25-12-2026.

Design: an author who types H₂O or m² needs it now and then, so it is one click away and has a key. The menu Aa after Link is always there and starts with Subscript and Superscript, each with its key and pressed when it is on; the character styles of the stylesheet follow under the heading "Character styles". The tooltip of the menu is "Subscript, superscript and the character styles of the stylesheet", and a screen reader hears "More marks". Ctrl+Shift+, and Ctrl+Shift+. work in the text, in a cell and in a caption; choosing one takes the other off. In a code block both are disabled, with "Code blocks take no marks." The First band of the inspector shows "Subscript: on" with its key while the cursor is in it. Every style offers them, so there is no Declare variant. The file gets `<sub>` or `<sup>` (ADR 0213). Principles 1, 5, 10 and 15.

<!-- keimeno: #72wfsnyq2t -->
### B-346: Word import: the habits in the report

- size: S
- depends-on: B-331, B-333, B-347

Word import: the import of ADR 0043 finds the habits that the hints find in the editor: bold lines used as headings, typed numbers in headings, paragraphs with bullet characters, typed captions and spaces or tabs for alignment. The ADR decides which it converts, where the result is certain (bullet characters at one indent, a typed number that equals the computed one), and which it lists in the import report with the paragraph. Page breaks before most level-1 headings give a line in the report that proposes `page-break-before` on `heading-1`; today the report says only "Page breaks were left out." Proposed 2026-12-09 after a look at research on how people use word processors.

22-12-2026: what's the work in this item?

23-12-2026: The import runs the same checks as the hints in the editor (bold lines as headings, typed numbers, bullet characters, typed captions, alignment with spaces), converts what is certain and lists the rest in the import report. The checks live in `editor` today and move to a package that `import-docx` can use, a question for the architect. Probably M, after the hints of 0.8.

<!-- keimeno: #et23mm8532 -->
### B-353: Word import: cross-references become references

- size: M
- release: 0.9.0
- done: 2027-01-02

Word import: cross-references become references. Word writes a cross-reference as a `REF` field to a bookmark (`REF _Ref123 \h`) on a heading, a caption or a numbered paragraph. The import keeps the text that the field shows and leaves the bookmark out ("Bookmarks were left out."), so every cross-reference of a Word document becomes plain text. Where the bookmark is on a heading or on the caption of a figure or a table, the field becomes a reference to that block: a number reference (ADR 0102) when the field shows a number (`\r`, `\n`, or the `SEQ` number of a caption), a link to the heading otherwise. This is certain, so it converts with no hint. Other fields, and a bookmark on a block that has no place in Stanza, keep their text and get a line in the report. `PAGEREF` keeps its text, with a line in the report, since a page number has no place in the body. A typed "figure 3" with no field gets the hint of item 352 after the import. Asked for by the product owner on 2026-12-09.

<!-- keimeno: #by1xr9wmrm -->
### B-270: "Referred to by" across the project in the Properties tab

- size: S

"Referred to by" across the project in the Properties tab (the Object tab of ADR 0105, found with item 253): the tab lists the links and computed references to a node from its own document only. References from other documents of the project (ADR 0073) need the host, which has the project snapshot (ADR 0078): a message that asks for the places that refer to an ID, answered from the loaded project, each place a link that opens that document at it.

<!-- keimeno: #77fj3nbp6y -->
### B-218: Carry the open review threads into a pushed file

- size: M

To decide: carry the open review threads into a pushed file (ADR 0088, item 139). A push now writes a clean copy, so the comments of reviewers leave the file, which surprised the first user, and the push says so. Carrying them would put each open thread of the review documents on its text in the new DOCX (by anchor and quote, as the editor places them; at its block when the text changed; left out and reported when the block is gone), with its author, time, formatted text and replies, and with its Word comment ID (`durableId`), so that the next pull sees the same thread; resolved threads and reactions stay out, and a clean copy remains an option. The `docx` library writes comments with replies, resolved state and durable IDs. The exporter has to start and end comment ranges at characters inside a paragraph. It would be the first thing that goes from Git into a DOCX (ADR 0084), so ADR first. Added 2026-11-24.

<!-- keimeno: #jajfcsgb87 -->
### B-503: The Properties tab of an unlocked view says to change a row elsewhere

- size: S

With the cursor on a view, the Properties tab says, under Source, "A table of risks, drawn from its rows. Change a row where it is written to change it." It says the same once the view is unlocked (ADR 0191), while the view itself says "You are changing the risks themselves." The words are from before a view could be unlocked. Expected: they name Unlock while the view is locked, and do not contradict the bar while it is not. The text is in `stanza-block-view.ts` of `editor`.

Found on 27-12-2026 in VS Code (code-server), while the pictures of the readme were taken.

<!-- keimeno: #maz5s6v10t -->
### B-515: An empty list item in a table cell makes the file refused

- size: S
- release: 0.9.0
- done: 2027-01-02

An empty item of a list in a cell is saved in a way that is refused when the document is opened: "The body of a keimeno-table must be one bullet list of rows".

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #ms861g76ba -->
### B-516: A link directly after an exclamation mark is read as an image

- size: S
- release: 0.9.0
- done: 2027-01-02

`Stop!` followed at once by a link is written as `Stop![see](address)`, which is the Markdown of an image. The file is then refused. The `!` has to be escaped.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #zh1sync00y -->
### B-517: A web address with a quote, a bar or a backslash is not written in normal form

- size: S
- release: 0.9.0
- done: 2027-01-02

An address with `"`, `|`, `<` or a backquote is saved as typed, and as `%22` and so on by the next format, so the document is offered "Format and open". One that ends in a backslash breaks its link.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #kyhw2w7y7t -->
### B-518: A code block in a table cell stops every save

- size: S
- release: 0.9.0
- done: 2027-01-02

A code block can still come into a cell, through a list with one in it. The page then says that a table cell holds no code blocks, and does not save. Code block can also fail without a message on a paragraph that holds more than text.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #6dtn4h2cnj -->
### B-519: A document titled CON, or in another script, gets a file name that does not work

- size: S
- release: 0.9.0
- done: 2027-01-02

A document titled "CON" gets the file `con.k.md`, a name that Windows keeps for itself; not checked on Windows. Titles without Latin letters or digits all give `document.k.md`, so the second one is refused.

Found on 27-12-2026 by a stress test of 0.8.0.

<!-- keimeno: #866wre0dzd -->
### B-546: A new page is drawn as the end of one sheet and the start of the next

- size: M
- release: 0.9.0

The line of B-419 shows where a page starts for certain. The product owner expected the bottom of one sheet and the top of the next with a gap between them, as between the cover and the text, and the page numbers in the footer to follow. Only the breaks that are certain are known in the editor, so a page number after one is known only when the pages before it are (ADR 0058, B-173). Needs a design first.

Found on 31-12-2026 by the acceptance test of 0.8.0.

<!-- keimeno: #8yp5w32tby -->
## Theme: Before the first full release

What is hard to change once 0.9 is out, from a review of 2026-12-31 asked by the product owner, who takes 0.9 as the first full release.

<!-- keimeno: #c9qvgdky8c -->
### B-561: The file format is called Keimeno

- size: L
- release: 0.9.0
- done: 2027-01-01

The names of ADR 0208: documents are `*.k.md`, the project file is `keimeno.yaml`, and the format key, the annotations, the fences, the links to a value, and the bookmarks and the source stamp in a DOCX say `keimeno`. The command line, the extension and everything in VS Code stay Stanza.

- `stanza migrate` takes a project over from Stanza and from Phrase, with its baseline, and an older file is the error `legacy-format`, which names the command.
- In VS Code too, an author who opens an older project is told what to do. The extension does not install the command line, so the migration must be possible there.
- The comments of a DOCX that was sent out before the rename can still be imported.
- A `.k.md` file without `keimeno-format` is not changed, and the text editor is offered.
- The examples, the fixtures and `docs/` are migrated by the command, in a commit of its own. That touches every document, so it is done when few other branches are open.

Design: an author opens a folder with a project of an older version, and its documents open as plain text. A notification says so: "Stanza: the project in handbook is from an older version, so its documents do not open in the editor. Migrating gives its files their new names and changes nothing else in the text." Its button is **Migrate Project**; closing it changes nothing, and it comes back when the folder is opened again. The same is in the Command Palette as **Stanza: Migrate Project**, which asks which project when there are more. **New Project** and **New Document** in such a folder give the same notification and make no second project. With unsaved changes in the project nothing is written, and the message says to save first. When a new name is taken, nothing is written and the message names the file. Afterwards the tabs of the old files close, the one in front opens under its new name, and a message says how many files changed. A `.k.md` file without the format key shows "This file is not a Stanza document" and **Open as text**, and is never changed. The principles that apply are 1, 4, 10, 15, 17 and 19.

<!-- keimeno: #fdhpn2y7qv -->
### B-562: A document that describes the Keimeno format

- size: L
- depends-on: B-561
- release: 0.9.0
- done: 2027-01-02

The one description of the format (ADR 0208), itself a Keimeno document, for someone who writes a file by hand or a tool that reads it. It covers the files of a project, the front matter, the blocks, annotations and IDs, references, data and views, the stylesheet, the canonical form and the format numbers. It takes over what is now in ADR 0001 and those that refine it, and in the instructions for coding agents.

Its examples are tests: a valid one gives no diagnostic and is in canonical form, and a wrong one fails the check that it names. A test compares the keys and the fences that it describes with those the parser knows.

<!-- keimeno: #5q2pnwax1r -->
### B-537: Say it when a project comes from a newer Stanza

- size: M
- release: 0.9.0
- done: 2027-01-02

A setting that this version does not know in `keimeno.yaml` gives "Unknown property", and no document of the project is checked. After the release every new setting does that to a colleague who has not updated, and an old version cannot be mended afterwards. ADR first, which decides:

- when `keimeno.yaml` and a stylesheet get a higher `keimeno-format`, as documents do (ADR 0176); today both are always 1, and any other number is refused;
- what an older Stanza does with a higher number: it says that the project was made with a newer Stanza and asks to update, and it does not write to the files;
- how an unknown property at a known number stays a typing error, with that message;
- the same message for a document of a newer format, which now says "Format version 4 is not supported (expected 1 to 3)".

The words are the same in the editor, the Problems panel and the command line.

Design (ADR 0209): an author pulls a project that a colleague changed with a newer version. The screen that is shown in place of the editor has the title "This project needs a newer Stanza", "This stylesheet needs a newer Stanza" or "This document needs a newer Stanza", under it the message "This file was made with a newer version of Stanza: it is in format 4, and this version reads up to format 3. Update Stanza to open it. Until then it is not changed.", and **Open as text**. The Problems panel and the command line give the same message, once per file. The principles that apply are 4, 10, 17 and 18.

<!-- keimeno: #z81qdew6py -->
### B-538: A Word file can be changed unless the project protects it

- size: S
- release: 0.9.0
- done: 2027-01-02

Without `review-protection` in `keimeno.yaml` a DOCX is protected, so that Word for the web cannot comment on it. The product owner wants a file that can be written to as the default (2026-12-31). A new ADR refines ADR 0085, which kept the protection as the default for the sake of existing projects: absent means `none`, and `comments` is the choice of a project that sends its files to Word on the desktop only. The pull lists what reviewers change in the text, as now. A project without the setting gets files without protection after the update, so the changelog says so. B-523 then offers the protection as the choice, instead of the comments in the browser.

<!-- keimeno: #e016r5bbb1 -->
### B-539: Adopting a Markdown file says what happens to its footnotes

- size: S
- release: 0.9.0
- done: 2027-01-02

`stanza adopt` and "Adopt Markdown File" do not know footnotes, and do not say so. `[^1]` and `[^1]: The note.` stay in the document as plain text, and a footnote of one word even becomes a link to that word. A link definition on the line right after a footnote is lost with it, so its links become plain text too.

Read a footnote and its text as what they are, keep the text at its place as the Word import does with a footnote, and give a warning in the report with the count and the lines. A link definition after it works as elsewhere. Footnotes as a part of the dialect are another item.

Chosen for 0.9 by the product owner on 2026-12-31.

<!-- keimeno: #x5jbm00tps -->
### B-540: The title of an adopted Markdown file comes from its first heading

- size: S
- release: 0.9.0
- done: 2027-01-02

A Markdown file without a `title` in its front matter gets the name of the file as its title: `plan.md` with `# Project plan` becomes a document called "plan". Take the title from the first heading, when it is at level 1 and nothing stands before it; the front matter goes first, and the name of the file comes last. A small ADR refines ADR 0060, which chose the file name, and decides:

- whether that heading then leaves the text, since a page template with a title block or a cover shows the title already (ADRs 0144 and 0147);
- whether the headings under it go up a level when it was the only one at level 1.

Chosen for 0.9 by the product owner on 2026-12-31.

<!-- keimeno: #4g8fzbs28d -->
### B-549: A test by someone who has not seen Stanza

- size: S
- release: 0.9.0

The acceptance tests are done by the product owner, who knows Stanza. Ask one or two people who do not to install it from the Marketplace, write a document of their own and send the Word file to someone, without help. Write down where they stop, what they look for and what they expect, and make items of it. Once early in 0.9, and once more at the end, with the tutorial (B-550).

The test includes a review through SharePoint: send a document for review, let someone comment on it in the browser, and bring the comments back. The run at the end shows whether B-563 is enough.

Proposed on 01-01-2027, for the beta test.

<!-- keimeno: #k8fs6b3042 -->
### B-563: Review through SharePoint, from start to finish

- size: M
- depends-on: B-538
- release: 0.9.0
- done: 2027-01-02

Once a review is running, the Review tab is easy to follow, but starting one is hard to find. The readme only says "Review in Word". The first push asks for a folder and does not say that it should be one that OneDrive syncs with SharePoint; only the guide does, in one long paragraph. "Push" and "Pull" are words of Git. After a push Stanza says that it wrote the file, and not what to do next. The folder is kept per document and on one computer, so the author chooses it again for each new document, and so does a colleague.

- Names that someone who comes from Word understands, such as "Send for review" and "Get comments", the same in the tab, the commands, the messages and the guide.
- A short explanation at the first push, and one review folder for the whole project. The design settles where it is kept: the path of a synced folder differs per computer.
- The next step after sending: share the link, then come back for the comments.
- A short section in the guide, step by step, and SharePoint named in the readme.

Asked by the product owner on 02-01-2027, from reading the code and the guide, not from a trial in VS Code. Needs a design before it is built. Uploading to SharePoint without a synced folder is B-210.

Design: `design-review-through-sharepoint`, with ADR 0211, agreed on 02-01-2027.

<!-- keimeno: #ds38taanjy -->
### B-564: Get the comments of every document that is out for review

- size: M
- depends-on: B-563
- release: 0.9.0
- done: 2027-01-02

The Review tab brings in the comments of the open document only, and `stanza review pull` takes one Word file. With several documents out for review, the author opens each one to see whether there are new comments. One action on the project looks at the Word file of every document that was sent for review, brings in the new comments, and says for each document what it found: how many new comments, nothing new, or why it could not be read, such as a file that is gone or that was not sent from this project. A file that fails does not stop the others, and a second run without new comments writes nothing.

It has to know which documents are out for review and where their files are. That is now kept per document on one computer, so it follows the review folder of B-563. The command line gets the same.

Asked by the product owner on 02-01-2027. Needs a design before it is built.

Design: `design-review-through-sharepoint`, together with B-563.

<!-- keimeno: #1s0jw11489 -->
### B-550: A tutorial that is a document you edit

- size: M
- depends-on: B-551
- release: 0.9.0
- done: 2027-01-02

A document that introduces Stanza gently by having the reader change that document, as the acceptance tests do: each step says what to do, and the reader does it right there. For example: correct a word, make a line a heading and see it get a number, refer to a table with `@`, add a row, change a color in the stylesheet, save and look at the Word file.

Design first (`ux-designer`):

- how someone new comes to it, such as a command and an offer where there is no project yet, and where its project is made, apart from their own work;
- what each step teaches, in about fifteen minutes, with data, review and covers as parts to do later;
- how a reader sees that a step worked, and starts again with a fresh copy;
- a test that the document is valid and its steps still name buttons that are there, so that it stays right as the editor changes.

Asked by the product owner on 01-01-2027.

Design: `design-tutorial`, with ADR 0222, agreed on 02-01-2027.

<!-- keimeno: #g1qnh63g17 -->
### B-551: A house style and a logo for Stanza

- size: M
- release: 0.9.0

One look for what the public sees: the page in the Marketplace, the readme and its pictures, the tutorial (B-550) and the documents of Stanza itself. The icon now is a generic stack of pages in orange, and the documentation has no look of its own.

Design first, with a few directions for the product owner to choose from: the logo, which is also clear at the 16 pixels of a tab and in one color; the colors and the fonts, free to use and with enough contrast; then a stylesheet with a cover that uses them. That stylesheet shows what Stanza can do, so it is made with its own features only. Look at the same time whether the name Stanza is free to use in public, since other software has it too.

Asked by the product owner on 01-01-2027.

<!-- keimeno: #50h5yfqf03 -->
## Theme: Everything in the editor

What an author can still only do on the command line, in a YAML file or in the Markdown, from an inventory of 2026-12-27 asked by the product owner, who put the first six items in release 0.9.0 on the same day. Groups in the document list are B-194 and B-201. Building with a chosen date, version or folder, and `stanza migrate`, stay on the command line, as they are for scripts or used once. The inventory was made from the code, not by trying each feature.

<!-- keimeno: #x788v3bjfn -->
### B-552: A sketch of the style editor as it should be

- size: XS
- release: 0.9.0
- done: 2027-01-01

Three screens to click through: a new color where it is used, the title in one place, and a header and footer in plain words (https://claude.ai/artifact/LqZPp3L3KyUXsLCxabCutw, seen by the product owner only). The product owner agreed to it on 01-01-2027, with the ADRs 0205 to 0207. B-554 to B-556 are built after it.

Asked by the product owner on 01-01-2027.

<!-- keimeno: #ykdyrmfcg0 -->
### B-553: Small repairs in the style editor

- size: S
- release: 0.9.0
- done: 2027-01-02

What the study found that needs no new design:

- The Theme view says "Not used" for a color that only a cell style uses, so someone could delete it. Count cell styles.
- A new note style cannot be chosen in a document, which offers the five built-in kinds. Take New style away at Notes until B-559.
- The text color of a cell style is that of a character style. Link to it from the row Text style, as a color links to the theme.
- Words: no ADR numbers in tooltips, no "kebab-case" or "token" in messages, and one spelling of color and center.

From a study of the style editor on 01-01-2027, asked by the product owner.

<!-- keimeno: #7v478yr7qd -->
### B-554: Make and change a color where it is used

- size: M
- depends-on: B-552
- release: 0.9.0
- done: 2027-01-02

A new color for a note, a cell or a cover can only be made in the Theme view, with a name in kebab-case and a hex code. The list of colors has no swatches, and holds 25 names in a new project. Design: ADR 0205 and the sketch of B-552.

From a study of the style editor on 01-01-2027, asked by the product owner.

<!-- keimeno: #7dm795xfjh -->
### B-555: The text of covers, headers and footers without Markdown

- size: M
- depends-on: B-552
- release: 0.9.0
- done: 2027-01-02

A cover, a title block, a header and a footer show their values as `[](keimeno:title)`, cut off by the field, and a property of the project is inserted as `field:name`, to be corrected by hand. Design: ADR 0206 and the sketch of B-552.

From a study of the style editor on 01-01-2027, asked by the product owner.

<!-- keimeno: #p1g250vzde -->
### B-556: The title in one place in the page layout

- size: M
- depends-on: B-552
- release: 0.9.0
- done: 2027-01-02

The cover is under Cover page and the title block is the last group under Body pages. A layout without a cover shows an empty desk, and a cover preset leaves the title block, so the title is there twice. Design: ADR 0207 and the sketch of B-552. Before B-526 and B-527, which change the same panel.

From a study of the style editor on 01-01-2027, asked by the product owner.

<!-- keimeno: #37v03am56b -->
### B-523: Allow comments in Word for the web from the editor

- size: S
- release: 0.9.0
- done: 2027-01-02

An author can push a document to a SharePoint folder from the Review tab, but Word for the web cannot comment on it until `review-protection: none` is written in `keimeno.yaml` by hand (ADR 0085). Offer the choice where the author pushes, in words that say what it does: reviewers can comment in the browser, and can then also change the text. The project keeps the choice, so that a save and a build follow it too.

With ADR 0210 (B-538) a project without the setting can be commented on in the browser, so the choice only matters for a project that has `review-protection: comments`.

Design: in the Review tab of such a project, before the first time and beside "Next: share the file", a line says that reviewers need Word on their computer, since the project protects its Word files and the browser cannot comment on those. "Allow comments in the browser…" under it asks first: reviewers can then also change the text, which Stanza lists and never applies; it is saved in `keimeno.yaml` and holds for every document; files that were sent before change when they are sent again. The choice the other way is in the form of B-528.

<!-- keimeno: #j3xmx53v4y -->
### B-524: Set the column widths of a table in the editor

- size: M
- release: 0.9.0
- done: 2027-01-02

The `widths` of a table are only set in its annotation. The editor keeps them when columns are added, moved or removed, but has no way to set them. Give the columns their widths on the table itself, with the exact numbers and a way back to automatic widths in the Properties tab. Widths stay shares of the table, as in the file. Design: ADR 0221.

<!-- keimeno: #x1zmsr47ge -->
### B-525: Choose the depth of a table of contents

- size: S
- release: 0.9.0
- done: 2027-01-02

Table of contents always inserts one with `depth: 2`, and the Properties tab only shows its source. Choose there how many levels of headings it lists, from 1 to 6.

Design: with a table of contents selected, the Properties tab starts with Contents: Lists, from "Heading 1" to "Heading 1 to 6". A choice is written as the `depth` at once. A level needs a style in the stylesheet, and a new project has those of three. For a level without one nothing changes yet: the section says which levels have no style, and Add the styles adds them, each like the level above it and indented one step further. The stylesheet is saved with the document, as for Declare variant (ADR 0026). Lists of figures, tables and terms have no levels and no Contents section.

<!-- keimeno: #47by0xkj3b -->
### B-526: Add, rename and remove page layouts in the style editor

- size: M
- release: 0.9.0
- done: 2027-01-02

The style editor changes the page templates that a stylesheet has, but cannot add one, so a second layout starts in the YAML. Add a layout, as a copy of another; rename one, with the documents and the project default that name it; and remove one that nothing uses, or say what uses it.

<!-- keimeno: #51jen8ratb -->
### B-527: Import a cover from a Word template in the editor

- size: M
- release: 0.9.0
- done: 2027-01-02

`stanza import cover` (ADR 0094) has no command in VS Code. Offer it in the Command Palette and in the style editor, where covers are made: pick the `.dotx` or `.docx`, name the new layout, see what could not be carried over, and open the layout that was made.

<!-- keimeno: #pd9eshryxp -->
### B-528: The project settings in a form

- size: M
- release: 0.9.0
- done: 2027-01-02

Edit in a form what is now only written in `keimeno.yaml`: the title of the project, its stylesheet, the default authors, classification and page layout, the declared document properties (`metadata-fields`) and the link schemes. A change keeps the comments and the layout of the file and can be undone, as in the data editor. The design says where the form is and how it is found from a document. The setting of B-523 is shown there too.

Design: `design-project-settings`, with ADR 0215, agreed on 02-01-2027.

<!-- keimeno: #nj5fwy2jfy -->
### B-529: Set the levels of checks, and suppress a check where it is found

- size: M

The levels in `checks`, and `suppress` on a block, a style or a page layout (ADRs 0110, 0130 and 0144), are only written by hand. From a problem in the Problems tab or in the style editor, set the level of its check for the project, or suppress it at that place with a reason. List what is suppressed, so that it can be taken back.

<!-- keimeno: #w64a7vzhf2 -->
### B-530: Start, change and remove record types in the data editor

- size: M

A record type starts from a table or from sections. The data editor edits its fields, but not the type itself. Add a record type with nothing to begin from; change its label, its key and the field that references show (`shows`), and its name with all that uses it; and remove one, after showing what uses it.

<!-- keimeno: #7nswjr0s8g -->
### B-531: Set up a document type completely in the data editor

- size: M

The data editor edits the sections of a document type and shows the rest. Add and remove a document type, and set its record type, its file name and the records in its sections (ADRs 0109 and 0118), with what a change does to the documents of the type shown before it is kept.

<!-- keimeno: #dkdq75javx -->
### B-532: Rename, remove and set up data sets in the data editor

- size: M

The data editor adds a data set but cannot change one. Rename a set, with the views that show it; remove one, after showing what uses it; set the separator and the decimal mark of a CSV file; and choose whether Stanza writes the file (`owned`, ADR 0112), saying first that it is then written in its normal form.

<!-- keimeno: #bnsmeq4eq7 -->
### B-533: The words and formats of the whole stylesheet in the style editor

- size: M

These parts of a stylesheet have no place in the style editor: the word, separator and position of captions, and the case of the word in a reference; the words for chapter and section; how numbers, dates, yes and no and an empty value are written; the colours of diagrams by role; and whether a table of contents has page numbers.

<!-- keimeno: #fasa30brpt -->
### B-534: Rename styles, and rename and remove colours and fonts

- size: M

A style can be added and deleted in the style editor, but not renamed. A colour or a font can only be added and changed, as ADR 0050 decided. Rename each with everything that names it, in the stylesheet, the documents and the record types, and remove a colour or font that nothing uses. This needs an ADR that refines ADR 0050.

<!-- keimeno: #g3xszm9znq -->
### B-557: Areas of a grid by keyboard, and sizes in words people know

- size: M

An area of a cover grid is made by dragging, so not without a mouse. Sizes are in points and in shares such as `2fr`. Offer the cells to the keyboard, and centimetres and "fills the rest" in the panel, while the file keeps its units or an ADR changes them.

From a study of the style editor on 01-01-2027, asked by the product owner.

<!-- keimeno: #a86bfsz3cv -->
### B-558: Group the colors in the Theme view

- size: S

A new project has 25 colors in one list. Group them by what uses them, such as notes, cells and the cover, without a change to the file.

From a study of the style editor on 01-01-2027, asked by the product owner.

<!-- keimeno: #vts4s5zcte -->
### B-559: Kinds of note of your own

- size: M

A project may want a note such as Example. A kind has a name, a label and a style, can be chosen in a document, and still reads well on GitHub, which knows five kinds (ADR 0157). Needs an ADR.

From a study of the style editor on 01-01-2027, asked by the product owner.

<!-- keimeno: #w01p9x0cmn -->
### B-535: The language of a code block, and a view whose rows stay out of the file

- size: S

Two settings that only the Markdown has, for the Properties tab: the language of a code block that is there already, which can now only be typed after the backticks of a new one; and `written: false` on a view, which keeps its rows out of the file (ADR 0150).

<!-- keimeno: #72rj4kc76y -->
### B-536: The commands for the whole project in VS Code

- size: M

The editor formats, assigns IDs, fixes reference paths and lists hints for one document or one link at a time. Offer each for the whole project, as `stanza format`, with `--assign-ids` and `--fix-references`, and `stanza hints` do, and accept the problems found now as the baseline, as `stanza validate --update-baseline` does (ADR 0110). Say how many files change before they do.

<!-- keimeno: #59x9h3ra3d -->
### B-560: The stylesheet decides which kinds of notes there are

- size: M

The editor always offers the five kinds of GitHub (ADR 0157), also those the stylesheet has no style for, and never a note style that a project adds. The file and the DOCX already take one: `<!-- keimeno: .decision -->` above `> [!NOTE]` gives a note headed "Decision".

Design, agreed with the product owner on 2027-01-01, for a small ADR that refines ADR 0157:

- Typing `>`, Insert and the kind in the Properties tab offer the note styles of the stylesheet, by their labels, and nothing else. A project can add Decision and drop Caution. The stylesheet of a new project keeps the five.
- A style of the project's own names the kind of GitHub it is closest to. The file holds that kind, with the name of the style in the annotation, so that GitHub shows a fitting box. Existing documents and the file format stay as they are.

To decide in the ADR: how a style names its kind (its `based-on`, or a property of its own), and what happens to a note of a kind that the stylesheet has dropped.

<!-- keimeno: #y8wzsvyx8n -->
## Theme: Collections and references

The references inside one document are done (items 116 to 118, 120; item 177 is under Later). A reference is a link whose destination is `#<id>` of a heading or another block that has an ID (no new syntax in the file), with the text kept as written. Targets are any block with an ID: headings, figures, tables and paragraphs, and rows of a table of records (ADR 0121).

<!-- keimeno: #cha1eqs75g -->
### B-492: Parts in the stylesheet and the file, with their numbers

- size: M

The first of the items of ADR 0190: `parts` in the stylesheet, a part break in the file, and the numbers of headings, captions and references per part. A part that comes twice, and a name that is a part and a break style, are reported. Split from B-127.

<!-- keimeno: #1xzjxjtgzz -->
### B-493: Each part a section in the DOCX

- size: M
- depends-on: B-492

Each part of a document (ADR 0190) is a section in Word, with its own page numbers, `continue`, `restart` or `roman`, and its own page template. Split from B-127.

<!-- keimeno: #76kxrda51p -->
### B-494: The part break in the editor

- size: S
- depends-on: B-492

The Break menu lists the parts of the stylesheet (ADR 0190), a part break is a line across the sheet with the name of the part, and the path at the top starts with the part. Split from B-127.

<!-- keimeno: #d92yztxjqv -->
### B-495: The parts in the style editor

- size: S
- depends-on: B-492

The style editor shows and changes the parts of the stylesheet (ADR 0190). Split from B-127.

<!-- keimeno: #6pzgvp5s5c -->
### B-409: References to properties in headings and captions

- size: M
- depends-on: B-408

B-408 in headings and captions, with the table of contents, the navigation and the DOCX agreeing. A title that shows a title can go round in a circle, which has to be found and refused. What B-200 asked for; lists and cells came with B-408 (ADR 0178).

<!-- keimeno: #8z7rczgp9h -->
## Theme: Pipeline (CLI, no editor)

<!-- keimeno: #efe87bj9a5 -->
### B-151: Link check: an explicit command `stanza check-links` for external addresses

- size: S
- depends-on: B-179

Link check: an explicit command `stanza check-links` for external addresses and link schemes (item 179), reported as a list. It is not part of `validate` or `build`, which stay offline. Depends on item 179. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- keimeno: #74h2n32791 -->
### B-421: Records read from another repository, design and ADR first

- size: L

GitHub issue #62, 2026-12-10. A tool in another repository, with its own VS Code extension, wants to read a project's records through Stanza's own code, so that both agree on what a file means: the record types, records in sections and in tables, their fields, references and diagnostics. The first use is a panel over this repository's backlog and ADRs. `@stanza/core` and `@stanza/format` are private, at version 0.0.0. Publish a small package with a stable surface, such as `loadProject(storage)` and the records of a set, that runs on Node, in an extension host and later in a browser: `core` does no IO and `project` reads through a storage port, so the surface is mostly there. The ADR decides the package and its name, what is public and what stays inside, how its version follows `keimeno-format`, and where it is published, since the CLI is not on a registry today. Writing records (setting a field, moving a record between documents) is a later issue, as the issue says.

<!-- keimeno: #xg2byvr9d3 -->
### B-504: LibreOffice draws the diagrams of a DOCX as black boxes

- size: S

In a DOCX opened in LibreOffice, a Mermaid flowchart shows its boxes filled black, with their text hidden or cut off. The DOCX holds an SVG and a PNG of each diagram (ADR 0104); LibreOffice draws the SVG. With the reference to the SVG taken out of the same file, LibreOffice draws the PNG, and that is right. To see it: build the example `technical-note` and open the DOCX in LibreOffice.

The cause is not looked for yet. A guess: LibreOffice does not apply the CSS in the SVG, where Mermaid puts the colours of the boxes, so writing the colours on the shapes themselves may be enough. Whether Word draws these SVGs as meant is a check that ADR 0104 names; this item says nothing about Word.

Found on 27-12-2026, while the pictures of the readme were taken.

<!-- keimeno: #3rsa6m95we -->
## Theme: Remote areas and review

Documents that may not live in Git, and a review loop through SharePoint, with Git as the truth. A project declares named areas in `keimeno.yaml`, each with a SharePoint URL and a use: `reference` (files that documents point to, such as evidence), `exchange` (a DOCX goes out for review and the comments come back) or `publish` (published output). Nothing in Stanza knows what the files are for. The only transport is a folder: an area is mounted at `remote/<name>/`, which is never tracked by Git, and the folder is the one that the OneDrive client has synced for that URL. Command-line tools (`m365`, rclone) were ruled out, since they need an app registration or admin approval, and Stanza holds no credentials. CI only publishes and never pulls. Reviews are ordinary unlisted documents (ADR 0072) with one heading per comment, linked to the block by `#id` (ADR 0068), and the status is plain text until forms exist (items 99 to 103). No new document type.

The review loop itself is done (items 138 to 141, 203, 211, 212 and 214), with the checks left from its spike in item 233: it works with file paths first, and the areas below then make a synced SharePoint folder the transport. Items 38 and 39 (importing and showing Word comments) were merged into items 140 and 141.

<!-- keimeno: #f8znptrssj -->
### B-132: Remote areas, design and ADR first

- size: M

Remote areas, design and ADR first: the `remote-areas` config (name, URL, use), the `remote/<name>/` convention with the check that nothing under it is tracked, `<area>:<id>` links, the folder as the only transport, per-user override of the folder outside Git. Added at the request of the product owner.

<!-- keimeno: #1n2jdw906v -->
### B-133: Read and validate `remote-areas`

- size: M

Read and validate `remote-areas` (ADR of item 132) in `format` and `project`, with diagnostics, and the tracked-files check as a command that the CLI and CI run, since `core` has no Git.

<!-- keimeno: #wnwgf999gc -->
### B-134: Find the synced folder of an area by its URL, from the sync records

- size: S

Find the synced folder of an area by its URL, from the sync records of the OneDrive client (on Windows the registry key `HKCU\Software\SyncEngines\Providers\OneDrive`, an undocumented layout, so a best effort), with a per-user override and a message that names the library to sync. Check macOS and library shortcuts first.

<!-- keimeno: #7n3pj25vea -->
### B-135: Manifest and `stanza remote sync`

- size: M

Manifest and `stanza remote sync`: one entry per file with ID, title and path relative to the area; the command adds new files with new IDs, reports missing ones and never removes an entry. Renames are fixed by hand. The files are part of the project index and the Stanza view, and are never built or read for content.

<!-- keimeno: #n5hz31p0dm -->
### B-136: `<area>:<id>` references: resolved to the URL of the file, a hyperlink in DOCX

- size: M

`<area>:<id>` references: resolved to the URL of the file, a hyperlink in DOCX, the title in the editor, errors for an unknown ID and for a missing file. Offline, nothing is fetched.

<!-- keimeno: #bsqwf17z5v -->
### B-137: Reports from the project index

- size: M

Reports from the project index: a generated list of the referenced remote files as a table in the DOCX, like the table of contents, and a report of the files that nothing refers to.

<!-- keimeno: #4eq7b93k28 -->
### B-217: `review push` to an `exchange` area by its name

- size: XS
- depends-on: B-133, B-134

`review push` to an `exchange` area by its name (ADR 0088): the synced folder of the area as the destination, and the protection the area needs (ADR 0085), in place of a folder that is typed or picked. Depends on items 133 and 134. Split from item 139, 2026-11-24.

<!-- keimeno: #kbf359fz4m -->
### B-233: Review round trip, the checks left from the spike of item 203

- size: S

Review round trip, the checks left from the spike of item 203 (section "Not yet tested" of `spike-findings`): how long the synced folder lags behind while a document stays open in Word desktop (AutoSave updates the cloud copy, the local file only after closing, which bounds how stale a pull can be); updating the table of contents under the protection (less urgent since ADR 0085 allows `review-protection: none`); and a work tenant: sharing for review only, mentions, and whether sharing changes the package. Needs a work Microsoft 365 account. Split off when item 203 was closed, 2026-11-25.

<!-- keimeno: #qdt7nz259d -->
### B-142: Show a comment against how its block changed since the revision

- size: S

Show a comment against how its block changed since the revision it was made on (item 160).

<!-- keimeno: #gzeax0arn1 -->
### B-143: Publication from CI

- size: S

Publication from CI: a documented pipeline that builds and uploads to the `publish` area, and a publish check that reports and does not block. CI never pulls.

<!-- keimeno: #a387cmh6rz -->
### B-144: VS Code "Publish"

- size: S

VS Code "Publish": create the tag and push it, so that CI does the rest.

<!-- keimeno: #m7a5m0dwsa -->
## Theme: Consistency and accuracy

Item 145, which every other check needs to be usable in an existing repository, is done (ADR 0110); items 292 to 295 built it, in the theme "Data: records, tables and forms".

<!-- keimeno: #v9rnzhs5z0 -->
### B-147: Glossary terminology checks, extending item 161

- size: M
- depends-on: B-161, B-145

Glossary terminology checks, extending item 161: a term has a definition, a preferred form and deprecated forms. A deprecated form in the text is a warning with a quick fix to the preferred form, found by whole-word, case-insensitive match on the listed forms only (no stemming, since this differs per language). A term defined twice with different definitions in one project is an error. An option links the first use of a term. Depends on items 161 and 145.

<!-- keimeno: #skgzdzhzq7 -->
### B-150: Drift detection: a block declares what it documents with `covers`

- size: L
- depends-on: B-145

Drift detection: a block declares what it documents with `covers` (for example `covers="src/auth/**"`) in its annotation, and a command `stanza review <id>` records the state of those files at the time of review in the annotation, as a content hash of the covered files or as a Git revision. A report lists the blocks whose covered files changed since. A content hash survives a rebase or squash and needs no Git; a revision allows a better message. The ADR decides, with the granularity (block or section), the files that are not found, and shallow clones. A report at warning level, not an error. Needs a Git adapter outside `core` if a revision is used. Depends on item 145.

<!-- keimeno: #d7khffmhc0 -->
### B-338: Stylesheet checks: readability

- size: M

Stylesheet checks: readability. Contrast between text and background below the usual limit, body text under 9 pt, lines that are long for the page width and font size, justified text on a narrow measure, and a meaning carried by colour alone, such as a status marker that differs from body text only in hue. Proposed limits, for the ADR of item 336: contrast 4.5:1, or 3:1 for text of 18 pt or 14 pt bold (WCAG AA); a line of more than about 90 characters, estimated as the text width over half the font size; justified text on a line of fewer than about 45 characters; a character style or variant that differs from the text around it only in colour. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- keimeno: #pjc1dtvhn8 -->
### B-339: Stylesheet checks: fonts that a Word reader may not have

- size: S
- release: 0.9.0
- done: 2027-01-02

Stylesheet checks: fonts that a Word reader may not have. Readers open the DOCX in Word, which substitutes a font it does not have and changes the layout. A table in the source lists the fonts that ship with Word on Windows and macOS; a font outside it is a warning. The check fetches nothing. Only the first font of a token reaches the DOCX (`export-docx/src/docx-props.ts`); the others serve the preview. So the check is of the first font, and a warning says that the fallbacks are not used by Word. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- keimeno: #k6mfn6p05x -->
### B-340: Spike: paragraph spacing in the preview and in Word

- size: S

Spike: do space before and space after between neighbouring paragraphs give the same gap in the CSS preview and in Word? If not, the preview and the DOCX disagree, and the compile step or a warning should say so. The CSS writes space before and after as margins (ADR 0021), which collapse to the larger of the two in a browser; ADR 0021 already notes that the two differ and that exact parity is not a goal, without saying how. The spike measures both, also at the top of a page, and decides whether the difference matters for item 337. Record the result in the spike findings. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- keimeno: #6zaszwpczf -->
### B-341: Stylesheet checks: duplicates and unused styles

- size: S

Stylesheet checks: styles with identical properties, styles that no document uses (the usage index of ADR 0052), and a stylesheet with many fonts or sizes. Proposed 2026-12-09 after a look at research on how people use word processors.

<!-- keimeno: #0t4eew8jv5 -->
## Theme: Content inclusion and source excerpts

Compose documents from single-sourced fragments in other Stanza documents or marked source-code comments. The defining text stays in one place; each consuming document stores an inclusion reference, not a copied expansion. Text can stay next to the code it describes, while documents supply the order, headings and narrative for different audiences. Editor and export resolve the current local sources; Git preserves reproducible revisions. This is ID-based transclusion, not a general templating language.

<!-- keimeno: #tvsst0edny -->
### B-152: ID-based content inclusion, design and ADR

- size: L

ID-based content inclusion, design and ADR: include an identified fragment from another Stanza document or a marked source-code comment, read-only initially. Consider `![label](relative-file#id)` for inclusion, distinct from `[label](target)` navigation, instead of assuming a `stanza-include` block; settle the dialect, disambiguation from real images and ordinary Markdown/GitHub behavior before implementation. This is a proposed Stanza extension, not existing Markdown transclusion. IDs are authoritative and filenames are checked hints. Define explicit fragment boundaries, including heading-only versus whole-section inclusion; no arbitrary line ranges. Short text may be included inline, while lists, tables and sections require block placement; incompatible placement is a diagnostic. Keep origin visible and provide navigation to the definition; links within included text retain their source context. Settle metadata resolution context with item 146 and B-408, nesting and separation of source identity from rendered occurrence identity for repeated inclusions, DOCX bookmarks, reference destinations and review anchors; never duplicate or reassign source IDs to represent appearances. Missing or duplicate targets, inclusion cycles and paths outside the project/repository are diagnostics, never stale cached text. For source comments, retain the marker approach (`// stanza: #<id>`), restricted Markdown fragments (paragraphs, lists, marks, code), project-declared scan globs, a comment-style table per extension and line comments first; inspect marker lines without parsing or executing the language, and assign IDs only on markers. Resolve against the local working tree and index incoming inclusions for the places that refer to a block (B-270). Discuss with the product owner before any code. Extends the colocation discussion of 2026-11-13 with document composition requested by the product owner.

<!-- keimeno: #jxtw1rxz99 -->
### B-153: Included content, explicit editing and write-back

- size: L
- depends-on: B-152

Included content, explicit editing and write-back: a later, deliberate shared-source edit mode for included Stanza fragments and source comments, separate from the initial read-only inclusion. Show the origin and make clear that an edit affects every consuming document; save only to the defining source, never silently detach or copy the fragment. Preserve source IDs and unrelated content. For comments, keep indentation and comment style, refuse text that would break the comment (for example `*/` in a block comment), and read the file again to check the result. A change of the defining file from outside is handled as in ADR 0062. Line comments first for source-code write-back. Depends on item 152.

<!-- keimeno: #5thtcq8ka1 -->
### B-154: Code regions in documents

- size: M
- depends-on: B-152

Code regions in documents: embed a region of a source file, identified by a stable ID with explicit boundary markers, as a code block, read-only, with its language and a "go to source" link, so that an example is real code that is compiled and tested. The same inclusion mechanism as item 152; a missing region is a diagnostic. Depends on item 152; highlighting by item 167.

<!-- keimeno: #277q4jzhxm -->
### B-155: Open the source beside the editor

- size: S
- depends-on: B-152

Open the source beside the editor: a command and an origin link from an included Stanza fragment, source comment or code region that open the defining document at its block or the source file at its marker, beside the consuming editor. Build on ID navigation (ADR 0077), ADR 0063 and item 174; no copied editing surface. Depends on item 152.

<!-- keimeno: #2tv02k3946 -->
### B-156: Inclusion peek panel

- size: M
- depends-on: B-155

Inclusion peek panel: show a read-only preview of the defining Stanza fragment or the code/comment context around its marker without leaving the consuming editor, with origin and navigation; syntax highlighting for source code (item 167). Coordinate with link-target peeking in item 195 instead of creating unrelated preview mechanisms. Depends on item 155.

<!-- keimeno: #h0kzfsp5g2 -->
### B-198: Shared single-sourced values

- size: M
- depends-on: B-409, B-152

Shared single-sourced values: extend B-408 and B-409 to values defined once for multiple documents, such as a product name, limit, version or service level, in project metadata or typed records (item 135). Resolve the value in editor, rendering and export without storing a copied expansion; unknown or missing values are diagnostics. Coordinate source identity, notation and compatibility with the broader inclusion design (item 152), including whether `![label](target)` applies and whether existing metadata tokens should migrate. Depends on B-409 and item 152; typed-record sources also depend on item 135.

<!-- keimeno: #95a2e5cddk -->
## Later

<!-- keimeno: #2mh50bmqwz -->
### B-237: Draw the shapes of an imported cover that a grid cannot have into

- size: M

To consider, low priority (product owner, 2026-11-27): draw the shapes of an imported cover that a grid cannot have into its background image (after items 227 and 229). Curves, gradients, drawn shapes and ornaments, which ADR 0098 leaves out, would become one picture of the page behind the cover (ADR 0097), while text boxes, rectangles of one color and pictures stay areas that the stylesheet controls. Ion (Dark), Facet, Slice, Whisp and Austin of Word's gallery lose their curves and gradients now. Every way starts the same: a copy of the first page with only the decoration left. Ways to draw it, to brainstorm before an ADR: (1) Word itself, through automation on Windows or AppleScript on a Mac, exported to PDF and turned into a PNG; exact, little code, but only where Word is, and Word automation can hang, so it needs a time limit and a fallback. (2) Ask the person to open that copy in Word and save it as PDF, and import the PDF: people who have a Word template likely have Word, and nothing is automated, but a PDF must still become a PNG. (3) LibreOffice headless, on any system, a little less exact. (4) A renderer of our own: the shapes as SVG and a WebAssembly rasterizer such as resvg, offline and the same bytes each time, but only the forms we write. The import result is committed once, so builds stay deterministic whichever way is chosen.

<!-- keimeno: #hkjpkyt0ct -->
### B-210: SharePoint adapter, design first

- size: L

SharePoint adapter, design first: an optional adapter outside the core (local-first stays), with a command that uploads a built release (DOCX or PDF) to a document library, writes the Git tag and revision in the file properties and the footer, and maps version, status and classification from the project metadata to library columns; and a command that fetches the comments of the copy there for the pull of item 140. The copy is a build artifact with review protection (ADR 0030), and the source of truth stays in Git. Sign-in and tenant settings are not in the project, and no credentials are stored in it. ADR first, including the Graph permissions needed. Related to the publications of item 178. Only if spike 203 or the folder transport (items 132 to 136) shows that a folder does not work: it needs sign-in and Graph permissions, which the theme "Remote areas and review" rules out. Added after the repo and SharePoint discussion of 2026-11-13; moved to Later on 2026-11-21.

<!-- keimeno: #5jfth57a3y -->
### B-189: GitHub navigation: explicit HTML anchors derived from immutable Stanza block

- size: M

GitHub navigation: explicit HTML anchors derived from immutable Stanza block IDs, generated and checked rather than separately maintained. Relative file links with ID fragments then work in GitHub as well as Stanza. ADR and dialect decision first (anchors are currently unsupported HTML); settle placement around lists/tables and the limitations of targets inside fenced `keimeno-table` content. Low priority, requested by the product owner.

<!-- keimeno: #ysvj3vhn4h -->
### B-157: Verified examples: a code block marked as verified

- size: M
- depends-on: B-181

Verified examples: a code block marked as verified (an attribute in its annotation) is extracted and run or compiled by an extension (item 183, or a script as in item 181) in a check, and a failure is a diagnostic. Depends on item 181 or 183.

<!-- keimeno: #xxxbnfk0qn -->
### B-159: PDF adapter

- size: L

PDF adapter (ADR first; Typst is the leading candidate).

22-12-2026: high-level design and refinement in 0.8.

26-12-2026: Decided in ADR 0193, accepted by the product owner.

01-01-2027: After 0.9 (product owner). Word covers sharing and review, and a second exporter has to draw each new feature too.

<!-- keimeno: #r549v7bgnt -->
### B-160: Semantic change summary by stable ID

- size: S

Semantic change summary by stable ID.

<!-- keimeno: #t78zf0jh7z -->
### B-162: Landscape sections

- size: M

Landscape sections.

<!-- keimeno: #7fqvsnhn2d -->
### B-165: Minimal bibliography with a fixed citation style

- size: M

Minimal bibliography with a fixed citation style.

<!-- keimeno: #3xab9zpdhv -->
### B-166: Browser host

- size: M

Browser host (VS Code web or standalone) behind the storage port. Goes up if documents for managers are to be written by people who do not use VS Code.

<!-- keimeno: #bngw9vr5sw -->
### B-167: Code family: code blocks get their own family in the style editor, apart

- size: M

Code family: code blocks get their own family in the style editor, apart from the `code` mark (the inline variant), with room for syntax highlighting by language later. Needs an ADR first: what the family contains, and whether the paragraph style `code` moves to it. Added at the request of the product owner.

<!-- keimeno: #42f6gawpma -->
### B-171: Line height like Word's

- size: S

Line height like Word's: in the compiled CSS, `line-spacing: multiple` multiplies the natural line height of the font family (a small table of known families, Calibri about 1.22) and not the font size, so that a paragraph is as tall in the editor as in Word. Changes the look of the editor, not the file. Found by the spike of ADR 0058.

<!-- keimeno: #8225ksz32s -->
### B-172: Table row height

- size: S

Table row height: find why a table row is 2.5 to 4 pt taller in the editor than in Word (cell padding, borders, paragraph spacing in cells) and bring the CSS in line, checked against Word. ADR 0058.

<!-- keimeno: #svrg2hx315 -->
### B-173: Page layout in the editor, undecided

- size: M

Page layout in the editor, undecided (ADR 0058): guides over the sheet, a read-only layout view with header and footer on every page (on request or after a pause), or spacer widgets. Decide first, with the product owner; then a pure page model in `core`. Items 171 and 172 come first.

<!-- keimeno: #vnq8ytqpa1 -->
### B-174: Links that open the editor at a line, if VS Code allows it later

- size: S

Links that open the editor at a line, if VS Code allows it later: check whether a custom editor can be given the selection of a link (see ADR 0063), or whether `vscode://` links with a URI handler are let through by the chat, and then scroll to the block without `Ctrl+G`. Added with item 114.

<!-- keimeno: #5sdgqeca24 -->
### B-177: Editor, find possible references, postponed by the product owner

- size: M

Editor, find possible references, postponed by the product owner: a command that lists the places where the text equals the title of a heading, or a name that the author gave it, with a preview, and turns one or all of them into references. Nothing is changed without the person choosing it. Stanza does not know how a document names its headings (codes such as T6; ADR 0070), so an ADR first settles how the author says it: an alias on a heading in its annotation, or a pattern in the project file that reads the name from the heading text, or the full text of the heading only. A coding assistant may do the bulk conversion as well; the single reference is item 118.

<!-- keimeno: #c5497c2b5b -->
### B-178: Collections and publications, design first

- size: L

Collections and publications, design first (ADR 0072): several outlines (collections) with a document in more than one, each with the same tree of groups, and a collection that is built as one output (a publication) with its own cover, table of contents and numbering. Numbering across the documents of a publication is part of it (it was item 32): the headings continue from one document to the next, with a numbering scope on an outline group, a pure function over the outline built on `numberHeadings` and its `start` counters, and the same numbers in the DOCX, the table of contents, the editor and the Stanza view. Figures and tables are numbered with captions (item 163). Needs a decision on the context that numbers and cross-reference text depend on (a build for a collection, as in `stanza build --collection`). Added with item 30.

<!-- keimeno: #myfzp8jv71 -->
### B-180: Smart links with live values, after item 179

- size: M

Smart links with live values, after item 179 (needs a way to fetch, and the only transport of the theme "Remote areas and review" is a folder, so this stays here and may not be done): `[](jira://PROJ-123/status)` shows a value from an external source. An explicit command (`stanza refresh`) fetches the values through an optional adapter and stores them in a file of the project, kept in Git; build and the editor read only the stored value, so that they stay offline and deterministic. A missing or stale value is a diagnostic, never silently empty. No credentials in the project. ADR first, including how the scheme says which field it wants and what the stored file looks like. Added at the request of the product owner.

<!-- keimeno: #vtz9svmz4d -->
### B-182: Generated blocks in the editor

- size: M

Generated blocks in the editor: a block that comes from a source is marked in its annotation (for example `generated="<origin>"`), is read-only in the editor, shows where it comes from, and has a "go to source" link (ADR 0063, item 174). A change is refused instead of drifting from the source. ADR first, for the marker. Needs item 181 or 183 to be useful.

<!-- keimeno: #css43fyvf7 -->
### B-183: Extensions, design and ADR

- size: L

Extensions, design and ADR: a program outside the process, declared in `keimeno.yaml` with a pinned version, that reads source files (feature files, test results, OpenAPI, a schema, a config file) and writes records, blocks or diagnostics as JSON on stdout. An explicit command (`stanza refresh`, shared with item 180) runs it and stores the output in the project; `build` and the editor read only the stored output and never run an extension. An extension runs only when the person has approved it, never on opening a project or on a build. The ID of generated content comes from a key in the source, and a missing key is a diagnostic; nothing is invented. Output that varies over time, such as test results, carries the run or the tag it comes from, never the clock. Do this only after two or three uses of item 181 show what a script cannot do. Added after the preprocessor discussion of 2026-11-13.

<!-- keimeno: #xp6rezhbta -->
### B-184: Traceability from tests, the first extension

- size: L

Traceability from tests, the first extension (after items 183, 207 and 140): requirements are Stanza headings or typed records with stable IDs, tests carry the ID in a tag, and the extension reads the tests (Gherkin feature files first, since they are close to prose) and optionally JUnit results, and writes a traceability matrix, requirement by test by result, as a typed table. Diagnostics for a requirement without a test and for a test that names an unknown requirement, as for broken references. A Word comment on a generated row is anchored by the ID of the row and pulled by item 140. Added after the preprocessor discussion of 2026-11-13.

<!-- keimeno: #fjwxvfr6s8 -->
### B-185: Charts from data, deferred by the product owner on 2026-11-25; focus

- size: L

Charts from data, deferred by the product owner on 2026-11-25; focus on constrained figures (item 163) first. Original scope, after items 163 and 207: a chart block that names a source (a data file of the project or a typed table), its columns and a chart type from a small fixed list (bar, line, scatter); drawn as SVG at build time by a pinned renderer, the same picture in the editor and in DOCX (as an image, with a PNG fallback), with series colors from tokens in the stylesheet. No scripting. ADR first, including the renderer and how same input gives the same bytes.

22-12-2026: Refinement in 0.8

26-12-2026: Decided in ADR 0194, accepted by the product owner: charts are drawn with Apache ECharts.

01-01-2027: Not in 0.9. A picture of a chart made elsewhere can stand in a document as a figure, and the beta test shows whether people miss more than that.

<!-- keimeno: #fgtyp89k5m -->
### B-186: Check the name "Stanza" for trademarks

- size: XS

Check the name "Stanza" for trademarks: it is also the name of a well-known localisation platform. The rename (ADR 0083) and the Marketplace release settled the names in use: the extension is `ienfald.stanza-docs`, "Stanza Docs", because `stanza` was taken; the npm package names and the CLI command are still to be checked. Low priority. Added after the vision discussion of 2026-11-13.

<!-- keimeno: #4nvz0dkggk -->
### B-201: VS Code document groups and drag-and-drop

- size: M

VS Code document groups and drag-and-drop: add a **New Group** action to the Stanza tree's project and group context menus, prompting for a non-empty name and creating an empty group at the project root or inside the selected group. Support dragging documents and groups to reorder them and move them into or out of groups within the same project; reject moving a group into itself or its descendants and reject cross-project drops explicitly. Change only the document outline in `keimeno.yaml`, never filenames, content or block IDs. Reuse item 123's source-preserving, undoable edits against the current buffer, with stale-edit protection and actionable errors. Keep existing keyboard/context-menu move actions available. Test nested and empty groups, reorder/regroup operations, invalid drops and unsaved project settings. Added at the request of the product owner. Moved after the review loop by the product owner, 2026-11-22. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- keimeno: #4s1a6mghwp -->
### B-194: Document-hierarchy authoring UI

- size: M

Document-hierarchy authoring UI: make the existing project outline of nested groups and ordered documents (ADR 0072) easy to define and edit, including adding/renaming groups and moving/reordering documents, potentially through breadcrumb actions as well as the Stanza view. Extend the outline-maintenance work of item 123 rather than introduce another hierarchy model. Before implementation, clarify whether restructuring heading subtrees inside a document is also wanted and design the interaction and confirmation of moves. Preserve block IDs and reference identity; multiple collections and combined publications remain item 178. Low priority, requested by the product owner.

<!-- keimeno: #v1k51smcme -->
### B-195: Peek at a linked heading or block

- size: M

Peek at a linked heading or block: preview a reference target without leaving the current editing position, also across project documents, with its document/heading context and an explicit action to navigate there. Explore a hover preview, a side panel that can be pinned, or both; settle keyboard access, dismissal and focus behavior before implementation. Resolve by immutable ID using the shared project snapshot, show broken/ambiguous targets explicitly, and keep the preview read-only rather than create a second editing surface. Distinct from the source-code peek of item 156. Low priority, requested by the product owner. Principle 7 of `ux-principles`.

<!-- keimeno: #hn27yr833k -->
### B-196: Built-in TODO support, after advanced tables and typed records

- size: M

Built-in TODO support, after advanced tables and typed records (the theme "Data: records, tables and forms", especially items 207 and 280): mark outstanding authoring work, associate it with a document or stable block ID, and list/filter/navigate to open and completed TODOs across the project. Reuse typed records/forms where appropriate instead of introducing a separate task system. ADR first: decide the semantic source representation, minimum status fields, completion behavior, deleted-target diagnostics and whether TODOs are excluded from or explicitly included in published output. Local-first and Git-tracked, with no external task service required. Low priority, requested by the product owner.

22-12-2026: Refinement in 0.8

<!-- keimeno: #qyqtw6649b -->
### B-197: Authoring comments, distinct from review comments

- size: M
- release: 0.9.0
- done: 2027-01-02

Authoring comments, distinct from review comments: coding-style explanatory notes about the source, comparable in purpose to `//` comments, displayed beside their content in the left/right page margin or a side gutter. These are not Word review exchanges or conversation threads. ADR and dialect decision first: syntax that round-trips without content loss, document-level versus immutable-ID block anchors, margin-side presentation, visibility controls, deleted-target diagnostics and exclusion from normal publication output. Keep notes in the Git-tracked source; do not treat literal `//` text or arbitrary HTML as new syntax without that decision. Low priority, requested by the product owner.

22-12-2026: refinement in 0.8

26-12-2026: Decided in ADR 0192, accepted by the product owner.

01-01-2027: To be built in 0.9, for the product owner's own use. It changes what the files hold, so it comes before the first full release.

Design: An author leaves a note while writing, and the next one meets it while reading, so both happen on the page and not in the inspector (principle 5). "Stanza: Add Author Comment", in the context menu of the editor and the Command Palette, opens a card under the cursor with a field of four lines. The card is titled "Author comment", "Author comment on the document" above the first block, or "Author comment at the end of the document", and says: "Only in the file: not in the Word document and not in what you send for review. Ctrl+Enter saves, Escape does not." It has Save, and Remove for one that is there. A click elsewhere on the page saves too, since a text of several lines is easily lost; an empty text writes nothing, or removes the comment. In the right margin each comment has an icon and its first words on two lines, blue, left of the numbered review markers; the whole text is its tooltip and its name for a screen reader, "Author comment: …". With less than some 70 pixels of room it is the icon alone. Comments on one height stand under each other. One on the document stands at the top of the page, and one at the end under the last block. Those of a collapsed section are not drawn. A marker is a button, reached with Tab and opened with Enter; the focus goes back to the text when the card closes. In a document that is read only the card can be read and has no buttons. "Stanza: Show or Hide Author Comments" keeps the choice for the person, and says "Author comments are hidden. They stay in the file."; adding one shows them again. When a change from outside takes away the comment that is open, the card closes and the status line says so. No principle is bent.

<!-- keimeno: #65m2vetjs6 -->
### B-244: Report to VS Code that a file opened at startup goes to the text

- size: XS

Low priority, when Stanza has users (product owner, 2026-11-27): report to VS Code that a file opened at startup goes to the text editor when no session before has seen the custom editor that claims it (item 239). Its editor resolver waits for the extensions only when the file matches its cache of editors from earlier sessions or a user association, so a new profile shows text on the first start and the custom editor from the second on; `configurationDefaults` for `workbench.editorAssociations` does not help. Found in VS Code 1.148.0. Added at the request of the product owner.

<!-- keimeno: #ynwbp7vqm3 -->
### B-247: References with computed text to figures and tables

- size: M

References with computed text to figures and tables in other documents, after item 163 (ADR 0102): today `![figure](keimeno:number:<id>)` must point into the same document, and one into another document is the error `number-reference-other-document`. Decide with the product owner whether such a reference shows the number of the figure in its own document ("Figure 3 in Design notes") or waits for numbering across a publication (item 178); then compute it in the project, show it in the editor (the host sends the numbers of other documents) and link to the other DOCX as ordinary references between documents do (ADR 0073). Deferred by the product owner, 2026-11-29.

22-12-2026: isn't this done already?

23-12-2026: No: a number reference into another document is still the error `number-reference-other-document`. The decision is open: "Figure 3 in Design notes", or numbers across a publication (B-178).

<!-- keimeno: #h81neqm5rw -->
### B-377: Page numbers of a target in body text

- size: M

The page number of a heading, figure or table in the text, "see page 12", as `keimeno:page:<id>` in the shape of ADR 0133. Stanza does not lay out pages, so it cannot compute the number: in DOCX it is a `PAGEREF` field to the bookmark of the target (ADR 0009) that Word updates, as the table of contents with page numbers is (ADR 0018), and the editor shows a placeholder. That breaks the rule that the text of a reference is computed by Stanza, so ADR first. Proposed with ADR 0133, 2026-12-10.
