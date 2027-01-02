---
keimeno-format: 1
title: "References that show a property"
type: "adr"
decided: "2026-12-24"
items:
  - "B-408"
  - "B-409"
number: "0178"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
  - "export-docx"
  - "vscode"
refines:
  - "0081"
  - "0133"
  - "0121"
  - "0142"
status: "Accepted"
summary: "stanza:title and stanza:field show a value of this document, or with a target the text of a heading or caption or a field of a record, also in another document; shows on a record type says what references to its records show."
topic: "Format and domain"
---

<!-- keimeno: #xv18gp4m7h -->
# References that show a property

B-408. Refines ADR 0081, which decided the values of the document's own metadata in body text and was never built; ADR 0133, for the shape `stanza:<property>[:<name>][:<target>]`; ADR 0121, for the target of a row; and ADR 0142, for what a reference field shows.

<!-- keimeno: #0tpdt7zxcy -->
## Context

A reference shows its number (`stanza:number:<id>`) or the words the author typed. The title of a heading, the owner of a risk and the version of the document are typed as text, and go stale. A reference field in a view shows the title of its record, always: the column Refines of the ADR index cannot show numbers.

<!-- keimeno: #tngz2sgchn -->
## Decision

<!-- keimeno: #d8mk7h8v4y -->
### What a reference can show

<!-- keimeno: #5r8gc5mgj0 -->
| Written | Shows |
| --- | --- |
| `![title](stanza:title)`, `![version](stanza:field:version)` | A value of this document's metadata, with the project's defaults |
| `![title](stanza:title:<id>)` | The text of a heading without its number, or the caption of a figure or table; of a record, its title without its ID |
| `![owner](stanza:field:owner:<id>)` | A field of the record with this heading |
| `![owner](stanza:field:owner:<table>/<key>)` | A field of the record in this row |

- The value is written as a view writes it: dates and lists by the stylesheet, a reference field as what it shows itself. A field of text with paragraphs cannot be shown in a line.
- One with a target is a link to it. The words in brackets name the property and are never shown in its place.
- **The target may be in another document of the project.** A number may not, since each document counts its own; a title or a field does not depend on that, and lists of risks or terms have documents of their own.

<!-- keimeno: #fnt18ze2mx -->
### Where

Everywhere a number reference can be, except in headings and captions: paragraphs, lists and cells. A title that holds a title could go round in a circle; that is B-409, which is left with headings and captions.

<!-- keimeno: #9pt08z23k1 -->
### What is wrong

- A target or a field that is not there is the error `property-reference-unknown`.
- An empty value is the warning `property-reference-empty`, as the sentence around it has a gap. The editor draws the name of the property in grey there.

<!-- keimeno: #cy92v2dz8q -->
### What references to records show

A record type can say `shows: <field>`. A reference field that names one of its records then shows that field, in views, in the rows written into a file and in the DOCX. It is the title when left out, as today.

<!-- keimeno: #1axc92jtp9 -->
### In the editor

- The Reference section of the Properties tab has "Shows" for a reference: Text you typed, Number, Title, or a field by its label. Choosing one changes the reference in place, both ways.
- The list of `@` gets a group "This document" with its title and its filled-in properties.
- The value is drawn as text of the paragraph. The property and its target are on hover.

<!-- keimeno: #js7s06fdzm -->
### Format

A Stanza that does not know these keeps only the words in brackets when it saves. A document that holds one is written as `stanza-format: 3`, which ADR 0176 brought and no release has yet.

<!-- keimeno: #czrbrbp4fh -->
## Consequences

- A document can change on the page when another one changes, as a view does already.
- B-198, values shared by several documents, has its notation.

<!-- keimeno: #11t1magtrp -->
## Alternatives considered

- **Only in this document,** as for numbers. Simpler to check, but the records that text refers to are mostly in a document of their own.
- **A field per view,** `refines.number` in its `fields`. More to write, and two views of one list could differ; it can be added later.
- **Paragraphs only,** as B-408 proposed. Number references are in lists and cells already, by the same code.
