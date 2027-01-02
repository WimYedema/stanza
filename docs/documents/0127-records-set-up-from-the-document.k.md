---
keimeno-format: 1
title: "Records set up from the document"
type: "adr"
decided: "2026-12-09"
items:
  - "B-358"
  - "B-359"
number: "0127"
packages:
  - "format"
  - "editor"
  - "vscode"
refines:
  - "0114"
  - "0118"
status: "Accepted"
summary: "Create data set on a heading and Add field on a field line write stanza.yaml from the document editor."
topic: "VS Code extension"
---

<!-- keimeno: #xx5jgg3rmp -->
# Records set up from the document

Backlog items B-358 and B-359, asked for by the product owner on 2026-12-09, who decided that Create data set is not offered in a document that already has a type, and that fields are added with one click, never while typing, and accepted this ADR on 2026-12-09 with its defaults. Refines ADR 0114 (the data editor), which is the only place today where record types and document types are made, and ADR 0118 (records in sections). Builds on ADR 0126 (keys in headings).

<!-- keimeno: #5s1pqvt8jp -->
## Context

An author who writes `## B-1: First item` and `- size: M` under it has a list of records in mind. To make it one, they must write a record type, a document type with `records` and a set in `stanza.yaml` by hand. The data editor changes fields and sections of types that exist, but makes neither.

<!-- keimeno: #e8t23cezfp -->
## Decision

<!-- keimeno: #94et7arcjj -->
### Create data set

- **Where:** in the Object tab, on a heading, in a document without `type`. Not offered in a document that has one.
- **What it asks,** in the Object tab, filled in: a **name**, from the document's title, for the record type, the document type and the set alike; the **level**, the heading's; and the **key prefix**, from the heading's key (`B-1` gives `B-`), else the first letter of the name and a hyphen.
- **What it makes:**
  - a record type with `number` (text, the key, sequence `'<prefix>0'`, required), `title` (text, required), the fields that the `name: value` lines under the headings of that level name, as text, and `text` (rich-text);
  - a document type with `records: { type, level, body: text, heading: '{number}: {title}' }`;
  - a set of the catalogue, `{ sections: [<name>] }`;
  - and, in the document, `type` in the front matter and the next key before each heading of that level that has none.
- **A line says what it will do** before Create: the parts added to `stanza.yaml`, and the number of headings that get a key. A name that a record type, document type or set already has is refused, with the name.

<!-- keimeno: #4thbm9abpy -->
### Add field

- In the Record section of the Object tab (B-356), each line `name: value` that names no field of the type has **Add field**, with a type guessed from the value, which the author can change: a number, a date (`2026-12-09`) or month (`2026-12`), yes or no, a list of text when the value has a comma, and text otherwise.
- The field goes into the record type after the field of the nearest line above that names one, or before the first field of a line below, else at the end.

<!-- keimeno: #zc8641v26f -->
### Writing stanza.yaml

Both write `stanza.yaml` with the text edits of ADR 0114, which keep its comments, and **save it**, since the project is read from the files on disk and the document would otherwise still show the field as unknown. It is said before and after: a line under Add field and in the summary of Create data set says that `stanza.yaml` is changed and saved, and a message names what was added once it is (product owner, 2026-12-09). They refuse while `stanza.yaml` has unsaved changes, and say so. Undo in `stanza.yaml` takes a change back. The changes to the document are edits of the editor, which Undo takes back as other edits.

<!-- keimeno: #fgprnp2pbs -->
## Consequences

- A list of records can be made and grown without opening `stanza.yaml`.
- The data editor stays the place to rename, retype and remove.
- A click in the document editor saves another file, which no other action of the document editor does.

<!-- keimeno: #dd4d22v72a -->
## Alternatives considered

- **A wizard in the data editor.** Far from the document where the pattern is seen.
- **Leaving stanza.yaml unsaved,** as the data editor does. The document would not see the change until the file is saved, so the click would seem to do nothing.
- **Fields added while typing.** A typo would become a field (product owner).
