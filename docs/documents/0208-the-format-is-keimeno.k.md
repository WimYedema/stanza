---
keimeno-format: 1
title: "The file format is called Keimeno"
type: "adr"
decided: "2027-01-01"
items:
  - "B-561"
  - "B-562"
number: "0208"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "import-docx"
  - "project"
  - "cli"
  - "editor"
  - "vscode"
refines:
  - "0001"
  - "0007"
  - "0009"
  - "0083"
  - "0084"
  - "0110"
  - "0140"
status: "Accepted"
summary: "The file format gets a name of its own, Keimeno, with documents in `*.k.md`; Stanza is only the name of the application, and no file of a project holds it. One Keimeno document describes the format, and its examples are tests."
topic: "Project and CLI"
---

<!-- keimeno: #kcdreg46sz -->
# The file format is called Keimeno

B-561 and B-562. Refines ADR 0083, in which everything is called Stanza, and ADRs 0001, 0007, 0009, 0084, 0110 and 0140 in their names only.

<!-- keimeno: #cana0s14bj -->
## Context

One name stands for the application and for the format. So the name of the application is in the name, the front matter and the annotations of every document, and another tool that reads the format has to carry it. Release 0.9 is the first that promises a stable format. After it, a name in the files costs every project a migration.

<!-- keimeno: #2vx9f04x07 -->
## Decision

**The format is Keimeno**, Greek for "text". **The application is Stanza.** A name that is stored in a project or in an exported Word file is of the format. The command line, the extension and everything in VS Code are of the application.

<!-- keimeno: #2rkrbgperg -->
| What | Was | Becomes |
| --- | --- | --- |
| Document | `*.stanza.md` | `*.k.md` |
| Project file | `stanza.yaml` | `keimeno.yaml` |
| Baseline | `stanza-baseline.yaml` | `keimeno-baseline.yaml` |
| Format key, also of stylesheets and the baseline | `stanza-format` | `keimeno-format` |
| Annotation | `<!-- stanza: … -->` | `<!-- keimeno: … -->` |
| Fences | `stanza-toc`, `stanza-table`, `stanza-view` | `keimeno-toc`, `keimeno-table`, `keimeno-view` |
| Links to a value | `stanza:title` | `keimeno:title` |
| Bookmarks in Word | `_stanza_<id>` | `_keimeno_<id>` |
| Source stamp in Word | `stanza-commit`, `urn:stanza:source:1` | `keimeno-commit`, `urn:keimeno:source:1` |

- **Only the file ending is short.** It is in every path and link, and ends in `.md`, so GitHub, editors and other tools treat the file as Markdown. The other names are written in full, so that a reader can look them up.
- **Stylesheets keep their file names.** They are named by the project file.
- **The application keeps its names:** the command `stanza`, the extension `ienfald.stanza-docs`, its commands, settings and editors `stanza.*`, and all titles and messages.
- **Names inside the code stay:** the packages `@stanza/*`, the classes and the CSS classes. They are in no file of a user.
- **The format numbers stay.** As in ADR 0083, the key tells the old files from the new ones.
- **`stanza migrate` takes a project over,** from Stanza and from Phrase, with the rules of ADR 0083, and now with the baseline. An older file is the error `legacy-format`, which names the command.
- **Reviewed Word files stay readable.** The import accepts the old bookmarks and stamps.
- **A `.k.md` file without `keimeno-format` is not ours.** The editor does not change it, and offers the text editor.
- **The format has one description, a Keimeno document,** `docs/documents/keimeno-format.k.md`. It says what is valid and what it means, without naming the application: files, front matter, blocks, annotations and IDs, references, data and views, the stylesheet, the canonical form and the format numbers. ADRs say why, this document says what. When they differ, the document is right.
- **Its examples are tests.** Each example is read by the parser: a valid one gives no diagnostic and is already in canonical form, and a wrong one names the check it must fail. A test also compares the keys and fences it describes with those the parser knows.

<!-- keimeno: #t4r8frr1vy -->
## Consequences

- Every project migrates once, before 0.9. The examples, the fixtures and `docs/` are migrated by the command.
- The extension stays the same one on the Marketplace, with its installs, settings and keyboard shortcuts. The release notes say that a project must be migrated.
- A pull request that changes the format changes its description too, or the tests fail.
- A later change to the name of the application touches the command line, the extension and its texts, and no project.
- Accepted ADRs keep the old names in their text, and mean the new ones.

<!-- keimeno: #2k0qvs72b6 -->
## Alternatives considered

- **`.kmd`.** Shorter, but GitHub and VS Code do not know it as Markdown, and other programs use it.
- **`.kei.md`.** No use by others was found, which is its advantage. `.k.md` is used here and there, mostly for specifications in the K language, and the last rule of the decision covers those files.
- **`.keimeno.md`.** Clear, but longer than `.stanza.md`, which is long already.
- **`k:` in annotations and links.** Saves six characters, and leaves a reader with nothing to look up.
- **Keep `stanza` in the files.** Costs nothing now, and keeps the two names tied together.
