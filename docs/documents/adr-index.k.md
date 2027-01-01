---
keimeno-format: 1
title: "ADR index"
---

<!-- keimeno: #t4tt9cmbdc -->
# ADR index

Read the ADR for the topic you work on. Later ADRs refine earlier ones, so read the whole chain: each ADR names the ADRs it refines, and its line under the title says how. The tables are views of the fields of the ADRs (ADR 0119), drawn in the editor and the build and not written into this file (ADR 0150); on the command line, `node scripts/docs.mjs --find words` searches them. A new ADR needs a `topic`, a `summary`, its `packages` and what it `refines`.

ADRs are `docs/documents/NNNN-*.stanza.md`. Other documents:

- `architecture` (boundaries).
- `product-vision`.
- `ux-principles`: UX and design principles for the editors; read before UI work.
- `contract-principles`: what a good contract between components looks like; read before adding to or changing what a package or the webview protocol offers.
- `data-model`: records, record types and how documents show them; read before work on tables, forms, metadata or data files.
- `backlog` (open work) and `backlog-done` (history), records in sections (ADR 0118).
- `tasks-<version>`: the tasks of a release, by component, made from its backlog items (ADR 0165).
- `spike-findings`.
- `acceptance-test-of-<version>`: the acceptance test of a release, its tests as records with their results.

<!-- keimeno: #sj8v5v5pcw -->
## Not decided yet

The ADRs with the status Proposed. They are not decisions yet.

```keimeno-view
data: adrs
written: false
fields: [number, topic, summary]
filter: { status: Proposed }
sort: [number]
```

<!-- keimeno: #dfbbe0fmp8 -->
## Format and domain

```keimeno-view
data: adrs
written: false
fields: [number, packages, summary, refines]
filter: { topic: Format and domain }
sort: [number]
```

<!-- keimeno: #v9etm4erq9 -->
## Stylesheet and pages

```keimeno-view
data: adrs
written: false
fields: [number, packages, summary, refines]
filter: { topic: Stylesheet and pages }
sort: [number]
```

<!-- keimeno: #bnpyan4abm -->
## DOCX export

```keimeno-view
data: adrs
written: false
fields: [number, packages, summary, refines]
filter: { topic: DOCX export }
sort: [number]
```

<!-- keimeno: #3st7e0yx15 -->
## Word import

```keimeno-view
data: adrs
written: false
fields: [number, packages, summary, refines]
filter: { topic: Word import }
sort: [number]
```

<!-- keimeno: #m1nxq9kz3t -->
## Project and CLI

```keimeno-view
data: adrs
written: false
fields: [number, packages, summary, refines]
filter: { topic: Project and CLI }
sort: [number]
```

<!-- keimeno: #ktmy42nh6t -->
## Editor

```keimeno-view
data: adrs
written: false
fields: [number, packages, summary, refines]
filter: { topic: Editor }
sort: [number]
```

<!-- keimeno: #k6p6yfn39x -->
## VS Code extension

The note `ux-principles` gives the direction for both editors, with the differences from what is built. The ADRs below describe what is built; new ADRs, after the mockups of items 245 and 246, will supersede them where they differ.

```keimeno-view
data: adrs
written: false
fields: [number, packages, summary, refines]
filter: { topic: VS Code extension }
sort: [number]
```
