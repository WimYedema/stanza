# @stanza/core

Domain: types, validation, resolution and numbering. Pure functions; no I/O, no dependencies. Tests sit next to the source; shared builders are `stylesheet.testing.ts`.

- Model: `document.ts` (blocks, inlines), `table-cell.ts`, `normalize.ts`, `ids.ts`, `document-ids.ts`, `assign-ids.ts`, `vocabulary.ts` (block and mark attributes, known `stanza-*` kinds).
- Checks: `document-validation.ts`, `style-validation.ts`, `diagnostic.ts` (all findings are `Diagnostic`).
- Stylesheet: `stylesheet.ts` (types), `style-resolution.ts` (inheritance, variants), `style-properties.ts` (the property list, single source), `style-name.ts`, `style-references.ts`, `default-styles.ts`, `word-style-names.ts`.
- Pages: `page-template.ts`, `slot-values.ts`, `cover.ts`, `toc.ts`, `heading-numbering.ts`, `heading-levels.ts`.
- References: `references.ts`, `project-references.ts`, `reference-links.ts` (ID-authoritative filename hints, safe relative paths and explicit stale-path fixes; ADR 0077).
- Data (ADR 0108): `record-types.ts` (record types, field types, sequences and their next number, a key from random bytes, `metadataRecordType`, `validateRecordTypes`), `record-values.ts` (`readFieldValue`: a value read from a cell or a file, checked and in canonical form), `data-sets.ts` (the catalogue, `checkRecordSet` for the records of one set and its keys, `checkReferences` across sets). Records come in already read: `format` reads them, `project` finds them.
- Document types (ADR 0109): `document-types.ts` (`validateDocumentTypes`; `documentSections`, the blocks under each heading; `checkDocumentSections` for `missing-section`, `section-out-of-order` and `section-content`; `checkDocumentTypeName`, `checkFileName`; `documentSet`, the documents of a type as a set of records for `checkRecordSet`; `nextDocumentKey` and `newDocumentFileName` for a new document). A document names its type in `DocumentMeta.type`.
- Checks (ADR 0110): `check-codes.ts` (every diagnostic code, with its kind, a problem of reading or a check, and its default level), `checks.ts` (`applyChecks`: the project's levels, suppressions on blocks and the baseline applied to the diagnostics of a project, with stale entries and suppressions that suppress nothing; `documentSuppressions`: those in the annotations of a document; `baselineOf`: the baseline `--update-baseline` writes). A code that is not listed is a problem of reading, which is never changed, accepted or suppressed.
- `link-schemes.ts`: typed project URL templates, offline resolution and actionable link diagnostics (ADR 0082). Short destinations remain in content.

ADRs: see `docs/documents/adr-index.stanza.md` (format and domain, stylesheet and pages).
