---
stanza-format: 1
title: "Tasks of release 0.8.0: cli"
type: "task-backlog"
---

<!-- stanza: #qk6b87hh6f -->
# Tasks of release 0.8.0: cli

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- stanza: #08wpaxr914 -->
## W-06: stanza records list and get

- component: cli
- release: 0.8.0
- kind: Build
- size: S
- items: B-466
- contracts: project, core

`list` filters and sorts as a view does (ADR 0111), with the same code, and prints a table, or JSON with `--json`. `get` prints one record with its fields and its text. A set, field or key that does not exist is named, with the ones there are.

It only reads, so it does not wait for W-01.

<!-- stanza: #6k5av93ppc -->
## W-07: stanza records set and new

- component: cli
- release: 0.8.0
- kind: Build
- size: S
- items: B-466
- contracts: project
- depends-on: W-05, W-06

`set` and `new` by the calls of W-01. A refused value changes nothing and gives the exit code of an error. After it `docs:check` passes on a changed backlog, without `npm run docs:fix`.
