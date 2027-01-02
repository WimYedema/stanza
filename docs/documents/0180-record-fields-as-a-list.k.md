---
keimeno-format: 1
title: "The properties of a record drawn as a list"
type: "adr"
decided: "2026-12-24"
items:
  - "B-361"
number: "0180"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0118"
status: "Accepted"
summary: "A stylesheet with `record-fields` draws the properties under a heading as lines in a paragraph style of its own, each its label, a tab and its value; without it they stay a table."
topic: "Stylesheet and pages"
---

<!-- keimeno: #j4kbwj1fzc -->
# The properties of a record drawn as a list

B-361. Refines ADR 0118, which draws the list of fields of a record in a section as a key-value table.

<!-- keimeno: #akd5ycvkne -->
## Context

A document of many records, such as a backlog, gets a small table with lines under every heading. That is right for a requirement with ten properties and heavy for an item with two. How they look is a matter of the stylesheet, as all looks are, but it has only the table to choose from. The product owner gave this a low priority on 2026-12-09, and took it into the third batch of 0.8.0.

<!-- keimeno: #0cj5mvrvrq -->
## Decision

The stylesheet may have `record-fields`:

```yaml
record-fields: { style: record-field, label: field-label }

paragraph-styles:
  record-field: { based-on: body, indent-left: 90, first-line-indent: -90, space-after: 0 }
character-styles:
  field-label: { bold: true }
```

- **With it**, each property is a line in the paragraph style `style`: its label in the character style `label`, a tab, and its value. **Without it**, the properties are the table of today, so no document changes by itself.
- **The column is the hanging indent** of that paragraph style. The values start at `indent-left`, and a value of more lines stays in the column. There is no new property for a tab stop.
- A label that is longer than the indent is followed by its value on the same line.
- `label` may be left out; the label then has the look of the line.
- It is one choice for the whole stylesheet, for records of every type. Views, forms and tables of data keep their own looks.
- The file does not change, and neither does how the properties are edited.
- The style editor shows both under the table of properties: "Draw properties as: Table, Lines", and with Lines the two styles.

A stylesheet that names a style that is not there is an error, as elsewhere. A paragraph style without a hanging indent gets a warning, since the values would not line up.

<!-- keimeno: #vc9hbya7w5 -->
## Consequences

- In Word the lines are paragraphs, so a long list of records has no small tables to walk through, and a screen reader reads each as "Owner, Ann".
- A line has no box, so a style that wants lines between the properties keeps the table.
- The default stylesheet stays with the table.

<!-- keimeno: #rggk4pvj1s -->
## Alternatives considered

- **A choice per document type.** The item names it. It would put a look in the types of the project, and two documents beside each other would differ for no reason that a reader sees.
- **A tab stop as a property of paragraph styles.** More general, but the hanging indent does this, and a tab in other text is not in the dialect.
- **Drawing as lines when a style named `record-field` is there.** One key fewer, but adding a style would then change every document.
