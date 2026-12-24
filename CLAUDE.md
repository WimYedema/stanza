# Stanza: notes for Claude

Stanza is a VS Code editor and toolchain for documents in a Markdown dialect, with a typed stylesheet, built to DOCX. Principles (`docs/documents/product-vision.stanza.md`): no direct formatting (looks come from named styles and tokens), deterministic output (same input, same bytes; no clock, a build gets its timestamp), offline (validate and build never fetch).

## Commands

- Run tests and checks from PowerShell after `Set-Location 'C:\Users\wimye\git\phrase'`. From a lowercase `c:\` path every Vitest file fails with "reading 'config'"; that is not a broken install. On Linux, as in a cloud session, run the same npm commands from the repository root.
- `npm run check` before every commit: build, typecheck tests, tests, lint, prettier, the messages of the protocol, docs check.
- `npx vitest run <file>` for one test file. The CLI runs from `packages/cli/dist/main.js`, so `npm run build` after source changes.
- `npm run examples` builds the example projects; `npm run docs:fix` assigns IDs in `docs/`.
- `node scripts/module-map.mjs [folder]` (`npm run map`) prints each source file with the first sentence of the comment that describes it: read it before opening files to find where something lives. A new source file starts with a doc comment that says what it holds; `docs:check` fails without one.
- `node scripts/trace-message.mjs <type>` lists where a message between the extension host and a webview is declared, sent and handled; with no type, the declared ones never sent or handled, which is part of `npm run check`.
- `node scripts/task-tokens.mjs <branch>` sums the steps and tokens of a branch from the local transcripts of Claude Code, for the fields of its task (B-458); it finds nothing for a cloud session.
- `node scripts/cover-rows.mjs <project or stylesheet>` prints where the cover rows of each page template sit on the page and what is in them; check a cover layout with it before rendering anything in Word.

## Packages

`core` model, validation, no IO · `format` YAML and Markdown parse and write, stylesheet text edits · `css` browser CSS · `export-docx` DOCX through the `docx` library · `import-docx` Word to Stanza, and covers from templates · `project` storage port, loading, build, import commands · `cli` · `editor` ProseMirror editor · `vscode` the extension: `src/host`, the messages in `src/shared`, and `src/webview` with `document`, `styles`, `data` and what they share. These are components too (ADR 0174): lint rules hold what each may import.

## Documentation

- `node scripts/docs.mjs B-277` prints a backlog item with what it depends on and the ADRs that name it; `node scripts/docs.mjs 0126` an ADR with what it refines and what refines it, transitively (`--full` for their text); `node scripts/docs.mjs --find words` searches titles and summaries. Use it before reading the backlog or the index.
- `docs/documents/adr-index.stanza.md` lists the ADRs per topic as views, drawn in the editor and not written into the file (ADR 0150); on the command line use `scripts/docs.mjs`. Later ADRs refine earlier ones; follow the chain.
- ADRs are Stanza documents of the type `adr` (`docs/stanza.yaml`, ADR 0109), `docs/documents/NNNN-slug.stanza.md`. Start one with `node packages/cli/dist/main.js new document "Title" docs --type adr`. The front matter holds `number`, `status`, `items` (the backlog items), `decided` (the date it was decided with the product owner, when that is so), `topic` (a section of the index), `packages`, `summary` (one line: what it decides) and `refines` (the earlier ADRs it refines); the line under the title says what it builds on or refines, and why. After writing one, run `npm run docs:fix`, which gives it IDs; `docs:check` checks its fields and sections, and fails on two ADRs with one number. When master has taken the number of an ADR of the branch, `node scripts/adr-renumber.mjs` (then `--apply`) gives it the next free one and changes the lines the branch added that name it (ADR 0150).
- The backlog is records in sections (ADR 0118): `docs/documents/backlog.stanza.md` holds the open items, a `###` section each under its theme (`##`), in priority order; `docs/documents/release-notes-<version>.stanza.md` the items done for each release, and `docs/documents/backlog-done.stanza.md` those done before release 0.7.0, a `##` section each. A section is the key and the title as its heading (`### B-158: Title`, ADR 0126), then a list of fields (`- size: S`, `- depends-on: B-207, B-148`, `- done: YYYY-MM-DD`), then the text. Search for `B-158:` rather than reading the files whole. Items before the change are named by their bare number in commit messages and prose; item 158 is B-158.
- A new item takes the highest key in the backlog files plus one, as `### B-<n>: Title`, with no annotation line (`npm run docs:fix` gives the heading its ID). A finished item stays where it is and gets `- done: YYYY-MM-DD` after its other fields; a pull request changes only the sections of its own items, and the priorities say what comes next, not what is done (ADR 0150). At a release, `node scripts/release-notes.mjs <version>` moves the done items to the release notes. `npm run docs:check` checks keys, sizes and `depends-on`.
- The product owner sets priorities and decides ADRs; propose, then ask.
- Two roles (ADR 0165), each a skill: `architect` turns the backlog items of a release into tasks per component, in `docs/documents/tasks-<version>-<component>.stanza.md`, and keeps the contracts between components; `ux-designer` designs each change to the interface against `ux-principles` before it is built. Use them when planning a release or an item that crosses components, and before building any UI change. A task needs only its component and the contracts it uses.
- Accepted ADRs are not rewritten (ADR 0005): a change to what one decides, even a small one found while fixing a bug, is a new ADR that refines it, proposed first. Keep new ADRs short, about 2 KB.
- Prose: plain English, short sentences, no marketing words, as in the existing ADRs.

## Rules

- Never commit `docs/reviews/`. Stage explicit paths, not `git add -A`.
- Never commit anything taken from a real organisation's template or documents (logos, names, addresses, text); a real template is tested from the scratchpad only. Examples and fixtures use made-up names and logos.
- `examples/` are showcases and tests (`packages/project/src/examples.test.ts`); see `examples/README.md` for adding one and for making `imported-report` again after an import change.
- Commit messages: a subject naming the item or ADR, then a body that says what changed and why.
- Each work package gets its own branch from an up-to-date master and its own pull request. Fetch first: pull requests are merged often, and their branches are rebased on GitHub. Fetch again just before taking a new `B-` key or ADR number, and before pushing; if master has taken the number in the meantime, take the next free one.
- While a release is in its acceptance test it has a branch, `release/<major.minor>` (`release/0.7`), and master holds the work for the next one. A fix for the release branches from the release branch and its pull request targets it; once merged, a second pull request brings it to master the same day (`git cherry-pick -x`). Nothing for the next release goes to the release branch. Keys and ADR numbers are shared: look at both branches before taking one.
- The release is finished on its branch: the version, the changelog and `scripts/release-notes.mjs`, then the tag `v<version>`, which publishes it. The product owner decides when to tag. That commit is then brought to master too; do not run `release-notes.mjs` on master for it, since it would move the done items of the next release as well.
