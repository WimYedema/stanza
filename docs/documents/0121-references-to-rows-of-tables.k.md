---
keimeno-format: 1
title: "References to rows of tables"
type: "adr"
decided: "2026-12-06"
items:
  - "B-175"
  - "B-322"
number: "0121"
packages:
  - "core"
  - "format"
  - "export-docx"
  - "editor"
  - "project"
refines:
  - "0068"
  - "0073"
  - "0120"
status: "Accepted"
summary: "A reference to a row of a typed table names the table and the key of the row (`#<table ID>/<key>`); paragraphs in cells get no IDs."
topic: "Format and domain"
---

<!-- keimeno: #jcaqftgr7c -->
# References to rows of tables

Backlog item 175, done 2026-12-06; the part in the editor is item 322, done 2026-12-06. The product owner accepted it on 2026-12-06 with the four proposals of its open points: the destination `#<table ID>/<key>`, no targets in plain tables, no IDs on paragraphs in cells, and bookmarks only on rows that are referred to. Refines ADR 0068 (references inside a document), ADR 0073 (references between documents) and ADR 0120 (the links that a written view gives its rows). Builds on ADR 0108 (record types and keys) and ADR 0009 (bookmarks).

<!-- keimeno: #qjgyyhrxf9 -->
## Context

A reference is a link to the ID of a block (ADR 0068), and only top-level blocks have IDs: an annotation is read before a top-level block only. A document such as a threat model lists its trust boundaries, TB1 to TB8, as the rows of one table, and the text says "crosses TB3" in many places. That mention cannot be a reference now. The nearest target is the table.

A row of a table of a record type is a record, with a key (ADR 0108): a key field of its type, such as `id` holding `TB3`, or a column `key` that Stanza fills. So a row can already be named without new syntax in the table. The project knows the record only by its table (`RecordSource.nodeId`), so a written view (ADR 0120) links a row of a table to the table, not to the row.

A paragraph in a cell has no key and no ID. Giving it one needs an annotation inside a cell, which the dialect does not have.

<!-- keimeno: #fjjtntec4h -->
## Decision

<!-- keimeno: #5wzjmb3x8d -->
### A row is named by its table and its key

- A reference to a row is a link whose destination is `#`, the ID of the table, `/` and the key of the row: `[TB3](#t3k9x2m7qa/TB3)`. Between documents it is `boundaries.stanza.md#t3k9x2m7qa/TB3`, as ADR 0073 and ADR 0077 write it.
- The key is written as it is in a URL fragment: a character that a fragment may not hold is percent-encoded, so a key with a space is `#t3k9x2m7qa/Data%20store`.
- Only a row of a table of a record type is a target, since only it has a key. A plain table is given a record type to make its rows targets; there is no ID on a plain row.
- The table and the key are both needed: keys are unique in their table, not in the document, and the table's ID keeps a reference stable when another table gains the same key.

<!-- keimeno: #z32gr0tvgf -->
### Checks

- A reference to a key the table does not have, or to a table that is not of a record type, is `broken-reference`, as for a missing block. A row that is deleted, or whose key changes, breaks its references and they are reported; they never turn into plain text.
- The index of references (`indexReferences`) gains the rows of typed tables as targets, so incoming references, broken references and the "referred to by" lists cover them.

<!-- keimeno: #smfs8qd36c -->
### Output and the editor

- **DOCX.** A row that is referred to gets a bookmark on the content of its first cell, named from the table's ID and a hash of the key, since a bookmark name holds only letters, digits and `_` and at most 40 characters (ADR 0009). Rows that nobody refers to get none.
- **Editor.** Making a reference (ADRs 0069, 0071) offers the rows of typed tables by their key and the first text field of their type; following one goes to the row.
- **Written views.** The links of ADR 0120 go to the row of a table record (`file.stanza.md#<table ID>/<key>`), not to the table.
- The text of a reference stays as written. Showing the key or another field of the row is items 176 and 321.

<!-- keimeno: #w652520cmh -->
### Paragraphs in cells get no IDs

A paragraph in a cell is not a target. The row is the unit a document names ("TB3", "risk R12"), and it has a key. An annotation inside a cell would add a syntax to pipe tables and to the body of a `stanza-table`, and would show as noise in every cell that holds one.

<!-- keimeno: #ajsng48kfh -->
## Consequences

- The threat model gives its table of boundaries a record type with a key field, and "TB3" in the text becomes `[TB3](#<id>/TB3)`.
- No change to the dialect: the destination of a link is already free text; the parser of references reads the part after `/`.
- On GitHub such a link goes to an anchor that is not there, as every reference does now (ADR 0068).
- A key field that is renamed or edited breaks references. A quick fix that rewrites them to the new key is later work.

<!-- keimeno: #b6hr65zw1z -->
## Alternatives considered

- **An ID on each row**, for example an annotation comment in the first cell. It works for plain tables, but adds a syntax inside pipe tables and a second name next to the key of a typed row.
- **The key alone** (`#TB3`). Short, but keys are unique only in their table, and the ID space of blocks and keys would mix.
- **IDs on paragraphs in cells**, by an annotation at the start of the paragraph. Finer targets, at the cost of a new place for annotations, in both forms of a table. It can be added later if a document needs it.
