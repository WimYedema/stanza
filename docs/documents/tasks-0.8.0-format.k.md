---
keimeno-format: 1
title: "Tasks of release 0.8.0: format"
type: "task-backlog"
---

<!-- keimeno: #d1qs693cqq -->
# Tasks of release 0.8.0: format

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- keimeno: #dm9vbyschf -->
## W-02: Change and add a record in a document

- component: format
- release: 0.8.0
- kind: Contract
- size: S
- items: B-466
- contracts: format
- depends-on: W-01
- done: 2026-12-24

The names in `format` that change a field of a record in a section, or in a row of a typed table, and that add one. They take a parsed document and the record type, and give the new document or why not. The text around the record stays as it is.

The types and the tests of what is refused come here; W-03 and W-04 fill them in.

Built: with W-03 and W-04 in one pull request, since one agent did all three and nothing else waited for the names alone. `setSectionRecord`, `addSectionRecord`, `setTableRecord` and `addTableRecord` name a record by its key and give the document or a message.

<!-- keimeno: #dhbajydh1w -->
## W-03: Records in sections are changed and added

- component: format
- release: 0.8.0
- kind: Build
- size: M
- items: B-466
- contracts: format, core
- depends-on: W-02
- done: 2026-12-24

For a document of a type with `records` (ADR 0118): a field gets its line in the declared order, an empty value takes the line away, the title and the key are in the heading (ADR 0126), and the group is the heading above. A new record comes at the end of its group with the next key.

The backlog of this repository is a test: one field of one item set, and no other line changes.

Built: new text that holds more than paragraphs and lists is refused, and so is a new text for a record that holds more. The test on the backlog of this repository changes one line.

<!-- keimeno: #kcwx7wqaa2 -->
## W-04: Rows of typed tables are changed and added

- component: format
- release: 0.8.0
- kind: Build
- size: S
- items: B-466
- contracts: format, core
- depends-on: W-02
- done: 2026-12-24

For a table of a record type (ADR 0108): a cell gets the canonical form of the value, and a new row comes at the end with the next key, or with a key of Stanza's own when the type has no key field.

Built: a field without a column is refused. A new row in a table whose rows have no keys yet is refused, with the advice to run `stanza format --assign-ids`.

<!-- keimeno: #yt38r891c0 -->
## W-10: The record type in the annotation of a heading

- component: format
- release: 0.8.0
- kind: Contract
- size: S
- items: B-413
- contracts: format, core
- depends-on: W-09
- done: 2026-12-24

The annotation is read and written, and refused on any other block. `sectionRecords` and `completeRecordSections` take the records under one heading; `stanza format` gives them their keys. A document without it is written as before, to the byte.

Built: `records="…"`, with `set` and `body`, is read and written on a heading and refused on any other block. A document that holds it is format 3. The functions for records in sections, and the edits of W-03, take a part of a document as well as a document type. `stanza format` moves a key from the list into the heading, as it does in a document of records; it makes up no keys there either.

<!-- keimeno: #y8bj6t8wge -->
## W-16: The plan to make the headings under a section records

- component: format
- release: 0.8.0
- kind: Contract
- size: S
- items: B-414
- contracts: format
- depends-on: W-10, W-15
- done: 2026-12-24

As `planRecordSetup` does for a whole document (ADR 0127): from the document and a heading, the record type with its fields taken from the lines of the headings, the keys, and what changes in the document. It writes nothing. The page shows the plan and the host carries it out, so both use this.

Built: `offerSectionData` says what a heading can be given and plans it, `recordTypeOfSections` finds a type of the project that fits, `sectionTypeFields` gives the fields of a new one, and `withSectionData` and `withoutSectionData` change the document and take it back.

<!-- keimeno: #achakmghdd -->
## W-21: A reference that shows a property

- component: format
- release: 0.8.0
- kind: Contract
- size: M
- items: B-408
- contracts: core, format
- done: 2026-12-24

The atoms `stanza:title` and `stanza:field:<name>`, with or without a target, in the model, read and written, in document format 3 (ADR 0178). What each shows is worked out in one place, for the build and the editor.

Built: `PropertyReference` in `core`, with `parsePropertyAtom` and `propertyAtom`. `propertyTexts` gives what a reference shows, or why it shows nothing, from metadata, titles and sets as plain data. `drawProperties` gives a document with the text in place.

<!-- keimeno: #j52rmzh6at -->
## W-25: The field that a heading gives, by its name

- component: format
- release: 0.8.0
- kind: Contract
- size: S
- items: B-415
- contracts: core, format
- done: 2026-12-24

`title="<field>"` in the annotation of a heading with `records` names the field that the headings below give, when the type has no field `title` (ADR 0179). Every place that reads, writes, checks or edits such records takes the name from the rule, not the word `title`.

Built: the annotation has `title`, and `titleField` gives the field of a rule. A type without `title` can also be used in Set up properties….

<!-- keimeno: #33qq172xt6 -->
## W-26: A table of data as sections, and back

- component: format
- release: 0.8.0
- kind: Contract
- size: M
- items: B-415
- contracts: format
- depends-on: W-25
- done: 2026-12-24

From a document and a table or heading, the plan of the other form, or what is in the way, with the target that each reference gets. It writes nothing. The page shows the plan and the host carries it out.

Built: `tableAsSections` and `sectionsAsTable` in `table-sections.ts` give the document, the new target of each reference and the blocks that go. Each reads its result back and refuses when a value would change.
