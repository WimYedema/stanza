---
keimeno-format: 1
title: "One button for properties, and a row to name a new one"
type: "adr"
decided: "2027-01-01"
items:
  - "B-548"
number: "0204"
packages:
  - "editor"
  - "vscode"
refines:
  - "0148"
  - "0199"
status: "Accepted"
summary: "One + in the margin adds a property to a section: one it does not have yet, or a new one, which is named in a row of its own and is a property of the type as soon as the name is left."
topic: "Editor"
---

<!-- keimeno: #q5enx5c1rr -->
# One button for properties, and a row to name a new one

B-548. Refines ADR 0148, which puts + New property under the properties of a section and has its author type `name: value`, and ADR 0199, which leaves the buttons under the properties in the text.

<!-- keimeno: #cnwa9h1kck -->
## Context

In the acceptance test of 0.8.0 the author used + New property and typed `Reviewer: Ben`. Nothing became a property: the line was marked as wrong, because a name in the file has no capitals. The empty line had its text in the column of the values, where a row with an empty label was expected. The buttons took a line of the page, as those of a table did before ADR 0199.

<!-- keimeno: #94vmrzfk1h -->
## Decision

**One + in the left margin**, on the bottom edge of the properties of the section at the cursor, as that of a table row. It takes no space. It opens a list of the properties that the section does not have, with "required" beside those that are, and New property… as the last. When none is missing, the + adds a new property without the list.

**A new property is a row with a field for its name**, in the column of the labels. The row is no part of the document until it has a name.

- Enter, Tab or a colon ends the name and goes to the value. Clicking elsewhere ends it too, and leaves the cursor there.
- The name is the label, as typed. The property is text, in the type of the sections, so every section of that type can have it. The Properties tab changes its type.
- A name that the type has already is that property.
- Escape, or an empty name, takes the row away. A name that cannot be used stays, with the reason beside it.

**Undo takes back both.** The line is one edit, and the file of the type follows it. The property stays when another document has a value for it.

<!-- keimeno: #nx604fbmjw -->
## Consequences

- Adding a property that the type has takes one more click than before.
- The type gets a property without a question, also when other documents use the type. The message says which file changed.
- A line with an unknown name that is in the file already keeps its mark and the hint Add property.

<!-- keimeno: #akeg3aek1w -->
## Alternatives considered

- **Accept capitals in a typed `Reviewer: Ben`.** The author would still have to know how a line is written, and use a hint to add the property.
- **A + for each missing property in the margin.** There can be many, and a + does not say which one it adds.
