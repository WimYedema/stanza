---
keimeno-format: 1
title: "Document types"
type: "adr"
decided: "2026-12-04"
items:
  - "B-148"
  - "B-287"
  - "B-288"
  - "B-289"
  - "B-290"
  - "B-291"
number: "0109"
packages:
  - "core"
  - "project"
status: "Accepted"
summary: "Document types: the record type of the metadata, required sections, numbered documents and their file names."
topic: "Format and domain"
---

<!-- keimeno: #09djdnjcww -->
# Document types

Backlog item 148, done 2026-12-04; items 287 to 291 build it. From the note `data-model` and the spike of item 279 (`spike-findings`, "Record types and views"). Builds on ADR 0108 (record types, keys, the catalogue) and ADR 0007 (metadata). Item 145 gives the levels of its checks.

<!-- keimeno: #0vk4ybb7cg -->
## Context

Some documents are of a kind: an ADR, a policy, a test report. A kind has metadata that every document of it carries, such as a number and a status, and sections that every document of it has, such as Context, Decision and Consequences. Today that lives in habit and in prose. This repository's ADRs keep their number in the file name and the title, and their status, backlog items and date of decision in a `Status:` line; nothing checks that an ADR has a Decision.

ADR 0108 gives record types, keys and a catalogue of sets of data, and leaves two things to this ADR: how a document says what kind it is, and how the documents of a kind become a set. Weftwork's design note on Markdown records adds a third: required sections with rules on what is in them.

The spike of item 279 applied a candidate type to the 106 ADRs of this repository. Six miss a required section, nine mix prose and lists where a rule said one or the other, and eleven have sections the type did not name. The product owner's answer: documents written before their type are brought in line with it, and sections that a type does not name are allowed.

<!-- keimeno: #a1beyfgz2a -->
## Decision

<!-- keimeno: #2xrgs23a2h -->
### A document type

A document type names the record type of its metadata and adds what belongs to documents: the sections that kind requires and the name of a new file. The record type is declared under `record-types`, as any other (ADR 0108); the document type, under `document-types`, refers to it:

```yaml
record-types:
  adr:
    label: 'ADR'
    key: number
    fields:
      number: { type: text, sequence: '0000', required: true }
      status: { type: choice, values: [Proposed, Accepted, Superseded], required: true }
      items: { label: 'Backlog items', type: list, of: reference, to: backlog-item }
      decided: { type: date }

document-types:
  adr:
    record: adr
    file-name: '{number}-{title}'
    sections:
      - { heading: 'Context', content: text }
      - { heading: 'Decision' }
      - { heading: 'Consequences', content: text }
      - { heading: 'Alternatives considered', required: false, content: text }
```

- `record` names a record type. Its fields, key and sequence are the document's metadata. It can be left out for a kind of document that has sections but no fields of its own.
- The schema is in one place. The same record type can describe documents, rows of a table and records of a data file, so records can move between them, for example from documents to a YAML file, by changing where they live and not what they are.
- The built-in fields of ADR 0007 (`title`, `authors`, `classification`, `reviews`) and the fields of `metadata-fields` belong to every document, typed or not. They are not declared in the record type; one that declares a field of the same name is an error when a document type uses it.
- Document types and record types have names of their own. A reference (`to:`) always names a record type, and `type:` in a document always names a document type; giving both the same name, as above, is the usual case.

<!-- keimeno: #ef9a1e1gsx -->
### A document says its type

A document names its type in its front matter, in the built-in field `type`:

```yaml
---
stanza-format: 1
title: 'Record types, keys and the catalogue'
type: adr
number: '0108'
status: Accepted
items: ['207']
decided: '2026-12-04'
---
```

`type` joins the built-in fields of ADR 0007. It names one document type: a document is of one kind. Other records live in it as tables and forms of their record types, which a section can require (`{ form: story }`). A document without it has no type and is checked as today. Values are written in the front matter in the canonical form of ADR 0108, as text or lists of text, as front matter values are today.

<!-- keimeno: #5vg5rvc0tj -->
### Sections

`sections` lists the sections a document of the type has, in order:

- `heading`: the text of the heading, matched exactly, without its number (ADR 0011).
- `level`: the level of the heading, 2 when left out.
- `required`: true when left out.
- `content`: what the section may hold, when it is limited. Left out, it may hold anything.

The content of a section is the blocks after its heading, up to the next heading of its level or higher; subsections of a lower level are part of it. `content` is one of these, or a list of them:

<!-- keimeno: #ndsd2dd9wf -->
| Content | Holds |
| --- | --- |
| `text` | Paragraphs and lists. |
| `table` | Tables. |
| `code` | Code blocks. |
| `figure` | Figures, with diagrams (ADRs 0102, 0104). |
| `{ table: <record type> }` | Tables of that record type (ADR 0108). |
| `{ form: <record type> }` | Forms of that record type (item 100). |

A section with a rule is checked block by block: a block of another kind breaks it. A subsection is checked by the same rule as its section.

Sections that the type does not name are allowed anywhere: before the first, between, and after the last. The sections it names keep their order. What comes before the first section, such as a lead paragraph, is not checked. Counts and limits, such as at least one item or no subsections, are left out until a document needs them.

<!-- keimeno: #4f5qyneq71 -->
### Numbered documents

When the key field of a type has a `sequence` (ADR 0108), the documents of that type are numbered: a new one takes the highest number in the set plus one. `file-name` gives the name of a new document's file, with `{field}` for the value of a field and `{title}` for the title as a file name (ADR 0044); `.stanza.md` is added. The file name is written once, when the document is made, so that GitHub shows the number of a document in its list of files. The field is the key, not the file name: a document whose file name no longer holds the value of the field gets a warning, and renaming the file is the person's choice.

"Stanza: New Document" (ADR 0044) asks for the type when the project has document types, fills `type` and the sequence, writes the sections the type requires as headings, and names the file by `file-name`. The CLI gets the same as `stanza new document --type <type>`.

<!-- keimeno: #yvh77j1g0a -->
### The documents of a type as a set

The documents of a type are a set of the catalogue (ADR 0108):

```yaml
data:
  adrs: { documents: adr }
```

The set holds one record per document of the project (listed or not, ADR 0072) whose `type` is the one named, read from its front matter, with its built-in fields. Its records are of the document type's record type, so a reference `to: adr` names a document by its key. Its records are edited in their documents, never through a view (note `data-model`). A view can list them (item 280); this is how a list of the ADRs is made.

<!-- keimeno: #96dxexg3me -->
### Checks

<!-- keimeno: #16648ynw27 -->
| Code | Level | When |
| --- | --- | --- |
| `unknown-document-type` | error | `type` names no document type. |
| `missing-section` | error | A required section is not in the document. |
| `section-out-of-order` | warning | Sections of the type are in another order. |
| `section-content` | error | A block of a section breaks its rule. |
| `file-name-mismatch` | warning | The file name of a numbered document does not hold the value of its key field. |

With these come the checks of ADR 0108 on the document's record: a missing or mistyped field, a value not allowed, a duplicate key in the set, a reference to no record. A document with errors still loads (ADR 0007). Item 145 lets the project change the levels and keep a baseline, which a repository with many documents written before their type needs; this ADR is built after it.

<!-- keimeno: #cf6s3cmbjv -->
### This repository's ADRs

The ADRs are the first type, and they are brought in line once, by a script that is run and then removed:

- `type: adr`, `number` from the file name, `status` and `decided` from the `Status:` line, `items` from the backlog items it names;
- the `Status:` line stays as prose for what it says besides those values, such as what an ADR builds on;
- a section that is missing or breaks its rule is fixed by hand, or the type is changed where the ADRs show it is wrong.

The documentation's `stanza.yaml` gets the type and the set, and `docs/INDEX.md` stays as it is until item 158.

<!-- keimeno: #1ztmhzsktt -->
### Code

- `core`: the document types and their record types, the sections of a document and their kinds of content, the checks, and the next number and file name of a new document. No IO.
- `format`: reading `document-types` in `stanza.yaml` and the built-in field `type`.
- `project`: the set of documents of a type, the checks across the project, and "New Document" with a type.
- `vscode`: the type in "New Document", and the checks in the Problems tab.

<!-- keimeno: #pbfq4ey3zw -->
## Consequences

- A kind of document can be made the same way each time, and checked: its metadata, its sections and their content.
- The documents of a kind are data, so they can be numbered, referred to by key and listed in a view.
- This repository's ADRs change once: their values move from prose to front matter.
- A project with many existing documents needs item 145 first, or adds a type and gets every old document reported at once.
- `stanza.yaml` gets `document-types`, and the front matter the field `type`.

<!-- keimeno: #gm612ppjfr -->
## Alternatives considered

- **The fields written in the document type itself.** Shorter for one kind of document, but the schema of the same records would then be in two places, and moving records between documents and a data file would mean moving their schema as well.
- **Several types for one document,** such as an ADR that is also a user story. The sections, keys and file names of two types would have to be merged, and the document would be in two sets at once; "what is this file" would no longer have one answer. The second record is a form in the document instead.
- **A type by folder** (`documents/adr/`). Nothing to write in the file, but moving a file changes its type, and one folder could not hold two kinds.
- **A type by a pattern in the catalogue** (`documents/0*.stanza.md`). The same objection; and a document's type should be plain in the document.
- **The key in the file name only,** as the ADRs have it today. GitHub shows it, but the number is then lost when a file is renamed, and a document that is moved or copied keeps no record of its number. The file name carries it as well, checked against the field.
- **Strict sections:** only the sections a type names, in order. The spike found eleven ADRs with useful sections of their own, such as Format and Order of work.
- **`prose` and `list` as separate kinds.** The spike found Contexts with lists and Consequences with prose; a person writes both as text.

<!-- keimeno: #4m6aq8nbp7 -->
## Not covered

- Counts and limits on sections.
- A list whose items are records; a table or a form of a record type covers that now.
- Styles allowed in a kind of document.
- Review dates (item 149), which a document type can require as a `date` field.
- A form as the content of a section waits for item 100.
- Records at a level below the document: several records in one file, each a part of it under a heading, such as an ADR and a story under two headings of level 1. Noted by the product owner on 2026-12-04 as possibly useful, and left for later.
- A set of the catalogue that gathers every table or form of a record type across the project's documents; for items 100 and 280.
