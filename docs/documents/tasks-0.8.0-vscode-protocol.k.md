---
keimeno-format: 1
title: "Tasks of release 0.8.0: vscode-protocol"
type: "task-backlog"
---

<!-- keimeno: #gc4g0eak78 -->
# Tasks of release 0.8.0: vscode-protocol

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- keimeno: #d7xe5pc22a -->
## W-17: The message that makes a section a data set

- component: vscode-protocol
- release: 0.8.0
- kind: Contract
- size: XS
- items: B-414
- contracts: protocol.ts
- depends-on: W-15, W-16
- done: 2026-12-24

What the page asks the host, with its parser: the heading, and the names the author chose or the defaults. `create-data-set` stays for a whole document, unless the ADR of W-09 says otherwise.

Built: `make-section-data` gives the sections under a heading a new type, with the properties as they are to be and the letters of the IDs; `use-section-type` gives them a type of the project. The host finds the set and says what was written.
