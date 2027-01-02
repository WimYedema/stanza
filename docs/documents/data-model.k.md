---
keimeno-format: 1
title: "Data in Stanza: records, types and views"
---

<!-- keimeno: #1rrhtazt2d -->
# Data in Stanza: records, types and views

<!-- keimeno: #p6hkv7tc3b -->
## Purpose

Tables and forms need a model of data before either is designed. This note sets that model: what a record is, what its type is, and where its values live. How a document shows records is a separate problem, the view, and the note keeps the two apart. Document metadata is the first case of it. Weftwork, a tool that keeps stories, tasks and decisions, is the first other user of it.

This note is not an ADR. It names the decisions made so far and the questions that are still open, and it orders the work. The ADRs that follow decide the details.

<!-- keimeno: #0tve7k5t03 -->
## Decisions so far

Decided with the product owner on 2026-12-04. Each is described in the section named.

- A form is one record; a table is several. Both can be shown as a table (The model).
- Most tables are not data. A table is a collection only when it is given a record type (The model).
- Stanza owns the formats. Weftwork is a user of Stanza, through a library: the `core`, `format` and `project` packages. It may treat as read-only what Stanza writes (Other users).
- Record types are written in Stanza's own YAML, grown from `metadata-fields` (ADR 0007), in `keimeno.yaml` or each in a file of its own, `types/<name>.yaml`, where Stanza writes the types it makes (ADR 0151) (The model).
- A field can be rich text, also in a grid (The model).
- Values are stored in one canonical form; the view formats them. Looks belong to the view and the stylesheet, not to the type (The model).
- Every record has a key: a key field of the type, which can be numbered in sequence, or a key that Stanza assigns. A reference by place to a record of a read-only file is warned about (Keys).
- The key of a row of a table is a column (Keys). A reference to a row names its table and its key, `#<table ID>/<key>` (ADR 0121).
- The project has a catalogue: one place that names each set of data, its source and its record type (The catalogue).
- A document type can require sections. A section's rule says which heading is there, the kind of content and typed content; counts and limits wait (Document types).
- The model and the view are separate. Views start simple: select and order columns, filter by a choice field, sort. This reverses item 207, which kept filters out of Stanza (Views).
- Data is edited at its source only, as a reference to metadata is today. Editing through a view comes later (Views).
- Nested records, such as a record that holds a table of records, are out for now (The model).
- A data editor shows the catalogue and the record types. Views are defined in the document editor (Editors).
- A collection of long or many-field records lives in a data file (YAML or JSON), in a file per record, or in a structured Markdown form; a pipe table is for short records, since a long or wide one is not readable on GitHub either (Where the values live).
- Existing documents are brought in line with a document type when it is made: the ADRs get the fields of their type. Sections that a type does not name are allowed (Document types).
- A view's rows are written into the file under its definition, as what the view gave when the file was last formatted or saved; the definition stays the truth (Views, ADR 0120).
- A table's record type is named in the annotation before it (The catalogue).
- A document says its type in a front matter field (Document types).
- A number in sequence is a field in the front matter, and the file name carries it too (Keys).
- Stanza writes only Stanza files; a data file is read-only unless `keimeno.yaml` gives it to Stanza (Where the values live).
- A change to a record type gives diagnostics first (Editors).

<!-- keimeno: #xvn6kw8trm -->
## The model

<!-- keimeno: #2vdtbarn5s -->
### Records and types

- A **record** is one entry: a value for each of its fields.
- A **record type** says which fields a record has. Each field has a name, a label and a type, and can be required.
- A **collection** is an ordered set of records of one type.

A table is a collection only when it is given a record type. A table without one stays an ordinary table, as all tables are today, and nothing in this note changes it.

The types of a field:

<!-- keimeno: #q0nrrkgtmz -->
| Type | Holds | Stored as |
| --- | --- | --- |
| text | One line of plain text. | The text. |
| rich text | Paragraphs and lists, as a table cell holds them (ADR 0048). | Markdown, as in a cell. |
| number | A number. | Digits with a point for decimals, `1234.5`, whatever the locale. |
| choice | One of a list of values. | The value. |
| date | A date, never the clock; a field can allow a month without the day. | `YYYY-MM-DD`, or `YYYY-MM` for a month. |
| yes/no | True or false. | `yes` or `no`. |
| reference | A reference to a block or a record in the project (ADR 0068, item 175). | The key of the record or the ID of the block. |
| list | A list of one of the simple types above. | As each value is stored. |

A value is stored in one canonical form, so that the file means the same in every locale and to every tool that reads it. That holds for the files Stanza writes. A data file that another tool writes comes in that tool's form, so its entry in the catalogue can say how to read it, such as the delimiter of a CSV file and a decimal comma. A view formats it: a number as the project's locale writes it, a date in the format of the document. In the same way, the look of a choice belongs to the view and the stylesheet: a view can give each value a semantic cell style (item 99), but the type only lists the values.

A field holds a value or a list of values, never a record. A record that holds a table of records, such as an ADR with a table of its options, is out for now. Such a table can be a collection of its own.

The project metadata fields of ADR 0007 are a small case of this: a field there is text (`string`) or a list, and can be required.

<!-- keimeno: #5msr6zvrd0 -->
### Keys

Every record has a key, so that it can be found, referred to (item 175) and kept apart from the others when the order changes. A key is stable: it does not change when a record is moved, sorted, or its file renamed.

- A record type may name a field as its key. Its values must be unique in the collection, and a missing or duplicate key is a diagnostic. A weftwork ID would be such a field.
- A key field can be numbered in sequence, with a pattern such as `0000` or `S-0`. A new record takes the highest number in the collection plus one: the number comes from the data, never the clock. Two branches can take the same number; when they are merged the duplicate is a diagnostic and one is renumbered by hand. The ADRs are such a collection.
- When the records of a sequence are documents, the number is a field in the front matter, and Stanza also puts it in the name of a new file (`0107-slug`), so that the file shows its record on GitHub too. The field is the key: a check warns when the file name and the field differ. This assumes Stanza makes the new records; `docs:fix` adds the field to the existing ADRs once.
- When the type names no key field, Stanza gives each record a key of its own, as it gives a block its ID (ADR 0024): random, stable, and written with the record.
- A data file that Stanza does not write cannot be given keys of Stanza's own. Its type can still name a key field, such as a unique name; only when it names none are its records known by their place in the file, which changes when the file is sorted. A reference to such a record by its place is warned about.

Where the key is written, when the type names no key field:

<!-- keimeno: #rq3x9e7nbr -->
| Place | The key |
| --- | --- |
| The front matter of a document | A field `key` in the front matter, filled by Stanza. |
| A form | The ID of the form's block, in the annotation before it (ADR 0024). |
| A row of a table | A column `key`, filled by Stanza. |
| A CSV file | A column `key`. |
| A JSON or YAML file | A property `key` of each record. |
| A data file that Stanza does not write | Its place, warned about when referred to; a key field is better (spike 279). |

A column keeps the key with its row when another tool sorts the rows, survives a round trip through a spreadsheet, and is plain to read in Git. It shows where Stanza does not draw the document, such as on GitHub; a view of Stanza's leaves it out unless asked.

<!-- keimeno: #0c8h0a4s86 -->
### Where the values live

<!-- keimeno: #wa908sds9m -->
| Place | Holds | Edited |
| --- | --- | --- |
| The front matter of a document | The document's own record: its metadata | In the document |
| A table of a record type in a document | A collection, one record per row | In the document |
| A form in a document | One record | In the document |
| A data file in the project (CSV, JSON, YAML) | A collection | In the file, never through a document that shows it |

By default Stanza writes only Stanza files: its documents and `keimeno.yaml`. A data file is read-only, and its records are known by their place. Later `keimeno.yaml` can give a data file to Stanza explicitly; only then does Stanza write it, and give its records keys.

A data file is read when the project is loaded or built, and Stanza runs no code to get it. A CSV file has no types, so the record type says how each column is read. The build stays deterministic and offline.

Which place suits a collection depends on its records. Short records with few fields read well as a table in a document. Records with long text or many fields do not: a long or wide pipe table is not readable in the file nor on GitHub, so they live in a data file (YAML or JSON), in a file per record, as weftwork keeps its records, or in a structured Markdown form.

Data kept in a document is written in a plain form: one row per record, every field, in the order of the collection. That form is what Git diffs and what other tools read, and it is where the data is edited.

<!-- keimeno: #xz4622dsqn -->
## The catalogue

The project names its sets of data in one place, for now in `keimeno.yaml` beside the record types. Each entry has a name, its source and, for a data file or a document type, its record type. A source is one of:

- a table or a form in a document, found by the ID of its block. Its record type is named in the annotation before it (`<!-- keimeno: #id type="decision" -->`), so that the type travels with the table when it is copied; the catalogue reads it from there;
- a data file in the project;
- the documents of a document type, each one record of its metadata.

A view names a set from the catalogue, not a file, so a set can move without its views changing. The catalogue is also where checks start: each set is checked against its type.

<!-- keimeno: #gc2h6xcmfv -->
## Document types

The metadata of a document is its own record, and `metadata-fields` in `keimeno.yaml` is the record type of the project's documents. A document says its type in a field of its front matter (`type: adr`), plain in the file and unchanged when the file moves. A **document type** (item 148, ADR 0109) is one kind of document, such as an ADR or a policy. It names the record type of its metadata, defined once under `record-types`, and adds the sections that kind requires. Every document also has the built-in fields of ADR 0007 (`title`, `authors` and the others) without declaring them.

A document type can require sections, in order, and allows sections it does not name between them. A section is a heading of a given text and level. Its rule says what it may hold:

- the kind of content: text (paragraphs and lists), a table, a form, code, a figure;
- or typed content: a table or a form of a given record type, or a list whose items are records.

Counts and limits, such as at least one item or no subsections, wait until a document needs them. A section that is missing or out of order, and content that breaks its rule, are diagnostics. A document still loads, as it does with a missing field (ADR 0007). Documents written before their type are brought in line once it is made: the ADRs of this repository, for example, get their number, status, backlog items and date in the front matter, where today they are in the file name and the `Status:` line.

<!-- keimeno: #vgtkxz7wqt -->
## Views

A view is how a document shows records. It is not part of the data: the same set can have several views, and a view never changes what the records are. Every view names its source, a set from the catalogue. A list of the ADRs is a view of the documents of the type ADR.

The two plain views are a **grid** for several records and **key-value** for one. A form is shown as key-value, and a collection as a grid. The labels and values on a cover or a title block (ADRs 0089, 0090) are already a key-value view of the document's metadata.

The file holds the definition of the view, and under it the rows it gave when the file was last formatted or saved, as a table marked `written` (ADR 0120, which reverses ADR 0111 on this). The data still has one place: the written rows are never a source, the editor and the build draw each view from the data, and `stanza format` writes the rows again when the data changes. On GitHub the definition shows and the rows under it; weftwork draws views through the library.

The first views can:

- select the fields to show, and their order;
- filter the records by the value of a choice field;
- sort the records by a field.

Item 207 kept filters out of Stanza; that is reversed. Later a view may spread one record over several rows, merge cells across rows where the values are the same (item 208), or show a group row (item 206). Each step keeps the build deterministic and the view simple to read.

A view is read-only, as a reference to metadata is today: to change a value, the person goes to the source, and the view offers a way there. Editing through a view comes later, for data and for metadata alike. It needs each edit mapped back to a record: a merged cell, for example, stands for several values.

<!-- keimeno: #tnf9qcmg3d -->
## Other users

Stanza owns its formats. Weftwork reads Stanza's documents and data through a library: the `core`, `format` and `project` packages. `core` and `format` have no IO, and `project` reads files through a storage port (ADR 0014); none of them needs the editor. Weftwork may treat as read-only what Stanza writes. Stanza keeps its canonical form and its way of editing (ADRs 0001, 0005): a document is read into the model and written back in one normal form, not edited byte for byte.

Two things are taken from weftwork's design note on Markdown records: required sections with rules, and keys numbered in sequence. Weftwork's own IDs (`S-42`) stay weftwork's: to Stanza they are values of a key field, numbered by a pattern.

<!-- keimeno: #nztpethrvn -->
## Editors

- A **data editor** shows the catalogue and the record types: the sets of data, their sources and their types, and the diagnostics of each, as the style editor shows the stylesheet. It also edits the record types and document types.
- A **view** is defined where it is used, in the document editor. A simple view needs only a source, its columns, a filter and a sort, which fits an inspector. A separate editor for views can wait until views grow.
- When a record type changes, a field renamed, removed or given another type, the data editor first shows as diagnostics what no longer fits. Renaming a field across the data comes later, as a command of the data editor.
- A table of a record type edits like a form: fixed headers or labels, with values that can be edited (item 102).

<!-- keimeno: #4w0cf43xcs -->
## Open questions

None now. The spike (item 279) is there to find the next ones.

<!-- keimeno: #dytrav065r -->
## Order of work

1. Done: a spike (item 279, `spike-findings`, "Record types and views"): the record types of Stanza's own backlog (item 158), a CSV file and a JSON file, and the ADRs as a document type with required sections, written in `keimeno.yaml` with a catalogue; one view of each set; read them and report what does not fit.
1. ADR: record types, keys and the catalogue (item 207, cut again from this note).
1. ADR: document types, with required sections (item 148, and ADR 0007; item 149 later).
1. ADR: views: their source, grid and key-value, columns, filter and sort (item 280; items 99, 204, 206 and 208 later).
1. ADR: data files (item 170; items 181 and 209 later).
1. ADR: forms (item 100; items 101 to 103 cut again from it).
1. A mockup and an ADR: the data editor (item 281).

Then items to build each, as for the style editor.

<!-- keimeno: #vpkzz6z502 -->
## Backlog items this covers

- Record types and the catalogue: 207. Views: 280. The data editor: 281. Typed backlog: 158.
- Forms: 100, 101, 102, 103. Cell styles by value: 99.
- Data files: 170, 181. Revision history from Git: 209.
- Tables: 204, 206, 208, 236. References to rows: 175 (ADR 0121), 322.
- Document types and checks: 148, 149. TODO records: 196.
