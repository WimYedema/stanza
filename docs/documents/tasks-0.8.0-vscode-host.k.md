---
keimeno-format: 1
title: "Tasks of release 0.8.0: vscode-host"
type: "task-backlog"
---

<!-- keimeno: #jeb558pj6p -->
# Tasks of release 0.8.0: vscode-host

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- keimeno: #5j7ymjk78n -->
## W-08: The data editor changes records by the same call

- component: vscode-host
- release: 0.8.0
- kind: Build
- size: XS
- items: B-466
- contracts: project
- depends-on: W-01
- done: 2026-12-24

The data editor uses the call of W-01 for the owned files it edits today, so the two cannot drift. What an author sees does not change: a value that does not fit is still written and marked.

Built: with W-01, since both the old and the new call were named `addRecord`. The host side of the data editor has its first test, with the case of B-467. Removing a record still has a call of its own.

<!-- keimeno: #twhxy3vwzb -->
## W-14: The data editor shows sets of a section

- component: vscode-host
- release: 0.8.0
- kind: Build
- size: XS
- items: B-413
- contracts: project, data-protocol.ts
- depends-on: W-11
- done: 2026-12-24

The set is listed with its records, and a record opens where it is written. The data editor does not change it, as it does not change other sections.

Built: with W-11, since the new kind of source did not compile without it. The set is under the documents, and says in which documents its sections are.

<!-- keimeno: #wev4vs3scp -->
## W-18: The host makes a section a data set

- component: vscode-host
- release: 0.8.0
- kind: Build
- size: S
- items: B-414
- contracts: protocol.ts, format
- depends-on: W-11, W-17
- done: 2026-12-24

The record type is written into `stanza.yaml`, or a file of its own, and saved, as for a whole document. It refuses while `stanza.yaml` has unsaved changes.

Built: `makeSectionData` writes the type file and then the document, with one message and Undo for both. Sections of a type whose own set is a table or a data file get a set of their own, since a set is of one kind.

<!-- keimeno: #3pbgdyc9bv -->
## W-28: The host turns a table into sections and back

- component: vscode-host
- release: 0.8.0
- kind: Build
- size: M
- items: B-415
- contracts: protocol.ts, format, project
- depends-on: W-26, W-27
- done: 2026-12-24

The message, the change of the document, of the other documents and of the project's files, and one Undo for all. It refuses while one of them has unsaved changes, and names it.

Built: `plan-record-form`, which the host answers with `record-form-plan`, and `change-record-form`. Undo takes back all files or none.
