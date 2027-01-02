---
keimeno-format: 1
title: "Tasks of release 0.8.0: core"
type: "task-backlog"
---

<!-- keimeno: #6efap301m0 -->
# Tasks of release 0.8.0: core

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- keimeno: #3bg9cqecqw -->
## W-09: A section of a document as the source of a set

- component: core
- release: 0.8.0
- kind: Contract
- size: M
- items: B-413
- contracts: core
- done: 2026-12-24

The ADR of B-413 and the model that follows from it. The product owner decides the ADR before the code starts. It settles:

- the annotation of a heading that names the record type, and the source of a set that names the heading, which looks the same as one that names a table;
- which field holds the body, and whether groups are possible;
- what such a section does in a document whose type has `records`;
- what Create data set offers on a heading, there and in B-414.

In `core`: the heading holds its record type, and `recordSections` finds the records under one heading as well as those of a whole document, so that `format`, the editor and the hints keep one definition.

Built: ADR 0176, `records` on a heading, and `recordAreas`, which gives each part of a document whose headings are records, with what is wrong with the others. `recordSections` takes such a part as well as a document type, so its callers did not change. The set is named by the heading, not by a source in the catalogue as B-413 had it.

<!-- keimeno: #91q7eemfdw -->
## W-20: The hint finds sections that could have properties

- component: core
- release: 0.8.0
- kind: Build
- size: XS
- items: B-414
- contracts: core
- depends-on: W-09
- done: 2026-12-24

The hint of ADR 0134 is offered on a section whose subsections have lines of `name: value` in a document that has a type too, and opens Create data set there.

Built: The hint is given once for the headings beside each other, not once per level, also in a document with a type; there not directly under the title. It opens Set up properties….
