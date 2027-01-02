---
keimeno-format: 1
title: "Tasks of release 0.8.0"
---

<!-- keimeno: #23rxcv99k7 -->
# Tasks of release 0.8.0

The tasks of the release across the components (ADR 0165, ADR 0174). Each is written in the task backlog of its component, `tasks-0.8.0-<component>`. The architect plans the release in batches, so that what the first tasks cost can change how the next are made.

The first batch, agreed with the product owner on 2026-12-24, is B-466, B-458, B-413 and B-414. B-458, the tokens a task cost, is a script of this repository and touches no component, so it has no task here and is done from its backlog item.

The second batch, agreed with the product owner on 2026-12-24, is B-415, B-469 and B-408. B-469 is a small fix, done from its backlog item. B-415 and B-408 start with a design and an ADR; their tasks are written once those are decided.

The third batch, agreed with the product owner on 2026-12-24, is B-417, B-361, B-435 and B-99. B-417 is small and has its design in its backlog item, so it is done from there. B-99 starts with an ADR.

```keimeno-view
data: tasks
written: false
fields: [number, title, component, kind, size, items, depends-on, done, steps, tokens]
filter: { release: '0.8.0' }
sort: [number]
```
