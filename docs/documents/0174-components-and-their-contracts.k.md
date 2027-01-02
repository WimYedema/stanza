---
keimeno-format: 1
title: "Components and their contracts"
type: "adr"
decided: "2026-12-23"
items:
  - "B-457"
number: "0174"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "import-docx"
  - "project"
  - "cli"
  - "editor"
  - "vscode"
refines:
  - "0165"
status: "Accepted"
summary: "The components are the packages, with vscode split into its host, its protocol, three webviews and what the webviews share; a contract is a package's index or a protocol file, held by import rules and by the message trace in npm run check."
topic: "Project and CLI"
---

<!-- keimeno: #f4cbktmhmq -->
# Components and their contracts

B-457. Refines ADR 0165, which asks for the first list of components, the contract of each and a check that holds it.

<!-- keimeno: #g6pfcab495 -->
## Context

The packages already have boundaries: each has one entry point, an `index.ts` that names what it offers, and lint rules say which packages it may import. `vscode` has 35,000 lines of source and few such rules inside it. Its folders are nearly separate all the same: with the rules below tried on the code, two imports break them. What is missing is mostly the check, not the split.

<!-- keimeno: #68wmj7f0w2 -->
## Decision

- **Components.** The packages `core`, `format`, `css`, `export-docx`, `import-docx`, `project`, `cli` and `editor` stay as they are. `vscode` becomes six components, each a folder it has today, in one package:

<!-- keimeno: #vx9e84qsm8 -->
| Component | Folder in `src` | May import, next to the packages it may import today |
| --- | --- | --- |
| `vscode-host` | `host` | the protocol |
| `vscode-protocol` | `shared` | nothing |
| `webview-document` | `webview/document` | `protocol.ts`, `webview-shared` |
| `webview-styles` | `webview/styles` | `styles-protocol.ts`, `webview-shared` |
| `webview-data` | `webview/data` | `data-protocol.ts`, `webview-shared` |
| `webview-shared` | `webview/shared` | the protocol |

- **The contract of a package** is its `index.ts`. A name added, removed or changed there is a change of contract.
- **The contract between the host and a webview** is its protocol file: the messages, and the parsers that check them. A webview knows of the project only what a message told it.
- **The checks.** Lint rules hold the table; tests are left out, since the tests of a webview use the page the host builds. `scripts/trace-message.mjs` fails when a declared message is never sent or handled, and runs in `npm run check`.
- **The two imports that break the rules** are mended: the top bar that the data editor takes from the style editor moves to `webview/shared`, and what the style editor takes from `protocol.ts` moves to a file of the protocol that both may import.
- **Edits of records move to `project`.** `host/record-edit.ts` changes the records of a data file and needs nothing of VS Code. The command line needs the same edits (B-466), so they go where both can use them.
- The components of a task in `docs/stanza.yaml` become these names.

<!-- keimeno: #0xxqx5cj68 -->
## Tried on four items of 0.8.0

On paper: which components each item touches, and which contracts it changes. The first items that are built show whether it holds.

<!-- keimeno: #vj0gxwthz5 -->
| Item | Components | Contracts it changes |
| --- | --- | --- |
| B-435, note styles in the style editor | `webview-styles`, `project` for the samples | none expected |
| B-462, order of rows and columns | tables: `editor`, `webview-document`; records: `project`, `vscode-host`, `webview-data` | `editor`, `project`, `data-protocol.ts` |
| B-466, records on the command line | `project`, `cli` | `project` |
| B-99, cell styles by value | `core` first, then `format`, `css`, `export-docx` and `editor` | `core` |

B-466 found the one thing in the wrong place, the edits of records. B-99 stays wide, since a new part of the stylesheet reaches every package that reads or draws it; after its Contract task the others can be built in parallel.

<!-- keimeno: #09376nm87x -->
## Consequences

- A task on one webview reads that folder, its protocol file and `webview-shared`, not the 35,000 lines.
- No large move of files, so a fix made on a release branch still applies to master.
- `core` has a wide contract, over 570 names with its types. It is left so until a task shows that it costs something.

<!-- keimeno: #ycspycat4d -->
## Alternatives considered

- A package per webview: the same boundaries, with more build files, and every file moves while 0.7 is being fixed.
- Splitting the host per editor: 18 of its 78 files serve more than one editor, and `editor-session.ts` uses 31 others. It is as large as `editor`, so it stays one component until the first tasks show what they had to read.
