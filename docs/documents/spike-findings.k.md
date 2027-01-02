---
keimeno-format: 1
title: "Spike findings"
---

<!-- keimeno: #f002x1qt4x -->
# Spike findings

Backlog items 1 to 4. Corpus: one real policy document (11 pages, 9 tables, 33 comments, tracked changes). The throwaway tooling was removed from the tree; it remains in Git history.

<!-- keimeno: #y5956jrmr4 -->
## What worked

- A DOCX converts to Markdown plus YAML front matter and a stylesheet, and renders back to DOCX with named styles only. The rebuilt document has no direct paragraph or run formatting.
- Body text round-trips exactly: 203 of 204 paragraphs match; the other is the metadata text box, which became front matter.
- The rebuilt PDF is close to the original: headings, lists, tags, headers, footers, and page numbers are right.

<!-- keimeno: #52d8dvyet6 -->
## Corpus measurements

- 15 styles used in the body. Only Heading 1 and 2. Body text is the default Normal style.
- Direct formatting is rare: 24 of 285 paragraphs (almost all spacing), 100 of 500 runs but about 3% of characters. Most of the run formatting is one status-tag look.
- The same status tag (`[proposed]`, `[confirm]`) appeared in three different manual looks. This is the inconsistency the product exists to prevent.
- Tables are formatted almost entirely by direct cell borders, widths, and shading. Only 3 of 9 use a table style.
- Metadata sits in content controls and a text box. The cover is a layout table plus custom styles.
- About 55 empty paragraphs and one empty heading act as spacing or are authoring errors.

<!-- keimeno: #xy8ghan7nt -->
## Decisions taken

<!-- keimeno: #x4dhgvk8fh -->
| Topic | Decision |
| --- | --- |
| Status tags | User-defined character style in the project's stylesheet, not part of the core model |
| Metadata | YAML front matter per document, shared settings in a project file |
| Tables | Named table styles; autofit column widths by default, optional relative weights; no per-cell formatting |
| Cover page | A page template filled from metadata; the body starts on a new page by template rule |
| Page breaks | A styling concern, not content |
| TOC | Entries as linked paragraphs; page numbers as page-number fields (variant D below) |
| Empty paragraphs and diagnostics | Ignored for now |
| Comments | Postponed (backlog: Word comment import) |
| Tracked changes | The accepted state is used |

<!-- keimeno: #f6ntxmsy83 -->
## TOC test in Word

<!-- keimeno: #4pq0pxbn8v -->
| Variant | Result |
| --- | --- |
| A: Word's TOC field, marked for update | Prompt "This document contains fields that may refer to other files. Do you want to update the fields in this document?" Page numbers show 1 before updating and are correct after. The TOC disappears if the reader declines. |
| B: same field, not marked | Empty until updated manually |
| C: linked entries, no page numbers | Visible, no prompt, no page numbers, no leaders |
| D: linked entries plus page-number fields | Prompt on open. Entries are visible; page numbers show 1 until updated and are correct after. Leaders and layout are fine. |

Variant D is the design: entries are always visible, and page numbers are correct once fields are updated. The prompt is accepted.

<!-- keimeno: #8dbychm0gq -->
## `docx` library verification

`spikes/docx-verify/verify.mjs` generates a document with `docx` 9.15 and checks the XML (16 checks pass). Every capability backlog item 15 asked about is covered:

- **Table styles:** a table takes a style by ID (`style`), and `tableLook` switches on the first-row formatting. The library has no declarative API for defining a table style. The definition comes in as a `w:styles` XML string through `externalStyles`, which the adapter generates from the typed stylesheet. Paragraph and character styles given declaratively replace external styles with the same ID, so there is one definition.
- **Autofit and relative widths:** `layout: AUTOFIT`, percentage table width, percentage cell widths, and an explicit grid in twips are all written as given.
- **Repeated header rows:** `tableHeader` writes `w:tblHeader`.
- **TOC with cached entries:** `cachedEntries` writes the field with visible entries, each linked to a bookmark by name.
- **Bookmarks:** names are free text and IDs are unique. Word requires a bookmark name to start with a letter, and our IDs can start with a digit, so names are prefixed (`stanza_<id>`).

Not checked by the script: that Word opens the file without a repair prompt and shows the table style and TOC as intended. The output is in `spikes/out/docx-verify.docx` for a manual look.

<!-- keimeno: #pd08v8q8bc -->
## Pandoc observations

Relevant to the Pandoc decision (ADR 0002):

- Bold and italic are direct formatting unless mapped to character styles.
- Cell paragraphs get a forced "Compact" style unless wrapped as ordinary paragraphs.
- A table style must be given by its ID, not its name.
- The writer builds a title block from metadata unless it is cleared.
- Relative table widths in Markdown (grid-table dash counts) are not reproduced faithfully. Column widths need an explicit notation.
- List numbering definitions come from Pandoc, not the reference document.
- A table between list items cannot be indented as part of the list without nesting it in the Markdown source.

<!-- keimeno: #2bz8ys1tt0 -->
## Not reproduced

Cover layout table, page breaks, merged cells, original column widths, and the metadata block (the title block must be generated from metadata).

<!-- keimeno: #7w867tqhz7 -->
## Review round trip in Word

Backlog item 203, 2026-11-21. One generated document (ADR 0002: 12 bookmarks, headings on three levels, paragraphs, numbered lists and a table) was commented in Word desktop, and a copy without the protection was commented in Word for the web on SharePoint. Both used a personal Microsoft account. The web copy was shared through SharePoint to make mentions work, and some of the package changes below may come from that sharing rather than from Word for the web. In a second round, the web copy was opened in Word desktop from the synced OneDrive folder, and a reply, a resolve and a reaction were added there. In a third round, the same was done to the same file in Word for the web, and the file was read from the synced folder.

<!-- keimeno: #d5tskrncnm -->
### Protection

- **Word desktop:** the protection for comments (ADR 0030) holds. Typing in the text is refused, and the protection is saved back unchanged.
- **Word for the web:** a protected document opens read-only. Existing comments are visible, but new comments and replies cannot be added, and editing the document is refused with a message that it only works in the desktop app. The copy without the protection can be commented on as usual.

The protection that is always on therefore rules out review in Word for the web.

<!-- keimeno: #9kgxc4tr86 -->
### Bookmarks and anchors

- All 12 `stanza_<id>` bookmarks survive in both, with the same names and positions. Word desktop only reorders their attributes.
- A bookmark covers only the heading paragraph, or the first cell of a table. Paragraphs and list items have no ID and so no bookmark.
- A comment can therefore be mapped by where its range starts: in a heading to that heading, in a paragraph or list item to the section of the heading before it, and in a table cell to the table plus the row and column, counted in the table.
- A comment across sections is normal, not an edge case: both such comments started in one section and ended two or three headings further on.

<!-- keimeno: #at3hfy096q -->
| Comment on | Word desktop | Word for the web |
| --- | --- | --- |
| The title | Inside the bookmark of the heading | Starts inside the bookmark, ends just after it |
| Several sections | From the paragraph after the title to a list item under Decision, Host, past three heading bookmarks | From the heading Context to a paragraph under Decision, Host |
| A list item | In the list item, with no bookmark of its own | The same |
| A table cell | Row 4, column 2, counting the header row; the table bookmark covers only the first cell | Row 2, column 2, the same |

<!-- keimeno: #fmh9vzd4xh -->
### Identity and time of a comment

<!-- keimeno: #3t18m8a6rh -->
| Field | Word desktop | Word for the web | Use for a pull |
| --- | --- | --- | --- |
| `w:id` | Small, with gaps (1, 2, 6, 9); renumbered on every save | Large and random | No |
| `durableId` in `commentsIds.xml`, keyed by the paragraph ID of the comment | Present, and kept when Word desktop saved the web copy | Present | The identity of a comment |
| `w:date` | Local time marked with `Z` | Local time without a zone | No |
| `dateUtc` in `commentsExtensible.xml` | Correct, to the minute; the milliseconds of the web copy are dropped on saving | Correct, to the millisecond | The time of a comment |
| `w15:done` in `commentsExtended.xml` | 0, and 1 once resolved | 0 | The resolved state |

<!-- keimeno: #rd2bqmzvq1 -->
### Replies, resolving and reactions

Seen in the second round, in Word desktop, and the same in the third, in Word for the web:

- **A reply** is a comment of its own, with its own `durableId`, `dateUtc` and comment range around the same text as the comment it answers. It is linked to that comment by `w15:paraIdParent` in `commentsExtended.xml`, which holds the paragraph ID of the parent. A thread is therefore one comment and the replies that name it as their parent.
- **Resolving** sets `w15:done="1"` on the comment. Nothing else changes, and the comment stays in the file.
- **A reaction** (thumbs up) is stored in `commentsExtensible.xml`, in an extension of the comment it is on: `cr:reaction` with a `reactionType` (1 for thumbs up), the time in UTC, and the user by ID, account provider and display name. A reply can have a reaction of its own.

<!-- keimeno: #fqvfvsjcyb -->
### Mentions

- In Word desktop with a personal account, typing `@` does nothing.
- In Word for the web, after sharing the document through SharePoint, a mention works. It is stored in the text of the comment as a `HYPERLINK` field to `mailto:` and the email address of the person, with a bookmark named `_@_<guid>`. `people.xml` lists each author with the account provider and a user ID.
- With a work account the address is probably the work address; this was not checked. Either way, a pull that keeps comments as written would put email addresses and account IDs into Git.

<!-- keimeno: #0z40q3cz65 -->
### Other changes on the way back

- The text is unchanged in both. Word for the web only wrote one apostrophe as a character instead of `&apos;`. There are no tracked changes; Word for the web wrote tracking as explicitly off. The fields in the header and footer are unchanged.
- The web copy gained an empty `docProps/custom.xml`, revision IDs and an explicit `Normal` style, and lost the empty footnote, endnote and web settings parts.
- When Word desktop saved the web copy, the text and all 12 bookmarks were still unchanged, and the mention kept its `mailto:` address. Word desktop removed the empty `docProps/custom.xml` again, restored the empty footnote, endnote and web settings parts, and dropped the setting for tracking.
- The author in the file properties is "Un-named": the exporter does not set it. The last author is set by Word to the display name of whoever saved the file.

<!-- keimeno: #z0e00yn7tq -->
### The synced folder

While the document was open in Word desktop from the OneDrive folder, AutoSave sent the changes to the cloud, and the file in the local folder stayed as it was. It was only updated after the document was closed and the OneDrive client had synced it. A pull from the synced folder can therefore read an older version than the reviewers see, without any sign of it.

Changes made in Word for the web reached the local folder in about a minute, with nothing to close. That file looked like a save by Word desktop (small `w:id` values, `w:date` marked with `Z`, times to the minute, the empty parts present), while the copy from "Download a copy" in the first round had random `w:id` values and milliseconds. The form of the file depends on how it leaves the cloud, not on the Word that was used, so a pull must read both forms.

<!-- keimeno: #4ggxk18qv1 -->
### Found on the way

`stanza build` stops with an unhandled `EBUSY` error when one of the output files is open in Word, which is the normal state during a review. It should report the file and write the others.

<!-- keimeno: #58taz2p4xz -->
### Stamp and embedded source

Checked on 2026-11-22 for item 138 and ADR 0084. The same document was built with a trial stamp added by hand: four custom file properties (`stanza-document`, `stanza-commit`, `stanza-dirty`, `stanza-content-hash`) and a custom XML part in the namespace `urn:stanza:source:1` holding the source text, linked from the main document. It was commented and saved in Word desktop, then uploaded to OneDrive, commented in Word for the web and read from the synced folder.

- **Custom file properties** survive both, with the same names and values.
- **The custom XML part** survives both, with its relationship, its attributes and its text.
- **Line endings:** Word desktop wrote every line break in the text of the part as `\r\n`. Word for the web kept the part as it was. With line endings normalised to `\n`, the text is identical to the source.
- The upload got a new name in OneDrive ("0002-stamp-test 1.docx"), which again shows that the file name says nothing about the document.

<!-- keimeno: #qp4dcscect -->
### Consequences

- ADR 0030 needs revising: the protection cannot be on for a document that goes to SharePoint. The pull of item 140 then has to be the guard, since it already reports changed text and tracked changes.
- Item 138: custom file properties and a custom XML part written by Stanza survive Word desktop, Word for the web and OneDrive, so the stamp and the embedded source of ADR 0084 work. The content hash is computed over the text with line endings normalised to `\n`, and the text read back is normalised the same way.
- Item 140: a comment is identified by its `durableId` and timed by `dateUtc`; it is mapped by the start of its range, with the sections it crosses reported; a table cell is given by row and column; a mention keeps the display name only, never the address. Replies are grouped under their comment by `w15:paraIdParent`, and the resolved state comes from `w15:done`. A reaction keeps at most its type and display name, never the user ID. Whether paragraphs and list items need finer anchors than their section, for example by storing the commented text, is for the ADR of item 140.
- Items 134 and 140: a file in the synced folder can be older than the copy in the cloud. The pull should at least show the time the file was last saved (from the file properties), so that the author can see when it is behind.

<!-- keimeno: #931ks3q31x -->
### Not yet tested

- How long the synced folder lags behind while a document stays open in Word desktop.
- Updating the table of contents under the protection: the document had no table of contents.
- A work tenant: sharing for review only, mentions, and whether sharing changes the package.

<!-- keimeno: #njxvxwr1tv -->
## Cover corpus

Backlog item 224, 2026-11-25. The covers of Word's own gallery, 16 in `Document Parts\1033\16\Built-In Building Blocks.dotx` and 3 in the downloaded Element and Insight building blocks, were inserted by Word into new documents and exported to PDF, and their XML was read. The imec template was not available; public imec documents built on `imec Ghent_normal_master.dotx` have no separate cover, with the logo, page numbers and rules anchored in odd and even headers and footers. No file of Microsoft or imec is kept in the repository.

<!-- keimeno: #swedr2kf20 -->
### How they are built

- 14 of the 16 gallery covers are text boxes and shapes anchored to the page. Sideline is two tables; Integral, Element and the two Insight covers combine a table with anchored shapes and pictures.
- Every cover holds its values in content controls bound to document properties: the title, the subject (shown as the subtitle), the author, and some of the abstract, the publish date, the company, the company address, the company e-mail and the category (shown as a course title).
- Decoration is drawn: rectangles and bars filled with a theme color, gradients, diagonal lines, curves, facets and ornaments, and photographs.

<!-- keimeno: #ks4d22d0cw -->
### What each needs

Grid means rows and columns with areas (item 225), color means area backgrounds and full-bleed margins (item 226), and picture means a full-page background image (item 227). "Now" is what the rows of ADR 0089 give: R is reproduced, A is approximated with a part left out or simplified.

<!-- keimeno: #g8eag962cr .table-grid widths="18 44 20 9 9" -->
| Cover | What it looks like | Needs | Now | 225 to 227 |
| --- | --- | --- | --- | --- |
| Austin | A narrow card with a border right of centre, a dark block with the abstract, title, subtitle and author; a gradient behind | grid, color, picture | A | A (no card border) |
| Banded | A band at the top, the title centred, a large band at the bottom with the author and company | color | A | R |
| Element | A dark band low on the page with a colored strip on the left, the title, author, course and date in white | grid, color | A | R |
| Facet | Facets across the top, the title, subtitle, abstract and author on the right below | picture | A | R |
| Filigree | Centred, with ornaments above and below the title and rules around it, the date and company at the bottom | rows, images, thin rows as rules | A | R |
| Grid | Two full-height colored columns, the title and abstract in the wide one, the subtitle in the narrow one | grid, color | A | R |
| Insight 1 and 2 | A photograph across the top, a colored band with the title and subtitle, a strip at the bottom with three values left, centre and right | grid, color, image | A | R |
| Integral | Two columns with a vertical rule between: a photograph, the title and subtitle on the left, the abstract and author on the right | grid, color (the rule), image | A | R |
| Ion (Dark) | A dark gradient block with a curved lower edge and the title, a tab with the year at the top right | grid, color, picture | A | R |
| Ion (Light) | A tab with the year at the top right, the title, subtitle and author below the middle | grid, color | A | R |
| Motion | A colored band down the right with the year, the title on a black band that crosses it, a photograph | grid, color, image, overlap | A | A (no overlap) |
| Retrospect | The title with a rule under it, a colored band at the bottom with a thin strip on top and the author and company | color, thin rows as rules | A | R |
| Semaphore | A colored strip down the left, the date at the top right, the title, subtitle and author at the bottom right | grid, color | A | R |
| Sideline | A rule beside the company, title and subtitle, the author and date at the bottom | grid, color (the rule) | A | R |
| Slice (Dark) | A gradient over the whole page with diagonal lines, the title and subtitle at the bottom left | picture | A | R |
| Slice (Light) | The title and subtitle at the top, diagonal lines, the school and course at the bottom right | picture | A | R |
| ViewMaster | A black page with a grey strip on the left, the title, subtitle, author and company in white | grid, color | A | R |
| Whisp | A dark strip down the left, a tab with the date, curves at the bottom, the title and author on the right | grid, color, picture | A | R |

<!-- keimeno: #nyw1why7k0 -->
### Findings

- **Placement already works.** With the rows of ADR 0089 the text of every cover can be put where it is, with the alignment of its paragraph styles; what is missing is color and decoration. All 19 are recognisable only with color.
- **Grid and color reach 11 of 19,** and approximate the other 8. **With the background image, 18 of 19** are reproduced; Motion stays approximate, since its title band crosses the other parts.
- **Rules are thin rows or columns with a color,** as Word's own covers draw them with filled rectangles: Filigree, Retrospect, Sideline and Integral need no paragraph or cell borders.
- **A strip of three values,** left, centre and right (Insight), is a row of three columns.
- **Gradients and curved or slanted shapes** (Austin, Ion Dark, Facet, the Slices, Whisp) are a background image; a solid color is the fallback.
- **Text that is long,** such as the abstract on 4 covers, sits in rows of fixed height, so the diagnostic for text that does not fit (item 231) matters.
- **Not needed by any of the 19:** rotated text, several tables in one area, overlapping areas (except Motion) and a second cover page.
- **For the import (items 223 and 229):** the content controls map to tokens by their binding: title to `title`, subject to `field:subtitle`, author to `authors`, and the others to fields named after the property (`field:abstract`, `field:publish-date`, `field:company`, `field:company-address`, `field:company-email`, `field:category`). Anchored text boxes are the common case, not the exception.
- **The corpus leans to design:** corporate templates, such as the controlled-document covers of the policy corpus above, are more often a logo, a title and a table, which the rows already reproduce. The imec template is still to be checked when it is available.

<!-- keimeno: #kz2g1021m2 -->
## Figures and captions in Word

Backlog item 219, on 2026-11-28, with Word for Microsoft 365 on Windows (desktop). A DOCX written with the `docx` library: A4, margins of 72 pt, so a text area of 451.3 by 697.9 pt, and body lines of exactly 14 pt, so that where each block lands is known. Each image is an inline picture in a centred paragraph of its own, with the caption as the next paragraph. Word paginated the file (`Repaginate`) and gave the page of each paragraph and the size of each picture through COM; nothing was exported to PDF.

<!-- keimeno: #xw4c906q9p -->
| Case | Result |
| --- | --- |
| Full width (451.3 by 300.9 pt) and half width, at the top of a page | Image and caption on the same page; Word keeps the given size. |
| The image fits at the bottom of a page and its caption does not, no keep-with-next | The image stays, the caption goes alone to the next page. |
| The same, keep-with-next on the image paragraph | Image and caption go to the next page together. |
| A caption of 16 lines with keep-lines, and keep-with-next on the image | Kept together on the next page. |
| A picture taller than the text area (451.3 by 902.6 pt) | Word does not scale it: it fills a page of its own at its full size, and the caption goes to the next. |
| A picture as tall as the text area minus one caption line (683.9 pt), default or single line spacing | Fits on one page with its caption. |
| The same picture 1 pt and 3 pt taller | The caption goes alone to the next page. |

Findings:

- **Keep-with-next on the image paragraph, keep-lines on the caption** keep a figure and its whole caption on one page, as long as both fit on a page. No pagination engine is needed for that.
- **The limit is exact.** An inline picture needs no room beyond its own height, with single or the default line spacing. A figure fits when the picture's height plus the caption's lines and the spacing of both paragraphs is at most the height of the text area. One point more and Word separates them.
- **Word never scales a picture down.** The exporter has to: the height of the picture is at most the height of the text area minus the caption. The caption's lines are not known before Word lays them out, so they are estimated, as the cover text of ADR 0099 is (a character as half the font size), with room to spare; a figure that cannot fit even when scaled down far is a diagnostic.
- **Width:** full means the width of the text area of the page template, half means half of it; Word keeps both as given.
- **Line spacing:** an image paragraph with exact line spacing would cut the picture off to that line, so the figure style must not set an exact line height. This was not tried, it is how Word draws an exact line.

Not tested: Word for the web, Word for Mac and LibreOffice; pictures larger than a page in Word for the web; captions that use Word's own Caption style and SEQ fields, which Stanza does not use (the vision computes the numbers).

<!-- keimeno: #me675y6gzp -->
## Record types and views

Backlog item 279, on 2026-12-04, against the note `data-model`. A candidate `stanza.yaml` with five record types, one document type and a catalogue of six sets: this repository's backlog (254 items, open and done) as a YAML file that Stanza owns, a risk register as a typed table in a document, a CSV file, a CSV file written with a Dutch locale, a JSON file, and the 106 ADRs of this repository as documents of the type `adr`. One document holds five views, one of each set but the Dutch CSV, as `stanza-view` blocks with YAML in them, each with fields, a filter on a choice field and a sort. A throwaway reader built on the `format` package read them, checked each set against its type and drew the views. The made-up data has names and values of no real organisation. The reader and the files stayed outside the tree.

<!-- keimeno: #245k0eeyjf -->
| Set | Records | What the checks found |
| --- | --- | --- |
| Backlog, YAML | 254 | Nothing. The 28 items that depend on others name existing items. The next number by sequence is 282. |
| Risk register, table | 5 | A row without a key, a duplicate key, `Medium` for `medium`; and a warning that `type` is no annotation key. |
| CSV | 5 | `Urban` for `urban`. |
| CSV, Dutch locale | 4 | Read with `;` and `,` for decimals, given in the catalogue. Every `month` (`2026-01`) is no date; one region (`Ashby`) matches no region by name. |
| JSON | 4 | A nested `address`, a date written `15-03-2022`, a list written as one string, a duplicate ID. |
| ADRs | 106 | Two references to items 38 and 39, which no longer exist; the sections below. |

Findings:

- **The model holds.** Records, types, keys, a catalogue and views read all six sets, and every check found what was planted. Nothing needed a record inside a record, except the `address` of the JSON file.
- **The keys work as the note has them.** A key field found the duplicates in the table and the JSON file. Numbering in sequence works across the open and the done items (282) and across the ADRs (0108), but it reads the whole collection, which for the backlog is two files today. The ADRs have a gap at 0087; a sequence must allow gaps.
- **A read-only file can have a key field.** The regions have no key column, but the region's name is unique. If the type names it as its key, the sales can refer to a region by name, which the reader did; that finds `Ashby` and is not fragile as a place is. A record is known by its place only when its type has no key field at all.
- **Values in files that Stanza does not own come as their tool writes them.** The Dutch CSV needs a delimiter and a decimal comma, given per file in the catalogue; the canonical form holds only for files Stanza writes. A month (`2026-01`) is common and is no date: the field types need a month, or a date that may leave out the day.
- **Choices are matched exactly,** so `Urban` and `Medium` are diagnostics. That is right for the model, and `format` can offer the fix in a file that Stanza owns.
- **Nested JSON** needs either a diagnostic, as now, or a field that names a path into the record (`address.city`). The path can wait until a real file needs it.
- **Long text does not fit a pipe table.** The backlog as a typed pipe table has lines of up to 2,354 characters; as YAML its lines are at most 82. A collection with rich text of more than a line wants a `stanza-table` (ADR 0048), a data file, or a document per record, as weftwork has it. Item 158 has to choose; the YAML file loses the look of the Markdown on GitHub.
- **The backlog items have no title.** Each text starts with a phrase before a colon that works as one, and a view of the backlog shows the first 50 characters of the text. A `title` field would make the views readable.
- **The built-in metadata are fields of every document type.** The reader reported `title` as an unknown field of all 106 ADRs: `title`, `authors` and the others of ADR 0007 must be part of every document type without being declared.
- **The ADR's data is in its prose today.** The number is in the file name and the title (`ADR 0058: …`), and the status, the backlog items and the date of the decision are in the `Status:` line: 105 accepted and one proposed, 23 that name items, 18 with a date. Moving them to the front matter takes one migration; the `Status:` line can stay as prose, without the values.
- **The rules of the sections are too strict as written.** Required Context, Decision and Consequences are missing in 6 ADRs (0058 has no Decision; 0077 to 0082 are short). Prose and lists mix: 3 Contexts have a list, 6 Consequences have prose. 11 ADRs have sections the type does not name (Format, Order of work, Findings, Open points). So a section's content is better described as text (paragraphs and lists) or as one of table, form, code, figure; and a document type allows other sections between its own unless it says otherwise.
- **The references found real errors.** ADR 0084 names items 38 and 39, which were merged into items 140 and 141 and are in neither backlog file.
- **The project file and the annotation need new keys.** `parseProject` refuses `record-types`, `document-types` and `data`, and the annotation warns about `type`. Both are additions to the format, for the ADR of item 207. The note's example `type: decision` should read `type="decision"`, as other annotation attributes are written.
- **A view fits a block that the dialect has.** A fenced `stanza-view` block with YAML in it is read as a stanza block already, with an ID before it; GitHub shows the YAML. Fields, a filter on a choice and a sort covered all five views. A sort on a choice field uses the order of its values (low, medium, high), not the alphabet.

Not tried: editing any of it, a view in DOCX, a form, a document per record, a set made of two files, and references from a document to a record by its key.

<!-- keimeno: #bvc0de62tj -->
## Notes and numbers in Word

Backlog items 420 and 431, tests T-22 and T-23 of the acceptance test of 0.7.0, on 2026-12-18, looked at by the product owner. Three DOCX files written with the `docx` library by `scripts/spike-samples.mjs`: notes as a table of one cell, notes as paragraphs with a border on the left and shading, and numbers padded with figure spaces in four forms and four fonts.

Findings:

- **A table of one cell is the frame.** It looked right: the border all round, the background filling the frame, the label and the text inside it with padding.
- **Paragraphs with a border and shading do not make a frame.** The shading covers only the text column, from the left indent, while the border is drawn in the indent, so a white strip is left between the bar and the background. The note also ends with no space before the next paragraph. Both could be worked around with more properties, but the table needs none of that.
- **Numbers padded with figure spaces lined up** on their decimal marks and their units, right-aligned, in the file looked at.

So the exporter of B-420 writes a note as a table of one cell in a table style of its own, with its row kept whole, as ADR 0157 allows, and B-431 can go on to an ADR with the figure-space padding.

Not yet tested: which of Word desktop, Word online and LibreOffice each finding holds in, a note that crosses a page (the row is kept whole, so a note longer than a page is the open case), a screen reader, and the four variants and fonts of T-23 one by one.

The numbers of T-23 in Word desktop, Word online and LibreOffice, looked at by the product owner on 2026-12-18 and measured in screenshots of each:

- **Word desktop lines up every form with figure spaces**, in all four fonts, within 2 pixels as measured in a screenshot; so does the PDF that Word online makes.
- **The editor of Word online moves the row that has no padding.** In "figure spaces, then the unit" and "figure spaces at the end", 0.125, the only value with the longest fraction, sits 6 to 9 pixels to the right of the others, so its decimal mark does not line up; the rows with padding line up with each other. The unit moves with it.
- **Padding before a zero-width no-break space lines up in Word online too**: the decimal marks are within 2 pixels in Calibri and on the same pixel in Aptos and Arial, with the whole numbers ending just before them.
- **No-break spaces in place of figure spaces do not line up** anywhere, as expected: they are narrower than a figure.
- **Figures of one width and the two spaces are there** in Calibri, Aptos and Arial, and in Cambria, which LibreOffice showed.
- **LibreOffice lines up the three forms with figure spaces**, in all four fonts: the decimal marks are within 2 pixels in Calibri and on the same pixel in the others, measured in a screenshot of the product owner. No-break spaces do not line up there either. LibreOffice draws them as grey boxes on the screen, its field shading of no-break spaces, which does not print.
- **With the unit after it, that form still lines up in Word online**, the fifth variant of `scripts/spike-samples.mjs`: the decimal marks within 2 pixels in Calibri and on the same pixel in Aptos and Arial, and the units end together. Word online's Editor underlines some of the padded values in blue, as a check of spacing; it changes nothing in the file and does not print.

So a value is written as its digits, its padding, a zero-width no-break space, and then the unit if it has one, in every row: the one form that lines up in Word desktop, Word online and LibreOffice. Not yet seen: the form with the unit in Word desktop and LibreOffice, which line up every form with figure spaces, and a screen reader.

<!-- keimeno: #f9mk010srd -->
## Parts of a document

Backlog item 127, 2026-12-25. A look at what people expect of a preface, a main text and appendices, from a style guide, the documentation of other tools and questions on the forums of Word. It is a small sample, read on the web, with no interviews.

**What a report has.** The [guide of NREL](https://www.nrel.gov/comm-standards/editorial/front-matter-and-back-matter), an American research laboratory, has front matter (title page, foreword, preface, summary, table of contents, lists of figures), the body, and back matter (glossary, references, appendices). [Its pages](https://www.nrel.gov/comm-standards/editorial/pagination) are i, ii, iii in the front matter and start again at 1 in the body. The pages of appendices run on, or are A-1, A-2, B-1.

**What other tools do.**

- [LaTeX](https://tug.org/pipermail/latexrefman-commits/2018q2/000640.html) has a command where each part starts. The front matter has Roman page numbers and chapters without numbers, the main matter starts again at 1, the back matter has no chapter numbers, and after `\appendix` the chapters are Appendix A and B.
- [Asciidoctor](https://docs.asciidoctor.org/asciidoc/latest/sections/appendix/) has the style `appendix` on each section. The word before the letter can be changed or left out, and the sections inside are A.1 and A.2.
- [Quarto](https://quarto.org/docs/books/book-structure.html) lists the files of a book that are appendices, and numbers them with letters. A preface is a chapter with the class `unnumbered`.

**What goes wrong in Word.**

- [The headings of an appendix](https://learn.microsoft.com/en-us/answers/questions/4938302/appendix-heading-numbering): people use the heading levels 6 and 7 for A and A.1, since one list of levels has one scheme, and then set up the table of contents for them.
- [The captions in an appendix](https://learn.microsoft.com/en-us/answers/questions/5284009/how-to-number-captions-in-the-appendix) take the number of the last chapter. The accepted answer is a heading style of its own, with fields typed by hand and kept as a building block.
- [Page numbers per section](https://techcommunity.microsoft.com/discussions/word/page-numbering-a-document-in-word/3471128): people cannot see where a section starts, nor which headers are linked to the section before.

So people think in parts with a name, which decide the numbers of all that is in them. In Word they build a part from sections, lists and fields, and have to keep those in step. ADR 0190 names the parts in the stylesheet and starts one with a break.

<!-- keimeno: #57a2gam1w3 -->
## Long tables with groups in Word

Backlog item 205, 2026-12-24. Five files with long tables, four of them of 106 records in five groups, one of them longer than a page, written with the `docx` library by `scripts/spike-samples.mjs`: a group row across the table above each group, or the group in one merged cell beside its rows, each with and without "keep with next". The fifth has groups of one record, so that a group row falls on the last line of a page. All have a repeated header row, rows kept whole (ADR 0012) and a last row for a total.

Seen in LibreOffice 24.2:

- **The header row repeats** on every page in every form, also where a merged cell crosses the page.
- **A merged cell crosses a page without harm.** Its border is drawn on both pages and no row is lost or split. Rows are kept whole one by one; a merged cell does not make its rows one block.
- **The name of the group is only on its first page.** On the next pages the merged cell is empty, so a group of three pages has two pages that do not say which group they show. No property of a merged cell repeats its text.
- **"Keep with next" on the rows of a merged group** moves a group that fits on a page to the next page whole. That leaves up to half a page empty here. A group longer than a page starts on a new page and breaks as before.
- **A group row can be left alone at the bottom of a page.** "Keep with next" on its paragraph prevents it: the group row then goes to the next page with its first record.
- **A group row does not repeat** on the next page of its group either.
- **A last row that spans columns** is drawn as any other row.

Seen in Word by the product owner, 25-12-2026, in a document that Stanza built with the groups of ADR 0184, with 108 parts in five groups and 60 groups of one record:

- **Word agrees with LibreOffice.** The header row repeats on every page, with group rows and with merged cells. No group row is the last row of a page. A merged cell that goes on to the next page looks right.
- **The empty merged cell on the next pages is acceptable**, though a repeated name would be nicer. Word has no property for it, and a build cannot write the name again itself, since only Word knows where a page ends.
- **Group rows and a total row in a table written by hand** look as they should.

So group rows need one property, "keep with next", and merged cells suit groups that are short. Not noted: whether it was Word desktop or Word online. Not yet tried: a screen reader.

<!-- keimeno: #9617wmyx9q -->
## PDF with Typst

Backlog item 159, 2026-12-25. A small report was compiled with `typst-ts-web-compiler` 0.7.0, which holds Typst 0.14.2 as WebAssembly, in Node, with the font files given to it: a table of contents, a heading, a table of 60 rows, a header, a footer with "Page 1 of 2", and an SVG.

- **The same input gives the same bytes,** in two runs some seconds apart, with the date set in the source. The ID of the file is made from its content.
- **The header row of the table repeats** on the next page, and the page numbers in the table of contents and the footer are right without a second step.
- **The fonts are embedded,** also in the SVG, and the PDF is tagged by default.
- **Time and size:** about 0.3 seconds for loading two compilers and building twice. The module is 28 MB, 10.8 MB compressed with gzip.

Not tried: covers, cell styles, notes, exact line heights, a font that is missing, a long document, and the PDF in a screen reader.

<!-- keimeno: #cy11v0sen3 -->
## Charts

Backlog item 185, 2026-12-25 and 2026-12-26.

**What Word shows.** Two files were looked at by the product owner. The first had a chart as SVG, with a grey picture with a message beside it. The second had the same chart twice, with a PNG of it beside the SVG and with an EMF.

- **Word desktop draws the SVG,** and its text looks good. LibreOffice 24.2 does too.
- **Word online shows the picture beside the SVG,** so in the first file its reader saw only the message. The diagrams of ADR 0104 have a real PNG there already.
- **Both the PNG and the EMF work well** in the second file.

Not seen in Word for Mac.

**Packages.** One bar chart of two series was drawn in Node, with no browser. The sizes are of a minified bundle with what the chart needs, and compressed with gzip.

<!-- keimeno: #gxncp48rdm -->
| Package | Without a page | Same bytes at each run | Size | Compressed |
| --- | --- | --- | --- | --- |
| ECharts 6.1.0 | Yes | Yes | 563 kB | 194 kB |
| Vega-Lite 6.5.0 with Vega 6.4.5 | Yes | Yes | 806 kB | 286 kB |
| Observable Plot 0.6.19 | No, with linkedom | Yes | 750 kB | 254 kB |
| Plotly 4.4.0, basic bundle | No, with jsdom and made-up text sizes | No | 1206 kB | 405 kB |

- **ECharts numbers its names on** from one chart to the next in the same process, so the second drawing of a chart differs from the first until the names are numbered again.
- **Plotly in jsdom** drew the bars, but cut off the legend and left a third of the height empty, since it had no real text sizes. Its size above is without jsdom.
- **ECharts to EMF:** a bar, a line and a scatter chart were drawn through a canvas that writes EMF records, in 27 dense lines, and LibreOffice shows them as the SVG. With each letter taken as half the font size, gaps showed between the letters; the file that the product owner saw had the real widths.
- **resvg to PNG:** version 0.46 built to WebAssembly is 1.7 MB, 0.64 MB compressed, takes about 0.05 seconds for a chart and gives the same bytes twice. All it is built from has a permissive licence. The npm package `@resvg/resvg-wasm` is an older version under MPL-2.0.

Not tried: long labels, many series, dates on an axis, and whether Windows and Linux give the same bytes.
