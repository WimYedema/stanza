---
keimeno-format: 1
title: "New property under a record's list"
type: "adr"
decided: "2026-12-17"
items:
  - "B-405"
number: "0148"
packages:
  - "editor"
refines:
  - "0118"
  - "0137"
  - "0146"
status: "Accepted"
summary: "The buttons under the properties of a section in a data set end with + New property, which adds an empty line for a property the type does not have; the hint Add property then offers it to the type."
topic: "Editor"
---

<!-- keimeno: #62qhbb40et -->
# New property under a record's list

Backlog item B-405. Refines ADR 0118, which offers under a record's list the fields it does not have, and ADR 0137, under which no line is added to the list by typing. Words of ADR 0146. Decided with the product owner on 2026-12-17.

<!-- keimeno: #zjvcdctkd0 -->
## Context

In the second acceptance test of 0.6.0 the author wanted to add a property that the type does not have, `deadline: 2027-03-01`, to a section. Typing `-`  under the list of an existing section makes a separate list, which says nothing. In a new section, an empty line that names no property is marked as wrong before anything is typed in it.

Letting `-`  under the list add a line to it would add a line where an author did not ask for one, and was turned down. The buttons under the list, `+ Estimate`, are where an author already adds a line.

<!-- keimeno: #7m2wghvcdf -->
## Decision

The buttons under the properties of the section at the cursor end with `+ New property`, also when the section has every property of its type. It adds an empty line at the end of the list, or the list with that line, and puts the cursor in it.

An empty line that names no property shows `name: value` in grey in place of the mark that says it is wrong. Once a name and a colon are typed it is marked as a property the type does not have, and the hint Add property opens the Properties tab to add it (ADRs 0127, 0134 and 0146). An empty line that is left stays until it is removed, as before.

<!-- keimeno: #vbd9x9bw18 -->
## Consequences

- An author adds a property of their own where they add the others, and the step that writes `stanza.yaml` stays the one of the hint.
- `-`  under the list still makes a list of its own.
