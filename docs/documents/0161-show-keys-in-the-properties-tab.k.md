---
keimeno-format: 1
title: "Show keys in the Properties tab"
type: "adr"
decided: "2026-12-20"
items:
  - "B-447"
number: "0161"
packages:
  - "vscode"
refines:
  - "0145"
status: "Accepted"
summary: "Show keys is a checkbox in the Row section of the Properties tab of a table of data with Stanza's own key, and no longer in the column menu; it stays per person."
topic: "VS Code extension"
---

<!-- keimeno: #dnq4s01v6j -->
# Show keys in the Properties tab

Refines ADR 0145, which put Show keys in the column menu of a header cell. The acceptance test of 0.7.0 (T-06) found it hard to find there; the tester looked for it in the Properties tab of the table. The product owner accepted this on 2026-12-20.

<!-- keimeno: #kvr1gghe72 -->
## Context

The column menu of a table of data holds the alignment of the column (ADR 0154). Show keys is about the whole table, not a column, so it sat among choices of another kind. The Properties tab already has a Row section for a table of data, with the type of its rows and the ID of the row at the cursor, which is Stanza's own key when the type has no key of its own.

<!-- keimeno: #4jqyfh6g44 -->
## Decision

- Show keys is a checkbox, "IDs: Show keys", in the Row section of the Properties tab, for a table of data whose type has no key of its own. It is there with the cursor in any row, the header row too.
- It is no longer in the column menu, so that it has one place.
- What it does is as ADR 0145 says: it draws the key of each row in the left margin, and is kept per person, not in the file.

<!-- keimeno: #swamvswesp -->
## Consequences

- The column menu of a table of data holds only the alignment of the column.
- The editor still tells the host whether a table has Stanza's own key when a column menu opens; the webview no longer uses it.
