---
keimeno-format: 1
title: "Tasks of release 0.8.0: cli"
type: "task-backlog"
---

<!-- keimeno: #qk6b87hh6f -->
# Tasks of release 0.8.0: cli

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- keimeno: #08wpaxr914 -->
## W-06: stanza records list and get

- component: cli
- release: 0.8.0
- kind: Build
- size: S
- items: B-466
- contracts: project, core
- done: 2026-12-24

`list` filters and sorts as a view does (ADR 0111), with the same code, and prints a table, or JSON with `--json`. `get` prints one record with its fields and its text. A set, field or key that does not exist is named, with the ones there are.

It only reads, so it does not wait for W-01.

Built: `list` reads its options as a view, so it filters on a choice or yes-no field only, as a view does. Values are canonical, not formatted by the stylesheet. An unknown key is answered with the number of records and not with every key. The set `revisions`, from Git, is not offered. Any command now ends quietly when what reads its output stops early.

<!-- keimeno: #6k5av93ppc -->
## W-07: stanza records set and new

- component: cli
- release: 0.8.0
- kind: Build
- size: S
- items: B-466
- contracts: project
- depends-on: W-05, W-06
- done: 2026-12-24

`set` and `new` by the calls of W-01. A refused value changes nothing and gives the exit code of an error. After it `docs:check` passes on a changed backlog, without `npm run docs:fix`.

Built: a copy of the docs of this repository was changed with it: `docs:check` passes afterwards, and each change is only the lines of the record. It takes about a second. This section and that of B-466 were marked done with it.
