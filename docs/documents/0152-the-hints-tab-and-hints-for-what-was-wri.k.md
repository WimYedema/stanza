---
keimeno-format: 1
title: "The Hints tab, and hints for what was written before"
type: "adr"
decided: "2026-12-17"
items:
  - "B-354"
  - "B-416"
number: "0152"
packages:
  - "core"
  - "editor"
  - "vscode"
  - "cli"
refines:
  - "0132"
  - "0105"
status: "Accepted"
summary: "The Hints tab lists every hint of the document by kind, with Apply and Dismiss for one or a kind at once; `stanza hints` lists them for a project; after an update, a document says once which of its hints are new."
topic: "Editor"
---

<!-- keimeno: #2jdpq45max -->
# The Hints tab, and hints for what was written before

Backlog items B-354 and B-416. Refines ADR 0132, which shows a hint only on a block touched in the session and leaves the whole list to a Hints tab, and ADR 0105, the tabs of the inspector. Decided with the product owner on 2026-12-17.

<!-- keimeno: #55m6jfsrb6 -->
## Context

A hint comes only on a block that was typed, pasted or edited (ADR 0132), so that an old or imported document is not covered with them. That leaves no way to see the hints of a document as a whole, and a document written before a release never gets the hints the release adds: tables that could be data (ADR 0145), typed title matter (ADR 0143), typed numbers that could be references (ADR 0135).

<!-- keimeno: #w7bwtke48q -->
## Decision

**The Hints tab**, after the Problems tab, lists every hint of the document: all detectors over all blocks, not only the touched ones. It runs when the tab is shown, and again a moment after an edit while it is shown, never on each key. Hints are grouped by kind, each kind with its count and its label in the author's words (ADR 0146). An entry shows the first words of its block; choosing it goes to the block. Each entry has Apply and Dismiss; each kind has Apply all and Dismiss all, each one step for Undo. Apply all applies from the end of the document to the start and runs the detectors again after each, so that one conversion does not spoil the next. A hint that opens the Properties tab (ADR 0134) has Open in place of Apply, and is not in Apply all. Dismissed hints are not listed; Show dismissed lists them with Restore. The tab's title has the count, and the tab is not shown when there are none.

**`stanza hints <project>`** prints the hints of each document, a line each with its file, line, kind and label, and exits 0: hints are not checks (ADR 0132). `--file` narrows it as for `validate`. Dismissals are the person's and are not in the project, so the command lists all.

**New since an update.** The host remembers, per person, the version of the extension that last opened each project. When a newer version opens it and a document has hints of a kind added since, the Hints tab says so once at its top ("New in 0.7.0: 3 tables could have column types"), and the tab's title is marked until it is shown. Each detector names the version it came in. Nothing changes the files until a hint is applied.

<!-- keimeno: #vf00nc0haz -->
## Consequences

- The detectors must be fast enough to run over a whole document: the corpus of ADR 0101 gets a benchmark for them.
- The inline hints of ADR 0132 stay as they are: the tab adds a list, not more buttons on the page.
- A Word import (B-346) can open the tab when it is done.
- What a person dismissed is the same in the tab and on the page.
