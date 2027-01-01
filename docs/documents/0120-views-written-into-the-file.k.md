---
keimeno-format: 1
title: "Views written into the file"
type: "adr"
decided: "2026-12-06"
items:
  - "B-320"
  - "B-319"
number: "0120"
packages:
  - "core"
  - "format"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0111"
status: "Accepted"
summary: "Views written into the file: the rows of a view as a table marked `written`, kept up to date by `stanza format` and on save."
topic: "Format and domain"
---

<!-- keimeno: #8tvtgdawk9 -->
# Views written into the file

Backlog item 320, done 2026-12-06; from the discussion of item 319 with the product owner on 2026-12-06. Refines ADR 0111 (views), whose decision that the result of a view is never written into the file it reverses. Next to ADR 0104, which keeps the pictures of diagrams in the repository, and ADR 0118, which made the backlog readable as its file. The product owner accepted it on 2026-12-06 with the four proposals of its open points: always written, the definition kept as the fence of ADR 0111, references and keys as links, and out of date a warning of `stanza validate` and a failure of `stanza format --check`.

<!-- keimeno: #ytrxwd3ad3 -->
## Context

ADR 0111 drew a view wherever a document is shown or built, and never wrote its rows into the Markdown file, so that the data has one place and Git shows only real changes. On GitHub, and to an agent that reads the file, a view is its YAML.

Since then two decisions ran into that:

- **ADR 0118** made the backlog records in sections, and not a set with views of it, because "a list that people read in the file has to be readable as the file".
- **Item 319** wants `docs/INDEX.md` made from fields on the ADRs. A view of the set `adrs` by topic is that index, but CLAUDE.md sends every agent to it, and an agent reads the file. Without a written result, the index needs a script of its own (the first draft of ADR 0119).

Stanza already keeps results that it can make again where a reader needs them: the pictures of diagrams are written to `assets/diagrams/` with a hash of their source (ADR 0104), and a table of contents is a field in DOCX whose entries are its cached result (ADR 0018). The rows of a view can be kept the same way: written under the definition, which stays the truth, and made again when the data changes.

The reasons of ADR 0111 against it were that every change of data changes the documents that show it, that the rows can be out of date between saves, and that Git would show changes that are not real. The first is what a reader of the file wants to see: an ADR added changes the index. The second is a check. The third does not hold when the rows are the same bytes for the same data.

<!-- keimeno: #7r04b7cryf -->
## Decision

<!-- keimeno: #hk0cq3j7b4 -->
### The rows under the definition

The result of a view is written into the file as a table, right after the `stanza-view` block and before its caption:

````markdown
<!-- stanza: #v4k8p2m7qa .table-grid -->
```stanza-view
data: risks
fields: [title, likelihood, owner]
filter: { status: open }
sort: [-likelihood, title]
```

<!-- stanza: written -->
| Title | Likelihood | Owner |
| --- | --- | --- |
| Supplier fails | High | Ann |
| Data centre floods | Low | Ben |

<!-- stanza: .caption -->
The open risks
````

- **The table is the view's, not the document's.** The annotation `written` marks it, and has nothing else: the ID, the style and the caption stay the view's. The parser reads the table into the view as its written result; it is never a table of the document, never a source of data, and never edited.
- **It is the table the view draws** (ADR 0111): the labels of the fields, the values as the stylesheet's `values` format them, a key-value view as two columns with the labels in the first. It is a pipe table, or a `stanza-table` block when a value of rich text needs one (ADR 0048).
- **A reference, and the key of a record, are written as links** to where the record is, when that is a place in the project: a document, or the heading of a record in a section. On GitHub the index then links to each ADR.
- **Always.** Every view has its written table; there is no option to leave it out. What the file shows on GitHub is what Stanza shows.

<!-- keimeno: #z7zfx7v0vd -->
### Written by format, checked by validate

- `stanza format` writes the tables of the views from the project's data, as part of the normal form of a document. A document whose written tables differ from what its views give now is not in normal form, so `stanza format --check` reports it, and `npm run docs:check` with it.
- `stanza validate` reports a written table that is out of date as `view-out-of-date`, a warning, with a fix that writes it again. It shows in the editor's Problems tab and in the Problems of VS Code.
- The editor writes the tables when it saves a document, from the data it draws the views with.
- A view that cannot be drawn, for an unknown set or a set with errors, keeps the table written last, and its check says why (ADR 0111).
- The build never writes a file, and never reads the written table: it draws each view from the data, as now. A build from a commit with a table out of date is still right.

<!-- keimeno: #9rnsf8nm33 -->
### Checks

<!-- keimeno: #nrgg5v8bdp -->
| Code | Level | When |
| --- | --- | --- |
| `view-out-of-date` | warning | The written table of a view is not what the view gives from the data now, or is missing. |
| `written-table-alone` | error | A table marked `written` is not right after a `stanza-view` block. |

<!-- keimeno: #vqn5rf8pxt -->
### Code

- `format`: reading a `written` table into its view, and writing it.
- `core`: the written table of a view in the document model; the rows of a view as the text of a table, with links.
- `project`: `stanza format` and `stanza validate` with the data of the project; the fix.
- `editor` and `vscode`: the written tables on save; the editor still draws the view, read-only.

<!-- keimeno: #sf9xexx2x5 -->
## Consequences

- A view is readable as the file: on GitHub, to an agent, and in a diff. The ADR index can be a Stanza document of views by topic (ADR 0119).
- A change of data changes the files of the documents that show it, once `stanza format` or the editor writes them; CI says so until it is done.
- The definition stays the one truth: a hand edit of a written table is undone by the next format, and the check says so before.
- A document's normal form depends on the project's data, not only on its own text. `stanza format` of one file reads the project's data first.

<!-- keimeno: #aaj7afgn84 -->
## Alternatives considered

- **Never written, as ADR 0111 decided.** The data has one place, but a view is its YAML wherever the file is read, which is where agents and reviewers on GitHub read it.
- **Written only when a view asks for it** (`written: true`). Less churn in documents whose readers use the build, but two kinds of view, and a reader of the file cannot tell which one shows rows.
- **The definition in a comment, the table alone visible** (`<!-- stanza-view … -->` before the table). Cleaner on GitHub, but a second syntax for a view, a migration of the views that exist, and a definition that a reader of the rendered file does not see.
- **A script per file that needs one,** such as the index. No change to Stanza, but every such list needs its own script and check, and the documents keep views that GitHub cannot show.
