---
keimeno-format: 1
title: "Views"
type: "adr"
decided: "2026-12-04"
items:
  - "B-280"
  - "B-296"
  - "B-297"
  - "B-298"
  - "B-299"
number: "0111"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
status: "Accepted"
summary: "Views: a `stanza-view` block with YAML, drawn as a table, and `values` in the stylesheet."
topic: "Format and domain"
---

<!-- keimeno: #hrpktbn5g6 -->
# Views

Backlog item 280, done 2026-12-04; items 296 to 299 build it. From the note `data-model` and the spike of item 279 (`spike-findings`, "Record types and views"). Builds on ADR 0108 (record types and the catalogue) and ADR 0109 (the documents of a type as a set). Reverses the stance of the old item 207 that filters belong in the pipeline that writes a file. ADR 0120 reverses its decision that the result of a view is never written into the file.

<!-- keimeno: #spz2zm2yk4 -->
## Context

ADR 0108 lets a project say what its data is and where it lives; ADR 0109 makes the documents of a kind a set of data as well. Neither says how a document shows data. The note `data-model` keeps that apart: a view shows records and never changes what they are, and the same set can have several views.

The product owner asked for views to start simple and be useful at once: select and order the columns, filter by a choice field, sort. A view is read-only: data is edited at its source. Its result is not written into the file, so the data has one place and Git shows only real changes. The spike drew five views from a candidate `stanza-view` block, which the dialect already reads as a stanza block.

<!-- keimeno: #3h1mp4nqhb -->
## Decision

<!-- keimeno: #fgv6n26rw3 -->
### The block

A view is a `stanza-view` block, with its annotation before it, as other stanza blocks have (ADRs 0001, 0018). Its body is YAML:

````markdown
<!-- stanza: #v4k8p2m7qa .table-grid -->
```stanza-view
data: risks
fields: [title, likelihood, owner]
filter: { status: open }
sort: [-likelihood, title]
```

<!-- stanza: .caption -->
The open risks
````

- `data` names a set of the catalogue (ADR 0108). Required.
- `layout` is `grid`, the default, or `key-value`.
- `fields` lists the fields to show, in order. Left out, all fields of the record type in their declared order. `key` shows the key of Stanza's own (ADR 0108).
- `filter` keeps the records whose fields have the values given. A value is one value or a list of values, of which any matches; several fields must all match. The fields must be of the types `choice` or `yes-no`.
- `sort` lists fields to sort by, each with `-` before it for the other way round. A choice is sorted by the order of its values, a number by its value, a date by time, text by its Unicode code points after case folding, so that the order is the same on every machine. Records that compare equal keep the order of the set.
- `key`, for `key-value` only, names the one record to show by its key.

The annotation gives the table style, as for a table (ADR 0048), and the caption paragraph after the block makes it a captioned table, numbered with the tables of the document (ADRs 0102, 0103).

<!-- keimeno: #p5gxzqgbm2 -->
### What a view draws

A view draws a table, wherever the document is shown or built: in the editor, in the browser CSS and in DOCX.

- **Grid:** a header row with the labels of the fields, then a row per record, in the order of the filter and the sort.
- **Key-value:** a row per field, the label in the first column and the value in the second; the first column is a header column. One record: the one `key` names, or the only one left after the filter. A filter that leaves none or more than one is an error.
- **A value** is drawn as its type has it: text as text, rich text with its paragraphs, lists and marks, a list joined by `,` , `yes-no` as the stylesheet's words for yes and no, a reference as the title or key of the record it names.
- **No record:** the header row alone, and in the editor a note that no record matches.

The result is never written into the Markdown file. On GitHub the block shows as its YAML. The build reads the data when it runs, so a document built from the same commit gives the same table.

<!-- keimeno: #cjtsrvsbx2 -->
### Numbers and dates

The stylesheet says how values are written, next to its labels of captions, since both depend on the language of the documents:

```yaml
values:
  number: { decimal: ',', group: '.' }
  date: 'D-M-YYYY'
  yes-no: [ja, nee]
```

- `number`: the decimal mark and the mark between groups of three digits; `.` and none when left out.
- `date`: a pattern of `D`, `DD`, `M`, `MM` and `YYYY` with any other characters between; `YYYY-MM-DD` when left out. A month (ADR 0108) leaves out the day and the text between it and the next part.
- `yes-no`: the two words; `yes` and `no` when left out.

Names of months and other words of a language are left for later. The values are only formatted where a view draws them; the data stays canonical.

<!-- keimeno: #75sbqhppa3 -->
### Read-only, with a way to the source

A view is never edited in place. In the editor each row of a grid, and the table of a key-value view, links to its record: a record of a table opens the document at the table, a document of a type opens the document, a record of a data file opens the file. The view's definition is edited as the YAML of the block, and in the inspector (ADR 0105), which shows the set, the fields, the filter and the sort as a form with the fields and values of the record type to choose from.

<!-- keimeno: #r9jda49wc0 -->
### Checks

<!-- keimeno: #hhqgdp5a9r -->
| Code | Level | When |
| --- | --- | --- |
| `invalid-view` | error | The body is not YAML, or has an unknown key or a value of the wrong kind. |
| `unknown-set` | error | `data` names no set of the catalogue. |
| `unknown-view-field` | error | `fields`, `filter` or `sort` names a field the record type does not have. |
| `filter-field-type` | error | A filter names a field that is not `choice` or `yes-no`, or a value the field does not allow. |
| `key-value-records` | error | A key-value view finds no record, or more than one. |
| `view-of-invalid-set` | warning | The set has errors of its own (ADR 0108), so the view may be wrong. |

These are checks in the sense of ADR 0110.

<!-- keimeno: #4n32r61vj8 -->
### Code

- `core`: the view, read from the text of the block; filtering, sorting and the rows of a view as a table, from the records of a set; the formats of values; the checks. No IO.
- `format`: the `values` of the stylesheet.
- `project`: the views of a document drawn from the sets the project has read, for the build and the editor.
- `export-docx` and `css`: a view is drawn as the table it gives, with its table style and caption, as any table.
- `editor` and `vscode`: the drawn table, read-only, with the links to the records; the view in the inspector.

<!-- keimeno: #0az87fqz1a -->
## Consequences

- One set can be shown in several documents and several ways, and stays in one place.
- A list of the ADRs, the open risks or the suppliers of one country is a few lines of YAML in a document, and is current at every build.
- The documents show a table that is not in their Markdown: on GitHub a reader sees the definition, not the rows.
- A view of a set with errors may be wrong; the build says so.
- The stylesheet gets `values`, so a project in another language writes numbers and dates as its readers expect.

<!-- keimeno: #1eppme688k -->
## Alternatives considered

- **The result written into the file,** below the definition. GitHub would show the table, but every change of data would change every document that shows it, the table could be out of date between saves, and Git would show changes that are not real. Decided against by the product owner.
- **Views in the annotation of an empty table.** No new block, but an annotation is one line, and fields, a filter and a sort do not fit in it readably.
- **Filters on any field, with comparisons** (`amount > 1000`). Useful later; a filter on choices covers the views the spike found, and stays easy to read and to show in the inspector.
- **The formats of values in `stanza.yaml`, as a locale.** A locale name (`nl-NL`) would hand the formats to the runtime's tables, which differ between versions of Node and browsers, and the output would no longer be deterministic. The stylesheet gives them explicitly, next to the labels of captions.

<!-- keimeno: #pwx5j2c31y -->
## Not covered

- Spreading one record over several rows, merged cells (item 208), group rows (item 206), the look of a value by a cell style (item 99) and alignment (item 204): later, as properties of a view.
- Filters with comparisons, and views that join two sets.
- Editing through a view.
- A key-value view of the document's own metadata, which covers and title blocks (ADRs 0089, 0090) already draw.
- Names of months and other words in the formats of dates.
