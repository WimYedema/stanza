---
keimeno-format: 1
title: "Records under one section"
type: "adr"
decided: "2026-12-24"
items:
  - "B-413"
  - "B-414"
number: "0176"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0118"
  - "0126"
  - "0127"
  - "0151"
status: "Accepted"
summary: "A heading with records=\"<type>\" in its annotation makes the headings one level below it records of that type, while the rest of the document stays prose; the heading names its set as a typed table does, and nothing is written in the catalogue."
topic: "Format and domain"
---

<!-- keimeno: #hxce0xdzh8 -->
# Records under one section

B-413 and B-414, task W-09. Refines ADR 0118, where records are the sections of a whole document of a type; ADR 0126, for the key in the heading; ADR 0127, for what Create data set offers; and ADR 0151, whose sets named in the document now include sections.

<!-- keimeno: #zet5dnmxb3 -->
## Context

A design note has requirements under "Requirements" and prose around them. They cannot be records: a document type makes every section at one level a record, in every document of the type. A table can be data in the middle of any document, since its annotation names its record type. A section cannot. B-413 proposed to name the section in the catalogue; since then ADR 0151 decided that a table names its set itself, because an entry in `stanza.yaml` repeats the document and breaks when the table moves.

<!-- keimeno: #72rx9pa7c6 -->
## Decision

<!-- keimeno: #514eewvspb -->
### The annotation

```markdown
<!-- stanza: #rq4k2m8x1d records="requirement" -->
## Requirements

What the system must do, agreed on 12 May.

### REQ-1: Single sign-on

- priority: high

A user signs in once.
```

- The headings one level below, up to the next heading of its own level or higher, are records of that type. What stands before the first of them is prose.
- A record is written as in ADR 0118: its title in the heading, a list of fields, then its text.
- When the type has a key field, the key is in the heading, as ADR 0126 writes it. There is no choice to make here: a list of fields that holds the key gets it moved by `stanza format`. A type without a key field takes the ID of the heading.
- The text goes into the one `rich-text` field of the type. A type with more than one needs `body="<field>"` in the annotation. A type with none has records without text.

<!-- keimeno: #fphr1nchdv -->
### The set

As for a table (ADR 0151): the sections of one type are together the set named after the type, or the one that `set="<name>"` in the annotation names. A set is of tables or of sections; one that both name is an error, with the advice to give one of them a `set`. The catalogue has no new form.

<!-- keimeno: #jenzpsvwkm -->
### What is refused

- `records` on a heading in a document whose type has `records`: a section would be a record in two ways.
- `records` on a heading that is itself under one, on a heading of level 6, and on any other block.
- Groups. A list that needs them is a document of its own, or gets a field.

<!-- keimeno: #6jfs02ax9p -->
### Older versions

An older Stanza would warn about the annotation and leave it out when it saves. A document that holds it is therefore written as `stanza-format: 3`, which an older one refuses to open (ADR 0081). Other documents keep their format.

<!-- keimeno: #bmt0yvp4kn -->
### What Create data set offers

- On a heading with a heading above it, below the title of the document: the headings beside it become records under that one, in a document with or without a type. This is also what + Property does (B-414).
- On a heading directly under the title, or with none above it, in a document without a type: a document type for the whole document, as today.
- In a document with a type, a heading directly under the title makes the title the section of the records. Without a heading above it, nothing is offered.

<!-- keimeno: #58s7a5kgk1 -->
## Consequences

- One definition of the records in a document, `recordSections` in `core`, serves both forms, so the checks, the views, the DOCX and the editor follow.
- A section can be moved to another document with its records and its set.
- A document can have several lists of records, of different types.
- Turning a table into sections and back (B-415) changes an annotation, not the catalogue.

<!-- keimeno: #s9b6xcdvxb -->
## Alternatives considered

- The section as a `source` in the catalogue, as B-413 proposed: what ADR 0151 moved away from.
- `type="requirement"` on the heading, the word a table uses: there it says what the rows are; on a heading it would seem to say what the heading is.
- `records` on a document type with the ID of a section: ties a type to one document.
- The first rich-text field as the text: a change of the order of the fields in the type would then move the text of every record.
