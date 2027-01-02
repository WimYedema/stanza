---
keimeno-format: 1
title: "Forms"
type: "adr"
decided: "2026-12-04"
items:
  - "B-100"
  - "B-101"
  - "B-102"
number: "0113"
packages:
  - "core"
  - "format"
  - "editor"
status: "Accepted"
summary: "Forms: a two-column table with `form=\"<record type>\"`, one row per field."
topic: "Format and domain"
---

<!-- keimeno: #sg4wvqfnfc -->
# Forms

Backlog item 100, done 2026-12-04; items 101 and 102 build it. From the note `data-model`. Builds on ADR 0108 (record types and keys), ADR 0109 (a section can require a form) and ADR 0111 (the key-value layout). Item 103 is merged into item 102.

<!-- keimeno: #k2a2q1y4px -->
## Context

A form is one record with its fields: the metadata table of a test report, the details of a supplier, a decision record inside a document. People write such a thing today as a two-column table of labels and values, and nothing checks that the labels are right, that a value is allowed, or that a field is filled in.

The note `data-model` makes a form one record of a record type, kept in a document and edited there, shown as key-value: a row per field, the label and the value. A table of a record type holds several records and edits like a form (ADR 0108); a form holds one. ADR 0109 lets a section of a document type require a form (`{ form: story }`), so that a kind of document can carry a record of another kind.

The design of item 100 before the note had a form as a definition of its own in the project, with fields of plain or rich values. With record types, a form needs no definition of its own: it is a record type, written as a form.

<!-- keimeno: #msmymadqxn -->
## Decision

<!-- keimeno: #r585h8bwds -->
### In the file

A form is a table with two columns, a label and a value, and its record type in the annotation with `form=`:

```markdown
<!-- stanza: #f3k8m2x9qa form="supplier" -->
| Name | Kestrel Metals |
| --- | --- |
| Country | Nordland |
| Certified | yes |
| Since | 2019-04-01 |
| Products | sheet, rod |
```

- **One row per field** of the record type, in its declared order, the label in the first column and the value in the second. The first field is the header row of the pipe table, so the file stays a table that GitHub shows; the stylesheet draws it as a row like the others (below).
- **Every field has a row,** also when it has no value, as the plain form of data in a document has it (note `data-model`). An empty value cell is no value.
- **Values** are written in their canonical form (ADR 0108). A form with rich text in more than one line is a `stanza-table` (ADR 0048), whose cells hold paragraphs and lists.
- **The key** of the form's record is the ID of its block, unless the record type names a key field, whose row then holds it.
- **`form=` and `type=`** are kept apart: `type=` makes a table hold several records, one per row (ADR 0108); `form=` makes it hold one, one field per row. A table has one or the other.

A form is a set of one record in the catalogue, by its document and ID (ADR 0108), and a view can show it (ADR 0111).

<!-- keimeno: #3j4z7s7m19 -->
### How it looks

A form is drawn as the key-value layout of a view: the first column is a header column, in the table style's header cells, and the header row of the pipe table is drawn as a body row, since it holds the first field and not headings. The table style chosen in the annotation applies, as for any table. Header columns in general are item 168; a form draws its own as part of this ADR.

<!-- keimeno: #5eh1f77s6s -->
### In the editor

A form edits like the form it is (item 102):

- the labels are fixed: they come from the record type and cannot be typed over;
- each value is edited as its type has it: text and rich text in the cell, a choice from a list of its values, yes and no as a check box, a date as text in its canonical form, checked as it is typed;
- a field that is required and empty is marked;
- rows cannot be added, removed or moved, since the record type decides them.

"Turn into a form" makes a form of a two-column table whose labels are the fields of a record type that the person picks, and "Insert form" adds an empty form of a record type. The inspector (ADR 0105) shows the form's record type and key.

<!-- keimeno: #qp0qeccsbz -->
### Checks

<!-- keimeno: #61vmazkcsf -->
| Code | Level | When |
| --- | --- | --- |
| `form-not-two-columns` | error | A form does not have two columns. |
| `form-row-unknown` | error | A label names no field of the record type. |
| `form-row-missing` | error | A field of the record type has no row; `stanza format` adds it, empty. |
| `form-row-order` | warning | The rows are not in the order of the record type; `stanza format` puts them in order. |
| `form-label` | warning | A label is the field's name and not its label; `stanza format` writes the label. |
| `form-and-type` | error | A table has both `form=` and `type=`. |

With these come the checks of ADR 0108 on the record: a missing required value, a value of the wrong form, a value not allowed. They are checks in the sense of ADR 0110.

<!-- keimeno: #vjamfv6awa -->
### Code

- `core`: a table as a form: the record of a form, its key, the checks. No IO.
- `format`: the annotation key `form`, and `stanza format` adding missing rows and writing labels and order.
- `export-docx` and `css`: a form drawn with its header column.
- `editor`: the form as it edits (item 102), and the commands.

<!-- keimeno: #gp8hved074 -->
## Consequences

- Key-value tables in documents can be checked against a record type, and their values come from one list.
- A document type can require a form (ADR 0109), so that a kind of document carries the record it needs.
- A form reads on GitHub as the table it is, with its first field in the header row.
- The labels are the record type's: a change of a label is made once, and `format` writes it into every form.

<!-- keimeno: #twknscvdxn -->
## Alternatives considered

- **A `stanza-form` block with YAML,** as the design of item 100 had it. Simple to read in code, but GitHub shows YAML and not a table, and rich text in YAML is hard to write by hand.
- **An empty header row,** with every field in the body. GitHub then shows an empty grey row above the form.
- **A header row of its own, such as "Field | Value".** One more row that means nothing to the reader of the document, and that the stylesheet has to hide.
- **A form definition apart from record types.** Two kinds of schema for the same thing.

<!-- keimeno: #t7xrz59rt4 -->
## Not covered

- A set that gathers every form of a record type across the project's documents (ADR 0109, Not covered).
- Forms over several columns, such as two fields side by side.
- Fields that are computed from other fields.
- A form of the document's own metadata, which the cover and the title block show.
