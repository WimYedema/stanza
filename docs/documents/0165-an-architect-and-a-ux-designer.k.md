---
keimeno-format: 1
title: "An architect and a UX designer"
type: "adr"
decided: "2026-12-21"
items:
  - "B-456"
number: "0165"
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
  - "0150"
status: "Accepted"
summary: "Two roles, each a Claude skill: an architect turns the backlog items of a release into tasks per component and keeps the contracts between components, and a UX designer designs each change to the interface against the UX principles before it is built."
topic: "Project and CLI"
---

<!-- keimeno: #f8ktmzd4zg -->
# An architect and a UX designer

Builds on ADR 0150, which keeps the backlog free of merge conflicts, and adds a task backlog per release under it. Why: the code has grown to about 86,000 lines, 34,000 of them in `vscode`, and a change now costs reading far more of it than the change touches.

<!-- keimeno: #kw4vyfd71x -->
## Context

A backlog item says what an author gets. Most items cut through several packages: the model in `core`, the syntax in `format`, the editor, the host and its webviews, the export. Each change is made by one agent that reads all of them, and the faults the acceptance test of 0.7.0 found were often at the seams, or in a screen that no one had designed before it was built. The UX principles exist, but they are checked after the fact, if at all.

<!-- keimeno: #dwznygjhnk -->
## Decision

- Two roles, each a skill in `.claude/skills/`: `architect` and `ux-designer`. A role proposes; the product owner decides, as for ADRs and priorities.
- The architect names the components of the code and the contract of each: what it offers the others, and what it may use. The first list is an ADR of its own (B-457). A contract is written in that ADR and held by a check that fails when it is broken: a lint rule on imports, a typed entry point, a contract test, or the message trace of the webview protocol.
- For a release, the architect turns the chosen backlog items into tasks, in a task backlog per component: `tasks-<version>-<component>`, of the type `task-backlog`, a `##` section per task. A task names its backlog items, its component, its release, its kind and the tasks it depends on, also those of other components. Its kinds are Design, Contract and Build. Task keys are unique across all task backlogs, as backlog keys are.
- An overview, `tasks-<version>`, holds a view of the release's tasks across the components, so the order between them shows in one place without being written twice.
- A task can be done by reading its component and the contracts it uses, and nothing else. When it cannot, the components are drawn in the wrong place, and the architect proposes to redraw them.
- A Contract task comes before the Build tasks that use it, in a pull request of its own. A change to a contract is proposed to the product owner first, as an ADR that refines the components ADR. After it, the Build tasks of different components can run in parallel.
- A backlog item is done when all its tasks are done. A pull request changes only the sections of its own tasks and items (ADR 0150). At the release the task backlog stays as a record of how the work was split.
- The UX designer designs each change to the interface before it is built, as a Design task: the screens and their states, the words, the keys, the errors, and the principles that apply. A short design goes into the backlog item's text; a long one into a document `design-<slug>`. A design that needs a principle to change says so, and the change to `ux-principles` is proposed to the product owner, not made.

<!-- keimeno: #j10b8yzyx7 -->
## Consequences

- Work on a component loads that component and its contracts, so it costs less and can run in parallel with work on others.
- The seams are checked by tests, not by memory.
- There is more to write before code: a design, tasks, sometimes a contract ADR. A small item that touches one component gets one task and no design, and the architect says so.
- The first release under this is a trial: three or four items go through it whole, and what it cost is compared before all items do.

<!-- keimeno: #5170s19755 -->
## Alternatives considered

- One task backlog per release, a section per component: fewer files, but an agent working on one component reads the tasks of all of them, and parallel pull requests change one file. The overview view gives the same picture across components.
- Splitting packages without contracts: smaller folders, but a change still reads all of them, because nothing says what it may rely on.
