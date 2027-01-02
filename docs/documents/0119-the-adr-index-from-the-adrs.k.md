---
keimeno-format: 1
title: "The ADR index from the ADRs"
type: "adr"
decided: "2026-12-06"
items:
  - "B-319"
number: "0119"
packages:
  - "project"
status: "Accepted"
summary: "The ADR index made from fields on the ADRs, as a Stanza document of views."
topic: "Project and CLI"
---

<!-- keimeno: #sme626j0t1 -->
# The ADR index from the ADRs

Backlog item 319, the rest of item 158, done 2026-12-06. Builds on ADR 0108 (record types), ADR 0109 (document types, and the ADRs of this repository as documents of the type `adr`), ADR 0111 (views) and ADR 0120 (views written into the file), which it is the first use of. Next to ADR 0118, which made the backlog records in sections. The product owner accepted it on 2026-12-06 with the four proposals of its open points: the index a document in `docs/documents/` in place of `docs/INDEX.md`, `packages` and `refines` as fields, and a section of proposed ADRs first.

<!-- keimeno: #gnqzsbx5vt -->
## Context

`docs/INDEX.md` tells people and agents which ADRs to read for a topic. It is plain Markdown, read in the repository and on GitHub, and CLAUDE.md sends every agent to it first. It is kept by hand: each new ADR needs a line under the right heading, and a later ADR that refines an earlier one is put on its line, so that the chain is read as a whole. It has 49 lines for 118 ADRs.

Item 158 wanted the index made from fields on the ADRs, so that nobody keeps it by hand. The ADRs have no fields for it: the record type `adr` has a number, a status, the date it was decided and its backlog items. The topic, the packages and what the ADR decides are only in the index, and what it refines only in the line under its title, as prose.

ADR 0120 writes the rows of a view into the file, so a view of the ADRs is readable on GitHub and to an agent. The index can then be a Stanza document of views.

<!-- keimeno: #90w2m7xdyd -->
## Decision

<!-- keimeno: #3wk3z7t5dk -->
### Fields on the ADRs

The record type `adr` gains four fields:

```yaml
adr:
  label: 'ADR'
  key: number
  fields:
    number: { type: text, sequence: '0000', required: true }
    status: { type: choice, values: [Proposed, Accepted, Superseded], required: true }
    decided: { type: date }
    items: { label: 'Backlog items', type: list, of: reference, to: backlog-item }
    topic:
      type: choice
      values: [Format and domain, Stylesheet and pages, DOCX export, Word import, Project and CLI, Editor, VS Code extension]
      required: true
    packages: { type: list, of: choice, values: [core, format, css, export-docx, import-docx, project, cli, editor, vscode] }
    summary: { type: text, required: true }
    refines: { type: list, of: reference, to: adr }
```

- `topic` is a section of the index. The values are the headings of the index now, without the packages they name.
- `packages` are the packages the ADR is about; left out for an ADR about the product or the repository.
- `summary` is one line that says what the ADR decides, as the index says it now. It is what an agent reads to choose the ADR.
- `refines` names the earlier ADRs that this one refines or supersedes in part, so that a chain can be followed. The line under the title still says it in prose, with the reason.

<!-- keimeno: #n7kv60zfk6 -->
### The index is a document of views

`docs/documents/adr-index.stanza.md` takes the place of `docs/INDEX.md`. Its text before the views is what `INDEX.md` says before its topics now: how to read the index, and the other documents. Then a section per topic, each with one view:

````markdown
## Editor

```stanza-view
data: adrs
filter: { topic: Editor }
fields: [number, packages, summary, refines]
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0022](0022-editor-schema-and-adapter.stanza.md) | editor | The schema of the editor and its adapter to the document model (read first). | |
````

- A row per ADR, in the order of their numbers. The number links to the ADR, and each ADR it refines links to that one (ADR 0120).
- A first section, "Not decided yet", shows the ADRs with the status Proposed, so that they are not taken for decisions.
- CLAUDE.md, `AGENTS.md` and the other documents that name `docs/INDEX.md` name the new document. `docs/INDEX.md` goes.
- A new ADR needs its fields, and no line written by hand: `npm run docs:fix` writes the tables, and `npm run docs:check` fails while one is out of date.

<!-- keimeno: #spz151rwwa -->
### The ADRs are migrated once

A one-time script gives each of the 118 ADRs its topic, packages and summary from its line in the index now, and `refines` from the ADRs named in the line under its title. A line of the index that names several ADRs gets a summary per ADR, written by hand where the line does not split. The migration is checked by reading the new index against the old one.

<!-- keimeno: #y1wwj65a67 -->
## Consequences

- Nobody keeps the index by hand; a new ADR without a topic or a summary is an error of `stanza validate`.
- The index is tables with a row per ADR, 118 rows and not 49 lines. Its chains are no longer lines, but each ADR names what it refines.
- The index is drawn in the editor and the build like any document, and the data editor lists the ADRs with their new fields.
- It is the first document that depends on ADR 0120, and waits for it.

<!-- keimeno: #xs1d70v9kj -->
## Alternatives considered

- **A script of this repository that writes `docs/INDEX.md`,** the first draft of this ADR. No change to Stanza, but a generator and a check of its own for one file, while the views that a document shows stay unreadable on GitHub.
- **A line per chain, as now.** An ADR on the line of the earliest ADR it refines. Chains branch (0105 refines 0054, 0055, 0080 and 0086), so a line per chain needs rules that a person keeping the index applies by judgment, and a view has no such grouping.
- **One view of all ADRs, grouped by topic.** Views have no group rows yet (item 206); a view per topic gives the same sections with what views have now.
