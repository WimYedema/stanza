---
stanza-format: 1
title: "Records in sections"
type: "adr"
items:
  - "317"
  - "158"
number: "0118"
status: "Proposed"
---

<!-- stanza: #eg7809hpzg -->
# Records in sections

Backlog item 317, from the discussion of item 158 with the product owner on 2026-12-06; item 158 is its first use. Builds on ADR 0108 (record types, keys and the catalogue), ADR 0109 (document types) and ADR 0111 (views), next to ADR 0113 (forms). ADR 0108 left records with long text to "a data file, a file per record, or a structured Markdown form"; this ADR decides that form.

<!-- stanza: #7yzjt287q0 -->
## Context

Item 158 moves this repository's backlog and ADR index into typed records, as the first real use of record types. The backlog has 291 items, each a number, a size, a theme, the items it depends on, and a paragraph or more of text with marks and links. People and agents read it as plain Markdown in the repository and on GitHub, and search it by number.

None of the forms of a record that Stanza has suits it:

- **A pipe table of a record type** (ADR 0108). The spike of item 279 found lines of up to 2,354 characters: not readable in the file nor on GitHub.
- **A form** (ADR 0113) is one record, and a table too.
- **A data file that Stanza owns** (ADR 0112). The backlog as YAML has short lines, but its text loses the look of Markdown on GitHub, and Markdown inside YAML is hard to write by hand.
- **A document per record** (ADR 0109). Three hundred files for a list that is read as one.

A view (ADR 0111) can show any of these as a table, but its rows are never written into the file, by decision of the product owner. On GitHub, and to an agent that reads the file, a view is its definition. A list that people read in the file has to be readable as the file.

What the backlog already is, is a list of sections: a heading per item would make the number, the title and the text easy to find, and a few lines of fields would hold the rest. Many documents that Stanza is for are like that: risk registers, requirement lists, decision logs, glossaries, test cases.

<!-- stanza: #6g16fcmkdh -->
## Decision

<!-- stanza: #2n3c750b7w -->
### A record in a section

In a document of a type that says so, each section at a given level is a **record**: its heading is the record's title, a list of fields comes first, and the rest of the section is its text.

```markdown
### Dogfood the backlog and the ADR index

- number: 158
- size: S
- depends-on: 207, 148, 280

The backlog and the ADR index of this repository as typed records. The items of the backlog
are records with the open and the done list as views, …
```

- **The heading** is the value of the field `title` of the record type, which the type declares as `text`. Its number, if the stylesheet numbers headings, is not part of it (ADR 0011). The heading keeps its ID, so a link in prose goes to a record as to any heading (ADR 0068).
- **The field list** is the first block after the heading: a bullet list whose items are each one line, `name: value`. The name is the field's name, as in front matter; the label is for what is drawn. The value is in its canonical form (ADR 0108); a list is its values separated by a comma and a space, as in a pipe table, so a value of a list of text holds no comma.
- **An empty field is left out** of the list. A list of records reads better without empty lines; a required field that is left out is still reported.
- **The body**, everything after the field list up to the next heading of the record's level or higher, is the value of one `rich-text` field of the type, which the document type names. It holds what rich text holds (ADR 0108): paragraphs and lists, with marks and links.
- **The key** is the type's key field, in the field list. A type without a key field takes the heading's ID as its key, as a form takes its block's ID (ADR 0113). A heading never holds the key as typed text.

<!-- stanza: #r09d6s95bh -->
### A document type with records

A document type says which of its sections are records under `records`:

```yaml
record-types:
  backlog-item:
    label: 'Backlog item'
    key: number
    fields:
      number: { type: text, sequence: '0', required: true }
      title: { type: text, required: true }
      size: { type: choice, values: [XS, S, M, L, XL], required: true }
      theme: { type: text }
      depends-on: { label: 'Depends on', type: list, of: reference, to: backlog-item }
      done: { type: date }
      text: { type: rich-text }

document-types:
  backlog:
    records: { type: backlog-item, level: 3, body: text, group: { level: 2, field: theme } }
  backlog-done:
    records: { type: backlog-item, level: 2, body: text }
```

- `type` names the record type of the records. The document's own metadata stays in `record`, as before (ADR 0109); a document type can have both.
- `level` is the level of the records' headings. Every heading of that level is a record, except a section that the type names under `sections`.
- `body` names the `rich-text` field that holds the body. Left out, a record has no body, and a block after the field list is reported.
- `group` is optional: the heading one level up gives a field its value, so that records under the heading "Theme: Data: records, tables and forms" have that theme. The field is then not written in the field list. What a group heading has before its first record, such as a paragraph about the theme, is not part of a record.
- A list is read as fields only here: in a document of such a type, and only as the first block of a record. Everywhere else a list is a list.

<!-- stanza: #2zy2s1wv5j -->
### The records as a set

The records of the documents of one or more types are a set of the catalogue:

```yaml
data:
  backlog: { sections: [backlog, backlog-done] }
```

The set holds the records of every document of those types, in the order of the documents and of their sections. A sequence numbers across all of them, so the open and the done items share their numbers. Its records are edited in their documents, never through a view, as the records of a table are (ADR 0108). A view can show them (ADR 0111), and a reference field can name them by key.

The order of the records in a document is data that a view does not change: in the backlog, it is the priority.

<!-- stanza: #356f5qe67v -->
### Normal form

`stanza format` writes the field list in the order of the type's fields, values in their canonical form, with empty fields left out and the field of a group never written. It does not move records: their order is the author's.

<!-- stanza: #w1qrz7wgvp -->
### How it looks

The field list is drawn as a form is (ADR 0113): the key-value layout of a view, with the field's label in a header column and the value as the view formats it. The heading is drawn in its own style, and the body as the paragraphs and lists it is. In DOCX this is a small table under each heading.

<!-- stanza: #q9qvf6b10e -->
### In the editor

- The field list edits as a form (item 102): the names are fixed, each value is edited as its type has it, a required empty field is marked, and a field with no value is offered to be filled in.
- **Insert record** adds a heading, with the field list of the type and the next number of its sequence, after the record at the cursor.
- The data editor (ADR 0114) lists the set like any other, and opens the document at a record's heading.

<!-- stanza: #zd8bv2ppj3 -->
### Checks

<!-- stanza: #jy7p2xeanw -->
| Code | Level | When |
| --- | --- | --- |
| `record-field-line` | error | An item of the field list is not one line of `name: value`. |
| `record-field-unknown` | error | A name is no field of the type. |
| `record-field-repeated` | error | A field is in the list twice. |
| `record-field-order` | warning | The fields are not in the order of the type; `stanza format` puts them in order. |
| `record-body-content` | error | The body holds a block that rich text cannot, such as a table, a code block or a heading of a lower level; or the type names no body and there is a block after the field list. |
| `unknown-records-type` | error | `records` names no record type, or `body` no `rich-text` field of it. |

With these come the checks of ADR 0108 on each record: a missing required field, a value of the wrong form, a value not allowed, a missing or duplicate key, a reference to no record. They are checks in the sense of ADR 0110.

<!-- stanza: #s6me1v1qyb -->
### Code

- `core`: the records of a document's sections, their keys and their checks. No IO.
- `format`: reading `records` in a document type and `sections` in the catalogue; the normal form of a field list.
- `project`: the set of the records of documents of the types named.
- `css` and `export-docx`: the field list drawn as a key-value table.
- `editor` and `vscode`: the field list as a form, Insert record, the set in the data editor.

<!-- stanza: #q3sw0fr5j9 -->
### The backlog of this repository

Item 158 uses this for the backlog: `BACKLOG.md` becomes `documents/backlog.stanza.md` of the type `backlog`, with the themes as level-2 headings and the open items under them as level-3 records in the order of their priority, and `BACKLOG_DONE.md` becomes `documents/backlog-done.stanza.md` of the type `backlog-done`, with the done items as level-2 records with their date. Each item gets a short title, taken where it can be from the phrase before the colon that most items start with. Searching for an item by number becomes searching for `number: 158`, which CLAUDE.md will say.

<!-- stanza: #gxnqzfbbne -->
## Consequences

- A list of records with long text is one readable Markdown file, in the repository and on GitHub, and an agent reads it without a build.
- The records are checked: the next number of a sequence, the references between them, the values of choices; the backlog's habits ("the highest number plus one") become checks.
- A document type gains `records`, and the catalogue a set of `sections`. A list after a heading means something in documents of those types, and nowhere else.
- A record has a stable link target in its heading's ID, and a stable key in its field list.
- Records of one type can move between a data file, a table and sections, by changing where they live and not what they are (ADR 0109).

<!-- stanza: #ycadczftfj -->
## Alternatives considered

- **A YAML file that Stanza owns,** with views of it. Short lines, and the checks are the same, but the text loses its look on GitHub, and long Markdown inside YAML is hard to write by hand. The backlog would be read through a view, which is not in the file.
- **A document per record.** The model has it already (ADR 0109), but a list read as one becomes hundreds of files, each with front matter.
- **A heading per field** (`### size`). Each field becomes a section: it adds to the outline, the table of contents and the numbering of headings, and a record of five fields becomes ten lines of headings.
- **A `stanza-record` block with YAML** per record. GitHub shows YAML, and the text is again Markdown inside YAML.
- **A form under each heading** (ADR 0113). A table of two columns per record: longer in the file than a list, with an empty-looking header row on GitHub.
- **The views written into the file.** Decided against in ADR 0111.

<!-- stanza: #g8njv8yhap -->
## Open points

For the product owner to decide before this ADR is accepted:

1. **Names or labels in the field list.** Proposed: names (`depends-on: 207`), as in front matter, so that the file can be searched for a field; the drawn form shows the labels. A form (ADR 0113) writes labels.
1. **`group`.** Proposed: in, so that the backlog's themes stay headings and are not repeated in every item. Without it, `theme` is a field in each record, and its heading is prose that nothing checks.
1. **Empty fields left out.** Proposed: left out, unlike a form, which writes every row.
1. **The field list in DOCX.** Proposed: a key-value table, as a form. The other way is a line of small text under the heading, such as "Size S · Depends on 207, 148".

<!-- stanza: #jvaav2t069 -->
## Not covered

- More than one `rich-text` field in a record, which would need a heading per field or another form of the body.
- Bodies with tables, code or subsections.
- Records inside records, and records at more than one level of one document.
- The ADR index of item 158, which needs fields on the ADRs (a topic, the packages, a line that sums the ADR up) and is a later item.
