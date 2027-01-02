# Stanza

**Write structured documents in VS Code. Keep them as Markdown in Git. Share them as Word files.**

Stanza is for people who write reports, plans, specifications or procedures, keep them in Git, and have readers who work in Word.

> **Alpha pre-release.** Expect rough edges and breaking changes. Keep your documents in Git.

[Install](#install) · [Getting started](#getting-started) · [Using Stanza](packages/vscode/GUIDE.md) · [Examples](examples/README.md) · [Command line](#command-line) · [Development](#development)

## Write on the page, keep the text

![The Stanza editor in VS Code: a page with numbered headings, a note, a flowchart and a table with its buttons, and an inspector on the right](packages/vscode/media/readme/editor.png)

You write on the page, with its styles, numbering, header and footer. The file under it is Markdown, so your documents diff, review and merge like code. Every save writes a Word file.

![The same document twice: on the left its Markdown file, on the right a page of its Word file](packages/vscode/media/readme/markdown-and-word.png)

## What it does

- **One look for all documents.** Fonts, colors, spacing, headers and covers live in a stylesheet that the documents of a project share. You pick styles, not fonts and sizes, so documents stay alike.
- **Numbers and references that stay right.** Headings, figures and tables are numbered for you. Type `@` to refer to one; the reference follows when things move.
- **Tables, figures, notes and diagrams.** Add rows and columns on the table itself, put in a picture, or draw a flowchart from Mermaid text.
- **Tables from data.** Keep risks, actions or requirements as records in a file or a table, and show them in any document, filtered, sorted and grouped.
- **Review in Word, through SharePoint.** Put the Word file in a SharePoint folder with one button. Reviewers comment in Word or in the browser, as they always do, and Stanza brings the comments back to the text they are about.
- **Your existing documents.** Import a Word document, or start from a Markdown file. The cover of a Word template can be imported too, with the command line.

Everything runs on your machine. You need no account and no network connection.

### Change the look in one place

![The style editor: the headings of a stylesheet with a sample of each, and the size, color and spacing of heading 1 in the inspector](packages/vscode/media/readme/styles.png)

### Show the same data in every document

A table of records is locked until you unlock it. A change then goes to the records, and every table that shows them follows.

![A table of open risks in groups by impact, unlocked, with one cell selected](packages/vscode/media/readme/data.png)

### Bring the comments back from Word

![The Review tab: three comments from Word, numbered, with markers in the margin and the text they are about highlighted](packages/vscode/media/readme/review.png)

## Install

Stanza is a pre-release on the Marketplace: search for "Stanza Docs" in the Extensions view of VS Code and install the pre-release version, or run:

```sh
code --install-extension ienfald.stanza-docs --pre-release
```

## Getting started

New to Stanza? Run **Stanza: Open Tutorial** from the Command Palette (`Ctrl+Shift+P`, or `Cmd+Shift+P` on macOS). It is a document that you change yourself, in about fifteen minutes, in a folder of its own.

To start with your own document:

1. Open a folder.
2. Run **Stanza: New Document** from the Command Palette (`Ctrl+Shift+P`, or `Cmd+Shift+P` on macOS) and give a title. In a folder without a Stanza project, this makes one first.
3. Write. Save to get the Word file, in the `build/` folder of the project.

Already have content? Run **Stanza: Import Word Document** or **Stanza: Adopt Markdown File**. The document in the pictures is the example [`pump-replacement`](examples/pump-replacement); the [other examples](examples/README.md) show covers, title blocks and a risk register. [Using Stanza](packages/vscode/GUIDE.md) has the details.

## Command line

Build first (`npm run build`), then run the tool on a project, a directory with a `keimeno.yaml`:

```text
node packages/cli/dist/main.js validate fixtures/example-project
node packages/cli/dist/main.js build fixtures/example-project --date 2026-03-04
```

`validate` checks the project file, the stylesheet, and every `.k.md` document. `build` checks first and then writes one DOCX per document into `build/` in the project. Add `build/` to the `.gitignore` of a project. The date written into the files comes from `--date` and never from the clock, so the same project and date always give the same files. `stanza --help` lists the options and the exit codes.

The extension does not install a CLI on PATH. After building, optionally run `npm link --workspace @stanza/cli` in this checkout to make `stanza` available, or invoke Node with the absolute path to `packages/cli/dist/main.js` from any project folder. These local invocations need no network after setup; do not fetch a similarly named package from a registry.

If `stanza` fails with Node's `Cannot find module` (`MODULE_NOT_FOUND`) before Stanza prints anything, the global link points at a checkout that has moved, been removed or not been built. Stanza cannot say so itself, since it never starts. To mend it:

1. `npm ls -g @stanza/cli` shows where the link points.
2. If that folder is gone, the checkout moved or was removed. If it is there but `packages/cli/dist/main.js` is missing, the checkout is not built: run `npm install` and `npm run build` in it, and `stanza` works again.
3. Otherwise remove the link with `npm rm -g @stanza/cli`, and link again from a built checkout with `npm link --workspace @stanza/cli`.

For surgical edits, repeat `--file` with project-relative document paths on `validate` or project-directory `format`. Use `format --check` to check layout without writing and `validate --max-diagnostics 50` to bound output without changing totals or failure status. See [the CLI workflow](packages/cli/README.md) for examples and the scope of each check.

## Development

Requires Node 22 or later; CI uses Node 24.

```text
npm install
npm run check    build, typecheck tests, test, lint, format check, docs check
npm test         tests only
npm run docs:fix canonical form and IDs for the documents in docs/documents/
```

Packages live in `packages/`. Architecture decisions are recorded in `docs/documents/`. The file format has a name of its own, Keimeno, and is described in [`docs/documents/keimeno-format.k.md`](docs/documents/keimeno-format.k.md), for those who write such files by hand or make a tool that reads them.

On Windows, run the tests from a path with an uppercase drive letter (`C:\...`). The VS Code terminal can start in `c:\...`, and Vitest then loads itself twice and every test file fails with `Cannot read properties of undefined (reading 'config')`. `cd C:\path\to\stanza` first.

### Install the extension from source

```sh
npm install
npm run package
code --install-extension packages/vscode/stanza.vsix --force
```

This builds everything and writes `packages/vscode/stanza.vsix` (ignored by Git). `*.k.md` files then open in the Stanza editor, and "Open With" on a project's stylesheet offers Stanza Styles. Reload the window after installing a new version.

### Publishing a version

To publish a new version, bump `version` in `packages/vscode/package.json`, add it to `packages/vscode/CHANGELOG.md` and push a matching tag (`v0.1.1`); the release workflow checks and publishes it.

### Where things are

- `docs/documents/product-vision.k.md` explains the product problem, vision, principles, target users, scope, and non-goals.
- `docs/documents/architecture.k.md` defines the proposed technical boundaries, domain model, storage, rendering, publication, testing, and initial vertical slices.
- `docs/documents/backlog.k.md` lists the prioritized work items with relative sizes.
- `docs/documents/spike-findings.k.md` records what the DOCX round-trip and TOC spikes showed (the throwaway tooling is in Git history only).
- `docs/documents/adr-index.k.md` lists the ADRs by topic and package.
- `docs/` is a Stanza project: the vision, the architecture, the spike findings and the ADRs are Stanza documents in `docs/documents/` (ADR 0064).

## License

[MIT](LICENSE)
