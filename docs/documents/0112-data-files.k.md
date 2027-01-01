---
keimeno-format: 1
title: "Data files"
type: "adr"
decided: "2026-12-04"
items:
  - "B-170"
  - "B-284"
  - "B-300"
  - "B-301"
number: "0112"
packages:
  - "project"
status: "Accepted"
summary: "Data files: CSV, JSON and YAML as sets of the catalogue, written only when owned."
topic: "Format and domain"
---

<!-- keimeno: #6sta90w8aj -->
# Data files

Backlog item 170, done 2026-12-04; items 284, 300 and 301 build it. From the note `data-model` and the spike of item 279 (`spike-findings`, "Record types and views"). Builds on ADR 0108 (the catalogue), ADR 0110 (checks) and ADR 0111 (views). Item 181 (data from a script) and item 209 (a revision history) use it.

<!-- keimeno: #va0r2tkt3v -->
## Context

ADR 0108 lets the catalogue name a data file in the project as a set of data, with its record type and, for a CSV file, how to read it. It leaves to this ADR what the files look like, when they are read, and whether Stanza may write one.

Data files come from two places. Some are written by other tools: an export from a spreadsheet, a file a script writes before the build (item 181), a list another system keeps. Stanza must read those as they are and never change them. Others are Stanza's own: this repository's backlog as typed records (item 158) would be a YAML file that Stanza numbers and checks. The spike read a CSV file, a CSV file of a Dutch spreadsheet, a JSON file and a YAML file, and found what goes wrong in each: a date in another form, a list written as one string, a nested object, a duplicate key.

<!-- keimeno: #0570szpq2x -->
## Decision

<!-- keimeno: #ztntmmm59r -->
### The formats

A data file holds one set: a list of records, each a mapping from field names to values.

- **CSV** (RFC 4180): the first row names the columns, by field name or by label (ADR 0108), in any order; each next row is a record. Values in quotes may hold the delimiter, quotes doubled and line breaks. An empty cell is no value. A list is its values separated by `,` , as in a pipe table. The `read` options of the catalogue give the delimiter and the decimal mark.
- **JSON**: an array of objects. A value is a string, a number, `true` or `false`, `null` for no value, or an array for a list.
- **YAML**: a sequence of mappings, with the same values as JSON. YAML 1.2, so that `no` is text and only `true` and `false` are yes and no.

A file is UTF-8, with or without a byte order mark. The extension says the format: `.csv`, `.json`, `.yaml` or `.yml`. A file that does not have this shape, such as a JSON object around the array, is an error; the catalogue can name the array inside it with `records: <key>`, one level deep. A nested object as a value is the error `nested-value`, and the field is left out of the record.

<!-- keimeno: #qsf2mpjg3v -->
### When a file is read

A data file is read when the project is loaded or built, from the project folder, through the storage port (ADR 0014). Stanza runs no code to get it and fetches nothing (offline). In the editor a set is read again when its file changes on disk, and the views that show it are drawn again. The build reads the files as they are in the working folder, so a build of a commit gives the same tables as long as the data files are committed; a file that a script writes before the build (item 181) is the person's to commit or to make again.

A file larger than 10 MB is refused with `data-file-too-large`, so that the editor stays quick; a project that needs more data is a case for a database, which Stanza does not read.

<!-- keimeno: #c6vranmreg -->
### Read-only, and files that Stanza writes

By default Stanza writes no data file: it reads them, checks them and shows them, and the person changes them in their own tool. A record of such a file whose type has no key field is known by its place (ADR 0108).

The catalogue can give a file to Stanza with `owned: true`:

```yaml
data:
  backlog: { source: 'data/backlog.yaml', type: backlog-item, owned: true }
```

Stanza may then write the file, in one normal form:

- **YAML and JSON:** one record per item, its fields in the order of the record type, a key of Stanza's own first when there is one; values canonical (ADR 0108); JSON with two spaces of indentation, YAML with block style and the strings quoted only where they must be.
- **CSV:** a header of the field names, `,` and `.`, quotes only where needed. An owned CSV file has no `read` options: it is canonical.
- **The order of the records** is kept as it is in the file.

`stanza format` writes owned files in their normal form, gives each record without a key a key of Stanza's own, and gives a new record of a sequence its number (ADR 0108). `--check` reports an owned file that is not in normal form, as for documents. The data editor (item 281) and forms (item 100) edit records of owned files through the library. A file that Stanza does not own is never written, by any command.

<!-- keimeno: #36wyvzjw2x -->
### Checks

<!-- keimeno: #tjbfxst8c1 -->
| Code | Level | When |
| --- | --- | --- |
| `data-file-unreadable` | problem of reading | The file is missing, not UTF-8, or not valid CSV, JSON or YAML. |
| `data-file-shape` | problem of reading | The file is not a list of records, or `records` names no list. |
| `data-file-too-large` | problem of reading | The file is larger than 10 MB. |
| `nested-value` | error | A value is an object, which a field cannot hold. |
| `data-file-not-canonical` | error, with `--check` | An owned file is not in its normal form. |

With these come the checks of ADR 0108 on each record. A diagnostic of a data file names the file and, where it can, the line of the record.

<!-- keimeno: #ph3ak2p5g7 -->
### Code

- `format`: reading CSV, JSON and YAML text into records, with the `read` options and `records`; writing an owned file in its normal form.
- `core`: the checks of the records (ADR 0108), the keys and numbers that `format` writes.
- `project`: reading the files of the catalogue through the storage port, `owned`, and `stanza format` and `--check` for owned files.
- `vscode`: reading a set again when its file changes, and drawing its views again.

<!-- keimeno: #p8jf3wh3jx -->
## Consequences

- A project can keep data beside its documents, from its own tools or written by a script, and show it in views that are current at every build.
- Files of other tools are safe: Stanza never writes them.
- A project can let Stanza keep a file of records, numbered and checked, in a form that Git diffs line by line.
- The build depends on the data files of the working folder; a team that wants a build to be reproduced commits them.

<!-- keimeno: #a1gnxdh5m7 -->
## Alternatives considered

- **A table that takes its rows from a file** (`source=` in the annotation of a table), as item 170 had it before the note. It mixes the data and the view; a view of a set from the catalogue does the same and can be used more than once.
- **Every data file writable by Stanza.** Convenient for keys, but a file that another tool keeps would be changed under it.
- **Reading data from a URL or a database.** Against the principle that a build is offline; a script can write a file first (item 181).
- **Excel files** (`.xlsx`). A binary file that Git cannot diff and a format with formulas and types of its own; a CSV export is the way in.
- **Nested JSON read with paths** (`address.city`). Left until a real file needs it (ADR 0108).

<!-- keimeno: #s8jt8et70a -->
## Not covered

- Data from a script, as a pattern with an example: item 181.
- A revision history from Git: item 209.
- Several files as one set, such as the open and the done items of a backlog.
- Data files outside the project folder.
- Editing an owned file in the editor: the data editor (item 281) and forms (item 100).
