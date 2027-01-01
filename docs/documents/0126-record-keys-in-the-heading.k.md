---
keimeno-format: 1
title: "Record keys in the heading"
type: "adr"
decided: "2026-12-09"
items:
  - "B-355"
number: "0126"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
refines:
  - "0118"
status: "Accepted"
summary: "A document type may put the key of its records in their headings, as `<key>: <title>`."
topic: "Format and domain"
---

<!-- keimeno: #8s4fam204s -->
# Record keys in the heading

Backlog item 355, asked for by the product owner on 2026-12-09 after items 352 and 333, who decided its open points the same day, proposed one default style for record headings, and accepted it on 2026-12-09. Refines ADR 0118 (records in sections), which decided that a heading never holds the key as typed text. Keeps ADR 0070: Stanza does not guess what a document calls its headings; here the document type states it.

<!-- keimeno: #je8hdz2nct -->
## Context

In this repository's backlog the key is a line of the field list, `- number: 158`, under a heading that has only the title. The key is not in the outline, the table of contents, the reference picker or the heading on GitHub, and an item is found by searching for `number: 158`. Authors of requirement lists, risk registers and decision logs write the key in the heading ("REQ-12: Single sign-on"), and Word documents arrive that way. Item 352 turns a typed key in the text into a reference; a key that is also in the heading reads the same in both places.

<!-- keimeno: #schsxkx6dw -->
## Decision

- **The document type says so,** in `records`: `heading: '{number}: {title}'`. The pattern is the key field, a colon and a space, and `title`; no other separator for now. Without `heading`, ADR 0118 holds.
- **A key in a heading is letters, an optional hyphen, and digits:** `T6`, `TB3`, `REQ-12`, `B-158`. The same form is what item 352 finds in text, so a key in a heading is always one that can be found. A key field with a sequence (ADR 0108) must then have a prefix of letters, such as `'B-0'`; a type whose sequence cannot give such keys, or a key that does not have the form, is `record-heading-key` (error).
- **The field list no longer holds the key.** A key in the list is `record-key-in-list` (warning), and `stanza format` moves it into the heading. A heading that does not start with a key, a colon and a space is `record-heading-key`. A duplicate key stays the check of ADR 0108.
- **A record heading is not numbered** by the stylesheet (ADR 0011), and does not change the counters, as an unnumbered heading does not. Item 333 does not take its key for a typed section number.
- **One default style for record headings, `record-heading`,** whatever their level, as `heading-1` to `heading-6` are the defaults of headings (ADR 0006). The level of a record heading still says where the record sits in the outline, but not how it looks: records of one type look alike, in a list at level 3 or at level 2. A stylesheet that declares no `record-heading` gets a built-in one, as for `caption` (ADR 0102): the text of the body, bold, with space before, kept with next. The table of contents does not list record headings: a list of records is not a part of the document. A record heading can name another style in its annotation, as any heading can. `numbered` on `record-heading` gives `numbering-not-applicable`.
- **No record inside a record,** for now, as ADR 0118 has it: a document type has records at one level, and a heading below it in a record's body is `record-body-content`.
- **The heading keeps its ID.** A link goes to the record as before; only the anchor on GitHub, which is made from the text, changes.
- **In the editor** the key is typed text of the heading, checked as above. Insert record writes the next key of the sequence, a colon and a space into the heading. The reference picker shows headings as they are, so it shows the key.
- **A change of the type moves the key:** `stanza format` moves it into the heading when `heading` is added, and back into the field list when it is removed.

<!-- keimeno: #s8xwdsw5cj -->
### This repository

The backlog's keys become `B-158`, with the prefix `B-` (product owner): the field `number` gets the sequence `'B-0'`, and `backlog` and `backlog-done` get `heading: '{number}: {title}'`, so item 158 is `### B-158: Dogfood the backlog and the ADR index`. The keys in `depends-on` and in the `items` of the ADRs change with them, which `stanza format` cannot do and a one-off script does. Text that says "item 158" stays as it is; item 352 offers to make it a reference. CLAUDE.md then says to search for `B-158:`. Commit messages before the change keep the bare number.

<!-- keimeno: #bqhqw4yv5c -->
## Consequences

- The key is where people look for it: the outline, the contents, the picker and GitHub.
- A document type has two places for a key, chosen once per type.
- A heading's text now holds data, so a change to it can be an error. Only a heading at the level of the records, in a document of such a type.
- Keys of digits alone cannot be in a heading.

<!-- keimeno: #jzdd0hjzth -->
## Alternatives considered

- **The key in the field list only** (ADR 0118). Clean data, but the key is hidden where people look for it.
- **Reading any leading code from any heading.** Guessing what a document calls its headings, which ADR 0070 rules out.
- **A full stop as the separator.** "158. Title" reads as a heading number, and "2.3 Title" as a section.
- **Keys of digits alone, found in text after a word such as "item".** Each record type would need its word, in each language; a prefix in the key says the same in the key itself.
