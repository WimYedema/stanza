---
keimeno-format: 1
title: "A table of data becomes sections, and back"
type: "adr"
decided: "2026-12-24"
items:
  - "B-415"
number: "0179"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0176"
  - "0121"
status: "Accepted"
summary: "Turn into sections writes each row of a table of data as a section with properties, and Turn into a table does the reverse; references to the rows follow in the whole project; title=\"<field>\" on a heading names the field its sections have as title."
topic: "Format and domain"
---

<!-- keimeno: #g5t218g1n1 -->
# A table of data becomes sections, and back

B-415. Refines ADR 0176, for a record type without a field `title`, and ADR 0121, whose references to rows follow when a row becomes a section.

<!-- keimeno: #vag3gn6f89 -->
## Context

A list often starts as a table and outgrows it: a cell gets a paragraph, then a list. Rows and sections hold the same records (ADR 0176), so one can be written as the other. Two things stand in the way. The heading of a record is its field `title`, and a type made from a table has the columns of that table, such as Name, and no `title`. And references name a row by its table and key, and a section by its heading.

<!-- keimeno: #ea45c8cjqy -->
## Decision

<!-- keimeno: #p40kd3y97w -->
### The title

`title="<field>"` in the annotation of the heading names the field that the headings below give, as `body` names the one of the text. It is only needed when the type has no field `title`. The type does not change, so other tables of it do not either.

<!-- keimeno: #ygv8svb3n5 -->
### Turn into sections…

In the Properties tab of a table of data, under More. A form says what it does and asks two things: which column is the heading of each section, the first column of text by default, and which is the text under it, the one with paragraphs or else the longest, or none.

- **The heading above** makes the sections records when the table is all that is under it and has no caption. Otherwise the table gets a heading of its own, one level lower, with the caption as its text, or the name of the type.
- **What follows the table** in its section stays before that new heading, or it would become text of the last record. The form says so when there is any.
- **The ID** goes into the heading (ADR 0126). An ID of Stanza's own, which no one sees, becomes the bookmark of the heading.
- A column chosen as the text becomes "Text with paragraphs" in the type. The form says so.

<!-- keimeno: #na0gqf5cay -->
### Turn into a table

In the Properties tab of the heading above such sections, under More. Its sections become one table in their place, after the text under the heading, with the ID, the title, the properties in the order of the type, and the text.

<!-- keimeno: #fr93zbadqz -->
### When it cannot be done

It says which row or section is in the way: an ID that a heading cannot hold, such as "Data store"; a heading that would be deeper than level 6; a section with more text than one paragraph, or with something that a cell cannot hold.

<!-- keimeno: #89p454g9t2 -->
### References

- Every reference to a row becomes one to its heading, and the reverse, in all documents of the project. The words of a reference stay.
- The form says how many references there are and in which other documents. Those are saved. When one has unsaved changes, nothing is done, and it is named.
- The set keeps its name, so views follow. An entry of the catalogue that names the table goes, and the heading gets `set="…"`.
- A message says what changed, with Undo for all files, as in ADR 0177.

<!-- keimeno: #ty3f11rrms -->
## Consequences

- Turning a table into sections and back gives the same records and the same references, not always the same layout: a caption becomes a heading, and stays one.
- - New property and Set up properties… can use a type without `title` too.

<!-- keimeno: #amnw6vsnhh -->
## Alternatives considered

- **Renaming the column's field to `title`.** No new word in the annotation, but it changes a type that other tables, views and data files name.
- **Keeping the ID of the table for references.** A heading has one ID, and the rows need as many as there are.
- **Asking nothing.** The heading of each section is the one thing an author sees at once, and the first column is not always it.
