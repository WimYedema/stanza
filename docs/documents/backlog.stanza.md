---
stanza-format: 1
title: "Backlog"
type: "backlog"
---

<!-- stanza: #va1b3r3txn -->
# Backlog

Prioritized, highest first. Each item is a section: its heading is its title, a list of fields comes first (its number, its size and the items it depends on), and its text follows. Its theme is the heading above it (ADR 0118).

Sizes are relative effort: XS, S, M, L, XL. They are not time estimates.

<!-- stanza: #gyenkk8ey8 -->
## Done

Finished items are in `backlog-done`, in the order they were finished. Item numbers are kept.

<!-- stanza: #7m45jphkp1 -->
## Current priorities

Set by the product owner on 2026-12-04: the data model of the note `data-model`. The spike (item 279), the ADRs (0108 to 0113) and the data editor's mockup and ADR (0114) are done; next are the build items at the top of the theme "Data: records, tables and forms", in their order. Existing prerequisites still apply.

<!-- stanza: #d08cs4pqwe -->
## Theme: Data: records, tables and forms

The rest of the work on data, after the ADRs above. The note `data-model` sets the model: records, record types, keys, the catalogue, document types and views, kept apart from the data. Items 101 and 102 build ADR 0113 (forms); item 99 and the other table items are later properties of a view (ADR 0111).

The build items of ADRs 0108, 0110, 0109, 0111, 0112, 0113 and 0114 come first, in that order: the document types need the levels and the baseline, views and forms need the records, and the data editor shows all of it.

<!-- stanza: #kpw5jtjg5q -->
### Cell styles chosen by the content of the cell

- number: 99
- size: M

Cell styles chosen by the content of the cell: named cell styles (background, and text properties such as bold) and rules on a table style, "a cell whose whole text equals X (trimmed, case-insensitive) gets cell style Y", resolved when rendering and exporting, so the document stays plain text. Compiled to the browser CSS and to cell shading in DOCX (generated output, centralised). ADR first, including whether a value without a rule is reported. Added at the request of the product owner. Weigh first a cell style per value of a choice field (ADR 0108), which fits the record types better, with matching on the text only for plain tables (product owner, 2026-12-06).

<!-- stanza: #ze32acragw -->
### Tables, column alignment

- number: 204
- size: S

Tables, column alignment: a per-column alignment (`left`, `right`, `center`) as an attribute of the table in its annotation (ADR 0048), working in both forms of a table, not as per-cell formatting. Check first whether the dialect keeps the alignment markers of a GFM pipe table; if it does, those are the form to use. Compiled to the browser CSS and to the paragraph alignment in DOCX cells, centralised in the exporter. Numbers aligned right is the main use. Typed columns (item 207) can derive it from the type later, and a view (item 280) can set it. Added after the table discussion of 2026-11-13.

<!-- stanza: #3hbmffex1r -->
### Label column width of cover tables

- number: 236
- size: S

Label column width of cover tables: a table style property, for example `label-width: 90` (points) or `label-width: 25%`, that sets the width of the label column of a table of labels and values, the value column taking the rest. Today every cover table and title-block table (ADR 0089, ADR 0090) splits its two columns evenly. Corporate metadata tables nearly always have short labels ("Date:", "Doc. No:", "Author(s):") and long values (author lists, titles, document numbers), so an even split wastes half the width on the labels and wraps the values onto extra lines. On a cover that is worse than in the body: rows have fixed heights (ADR 0089), so a value that wraps is cut off by Word without a sign (item 231). The import cannot keep what the template has either: both the look-alike template of the `imported-report` example and the real technical report template checked for item 234 have a label column of about a fifth of the width, and the import has to drop it, which the example lists as a difference. A property of the table style, not of the entry, because it is a decision of the house style that all documents share, like the borders and the padding (no direct formatting). Export: the widths in `w:tblGrid` and `w:tcW` with a fixed layout, so that Word does not autofit them and the output stays deterministic; the same in the preview of the Pages panel. Import (ADR 0094): the width of the first column from `w:tblGrid` of the template, as a percentage of the table width. Later, the key-value layout of record types (item 207) can use the same property. Tables whose rows have different numbers of columns stay out, as for item 223. A short ADR, as an addition to ADR 0089. Found with the `imported-report` example, 2026-11-26. To be done with the other table work (product owner, 2026-11-27).

<!-- stanza: #b683f8apd8 -->
### Review dates: a `review-by` date in the front matter and a diagnostic when

- number: 149
- size: S
- depends-on: 145, 148

Review dates: a `review-by` date in the front matter and a diagnostic when it has passed, compared with a date given to the command (`--date`, as for build) and never with the clock. Depends on items 145 and 148.

<!-- stanza: #x5hm4ddt5c -->
### Spike, merged cells in Word

- number: 205
- size: S

Spike, merged cells in Word: generate long tables with `gridSpan` and `vMerge` and check in Word what happens across page breaks, with a repeated header row and with rows kept whole (ADR 0012), and with a group row. Write the findings up in `spike-findings`, as was done for the TOC. Informs items 206 and 208.

<!-- stanza: #1mvf5ew28k -->
### Tables, group rows and footer row

- number: 206
- size: M

Tables, group rows and footer row: a group row is a row whose only cell spans the whole width (requirements per category, a budget per phase), with its own style in the table style (background, text properties); a footer row style for totals. In a pipe table a group row is written as a row with the title in the first cell and the others empty, marked in the annotation, so that GitHub still shows a table. This covers most uses of item 169, which then stays for general merges and is reconsidered. ADR first: the dialect, `gridSpan` in DOCX, `colspan` in the CSS, the editor command. Item 205 first. Added after the table discussion of 2026-11-13.

<!-- stanza: #60p3hptpvm -->
### Tables, header rows and columns

- number: 168
- size: S

Tables, header rows and columns: more than one header row, and header columns, as attributes of the table in its annotation (ADR 0048), working in both forms of a table.

<!-- stanza: #rwxj88jmwr -->
### Example of data from a script

- number: 181
- size: S
- depends-on: 170

Example of data from a script: a fixture project in which a script writes a CSV (a Makefile or an npm script runs it) and a table takes it as a data file of the catalogue (item 170), with a short description of the pattern. `stanza build` runs no code. This is the first step of the extension idea (item 183): it shows what a script cannot give, before a protocol is designed. Depends on item 170.

<!-- stanza: #pk8y07q79n -->
### Tables, merge repeated values

- number: 208
- size: M

Tables, merge repeated values: `merge-repeats` on a column merges adjacent equal values when rendering (`rowspan` in the CSS, `vMerge` in DOCX), while the file stays flat, one complete record per row, so that it diffs, sorts and reads as CSV. In the editor each row keeps its own value and only the rendering merges, so that one edit never changes several rows silently. An alternative rendering of the same property is a group row (item 206). A property of a view (item 280). Items 205 and 280 first.

<!-- stanza: #m3cnh7cqx9 -->
### Tables, merged cells

- number: 169
- size: M

Tables, merged cells: `colspan` and `rowspan`, probably as a marker on the cell in the `stanza-table` body. ADR first.

<!-- stanza: #88sfbb6kgh -->
### What a reference shows: a field of the record it names

- number: 321
- size: M

What a reference shows: a field of the record it names, in place of its title. One mechanism for every place a reference is drawn: a reference field in a view (the column Refines of `adr-index` shows the titles of the ADRs, where their numbers would make the chains easier to follow; ADR 0119), a reference in the body text (item 176: the number or the title of the target) and a metadata value (ADR 0081). Possible forms: a field path in a view (`refines.number`), a default per record type (`shows: number`), or both. The rows written into the file (ADR 0120) follow it. ADR first. Asked for by the product owner on 2026-12-06, after item 319.

<!-- stanza: #6naw95319d -->
## Theme: Editor and review

Placed before the themes "Pipeline (CLI, no editor)" and "Collections and references" by the product owner.

<!-- stanza: #ya3e3t50sy -->
### Promote and demote a heading with its sections, and a list item with its nested items

- number: 327
- size: M

Promote and demote a heading with its sections, and a list item with its nested items (GitHub issue 39): a command that raises or lowers the level of a heading together with every heading under it up to the next heading of the same or a higher level, refused when that would give a level above 1 or below the deepest that the stylesheet allows (the heading depth rule of the toolbar). The same keys do the same for a list item: it moves a level with the items nested in it. Tab and Shift+Tab keep what they do in a list now. The keys are not Tab: Alt+Shift+Right and Alt+Shift+Left, as in Word, unless VS Code takes them. One step of undo for the whole move. No outline mode (product owner, 2026-12-07).

<!-- stanza: #2trkv0pavs -->
### Collapse a section in the editor

- number: 328
- size: M

Collapse a section in the editor (GitHub issue 39): a control beside a heading that hides what is under it up to the next heading of the same or a higher level, and shows it again; collapsing all and expanding all as commands. A view of the editor only: nothing is written to the file, and a collapsed section opens again when the cursor or a search goes into it. Asked for by the product owner instead of an outline mode, 2026-12-07.

<!-- stanza: #ctkyr0fsk8 -->
### Split the session of the document editor's host

- number: 277
- size: M

Split the session of the document editor's host (found before item 259, product owner 2026-12-03): `host/provider.ts` is 1,246 lines. `EditorSession` keeps about a dozen keys of what it last sent (`usedKey`, `imagesKey`, `threadsKey` and others), each compared by hand; one helper that posts a message only when its value changed replaces them. The review threads (open, status, reattach, edit, post, about 250 lines) become a module of their own. No change in behaviour.

<!-- stanza: #by1xr9wmrm -->
### "Referred to by" across the project in the Object tab

- number: 270
- size: S

"Referred to by" across the project in the Object tab (ADR 0105, found with item 253): the tab lists the links and computed references to a node from its own document only. References from other documents of the project (ADR 0073) need the host, which has the project snapshot (ADR 0078): a message that asks for the places that refer to an ID, answered from the loaded project, each place a link that opens that document at it.

<!-- stanza: #77fj3nbp6y -->
### Carry the open review threads into a pushed file

- number: 218
- size: M

To decide: carry the open review threads into a pushed file (ADR 0088, item 139). A push now writes a clean copy, so the comments of reviewers leave the file, which surprised the first user, and the push says so. Carrying them would put each open thread of the review documents on its text in the new DOCX (by anchor and quote, as the editor places them; at its block when the text changed; left out and reported when the block is gone), with its author, time, formatted text and replies, and with its Word comment ID (`durableId`), so that the next pull sees the same thread; resolved threads and reactions stay out, and a clean copy remains an option. The `docx` library writes comments with replies, resolved state and durable IDs. The exporter has to start and end comment ranges at characters inside a paragraph. It would be the first thing that goes from Git into a DOCX (ADR 0084), so ADR first. Added 2026-11-24.

<!-- stanza: #fb39vx37ja -->
### The host is busy while a large project loads

- number: 240
- size: M

The host is busy while a large project loads (ADR 0101, found with item 191): since item 238 reads the files with Node, the corpus of 500 documents loads in the extension in about 0.85 s after the document is sent, close to the 0.76 s of `npm run bench`, but the host answers no message from any editor until it is done, so a click or a change made meanwhile waits. Keep the host responsive during the load, for example by giving way between documents, and check that the cold open until editable stays within 2 s on the corpus with `scripts/bench/responsiveness.mjs`. Keep the wait for project IDs (ADR 0078). Added at the request of the product owner; rewritten on 2026-11-27 after item 238.

<!-- stanza: #annpdp1ybk -->
### Editing a long document

- number: 242
- size: M

Editing a long document (ADR 0101, found with item 191): in a document of 3,000 blocks typing, Enter and a style change take about 700 ms (p95 800 to 880 ms) to paint, against 100 ms. Each change converts and serializes the whole document before the paint; splitting it with marks and moving that work after the paint, or doing it for the changed blocks only, are the first things to try. Measure with `scripts/bench/responsiveness.mjs` on the corpus. Added at the request of the product owner.

<!-- stanza: #n3k8w2q9ta -->
## Theme: Agents in authoring

Proposed 2026-12-09, for the product owner to place and reorder. Agents help the writer keep an overview of a large document, and review it through separate lenses. They do not write the document for the writer.

Rules for every item here, from principle 11 ("AI is optional") and the deterministic build:

- Nothing in the theme is needed to write, validate or build. Without a configured agent the features are absent.
- An agent proposes. A person accepts. Nothing a model made enters the build unless it was accepted into the source.
- What an agent says is anchored to block IDs and tied to a hash of the blocks it read, so that a stale result is shown as stale.
- The provider is a personal choice, kept in the user's settings and not in `stanza.yaml`. Nothing is sent without consent (refining ADR 0061).
- The person's AI budget is respected: nothing is asked twice about the same content (a cache by hash), expensive work starts only when the person asks, and use is counted and can be limited (item 346).

The order gives value early and often. Item 329 needs no model at all. Items 331 and 336 let any agent that speaks MCP work on a project, with no credentials in Stanza. Item 332 brings the first model call, item 346 the ledger and limits that go with it, and 333 and 334 are the first features that use it. The later items each add one lens or one provider on top of those.

<!-- stanza: #9vzr7tjthj -->
### Section briefing from the structure, without a model

- number: 329
- size: M
- depends-on: 270

Section briefing from the structure, without a model: a panel in the editor package (not in the host) that follows the cursor and answers "where am I?" from what Stanza already knows. It shows the place of the section in the outline, what the section refers to, what refers to it (also from other documents, item 270), the terms first defined before it, and the open threads: forward references, TODO markers and review threads. A view of the editor only, nothing written to the file. It is the skeleton that item 333 adds gists to, and it is useful alone on a large document.

<!-- stanza: #t6cmf1deyr -->
### ADR: agents in authoring

- number: 330
- size: S

ADR: agents in authoring. Decides the port between Stanza and a model (a prompt and context in, structured findings or text out) in an isomorphic package that imports nothing of VS Code, Node or the DOM, with the adapters outside it, where the provider is configured (user settings, not `stanza.yaml`, keys in the secret storage of the host), what is sent and when the person consented, how results are kept (a local cache keyed by a hash of the blocks read, never in the build), and the output contract of a finding (block ID, a quote that must occur in that block, severity, evidence, suggestion). Refines ADR 0061, whose "Nothing is sent" holds until the person configures a provider and consents. Also decides the host services that the features need and each host implements: settings, secret storage, a store for the cache and the usage ledger, a consent prompt, and a way to show status. VS Code, a browser host and a standalone shell (ADR 0002) each supply them, so that the briefing, the findings, the budget and the reviewers are written once against these and work in every host. The lint rule of the package boundaries enforces it. A hosted mode is a separate decision: it needs its own ADR, because a service would hold credentials and receive content, and the principle of local-first operation says why that cannot be assumed. Also decides the two directions: Stanza asks a model (items 332 on), and the person's own agent calls Stanza (items 331 and 336). Also decides the budget: model calls start only on request, on leaving a section, or before a push, with gists the one background spender (debounced, cancelled by typing); an input token cap per call; an estimate and a confirmation before a large run; what the usage ledger records (item 346); and what happens at a limit (background work stops first, a request of the person still asks before it runs).

<!-- stanza: #12ky0t83jt -->
### MCP server with read tools

- number: 331
- size: M
- depends-on: 330

MCP server with read tools: `stanza mcp` on the command line serves a project over stdio to any agent that speaks MCP. Tools: the outline of a document or project, one section by ID, the references to and from a block, the glossary, and `validate` with its diagnostics. Read only, offline, no credentials and no model call by Stanza. It extends what `AGENTS.md` (ADR 0061) and the selected `validate` (ADR 0076) already give an agent, and it works with whatever provider the person's agent uses. Node only. A remote MCP endpoint for a browser or hosted mode is a later decision (item 330).

<!-- stanza: #hg50md50hw -->
### Agent port, the VS Code language model adapter and consent

- number: 332
- size: M
- depends-on: 330

Agent port, the VS Code language model adapter and consent: the port of ADR 330 in its own isomorphic package, with `vscode.lm` as the first adapter, which is the only code of this item that imports VS Code, since it uses the model the person already has and the host asks for consent. A setting to choose the provider, a visible record of what was sent in the last call, and no call at all while nothing is configured. Check the current API of the host, its model list and its limits before building. Tests use a fake adapter, so no test calls a model.

<!-- stanza: #jnmg8yq9pr -->
### Usage ledger, status meter and budget limits

- number: 346
- size: M
- depends-on: 332

Usage ledger, status meter and budget limits: every model call is recorded on this machine by feature, reviewer and day, with the tokens and requests that the provider reports and an estimate where it reports none. Tokens and requests are counted, not money, since the quota may belong to the person's plan. A meter shows today's use, through the status display of the host (the status bar in VS Code). The ledger is kept through the store of the host services, a file on this machine in VS Code and the browser's own storage in a browser host. The person can set a daily or monthly limit. At the limit, background work stops first, and a request of the person still asks before it runs. Without a limit Stanza only warns. A large run, such as a review of a whole document, shows an estimate first and asks above a threshold. An input token cap per call, a cap on the length of a reply, and at most one retry of a reply that does not parse. Check which usage data the host's language model API reports (item 332). Comes before item 333, the first feature that spends in the background.

<!-- stanza: #xpvm9qpstn -->
### Gists in the briefing

- number: 333
- size: L
- depends-on: 329, 332, 346

Gists in the briefing: a one-line gist for each block and section, shown in the briefing of item 329 and in the outline, and a short "what the reader knows by this point" for the section at the cursor. Built in levels: the gist of a section comes from the gists of what is in it, each kept in a local cache by a hash of its source, so editing one paragraph makes again only that block and its parents. Made in the background after a pause or a save. The last gist is shown with a "stale" mark until the new one arrives. Every line links to the blocks it comes from. Nothing is written to the file or the build.

<!-- stanza: #18csdkyn6g -->
### Reviewer definitions, findings, and "Review this section" with a consistency reviewer

- number: 334
- size: L
- depends-on: 332

Reviewer definitions, findings, and "Review this section" with a consistency reviewer: a reviewer is a file in the project (`reviewers/<name>.md`) with its aspect, rubric, scope (block, section, document or collection), the context it gets, and its trigger. Stanza checks every finding against the contract of ADR 330: a real block ID, a quote that occurs in that block, a severity. A finding that fails is dropped. Findings show as review threads marked with the reviewer, kept on this machine and out of the pushed file and the exports for Word reviewers (items 139 and 160 show why). A dismissal is remembered by reviewer and block hash. At most a few findings per run, and "nothing to report" is a result. A run reads only the blocks that changed since this reviewer last read them, within the input token cap of item 346, and shows an estimate before a run over the threshold. The first reviewer is consistency: terms against the glossary, numbers and names that differ between documents, claims that contradict each other. The command runs on request for the section at the cursor.

<!-- stanza: #e7rrjakcfk -->
### OpenAI-compatible endpoint adapter

- number: 335
- size: M
- depends-on: 332

OpenAI-compatible endpoint adapter: a URL and a key, with the key in the secret storage of the host. The one adapter that has no host code, so it is the provider for a standalone or browser host. A browser may not be allowed to call a given provider directly; check that, and say so in the consent and the error. This covers local models (Ollama, LM Studio, vLLM) and most hosted providers, and so a person without a model in the editor. Consent shows the host name the content goes to. A local URL is marked as staying on the machine.

<!-- stanza: #stvt7c6bs8 -->
### MCP write tools: findings from the person's own agent

- number: 336
- size: S
- depends-on: 331, 334

MCP write tools: `add_finding` takes a finding in the contract of item 334 and runs the same checks, so the person's own agent can run a reviewer file as a prompt and report back. Stanza still holds no credentials. It writes only the local finding store, never a document.

<!-- stanza: #qzpzk3semw -->
### Reviewer: narrative arc

- number: 337
- size: M
- depends-on: 333, 334

Reviewer: narrative arc: whether what the introduction promises is delivered, whether the order of sections serves the argument, and where there are gaps, repetition or weak transitions. Works from the outline and the gists of item 333 and not from the whole text, so it is cheap on a large document. Scope is the document.

<!-- stanza: #wva9sm3avw -->
### Reviewer: audience segments

- number: 338
- size: M
- depends-on: 334

Reviewer: audience segments: reads as a persona that the project declares (for example executive, implementer, auditor; in `stanza.yaml` or the front matter of a document type) and reports the questions it cannot answer, jargon it cannot follow and context that is missing. One run per chosen persona.

<!-- stanza: #hpbq7qfk19 -->
### Reviewers defined in the project

- number: 339
- size: S
- depends-on: 334

Reviewers defined in the project: a person or team adds files to `reviewers/`, and they appear next to the built-in ones, are checked by `validate` (a known scope, a known trigger, a rubric present) and travel with the project in Git. The built-in reviewers use the same format, so this item is mostly the checks and a command to copy a built-in one as a start.

<!-- stanza: #aqzfms6z9p -->
### Reviewer: accuracy against what a block covers

- number: 340
- size: M
- depends-on: 150, 334

Reviewer: accuracy against what a block covers: for a block whose covered files changed (item 150), explains what changed in them and drafts the edit to the text. Also checks figures against numbers in the text. Reports a claim it cannot verify as unverified, with what it looked at. It never says that a claim is true without evidence.

<!-- stanza: #x56qs9202h -->
### Review coverage view

- number: 341
- size: M
- depends-on: 334

Review coverage view: a grid of sections by reviewer, showing which sections each reviewer has read since the last change of their blocks (by hash), and with how many open findings. It answers "what has not been looked at since I changed it?" before a push.

<!-- stanza: #610b30x08r -->
### Triage of pulled Word comments

- number: 342
- size: L
- depends-on: 334

Triage of pulled Word comments (ADR 0084): groups the comments of reviewers by topic, maps each to its block, and proposes an edit for those that ask for one. A proposed edit shows as a mark of a change from outside (ADR 0062), and the person accepts or rejects each. Comments are never answered or resolved for the person.

<!-- stanza: #xatq49k73e -->
### Release digest

- number: 343
- size: M
- depends-on: 333

Release digest: what changed between two tags in plain words, per document and section, for reviewers who only read the DOCX. A proposal that the person edits and then keeps as a normal document. Built from the changed blocks and their gists.

<!-- stanza: #f1261a4q98 -->
### CLI agent adapter

- number: 344
- size: S
- depends-on: 332

CLI agent adapter: runs a command that the person configures, with the prompt on stdin and JSON on stdout, for agent tools that have no API key. Last of the adapters, since it is the most fragile; consent shows the command that runs.

<!-- stanza: #qv6fz1px33 -->
### Alt text proposals for figures

- number: 345
- size: S
- depends-on: 334

Alt text proposals for figures: for a figure without alt text, a reviewer proposes one and the person accepts it into the document. Needs a model that reads images, so it is offered only when the provider can.

<!-- stanza: #y8wzsvyx8n -->
## Theme: Collections and references

The references inside one document are done (items 116 to 118, 120; item 177 is under Later). A reference is a link whose destination is `#<id>` of a heading or another block that has an ID (no new syntax in the file), with the text kept as written. Targets are headings for now.

<!-- stanza: #3yyzaez3dz -->
### Editor, references to other documents

- number: 125
- size: M

Editor, references to other documents (ADR 0073): the list of headings of "make a reference" (item 118) and of the `@` shorthand (item 120) also offers the headings of the other documents of the project, the current document first and each group marked with its document. The extension host sends them to the webview, as it does the used IDs, and again when a document changes. Added with item 31.

<!-- stanza: #1bnnyb134b -->
### Follow and find references

- number: 126
- size: M

Follow and find references: navigation implemented (ADR 0077): Ctrl/Cmd-click with hover/modifier hints and immediate feedback; optional relative Stanza filename checked against the definitive project-wide ID; stale-path warnings and explicit single/bulk fixes; file-only links open the document, never guessing title fragments. Remaining: "Find references" from a small backlinks glyph in the editor gutter beside a heading, visible on hover or while the cursor is inside that heading, with tooltip "Find references to this heading" and optionally a count when the index is ready. Also expose a keyboard command and context-menu action. Open one searchable picker of incoming references, showing the source document, containing heading and a short excerpt; selecting a result navigates to the referring location. Use immutable IDs and the shared project index across documents, including references with stale filename hints. The glyph must not shift content or enter exports. Start without a persistent panel; target previews can follow with item 195. Added with item 31; navigation and backlinks refinements requested by the product owner.

<!-- stanza: #z1bp4jk4cp -->
### Appendix numbering: a paragraph style property for the number scheme

- number: 127
- size: S

Appendix numbering: a paragraph style property for the number scheme (`decimal` or `upper-alpha`) and an optional prefix, so that an `appendix-heading` style based on `heading-1` is numbered `A`, `A.1` or `Appendix A`; used by `numberHeadings`, the table of contents, the editor and the DOCX. A decision in the stylesheet, as `numbered` is (ADR 0011), so the content holds no numbers. ADR first. Per document; it does not depend on composing documents. Added with item 32.

<!-- stanza: #b04ed4bvfw -->
### Document metadata values, first implementation

- number: 199
- size: M
- depends-on: 146

Document metadata values, first implementation (ADR 0081): implement plain-text metadata references end to end for top-level paragraphs, including semantic model, document format 2 with lossless format-1 compatibility and explicit migration, deterministic parsing/serialization and migration tests, validation with applicable project defaults, editor insertion and live read-only resolved display with field-name hover, and structural DOCX export tests. Keep references in source, not copied values. Until item 200, explicitly diagnose unsupported placements without silently losing or rewriting content. Formatting the reference itself is later work. Depends on item 146. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #xf7s5zhnbs -->
### Document metadata values, remaining inline contexts

- number: 200
- size: M
- depends-on: 199

Document metadata values, remaining inline contexts (ADR 0081): extend item 199 to all other supported inline text, including headings, lists and table cells. Keep heading text, table of contents, navigation and export consistent with resolved metadata; preserve adjacent marks, references and source through editing, clipboard and round trips. Values remain plain text; formatting the reference itself is later work. Test missing values, defaults and updates in each affected context. Depends on item 199. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #8z7rczgp9h -->
## Theme: Pipeline (CLI, no editor)

<!-- stanza: #24tf95qzy4 -->
### The test "applies to the stylesheets of the example projects"

- number: 308
- size: S

Important, not urgent (product owner, 2026-12-05): the test "applies to the stylesheets of the example projects" in `packages/format/src/cover-presets.test.ts` takes 4 to 6 seconds alone and timed out at 30 seconds once in `npm run check`, when all test files run in parallel; the next run passed. Find out why it is slow (it applies every preset to every example stylesheet) and make it fast, or else give it a longer timeout, so that `npm run check` does not fail at random.

<!-- stanza: #bx4rc7evty -->
### Build info: version, date, and revision from Git

- number: 29
- size: S

Build info: version, date, and revision from Git (tag, commit date, draft marker), with overrides from the project file and CLI flags, feeding the header and cover tokens. Low priority: tokens stay empty until then.

<!-- stanza: #0yfa7vjap0 -->
### Revision history table from Git

- number: 209
- size: M
- depends-on: 29

Revision history table from Git: version, date and change, taken from the tags of the repository and their messages (or from a file in the project), as a typed table, so that nobody types it by hand and a tagged revision reproduces it. The date is the date of the tag, never the clock. Depends on item 29 (build info) and items 207 and 280. ADR first. Added after the table discussion of 2026-11-13.

<!-- stanza: #pxzw62tv0v -->
### VS Code commands in the Command Palette

- number: 53
- size: S

VS Code commands in the Command Palette: build the project (one DOCX per document into `build/`), export the current document to DOCX, validate, format, and assign IDs, with their results in the Problems panel or an output channel. Export on save moved to item 65. The exporter and the command line exist already (items 16 and 26); this makes them available without a terminal. Low priority.

<!-- stanza: #f77t59nnz4 -->
### The author in the DOCX file properties

- number: 213
- size: XS

The author in the DOCX file properties: the exporter leaves `dc:creator` as "Un-named". Write the authors from the document metadata, joined, or nothing when there are none; deterministic, like the rest of the output. Found in the spike of item 203, 2026-11-21.

<!-- stanza: #efe87bj9a5 -->
### Link check: an explicit command `stanza check-links` for external addresses

- number: 151
- size: S
- depends-on: 179

Link check: an explicit command `stanza check-links` for external addresses and link schemes (item 179), reported as a list. It is not part of `validate` or `build`, which stay offline. Depends on item 179. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #3rsa6m95we -->
## Theme: Remote areas and review

Documents that may not live in Git, and a review loop through SharePoint, with Git as the truth. A project declares named areas in `stanza.yaml`, each with a SharePoint URL and a use: `reference` (files that documents point to, such as evidence), `exchange` (a DOCX goes out for review and the comments come back) or `publish` (published output). Nothing in Stanza knows what the files are for. The only transport is a folder: an area is mounted at `remote/<name>/`, which is never tracked by Git, and the folder is the one that the OneDrive client has synced for that URL. Command-line tools (`m365`, rclone) were ruled out, since they need an app registration or admin approval, and Stanza holds no credentials. CI only publishes and never pulls. Reviews are ordinary unlisted documents (ADR 0072) with one heading per comment, linked to the block by `#id` (ADR 0068), and the status is plain text until forms exist (items 99 to 103). No new document type.

The review loop itself is done (items 138 to 141, 203, 211, 212 and 214), with the checks left from its spike in item 233: it works with file paths first, and the areas below then make a synced SharePoint folder the transport. Items 38 and 39 (importing and showing Word comments) were merged into items 140 and 141.

<!-- stanza: #f8znptrssj -->
### Remote areas, design and ADR first

- number: 132
- size: M

Remote areas, design and ADR first: the `remote-areas` config (name, URL, use), the `remote/<name>/` convention with the check that nothing under it is tracked, `<area>:<id>` links, the folder as the only transport, per-user override of the folder outside Git. Added at the request of the product owner.

<!-- stanza: #1n2jdw906v -->
### Read and validate `remote-areas`

- number: 133
- size: M

Read and validate `remote-areas` (ADR of item 132) in `format` and `project`, with diagnostics, and the tracked-files check as a command that the CLI and CI run, since `core` has no Git.

<!-- stanza: #wnwgf999gc -->
### Find the synced folder of an area by its URL, from the sync records

- number: 134
- size: S

Find the synced folder of an area by its URL, from the sync records of the OneDrive client (on Windows the registry key `HKCU\Software\SyncEngines\Providers\OneDrive`, an undocumented layout, so a best effort), with a per-user override and a message that names the library to sync. Check macOS and library shortcuts first.

<!-- stanza: #7n3pj25vea -->
### Manifest and `stanza remote sync`

- number: 135
- size: M

Manifest and `stanza remote sync`: one entry per file with ID, title and path relative to the area; the command adds new files with new IDs, reports missing ones and never removes an entry. Renames are fixed by hand. The files are part of the project index and the Stanza view, and are never built or read for content.

<!-- stanza: #n5hz31p0dm -->
### `<area>:<id>` references: resolved to the URL of the file, a hyperlink in DOCX

- number: 136
- size: M

`<area>:<id>` references: resolved to the URL of the file, a hyperlink in DOCX, the title in the editor, errors for an unknown ID and for a missing file. Offline, nothing is fetched.

<!-- stanza: #bsqwf17z5v -->
### Reports from the project index

- number: 137
- size: M

Reports from the project index: a generated list of the referenced remote files as a table in the DOCX, like the table of contents, and a report of the files that nothing refers to.

<!-- stanza: #4eq7b93k28 -->
### `review push` to an `exchange` area by its name

- number: 217
- size: XS
- depends-on: 133, 134

`review push` to an `exchange` area by its name (ADR 0088): the synced folder of the area as the destination, and the protection the area needs (ADR 0085), in place of a folder that is typed or picked. Depends on items 133 and 134. Split from item 139, 2026-11-24.

<!-- stanza: #kbf359fz4m -->
### Review round trip, the checks left from the spike of item 203

- number: 233
- size: S

Review round trip, the checks left from the spike of item 203 (section "Not yet tested" of `spike-findings`): how long the synced folder lags behind while a document stays open in Word desktop (AutoSave updates the cloud copy, the local file only after closing, which bounds how stale a pull can be); updating the table of contents under the protection (less urgent since ADR 0085 allows `review-protection: none`); and a work tenant: sharing for review only, mentions, and whether sharing changes the package. Needs a work Microsoft 365 account. Split off when item 203 was closed, 2026-11-25.

<!-- stanza: #qdt7nz259d -->
### Show a comment against how its block changed since the revision

- number: 142
- size: S

Show a comment against how its block changed since the revision it was made on (item 160).

<!-- stanza: #gzeax0arn1 -->
### Publication from CI

- number: 143
- size: S

Publication from CI: a documented pipeline that builds and uploads to the `publish` area, and a publish check that reports and does not block. CI never pulls.

<!-- stanza: #a387cmh6rz -->
### VS Code "Publish"

- number: 144
- size: S

VS Code "Publish": create the tag and push it, so that CI does the rest.

<!-- stanza: #m7a5m0dwsa -->
## Theme: Consistency and accuracy

New theme. Item 145, which every other check needs to be usable in an existing repository, is done (ADR 0110); items 292 to 295 built it, in the theme "Data: records, tables and forms".

<!-- stanza: #v9rnzhs5z0 -->
### Glossary terminology checks, extending item 161

- number: 147
- size: M
- depends-on: 161, 145

Glossary terminology checks, extending item 161: a term has a definition, a preferred form and deprecated forms. A deprecated form in the text is a warning with a quick fix to the preferred form, found by whole-word, case-insensitive match on the listed forms only (no stemming, since this differs per language). A term defined twice with different definitions in one project is an error. An option links the first use of a term. Depends on items 161 and 145.

<!-- stanza: #skgzdzhzq7 -->
### Drift detection: a block declares what it documents with `covers`

- number: 150
- size: L
- depends-on: 145

Drift detection: a block declares what it documents with `covers` (for example `covers="src/auth/**"`) in its annotation, and a command `stanza review <id>` records the state of those files at the time of review in the annotation, as a content hash of the covered files or as a Git revision. A report lists the blocks whose covered files changed since. A content hash survives a rebase or squash and needs no Git; a revision allows a better message. The ADR decides, with the granularity (block or section), the files that are not found, and shallow clones. A report at warning level, not an error. Needs a Git adapter outside `core` if a revision is used. Depends on item 145.

<!-- stanza: #0t4eew8jv5 -->
## Theme: Content inclusion and source excerpts

Compose documents from single-sourced fragments in other Stanza documents or marked source-code comments. The defining text stays in one place; each consuming document stores an inclusion reference, not a copied expansion. Text can stay next to the code it describes, while documents supply the order, headings and narrative for different audiences. Editor and export resolve the current local sources; Git preserves reproducible revisions. This is ID-based transclusion, not a general templating language.

<!-- stanza: #tvsst0edny -->
### ID-based content inclusion, design and ADR

- number: 152
- size: L

ID-based content inclusion, design and ADR: include an identified fragment from another Stanza document or a marked source-code comment, read-only initially. Consider `![label](relative-file#id)` for inclusion, distinct from `[label](target)` navigation, instead of assuming a `stanza-include` block; settle the dialect, disambiguation from real images and ordinary Markdown/GitHub behavior before implementation. This is a proposed Stanza extension, not existing Markdown transclusion. IDs are authoritative and filenames are checked hints. Define explicit fragment boundaries, including heading-only versus whole-section inclusion; no arbitrary line ranges. Short text may be included inline, while lists, tables and sections require block placement; incompatible placement is a diagnostic. Keep origin visible and provide navigation to the definition; links within included text retain their source context. Settle metadata resolution context with items 146 and 200, nesting and separation of source identity from rendered occurrence identity for repeated inclusions, DOCX bookmarks, reference destinations and review anchors; never duplicate or reassign source IDs to represent appearances. Missing or duplicate targets, inclusion cycles and paths outside the project/repository are diagnostics, never stale cached text. For source comments, retain the marker approach (`// stanza: #<id>`), restricted Markdown fragments (paragraphs, lists, marks, code), project-declared scan globs, a comment-style table per extension and line comments first; inspect marker lines without parsing or executing the language, and assign IDs only on markers. Resolve against the local working tree and index incoming inclusions for Find references (item 126). Discuss with the product owner before any code. Extends the colocation discussion of 2026-11-13 with document composition requested by the product owner.

<!-- stanza: #jxtw1rxz99 -->
### Included content, explicit editing and write-back

- number: 153
- size: L
- depends-on: 152

Included content, explicit editing and write-back: a later, deliberate shared-source edit mode for included Stanza fragments and source comments, separate from the initial read-only inclusion. Show the origin and make clear that an edit affects every consuming document; save only to the defining source, never silently detach or copy the fragment. Preserve source IDs and unrelated content. For comments, keep indentation and comment style, refuse text that would break the comment (for example `*/` in a block comment), and read the file again to check the result. A change of the defining file from outside is handled as in ADR 0062. Line comments first for source-code write-back. Depends on item 152.

<!-- stanza: #5thtcq8ka1 -->
### Code regions in documents

- number: 154
- size: M
- depends-on: 152

Code regions in documents: embed a region of a source file, identified by a stable ID with explicit boundary markers, as a code block, read-only, with its language and a "go to source" link, so that an example is real code that is compiled and tested. The same inclusion mechanism as item 152; a missing region is a diagnostic. Depends on item 152; highlighting by item 167.

<!-- stanza: #277q4jzhxm -->
### Open the source beside the editor

- number: 155
- size: S
- depends-on: 152

Open the source beside the editor: a command and an origin link from an included Stanza fragment, source comment or code region that open the defining document at its block or the source file at its marker, beside the consuming editor. Build on ID navigation (ADR 0077), ADR 0063 and item 174; no copied editing surface. Depends on item 152.

<!-- stanza: #2tv02k3946 -->
### Inclusion peek panel

- number: 156
- size: M
- depends-on: 155

Inclusion peek panel: show a read-only preview of the defining Stanza fragment or the code/comment context around its marker without leaving the consuming editor, with origin and navigation; syntax highlighting for source code (item 167). Coordinate with link-target peeking in item 195 instead of creating unrelated preview mechanisms. Depends on item 155.

<!-- stanza: #h0kzfsp5g2 -->
### Shared single-sourced values

- number: 198
- size: M
- depends-on: 200, 152

Shared single-sourced values: extend items 199 and 200 to values defined once for multiple documents, such as a product name, limit, version or service level, in project metadata or typed records (item 135). Resolve the value in editor, rendering and export without storing a copied expansion; unknown or missing values are diagnostics. Coordinate source identity, notation and compatibility with the broader inclusion design (item 152), including whether `![label](target)` applies and whether existing metadata tokens should migrate. Depends on items 200 and 152; typed-record sources also depend on item 135.

<!-- stanza: #95a2e5cddk -->
## Later

<!-- stanza: #2mh50bmqwz -->
### Draw the shapes of an imported cover that a grid cannot have into

- number: 237
- size: M

To consider, low priority (product owner, 2026-11-27): draw the shapes of an imported cover that a grid cannot have into its background image (after items 227 and 229). Curves, gradients, drawn shapes and ornaments, which ADR 0098 leaves out, would become one picture of the page behind the cover (ADR 0097), while text boxes, rectangles of one color and pictures stay areas that the stylesheet controls. Ion (Dark), Facet, Slice, Whisp and Austin of Word's gallery lose their curves and gradients now. Every way starts the same: a copy of the first page with only the decoration left. Ways to draw it, to brainstorm before an ADR: (1) Word itself, through automation on Windows or AppleScript on a Mac, exported to PDF and turned into a PNG; exact, little code, but only where Word is, and Word automation can hang, so it needs a time limit and a fallback. (2) Ask the person to open that copy in Word and save it as PDF, and import the PDF: people who have a Word template likely have Word, and nothing is automated, but a PDF must still become a PNG. (3) LibreOffice headless, on any system, a little less exact. (4) A renderer of our own: the shapes as SVG and a WebAssembly rasterizer such as resvg, offline and the same bytes each time, but only the forms we write. The import result is committed once, so builds stay deterministic whichever way is chosen.

<!-- stanza: #wt8bfxa9cc -->
### What the Command Palette should do for styles

- number: 258
- size: XS

To reassess, low priority (product owner, 2026-12-03): what the Command Palette should do for styles. ADR 0105 asks for an entry per paragraph style, "Stanza: Apply Style › Note", so that people can bind their own keys in VS Code, with no default keys for project styles. The Command Palette only lists commands fixed in the package.json of the extension, so it cannot list the styles of a project one by one. One "Apply Style…" command with a list of the styles, which takes a style name as its argument for a key binding, is the nearest that VS Code allows.

<!-- stanza: #hkjpkyt0ct -->
### SharePoint adapter, design first

- number: 210
- size: L

SharePoint adapter, design first: an optional adapter outside the core (local-first stays), with a command that uploads a built release (DOCX or PDF) to a document library, writes the Git tag and revision in the file properties and the footer, and maps version, status and classification from the project metadata to library columns; and a command that fetches the comments of the copy there for the pull of item 140. The copy is a build artifact with review protection (ADR 0030), and the source of truth stays in Git. Sign-in and tenant settings are not in the project, and no credentials are stored in it. ADR first, including the Graph permissions needed. Related to the publications of item 178. Only if spike 203 or the folder transport (items 132 to 136) shows that a folder does not work: it needs sign-in and Graph permissions, which the theme "Remote areas and review" rules out. Added after the repo and SharePoint discussion of 2026-11-13; moved to Later on 2026-11-21.

<!-- stanza: #5jfth57a3y -->
### GitHub navigation: explicit HTML anchors derived from immutable Stanza block

- number: 189
- size: M

GitHub navigation: explicit HTML anchors derived from immutable Stanza block IDs, generated and checked rather than separately maintained. Relative file links with ID fragments then work in GitHub as well as Stanza. ADR and dialect decision first (anchors are currently unsupported HTML); settle placement around lists/tables and the limitations of targets inside fenced `stanza-table` content. Low priority, requested by the product owner.

<!-- stanza: #ysvj3vhn4h -->
### Verified examples: a code block marked as verified

- number: 157
- size: M
- depends-on: 181

Verified examples: a code block marked as verified (an attribute in its annotation) is extracted and run or compiled by an extension (item 183, or a script as in item 181) in a check, and a failure is a diagnostic. Depends on item 181 or 183.

<!-- stanza: #xxxbnfk0qn -->
### PDF adapter

- number: 159
- size: L

PDF adapter (ADR first; Typst is the leading candidate).

<!-- stanza: #r549v7bgnt -->
### Semantic change summary by stable ID

- number: 160
- size: S

Semantic change summary by stable ID.

<!-- stanza: #yw97p198fg -->
### Glossary of referenceable terms

- number: 161
- size: M

Glossary of referenceable terms.

<!-- stanza: #t78zf0jh7z -->
### Landscape sections

- number: 162
- size: M

Landscape sections.

<!-- stanza: #7fqvsnhn2d -->
### Minimal bibliography with a fixed citation style

- number: 165
- size: M

Minimal bibliography with a fixed citation style.

<!-- stanza: #3xab9zpdhv -->
### Browser host

- number: 166
- size: M

Browser host (VS Code web or standalone) behind the storage port. Goes up if documents for managers are to be written by people who do not use VS Code.

<!-- stanza: #bngw9vr5sw -->
### Code family: code blocks get their own family in the style editor, apart

- number: 167
- size: M

Code family: code blocks get their own family in the style editor, apart from the `code` mark (the inline variant), with room for syntax highlighting by language later. Needs an ADR first: what the family contains, and whether the paragraph style `code` moves to it. Added at the request of the product owner.

<!-- stanza: #42f6gawpma -->
### Line height like Word's

- number: 171
- size: S

Line height like Word's: in the compiled CSS, `line-spacing: multiple` multiplies the natural line height of the font family (a small table of known families, Calibri about 1.22) and not the font size, so that a paragraph is as tall in the editor as in Word. Changes the look of the editor, not the file. Found by the spike of ADR 0058.

<!-- stanza: #8225ksz32s -->
### Table row height

- number: 172
- size: S

Table row height: find why a table row is 2.5 to 4 pt taller in the editor than in Word (cell padding, borders, paragraph spacing in cells) and bring the CSS in line, checked against Word. ADR 0058.

<!-- stanza: #svrg2hx315 -->
### Page layout in the editor, undecided

- number: 173
- size: M

Page layout in the editor, undecided (ADR 0058): guides over the sheet, a read-only layout view with header and footer on every page (on request or after a pause), or spacer widgets. Decide first, with the product owner; then a pure page model in `core`. Items 171 and 172 come first.

<!-- stanza: #vnq8ytqpa1 -->
### Links that open the editor at a line, if VS Code allows it later

- number: 174
- size: S

Links that open the editor at a line, if VS Code allows it later: check whether a custom editor can be given the selection of a link (see ADR 0063), or whether `vscode://` links with a URI handler are let through by the chat, and then scroll to the block without `Ctrl+G`. Added with item 114.

<!-- stanza: #a7ctx80k1e -->
### Computed text of a reference in the document

- number: 176
- size: S

Computed text of a reference in the document: the number or the title of the target, kept up to date, instead of the text as written. Added with item 116.

<!-- stanza: #5sdgqeca24 -->
### Editor, find possible references, postponed by the product owner

- number: 177
- size: M

Editor, find possible references, postponed by the product owner: a command that lists the places where the text equals the title of a heading, or a name that the author gave it, with a preview, and turns one or all of them into references. Nothing is changed without the person choosing it. Stanza does not know how a document names its headings (codes such as T6; ADR 0070), so an ADR first settles how the author says it: an alias on a heading in its annotation, or a pattern in the project file that reads the name from the heading text, or the full text of the heading only. A coding assistant may do the bulk conversion as well; the single reference is item 118.

<!-- stanza: #c5497c2b5b -->
### Collections and publications, design first

- number: 178
- size: L

Collections and publications, design first (ADR 0072): several outlines (collections) with a document in more than one, each with the same tree of groups, and a collection that is built as one output (a publication) with its own cover, table of contents and numbering. Numbering across the documents of a publication is part of it (it was item 32): the headings continue from one document to the next, with a numbering scope on an outline group, a pure function over the outline built on `numberHeadings` and its `start` counters, and the same numbers in the DOCX, the table of contents, the editor and the Stanza view. Figures and tables are numbered with captions (item 163). Needs a decision on the context that numbers and cross-reference text depend on (a build for a collection, as in `stanza build --collection`). Added with item 30.

<!-- stanza: #myfzp8jv71 -->
### Smart links with live values, after item 179

- number: 180
- size: M

Smart links with live values, after item 179 (needs a way to fetch, and the only transport of the theme "Remote areas and review" is a folder, so this stays here and may not be done): `[](jira://PROJ-123/status)` shows a value from an external source. An explicit command (`stanza refresh`) fetches the values through an optional adapter and stores them in a file of the project, kept in Git; build and the editor read only the stored value, so that they stay offline and deterministic. A missing or stale value is a diagnostic, never silently empty. No credentials in the project. ADR first, including how the scheme says which field it wants and what the stored file looks like. Added at the request of the product owner.

<!-- stanza: #vtz9svmz4d -->
### Generated blocks in the editor

- number: 182
- size: M

Generated blocks in the editor: a block that comes from a source is marked in its annotation (for example `generated="<origin>"`), is read-only in the editor, shows where it comes from, and has a "go to source" link (ADR 0063, item 174). A change is refused instead of drifting from the source. ADR first, for the marker. Needs item 181 or 183 to be useful.

<!-- stanza: #css43fyvf7 -->
### Extensions, design and ADR

- number: 183
- size: L

Extensions, design and ADR: a program outside the process, declared in `stanza.yaml` with a pinned version, that reads source files (feature files, test results, OpenAPI, a schema, a config file) and writes records, blocks or diagnostics as JSON on stdout. An explicit command (`stanza refresh`, shared with item 180) runs it and stores the output in the project; `build` and the editor read only the stored output and never run an extension. An extension runs only when the person has approved it, never on opening a project or on a build. The ID of generated content comes from a key in the source, and a missing key is a diagnostic; nothing is invented. Output that varies over time, such as test results, carries the run or the tag it comes from, never the clock. Do this only after two or three uses of item 181 show what a script cannot do. Added after the preprocessor discussion of 2026-11-13.

<!-- stanza: #xp6rezhbta -->
### Traceability from tests, the first extension

- number: 184
- size: L

Traceability from tests, the first extension (after items 183, 207 and 140): requirements are Stanza headings or typed records with stable IDs, tests carry the ID in a tag, and the extension reads the tests (Gherkin feature files first, since they are close to prose) and optionally JUnit results, and writes a traceability matrix, requirement by test by result, as a typed table. Diagnostics for a requirement without a test and for a test that names an unknown requirement, as for broken references. A Word comment on a generated row is anchored by the ID of the row and pulled by item 140. Added after the preprocessor discussion of 2026-11-13.

<!-- stanza: #fjwxvfr6s8 -->
### Charts from data, deferred by the product owner on 2026-11-25; focus

- number: 185
- size: L

Charts from data, deferred by the product owner on 2026-11-25; focus on constrained figures (item 163) first. Original scope, after items 163 and 207: a chart block that names a source (a data file of the project or a typed table), its columns and a chart type from a small fixed list (bar, line, scatter); drawn as SVG at build time by a pinned renderer, the same picture in the editor and in DOCX (as an image, with a PNG fallback), with series colors from tokens in the stylesheet. No scripting. ADR first, including the renderer and how same input gives the same bytes.

<!-- stanza: #fgtyp89k5m -->
### Check the name "Stanza" for trademarks

- number: 186
- size: XS

Check the name "Stanza" for trademarks: it is also the name of a well-known localisation platform. The rename (ADR 0083) and the Marketplace release settled the names in use: the extension is `ienfald.stanza-docs`, "Stanza Docs", because `stanza` was taken; the npm package names and the CLI command are still to be checked. Low priority. Added after the vision discussion of 2026-11-13.

<!-- stanza: #c67x6v3xqy -->
### Hierarchy and heading breadcrumbs

- number: 192
- size: M

Hierarchy and heading breadcrumbs: show the current project's group/document path and the heading ancestors of the cursor, with navigation to ancestors and a way to choose siblings or another document/section. Heading destinations use immutable IDs, not titles or rendered numbers. Reuse the declared outline (ADR 0072) and heading index; keep navigation responsive without rescanning the project on cursor movement. Related to hierarchy authoring in item 194 and the performance goals of item 191. Low priority, requested by the product owner. Principle 6 of `ux-principles` places it in the inspector.

<!-- stanza: #4nvz0dkggk -->
### VS Code document groups and drag-and-drop

- number: 201
- size: M

VS Code document groups and drag-and-drop: add a **New Group** action to the Stanza tree's project and group context menus, prompting for a non-empty name and creating an empty group at the project root or inside the selected group. Support dragging documents and groups to reorder them and move them into or out of groups within the same project; reject moving a group into itself or its descendants and reject cross-project drops explicitly. Change only the document outline in `stanza.yaml`, never filenames, content or block IDs. Reuse item 123's source-preserving, undoable edits against the current buffer, with stale-edit protection and actionable errors. Keep existing keyboard/context-menu move actions available. Test nested and empty groups, reorder/regroup operations, invalid drops and unsaved project settings. Added at the request of the product owner. Moved after the review loop by the product owner, 2026-11-22. Taken out of the current priorities by the product owner, 2026-11-25.

<!-- stanza: #4s1a6mghwp -->
### Document-hierarchy authoring UI

- number: 194
- size: M

Document-hierarchy authoring UI: make the existing project outline of nested groups and ordered documents (ADR 0072) easy to define and edit, including adding/renaming groups and moving/reordering documents, potentially through breadcrumb actions as well as the Stanza view. Extend the outline-maintenance work of item 123 rather than introduce another hierarchy model. Before implementation, clarify whether restructuring heading subtrees inside a document is also wanted and design the interaction and confirmation of moves. Preserve block IDs and reference identity; multiple collections and combined publications remain item 178. Low priority, requested by the product owner.

<!-- stanza: #v1k51smcme -->
### Peek at a linked heading or block

- number: 195
- size: M

Peek at a linked heading or block: preview a reference target without leaving the current editing position, also across project documents, with its document/heading context and an explicit action to navigate there. Explore a hover preview, a side panel that can be pinned, or both; settle keyboard access, dismissal and focus behavior before implementation. Resolve by immutable ID using the shared project snapshot, show broken/ambiguous targets explicitly, and keep the preview read-only rather than create a second editing surface. Distinct from the source-code peek of item 156. Low priority, requested by the product owner. Principle 7 of `ux-principles`.

<!-- stanza: #hn27yr833k -->
### Built-in TODO support, after advanced tables and typed records

- number: 196
- size: M

Built-in TODO support, after advanced tables and typed records (the theme "Data: records, tables and forms", especially items 207 and 280): mark outstanding authoring work, associate it with a document or stable block ID, and list/filter/navigate to open and completed TODOs across the project. Reuse typed records/forms where appropriate instead of introducing a separate task system. ADR first: decide the semantic source representation, minimum status fields, completion behavior, deleted-target diagnostics and whether TODOs are excluded from or explicitly included in published output. Local-first and Git-tracked, with no external task service required. Low priority, requested by the product owner.

<!-- stanza: #qyqtw6649b -->
### Authoring comments, distinct from review comments

- number: 197
- size: M

Authoring comments, distinct from review comments: coding-style explanatory notes about the source, comparable in purpose to `//` comments, displayed beside their content in the left/right page margin or a side gutter. These are not Word review exchanges or conversation threads. ADR and dialect decision first: syntax that round-trips without content loss, document-level versus immutable-ID block anchors, margin-side presentation, visibility controls, deleted-target diagnostics and exclusion from normal publication output. Keep notes in the Git-tracked source; do not treat literal `//` text or arbitrary HTML as new syntax without that decision. Low priority, requested by the product owner.

<!-- stanza: #65m2vetjs6 -->
### Report to VS Code that a file opened at startup goes to the text

- number: 244
- size: XS

Low priority, when Stanza has users (product owner, 2026-11-27): report to VS Code that a file opened at startup goes to the text editor when no session before has seen the custom editor that claims it (item 239). Its editor resolver waits for the extensions only when the file matches its cache of editors from earlier sessions or a user association, so a new profile shows text on the first start and the custom editor from the second on; `configurationDefaults` for `workbench.editorAssociations` does not help. Found in VS Code 1.148.0. Added at the request of the product owner.

<!-- stanza: #ynwbp7vqm3 -->
### References with computed text to figures and tables

- number: 247
- size: M

References with computed text to figures and tables in other documents, after item 163 (ADR 0102): today `![figure](stanza:number:<id>)` must point into the same document, and one into another document is the error `number-reference-other-document`. Decide with the product owner whether such a reference shows the number of the figure in its own document ("Figure 3 in Design notes") or waits for numbering across a publication (item 178); then compute it in the project, show it in the editor (the host sends the numbers of other documents) and link to the other DOCX as ordinary references between documents do (ADR 0073). Deferred by the product owner, 2026-11-29.

<!-- stanza: #zmwbdd2dt2 -->
### References with computed text to numbered headings, and "section"

- number: 248
- size: M

References with computed text to numbered headings, and "section" as a typing shortcut (ADR 0102, ADR 0011, after item 220): `![section](stanza:number:<heading id>)` shows the number of a heading whose style numbers it, "section 2.3", in the editor and in DOCX, as a link to the heading; a heading without a number is an error, as a figure without a caption is. Typing the word for headings followed by a space offers the numbered headings of the document, with the same list, keys and rules as for figures and tables (item 220). Decide with the product owner where that word comes from (a label for headings in the stylesheet, beside the caption labels, so that a document in another language has its own) and whether the reference shows the word with the number ("section 2.3") or only the number. Asked for by the product owner, 2026-11-29.

<!-- stanza: #84ym5qj83h -->
### Two loose ends of figures found in review

- number: 250
- size: S

Two loose ends of figures found in review (PR #16): the editor gets the images of a document as data URLs within one budget for the whole document, so a picked image that fits on its own can be left out on reload with "not shown" and no message; warn when an image is left out, or send images in parts. And the reference list shows a reference with computed text in a heading by its label, where the page and the table of contents show its number; use the drawn text there too.
