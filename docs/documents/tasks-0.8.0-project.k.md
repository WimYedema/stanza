---
keimeno-format: 1
title: "Tasks of release 0.8.0: project"
type: "task-backlog"
---

<!-- keimeno: #wxgn2ty5xz -->
# Tasks of release 0.8.0: project

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- keimeno: #he80re28j7 -->
## W-01: One way to change a record of any set

- component: project
- release: 0.8.0
- kind: Contract
- size: M
- items: B-466
- contracts: project
- done: 2026-12-24

The ADR of B-466 and the names in `project` that follow from it. The product owner decides the ADR before the code starts. It settles:

- the calls to read, set and add a record of a set by its key, written out first for the commands of W-06 and W-07 and for the data editor;
- how a value that its field does not allow is refused, where `setRecordField` writes it for the checks to report;
- what comes back: the new text of each file that changes, and nothing written;
- whether rich-text fields can be set, and which sets refuse an edit: a file that Stanza does not own, and the revisions from Git.

A record of an owned data file works at the end of this task, by `record-edit.ts`; the other sources are refused with a message until W-05. The tests go through the index. An agent with only the contract writes the calls of W-07, as `contract-principles` asks.

Built: ADR 0175, with `changeRecord` and `addRecord`. The errors are found by reading the sets with the change and without it, so a broken reference in another set counts too. The answer also gives the file and the place of the record. An agent that saw only the types wrote both commands and got each stated outcome right; its questions, on the notation of values, on what is refused and on the path when nothing changes, are answered in the contract since.

<!-- keimeno: #mjqwdnagsj -->
## W-05: Every source of a set can be changed

- component: project
- release: 0.8.0
- kind: Build
- size: M
- items: B-466
- contracts: project, format
- depends-on: W-03, W-04
- done: 2026-12-24

The calls of W-01 for sections, for tables, also those the catalogue does not name (ADR 0151), and for documents that are records (ADR 0109): a field of those is in the front matter, and a new record is a document made as `stanza new document --type` makes it.

A record is found in the document it is in. A key that more records have is refused.

Built: the answer also holds the documents whose written views show the change, so that nothing is left for `stanza format`. A form, and a document with more than one table of the set, are refused. A new document gets its title from the value `title`. A link in a new rich text that leads nowhere is left for `stanza validate`.

<!-- keimeno: #9j0jsappc4 -->
## W-11: Sets of records under one section

- component: project
- release: 0.8.0
- kind: Build
- size: M
- items: B-413
- contracts: project, format, core
- depends-on: W-10
- done: 2026-12-24

Such a section is loaded as a set, whether the catalogue names it or not, and checked with its references. Views draw it, the DOCX draws the fields of its records as for a whole document (`record-drawing.ts`), and the uses of the type name it.

Built: the headings that name one set are together one set, a new kind of source with the heading of each record. A set of tables and one of sections with one name is an error, as ADR 0176 says. Checks, views, the DOCX, `stanza format`, the uses of a type and `stanza records` take them through one function, `areasOf`, which gives the parts of a document whose sections are records.

<!-- keimeno: #nh11epr97v -->
## W-22: The project checks and builds references that show a property

- component: project
- release: 0.8.0
- kind: Build
- size: S
- items: B-408
- contracts: core, project
- depends-on: W-21
- done: 2026-12-24

Each reference is checked against the documents and data that were read, and is text with a link in the DOCX. A record type can say what references to its records show.

Built: `properties.ts` in `project`; `property-reference-unknown` and `property-reference-empty`; `shows` on a record type. A build puts the text in before the exporter, which needed no change. The ADR index shows the numbers of the ADRs it refines.

<!-- keimeno: #5efvj17tsd -->
## W-27: References follow their target to another place

- component: project
- release: 0.8.0
- kind: Build
- size: S
- items: B-415
- contracts: project
- depends-on: W-26
- done: 2026-12-24

The documents of a project whose references point at given targets, with those references changed to others: links, numbers and properties. The words of a reference stay.

Built: `retargetReferences` in `core` and `planRecordForm` in `project`, which also chooses the set: records that leave a set with others become a set of their own.
