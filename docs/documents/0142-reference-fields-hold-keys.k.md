---
keimeno-format: 1
title: "Reference fields hold keys, and are drawn as links"
type: "adr"
decided: "2026-12-16"
items:
  - "B-410"
number: "0142"
packages:
  - "format"
  - "editor"
  - "project"
  - "vscode"
refines:
  - "0118"
  - "0121"
  - "0137"
status: "Accepted"
summary: "A reference field of a record in a section holds the key as text; the editor and the build draw each key that names a record as a link to it, and `stanza format` writes a written link as its key."
topic: "Format and domain"
---

<!-- keimeno: #enexm4xwya -->
# Reference fields hold keys, and are drawn as links

Backlog item B-410, GitHub issue #70. Refines ADR 0118 (records in sections), ADR 0121 (references to rows) and ADR 0137 (the editor's lines of fields). Decided with the product owner on 2026-12-16, who chose the key over a written link and asked that a typed key becomes a link without a step of its own.

<!-- keimeno: #n9dq67811r -->
## Context

A field of a record in a section whose type is a reference, or a list of references, is read as the text of its line: `- boundaries: [TB1](#tb00000001/TB1)` and `- boundaries: TB1` both hold the key `TB1`, which the checks look up in the set of the type the field refers to. The destination of a written link is never read, and Stanza's IDs are not anchors that GitHub follows. Yet a written link loses what it was written for: the editor keeps a list with a link as a list, not as fields, and the build writes the value as plain text.

<!-- keimeno: #nq9psyptxj -->
## Decision

- **The file holds the key.** The value of a reference field is its key, or its keys separated by a comma and a space, as in a pipe table (ADR 0118). Nothing else is written to make it a link.
- **The editor draws it as a link.** In a line of fields, each key that names a record of the project is drawn as a link, with the record's title, when it has one, on hover; Ctrl or Cmd and a click opens the record where it is, as a row of a view does (ADR 0111). A key typed into the line is drawn so once the project knows the record. A key that names no record stays text and is reported as before.
- **The build draws it as a link.** In the key-value table of ADR 0118, each value of a reference field is a hyperlink to its record: the bookmark of a row (ADR 0121) or of a heading, in the same document or in another one, as the links of a written view (ADR 0120). A row that only a field refers to gets its bookmark too. A record of a data file has no place to link to and stays text.
- **A written link is read as its key.** A line of a reference field whose text has links and no other marks is a line of fields in the editor (ADR 0137), holding its text. `stanza format` writes it as the key, and so does the editor when it writes the record. This changes the file once, not its meaning. Lines of other fields keep their marks and stay as they are.

<!-- keimeno: #x2wybz3epe -->
## Consequences

- Typing a key is enough; there is no step that makes a link, and no link that can point somewhere other than its key.
- A file that wrote links in reference fields changes once, to its keys, when it is formatted or its records are edited.
- Other Markdown viewers show the key as text.

<!-- keimeno: #kc827t3j6a -->
## Alternatives considered

- **A written link, made when the cursor leaves the line.** Every Markdown viewer would show a link, but the key and the destination would say the same thing twice and could disagree, the editor's lines of fields would have to hold marks, and a link would break when its record moved.
