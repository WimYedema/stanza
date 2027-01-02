---
keimeno-format: 1
title: "Record types, keys and the catalogue"
type: "adr"
decided: "2026-12-04"
items:
  - "B-207"
  - "B-282"
  - "B-283"
  - "B-284"
  - "B-285"
  - "B-286"
number: "0108"
packages:
  - "core"
  - "format"
  - "project"
refines:
  - "0007"
status: "Accepted"
summary: "Record types in `stanza.yaml`, the types of fields, keys, the catalogue of sets of data, and typed tables (read the note `data-model` first)."
topic: "Format and domain"
---

<!-- keimeno: #4y3ctb1hmy -->
# Record types, keys and the catalogue

Backlog item 207, done 2026-12-04; items 282 to 286 build it. From the note `data-model` and the spike of item 279 (`spike-findings`, "Record types and views"). Extends ADR 0007. Views are item 280, document types item 148, data files item 170.

<!-- keimeno: #wj9xcv6v22 -->
## Context

The note `data-model` sets a model of data for Stanza: records, record types, keys, a catalogue of the project's sets of data, document types and views, with the data kept apart from how a document shows it. Tables, forms, metadata and data files all build on it, and weftwork reads it through the `core`, `format` and `project` packages.

The spike of item 279 wrote record types for this repository's backlog, a risk register, two CSV files, a JSON file and the ADRs, read them with a throwaway reader, and drew five views. The model held. It also found what the format has to add: `stanza.yaml` refuses new properties (ADR 0007), the annotation of a table has no key for a type, a date sometimes is a month, files that Stanza does not write come in the form of their own tool, and a read-only file can still have a key field.

This ADR decides the part that all the others need: how a record type is written, the types of its fields and how their values are stored, keys, the catalogue, and how a table of a document is given a type. It replaces the design that item 207 had before the note, which kept filters out of Stanza and let the locale decide how numbers are written.

<!-- keimeno: #pfw1k76s9e -->
## Decision

<!-- keimeno: #rdke7cb241 -->
### Record types

A record type is declared in `stanza.yaml`, under `record-types`, by a kebab-case name:

```yaml
record-types:
  risk:
    label: 'Risk'
    fields:
      title: { label: 'Risk', type: text, required: true }
      likelihood: { label: 'Likelihood', type: choice, values: [low, medium, high] }
      owner: { label: 'Owner', type: text }
      mitigation: { label: 'Mitigation', type: rich-text }
      status: { label: 'Status', type: choice, values: [open, mitigated, accepted], required: true }
```

- `fields` is an ordered mapping. Its order is the order of the columns of a plain view.
- A field has a `type`, an optional `label` (the field name with its first letter in capitals when left out), and `required` (false when left out).
- `key` names the field that is the record's key (below). It is optional.
- Field names are kebab-case. `key` is reserved, since Stanza writes its own keys under that name.

`metadata-fields` (ADR 0007) stays as it is and is read as a record type: its `string` is the type `text`, and its `list` is a list of text. Document types, which are record types for metadata with required sections, are the ADR of item 148. Record types live in `stanza.yaml` for now; the format keeps them under one property, so that a later ADR can let them come from files of their own.

<!-- keimeno: #yh363wcnz6 -->
### Fields and their values

<!-- keimeno: #hqw9qg84mj -->
| Type | Options | Stored as |
| --- | --- | --- |
| `text` | `sequence` on a key field | One line of text. |
| `rich-text` |  | Markdown, as a table cell holds it (ADR 0048): paragraphs and lists, with marks. |
| `number` |  | Digits, with a point for decimals: `1234.5`. |
| `choice` | `values`, required | One of the values, matched exactly. |
| `date` | `month: true` allows a month | `YYYY-MM-DD`, or `YYYY-MM` for a month. |
| `yes-no` |  | `yes` or `no`; `true` or `false` in JSON and YAML. |
| `reference` | `to`: a record type | The key of a record of that type. |
| `list` | `of`: one of the types above, with its options | Each value as that type stores it. |

A value is stored in this canonical form in every file Stanza writes, so that a file means the same in every locale and to every tool that reads it. A view formats it for the reader: a number as the project's locale writes it, a date in the format of the document. The look of a choice value is not part of the type: a view and the stylesheet give it (items 99 and 280).

A field holds a value or a list of values, never a record. A reference to a block, rather than a record, is left to item 175.

<!-- keimeno: #1mqze5swhs -->
### Keys

Every record has a key. A key is stable: it does not change when a record is moved, sorted, or its file is renamed.

- **A key field.** When the type names a field as its `key`, its values must be present and unique in each set of data. The field can be of any type but `rich-text` and `list`.
- **Numbered in sequence.** A `text` key field can have a `sequence` pattern: a prefix followed by at least one `0`, such as `'0000'` (`0108`) or `'S-0'` (`S-42`). The zeros give the least number of digits. Stanza gives a new record the highest number in the set plus one; the number comes from the data, never from the clock. Gaps are allowed. Two branches can take the same number; when they are merged, the duplicate is a diagnostic and one is renumbered by hand.
- **A key of Stanza's own.** When the type names no key field, Stanza gives each new record a key as it gives a block an ID (ADRs 0001, 0024): ten random characters, and stable. It is written with the record: in a column `key` of a table, a column `key` of a CSV file, a property `key` in JSON or YAML. Stanza writes it only in files it writes.
- **By place.** A record of a file that Stanza does not write, whose type names no key field, is known by its place in the file. A reference to it by place is a warning, since sorting the file changes it. A key field is the better answer: a unique name serves, as the spike's regions showed.

<!-- keimeno: #8y4r8502vv -->
### The catalogue

The project names its sets of data under `data` in `stanza.yaml`:

```yaml
data:
  risks: { source: 'documents/risks.stanza.md#rk7c2m9x4a' }
  regions: { source: 'data/regions.csv', type: region }
  sales: { source: 'data/sales.csv', type: sale, read: { delimiter: ';', decimal: ',' } }
  suppliers: { source: 'data/suppliers.json', type: supplier }
```

- A set has a kebab-case name, a `source` and, for a file, a `type`.
- A `source` is a path of the project (ADR 0007's rules for paths), or a path of a document followed by `#` and the ID of a table in it.
- `read` gives how a CSV file is read: its `delimiter` (`,` when left out) and its `decimal` mark (`.` when left out). Other tools write CSV in their locale, and Stanza does not change their files.
- The documents of a document type as a set are the ADR of item 148. A file that Stanza may write is a later decision (item 170): for now Stanza writes no data file.

A view names a set by its name, not by its file (item 280), so a set can move without its views changing. The catalogue is where the checks start: each set is read and checked against its type when the project is loaded or built.

<!-- keimeno: #tyjqxz6n7c -->
### A table of a record type

A table in a document is given a type in its annotation: `<!-- stanza: #rk7c2m9x4a type="risk" -->`. A table without one stays an ordinary table. The type travels with the table when it is copied, and the editor knows it without the catalogue; the catalogue's entry for a table names only its source.

- Each row is a record. The header row holds the labels of the fields, so that GitHub shows a readable table. A column is matched to a field by its label or its name; a column `key` holds Stanza's own key.
- A value is written in a cell in its canonical form. A list is written as its values separated by `,`  in a pipe table, and as a bullet list in a cell of a `stanza-table`.
- A pipe table suits short records. Records with long text or many fields belong in a data file, in a file per record, or in a structured Markdown form, since a long or wide pipe table is not readable in the file nor on GitHub.

A table of a record type edits like a form: its headers are fixed and its values can be edited (item 102). Where the type is a table's data, it is edited in the document; a view of it elsewhere is read-only (item 280).

<!-- keimeno: #p2wkrx96ec -->
### Checks

<!-- keimeno: #v9n69qks94 -->
| Code | Level | When |
| --- | --- | --- |
| `unknown-record-type` | error | A `type` names no record type. |
| `invalid-source` | error | A source is not a path of the project, or the ID names no table. |
| `unknown-field` | warning | A column or property is no field of the type. |
| `missing-field` | error | A required field is empty (as in ADR 0007). |
| `field-type-mismatch` | error | A value is not in the form of its type (as in ADR 0007). |
| `value-not-allowed` | error | A choice is not one of the values. |
| `missing-key` | error | A record has no key where it needs one. |
| `duplicate-key` | error | Two records of a set have the same key. |
| `unknown-reference` | error | A reference names no record of its type. |
| `reference-by-place` | warning | A reference names a record by its place in a file. |
| `header-mismatch` | warning | A header of a typed table is not the label of its field; `format` can write the label. |

A set with errors still loads, as a document with a missing field does (ADR 0007). Item 145 later gives the project a way to change the levels.

<!-- keimeno: #sq3j16r56c -->
### Code

- `core`: the record types, the values and their canonical forms, keys and the next number in a sequence, the catalogue, and the checks, with no IO. The random key is made from bytes the host gives, as an ID is.
- `format`: reading `record-types` and `data` in `stanza.yaml`; the annotation key `type`; reading the records of a typed table; reading CSV, JSON and YAML text into records.
- `project`: reading the files of the catalogue through the storage port (ADR 0014), and the checks of the whole project.

These are the interface for other tools, such as weftwork: a library, with no editor.

<!-- keimeno: #a52kvvs51d -->
## Consequences

- A project can say what its data is and have Stanza check it, in its documents and in the files beside them, offline and deterministically.
- Views (item 280), data files (item 170), document types (item 148) and forms (item 100) build on one model and one set of checks.
- `stanza.yaml` gets two properties and the annotation one key. An older Stanza refuses a project that uses them, as ADR 0007 has it for unknown properties.
- Files that Stanza writes are the same in every locale; files of other tools are read as they are, with `read` options.
- Item 175 gets keys to refer to rows by. The syntax of such a reference is still its own decision.

<!-- keimeno: #3yqpxxjy47 -->
## Alternatives considered

- **Record types in files of their own** (`types/risk.yaml`), as item 207 had it. More room, but one more place to look for a small project; `stanza.yaml` is enough for now and the property can later name files.
- **The type of a table only in the catalogue.** Then a copied table loses its type, and the editor needs the catalogue to know what a table is.
- **Numbers in the project's locale in the file.** Then a change of locale changes what a file means, and other tools read it wrongly. The view formats numbers instead.
- **Records always known by place.** Simple, but a sort or an insert breaks every reference.
- **A key column only when the type names none, hidden as a comment.** A comment at the end of a row is hidden on GitHub, but clutters a cell and is lost by tools that drop comments; a column survives a spreadsheet.

<!-- keimeno: #1daynjnpwy -->
## Not covered

- Views: item 280.
- Document types and required sections: item 148.
- Data files that Stanza may write, and data files in general: item 170.
- Forms: item 100.
- Fields that name a path into nested JSON (`address.city`): when a real file needs it.
- Record types in files of their own.
- The data editor: item 281.
