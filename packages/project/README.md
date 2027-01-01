# @stanza/project

Use cases over a `ProjectStorage` port (`storage.ts`); no direct file access. `memory-storage.testing.ts` is the in-memory storage for tests.

- Load and check: `load.ts` (`loadProjectConfiguration` for local startup checks; `loadProject` parses each document once and can reuse configuration from the same snapshot, ADR 0078; includes checked reference filename hints), `diagnostics.ts`, `files.ts`, `format.ts` (selected-file formatting reserves IDs across the project and explicitly fixes stale paths with `fixReferences`; ADRs 0076, 0077; writes the labels of the fields into the header of a typed table and, with `generateId`, keys and the numbers of a sequence into its rows, ADR 0108).
- Document types (ADR 0109): `loadProject` checks each document against its type (`checkTypedDocument`: its type, sections and file name), and `loadData` makes the documents of each type a set, the one `data:` names with `documents: <type>` or `documents:<type>` otherwise, whose records are checked as any other set and reported in the document of each. `addDocument` with a `type` gives a new document the next number, the sections the type requires as headings, and the file name the type gives.
- Checks (ADR 0110): `checks.ts` reads `keimeno-baseline.yaml` (`readBaseline`), and `loadProject` applies the levels, the baseline and the suppressions on blocks: `LoadedProject.diagnostics` is what to show, and `LoadedProject.checks` holds what was found before, with the counts. `applyProjectChecks` applies them again, as `buildProject` does to what loading and the exporter found together, and `--file` does to the files selected. `updateBaseline` writes the baseline.
- Data (ADR 0108): `data.ts` (`loadData`, run by `loadProject`): reads each set of the catalogue from its table or data file, checks it against its type, checks the typed tables the catalogue does not name, and checks references across all sets. `LoadedProject.data` holds the checked sets.
- Output: `build.ts`, `export-document.ts`, `reference-links.ts` (DOCX destinations by definitive ID, or file-only href).
- Creating: `new-project.ts` with `default-stylesheet.ts`, `new-document.ts`, `import-word.ts`, `adopt-markdown.ts`, `agent-instructions.ts` (the AGENTS.md text with CLI setup, batch workflow and embedded syntax reference, ADRs 0061, 0076); `store-document.ts` is what the last two share (free name, IDs, writing, checking).
- `document-list.ts` (ADR 0079): explicitly initialize the outline from discovery; preflight and append new/imported/adopted documents to an existing list. No implicit outline creation. A failed list write reports that the new file may already exist; there is no multi-file transaction.
- `style-usage.ts`: which documents and blocks use each style.
- `review.ts` (ADR 0084): `inspectReview` gives placed comments their document and section heading, and reports unplaced comments, unknown and missing bookmarks; with the stamp it names the document and says whether it changed since the build, and with the embedded source it tells lost bookmarks from added blocks.
- `migrate.ts` (ADRs 0083, 0208): `planMigration` and `applyMigration` give a project from before the format was named Keimeno its new names; new texts are written before old files are removed. `load.ts` reports a folder with only `stanza.yaml` or `phrase.yaml` as `legacy-format`.

## Reading a project's data from another tool

Another tool, such as weftwork, reads a project's data through the library, with no editor (ADR 0108):

- The whole project: `loadProject(storage)` with a `ProjectStorage` of its own; `data` holds each set with its record type, its checked records (keys and canonical values) and its file, and `diagnostics` the problems, by file.
- One file, without the project: `parseProject` (`@stanza/format`) for the record types and the catalogue, `readDataFile` or `tableRecords` (`@stanza/format`) for the records, then `checkRecordSet` and `checkReferences` (`@stanza/core`).

The records are read-only here: a file that the catalogue does not own is never written (ADR 0112).

ADRs: `docs/documents/adr-index.k.md` (project and CLI).
