---
keimeno-format: 1
title: "Docs that merge without conflicts"
type: "adr"
decided: "2026-12-17"
items:
  - "B-432"
number: "0150"
packages:
  - "core"
  - "project"
refines:
  - "0118"
  - "0119"
  - "0120"
status: "Accepted"
summary: "A finished backlog item stays in place with its done date until the release moves it to the release notes; the ADR index is not written into its file; a view may say its rows are not written; ADR numbers that clash are caught before a merge and renumbered by a script."
topic: "Project and CLI"
---

<!-- keimeno: #p50z4ce010 -->
# Docs that merge without conflicts

Backlog item B-432. Refines ADR 0118, which keeps the done items in `backlog-done`, ADR 0119, the ADR index from the ADRs, and ADR 0120, which writes the rows of a view into the file. Decided with the product owner on 2026-12-17.

<!-- keimeno: #arcmrrqfe5 -->
## Context

Every pull request conflicted with every other in three files: each moved its finished items to the end of `backlog-done`, marked them done in the same paragraph of the priorities, and wrote the ADR index again. Two pull requests also took the same ADR number twice, which git does not see as a conflict: the duplicate key is found only when the checks run on both together.

<!-- keimeno: #s8xk9js2ph -->
## Decision

A finished item keeps its place in `backlog.stanza.md` and gets `- done: YYYY-MM-DD`. A pull request changes only the sections of its own items. When a version is released, `scripts/release-notes.mjs <version>` moves the done items to the release notes of that version, `release-notes-<version>.stanza.md`, a document of the type `release-notes` whose records are backlog items, as in `backlog-done`. `backlog-done` keeps the items finished before release 0.7.0; those finished after 0.6.0 move to the notes of 0.7.0.

The priorities say what comes next, not what is done: the `done` field says that.

A view may say `written: false`: its rows are drawn in the editor and the build, and not written into the file, and the check that they are up to date does not apply. The ADR index says it, so no pull request changes it. `node scripts/docs.mjs` reads the ADRs as before.

The checks fail on two ADRs with one number, so a pull request whose branch is behind is caught once it is brought up to date with master; the repository requires that before a merge. `node scripts/adr-renumber.mjs` gives the branch's ADRs that clash with master the next free numbers, and changes the mentions of them in the lines the branch added. It prints each change, and changes nothing without `--apply`.

<!-- keimeno: #zeq8mat2ya -->
## Consequences

- Two pull requests conflict in the docs only when they change the same item or ADR.
- The ADR index on GitHub shows its views and no tables: the editor, the build and `scripts/docs.mjs` show them.
- A line the branch added that names master's ADR with the same number is changed too; the printed list is read before `--apply`.
