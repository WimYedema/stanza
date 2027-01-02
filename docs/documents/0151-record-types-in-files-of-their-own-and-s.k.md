---
keimeno-format: 1
title: "Record types in files of their own, and sets found in documents"
type: "adr"
decided: "2026-12-17"
items:
  - "B-433"
  - "B-434"
number: "0151"
packages:
  - "core"
  - "format"
  - "project"
  - "vscode"
refines:
  - "0108"
  - "0145"
status: "Accepted"
summary: "A record type may be a file of its own in `types/`, where Stanza writes the types it makes; a typed table needs no entry in the catalogue: its type, or `set=\"…\"` in its annotation, names its set; the catalogue names data files."
topic: "Format and domain"
---

<!-- keimeno: #ttp0xrabkd -->
# Record types in files of their own, and sets found in documents

Backlog items B-433 and B-434. Refines ADR 0108, which keeps the record types and the catalogue in `stanza.yaml`, and ADR 0145, which writes a type and a set there when a table becomes data. Decided with the product owner on 2026-12-17, who asked that a set be named where its table is.

<!-- keimeno: #53rsrrkb5w -->
## Context

`stanza.yaml` holds three things: the project's settings, the record and document types, and the catalogue of sets. The settings are few and written by hand. The types and the catalogue grow with every table that becomes data (ADR 0145) and every section of records (B-413), and from release 0.7.0 Stanza writes most of them. Two branches that each make a table data both add to the end of `record-types` and of `data`, so they conflict, as the backlog did before ADR 0150. The entry of a table in the catalogue repeats what the table says already: its type is in its annotation, and its place is the document and its ID, which breaks when the table moves.

<!-- keimeno: #d2rgxsc0fc -->
## Decision

A record type may be a file of its own, `types/<name>.yaml` next to `stanza.yaml`, with what an entry of `record-types` holds: its label, key and fields. The file's name is the type's name. A type in `record-types` stays valid. Two types with one name, one in each place, is an error at both. Stanza writes a type it makes, as Set column types does, to its own file; a type it changes stays where it is.

A typed table needs no entry in the catalogue: its annotation names its set. Tables with `set="<name>"` in their annotation are the set of that name, their records together. The typed tables of one type without `set` are the set named after the type, as the documents of a type are one set (ADR 0109). The keys of a set differ across its tables. A view shows a set with `data: <name>`. When Set column types gives a table a type that another table has, it asks whether its rows join that table's set or are a set of their own, and writes `set="…"`, with the document's name as the default, for the latter. A new type needs no such question. The catalogue is for data files (ADR 0112) and for a set named from outside its documents; a set named in both places is an error.

A cache that Stanza writes, such as what it read from each document, is allowed for speed. It is local, in `.stanza/` and ignored by git; a build and a check give the same result without it.

<!-- keimeno: #119nwg3grc -->
## Consequences

- Making a table data adds one new file, so two branches do so without conflicts.
- Loading reads `types/` in the order of its names; the editors that change a type write to the file it is in.
- Moving a table to another document breaks nothing: its set is named in the table.
- Two documents that each have their own A-01 keep their sets apart with `set`, and write nothing to `stanza.yaml`.
- A project that names its tables in the catalogue keeps working; a check can say which entries are not needed.
