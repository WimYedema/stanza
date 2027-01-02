# @stanza/format

Text adapter: the Keimeno format, which is a Markdown dialect and YAML files, to and from `core` types. The format is described in `docs/documents/keimeno-format.k.md`, whose examples and keys `packages/project/src/format-description.test.ts` checks: a new key, fence or mark goes into it too. Depends on `markdown-it` and `yaml`.

- Documents: `parse.ts` (to the model, with diagnostics; `blockStartLines` gives the line of each block), `adopt.ts` (an ordinary Markdown file as a document, with a report), `serialize.ts` (canonical form), `annotation.ts` (`{...}` attributes), `front-matter.ts`, `check.ts` (is a text canonical), `assign-ids.ts` (IDs in text).
- Project and stylesheet files: `project.ts`, `stylesheet.ts` (styles, tokens), `stylesheet-pages.ts` (page templates, header/footer slots, cover), `yaml-decode.ts`.
- Project format 1 accepts optional `link-schemes`, mapping lowercase scheme names to HTTP(S) templates containing one `{id}` after the authority (ADR 0082). Document checks use these settings without changing authored links.
- Data (ADRs 0108, 0112): `data-settings.ts` reads `record-types` and `data` in `keimeno.yaml`; `records.ts` gives the records of a typed table (`tableRecords`, columns matched by name or label); `data-files.ts` gives the records of CSV, JSON and YAML bytes (`readDataFile`, with the line of each record); `utf8.ts` decodes strictly.
- Document types (ADR 0109): `document-type-settings.ts` reads `document-types` in `keimeno.yaml` (`record`, `file-name`, and `sections` with `heading`, `level` 2 and `required` true by default, and `content`: `text`, `table`, `code`, `figure`, `{ table: <record type> }` or `{ form: <record type> }`); the front matter reads the built-in field `type` and writes it after the other built-in fields.
- Checks (ADR 0110): `project.ts` reads `checks` in `keimeno.yaml` (`invalid-check` for a code that is no check or a level that is not one of the four); `baseline.ts` reads and writes `keimeno-baseline.yaml` (`parseBaseline`, `serializeBaseline` in its normal form: sorted, one line per code, without dates); `annotation.ts` reads `suppress="code: reason; code: reason"` on any block and writes it back sorted by code.
- `edit-document-list.ts`: initialize, append, remove, reorder and regroup document entries (ADR 0079). Only the `documents` pair is serialized; comments and unrelated project settings are preserved, unsupported layouts are refused.
- Comment-preserving stylesheet edits: `edit-stylesheet.ts` (`setProperty`, `unsetProperty`), `declare-variant.ts`, `slot-source.ts`.
- `newer-format.ts` (ADR 0209): the `newer-format` diagnostic for a file with a higher format number than this version reads, which is not read further and not written.
- `legacy.ts` (ADRs 0083, 0208): the `legacy-format` diagnostic for files with `stanza-format` or `phrase-format`, and the text rewrites of `stanza migrate`. The place that knows the old names; `import-docx` knows those in a DOCX that was sent out before.
- `fixtures.test.ts` round-trips `fixtures/format/*.k.md`; add a fixture there for a new dialect feature.

ADRs: `docs/documents/adr-index.k.md` (format and domain, stylesheet and pages).
