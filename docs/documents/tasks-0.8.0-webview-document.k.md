---
keimeno-format: 1
title: "Tasks of release 0.8.0: webview-document"
type: "task-backlog"
---

<!-- keimeno: #gmxz69h7sj -->
# Tasks of release 0.8.0: webview-document

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- keimeno: #axhsh2kcbg -->
## W-13: The document editor shows records under one section

- component: webview-document
- release: 0.8.0
- kind: Build
- size: S
- items: B-413
- contracts: editor, protocol.ts
- depends-on: W-10, W-12
- done: 2026-12-24

The Properties tab, the outline and the path bar show the records of the section as they show those of a whole document. The record types are in the messages already, so no new message is expected; if one is needed, it is a Contract task first.

Built: The Properties tab shows the record at the cursor with the set its section names, and the document's data has an entry for each list of records. New in the toolbar shows the type of the list at the cursor. The path bar numbers headings as the document does, so a record has no number there. A type for the whole document is not offered where a heading makes records, since it would refuse them. The outline is unchanged: it shows these headings as it shows any. No new message was needed.

<!-- keimeno: #j8y1sxfxpp -->
## W-15: Properties on a heading

- component: webview-document
- release: 0.8.0
- kind: Design
- size: S
- items: B-414
- depends-on: W-09
- done: 2026-12-24

By the UX designer: "+ Property" on a heading of plain prose, what the first property does to the headings next to it, what the line with Undo says, and Create data set on such a section. It covers a heading in a document that has a type, and headings with and without a key.

Design: `design-properties-on-a-heading`, proposed on 2026-12-24. Done when the product owner has agreed to it.

Built: The product owner agreed to the design on 2026-12-24, with its three choices: + New property in the First band, not directly under the title, and the type named after the heading above. Recorded in ADR 0177. One change since: a heading inside a section with properties shows those of that section, as it did, so it needs no line of its own.

<!-- keimeno: #y9zwtmkg2j -->
## W-19: + Property and Create data set on a section

- component: webview-document
- release: 0.8.0
- kind: Build
- size: S
- items: B-414
- contracts: protocol.ts, editor, format
- depends-on: W-13, W-17
- done: 2026-12-24

The design of W-15 in the Properties tab, with the line that says what was written and Undo.

Built: `section-setup.ts` holds both forms. What is typed in + New property is kept while the tab is drawn again. The cursor goes into the new property once the project has the type. On a section with properties, + New property adds the line that the button of the page adds. The path bar and the way up no longer name the section before a heading as if it held it.

<!-- keimeno: #b2jkcreaak -->
## W-24: Choosing what a reference shows

- component: webview-document
- release: 0.8.0
- kind: Build
- size: S
- items: B-408
- contracts: editor, protocol.ts
- depends-on: W-22, W-23
- done: 2026-12-24

"Shows" in the Properties tab of a reference, and the properties of the document in the list of `@`.

Built: the section This reference, with Shows and Follow, and the group Properties of this document. The host sends the captions of other documents with their headings.

<!-- keimeno: #731kw1zfkq -->
## W-29: Turn into sections and Turn into a table

- component: webview-document
- release: 0.8.0
- kind: Build
- size: S
- items: B-415
- contracts: protocol.ts, format
- depends-on: W-28
- done: 2026-12-24

Both in the Properties tab, under More, with the form of ADR 0179: which column is the heading and which the text, what moves, and how many references change in which documents.

Built: `record-form.ts`. Tried in a browser with made-up answers of the host, not in VS Code.
