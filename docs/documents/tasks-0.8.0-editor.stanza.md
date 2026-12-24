---
stanza-format: 1
title: "Tasks of release 0.8.0: editor"
type: "task-backlog"
---

<!-- stanza: #yx3qymr641 -->
# Tasks of release 0.8.0: editor

The tasks of this component, made by the architect from the backlog items of the release (ADR 0165). The order is in `depends-on`; `tasks-0.8.0` shows them with those of the other components.

<!-- stanza: #g0qnyqc4yh -->
## W-12: Records under one section in the editor

- component: editor
- release: 0.8.0
- kind: Build
- size: M
- items: B-413
- contracts: editor, core
- depends-on: W-09

The fields under the headings of such a section are edited as those of a document with `records` are (ADR 0118, ADR 0137), and the rest of the document is prose. The heading keeps its record type when it is moved, copied or changed of level, and Undo restores it.
