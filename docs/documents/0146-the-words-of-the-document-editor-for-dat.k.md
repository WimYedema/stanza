---
keimeno-format: 1
title: "The words of the document editor for data"
type: "adr"
decided: "2026-12-16"
items:
  - "B-426"
number: "0146"
packages:
  - "core"
  - "editor"
  - "vscode"
refines:
  - "0127"
  - "0134"
  - "0145"
status: "Accepted"
summary: "The document editor names data in the author's words (principle 19 of `ux-principles`): properties, columns, rows, types such as Checkbox and Link to, an ID for a key and a bookmark for a block's ID; the data editor keeps the model's words."
topic: "VS Code extension"
---

<!-- keimeno: #x7j0h8aydv -->
# The words of the document editor for data

Backlog item B-426. Refines ADR 0127 (Create data set and Add field), ADR 0134 (the record hints) and ADR 0145 (the column menu), which name what they offer in the words of the model. Decided with the product owner on 2026-12-16, after a review of the words of Word, Excel, Notion and Airtable; the principle is number 19 of `ux-principles`.

<!-- keimeno: #tfpbesyew0 -->
## Context

Release 0.7.0 aims at authors who use data without needing to learn its model. The document editor said record type, data set, record, field and key, words that an author must learn before a feature means anything to them.

<!-- keimeno: #3gvgtjn4dr -->
## Decision

The document editor uses the words of principle 19 of `ux-principles`; the data editor, `stanza.yaml`, the CLI and the messages of the checks keep the model's words. What the ADRs it refines name changes as follows:

<!-- keimeno: #6rackmnwrn -->
| Before | Now |
| --- | --- |
| Create data set, the hint Create records… | Add properties to these sections, the hint Add properties to these sections… |
| Add field size, the hint Add field size… | Add property size, the hint Add property size… |
| the hint Make data… (ADR 0145) | Set column types… |
| the column menu's "Values:" and "yes or no", "a list", "a reference to" | Type: Checkbox, Multiple values, Link to |
| Edit record type | Edit columns… for a table, Edit properties… for sections |
| Show data set | Show all followed by the set's name, "Show all risks" |
| the rows Record type and Data set | Each row is a, Each section is a; the set is named by its button |
| Record 3, Record B-7 | Row 3, Backlog item B-7 |
| Key, Key prefix | ID, ID prefix |
| the ID of a block, in the Properties tab | Bookmark |
| Insert record | New followed by the type's label, "New Risk" |

Each action that writes `stanza.yaml` still says so, in the new words.

<!-- keimeno: #ptwfeb25pe -->
## Consequences

- An author meets words they know from the tools they use; the model's words are where the model is edited.
- A message of a check, read in the Problems tab, can still say record or field. Those messages are also the CLI's, which is read by people who edit the model.
- New features take their words from principle 19, not from the model.
