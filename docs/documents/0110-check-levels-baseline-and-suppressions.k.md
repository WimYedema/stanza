---
keimeno-format: 1
title: "Check levels, a baseline and suppressions"
type: "adr"
decided: "2026-12-04"
items:
  - "B-145"
  - "B-292"
  - "B-293"
  - "B-294"
  - "B-295"
number: "0110"
packages:
  - "core"
  - "project"
  - "cli"
status: "Accepted"
summary: "Check levels, problems of reading, the baseline and suppressions with a reason."
topic: "Project and CLI"
---

<!-- keimeno: #0zxe52tcf2 -->
# Check levels, a baseline and suppressions

Backlog item 145, done 2026-12-04; items 292 to 295 built it, done 2026-12-04. Needed by the build of ADR 0109 (document types), and by the checks of the theme "Consistency and accuracy" (items 147, 149, 150).

<!-- keimeno: #6316ykrb4t -->
## Context

Every diagnostic of Stanza is an error or a warning, fixed in the code. Errors stop `stanza build` and make `stanza validate` exit with 1; warnings are shown and change nothing.

That is enough while the checks are about whether Stanza can read and build a project. It is not enough for checks about content. A project that adopts a document type (ADR 0109) gets every one of its existing documents reported at once: this repository's 106 ADRs gave six missing sections and nine sections whose content breaks a rule in the spike of item 279. A team cannot fix all of that before its next build, and should not have to turn the check off to get there. Some checks also mean more in one project than in another: an undeclared metadata field (ADR 0007) may be an error for a team that publishes controlled documents, and noise for one that does not.

So a project needs three things: to set the level of a check, to accept the diagnostics it has today and be told only of new ones, and to say, with a reason, that one diagnostic is not a problem. All three are kept in Git, as the rest of a project is.

<!-- keimeno: #hkwb3fdrfx -->
## Decision

<!-- keimeno: #nhfjad2h5m -->
### Two kinds of diagnostics

- **Problems of reading.** Stanza cannot read a file, or cannot build it as written: a file that cannot be read, front matter or a project file that is not valid, a stylesheet that is missing, a duplicate ID. Their level is fixed, and they are never accepted by a baseline or suppressed.
- **Checks.** The rest: about the content, the metadata, the data, references and styles. A project can change their level, accept them in a baseline and suppress them.

Every code is listed once in `core`, with its kind and its default level. The defaults are today's levels, so a project that sets nothing sees what it sees today. A code that is not in the list is a problem of reading.

<!-- keimeno: #s5hnrmgqb9 -->
### Levels

A check has one of four levels:

<!-- keimeno: #cwehk4dv9g -->
| Level | Shown | `stanza validate` | `stanza build` |
| --- | --- | --- | --- |
| `error` | As an error | Exit 1 | Stops |
| `warning` | As a warning | Exit 0, or 1 past `--max-warnings` | Goes on |
| `info` | As information | Exit 0 | Goes on |
| `off` | Not shown | Not run | Goes on |

A project sets levels in `stanza.yaml`, by code:

```yaml
checks:
  undeclared-field: error
  section-content: warning
  raw-color: off
```

A code that is not a check, or a level that is not one of the four, is an error of the project file. `--max-warnings <N>` on `stanza validate` makes more than N warnings exit with 1, for a CI that wants warnings to stop growing.

<!-- keimeno: #dm1gt7qrp9 -->
### The baseline

The baseline is a file, `stanza-baseline.yaml` at the root of the project, kept in Git. It lists the diagnostics of checks that the project accepts. A diagnostic in the baseline is not shown, does not count towards the exit code, and does not stop a build; a summary says how many were accepted.

`stanza validate --update-baseline` writes the file: every diagnostic of a check that is found now, and nothing else. It is the only way the file is written, and it is written in one normal form, sorted, without dates, so that the same diagnostics give the same bytes.

A diagnostic is matched to an entry by its file, its code and where it is:

- **by the ID of its block,** when it has one. IDs do not change when text moves (ADR 0001), so the entry holds while the document is edited around it;
- **otherwise by a count** of the diagnostics of that code in that file. When there are more than the baseline accepts, all of them are shown, since Stanza cannot tell which ones are new; when there are fewer, the count can be lowered.

```yaml
# Written by "stanza validate --update-baseline". Accepted diagnostics, one per entry.
documents/0058-page-layout-in-the-editor.stanza.md:
  missing-section: 1
documents/0077-reference-filename-hints.stanza.md:
  missing-section: 2
  section-content: [k3m9x2p7qa]
```

An entry that no longer matches anything is reported as information, with the hint to run `--update-baseline`, so that the baseline shrinks as problems are fixed and never hides a new one.

<!-- keimeno: #1ds1ck096f -->
### Suppressions

A suppression says that one diagnostic is not a problem, and why. It names the code and gives a reason, which cannot be empty:

- **On a block,** in its annotation: `<!-- stanza: #k3m9x2p7qa suppress="section-content: the table is an example, not data" -->`. More than one code is separated by `;`.
- **For a whole document or a diagnostic without a block,** in the baseline, as an entry with a `reason`:

```yaml
documents/0058-page-layout-in-the-editor.stanza.md:
  missing-section: { count: 1, reason: 'A spike finding, with no decision yet.' }
```

`--update-baseline` keeps entries that have a reason, as long as they match. A suppression without a reason, or one that suppresses nothing, is a warning, so that stale suppressions are found.

The difference between the two: the baseline is debt that the project has decided to pay later, and can be regenerated; a suppression is a decision about one place, and stays.

<!-- keimeno: #9fjxc05vp5 -->
### Where the levels show

- `stanza validate` prints the level of each diagnostic and counts each level, and the baseline's accepted and stale entries.
- The editor's Problems tab (ADR 0105) and VS Code's Problems panel show errors, warnings and information with their own icons. Accepted and suppressed diagnostics are not shown.
- `--file` (ADR 0076) applies the baseline to the files selected only.

<!-- keimeno: #czcbc6xnp9 -->
### Code

- `core`: the list of codes with their kind and default level; the level `info` in `Severity`; applying the levels, the baseline and the suppressions to a list of diagnostics; the matching. No IO.
- `format`: `checks` in `stanza.yaml`; reading and writing the baseline in its normal form; the annotation key `suppress`.
- `project` and `cli`: the baseline file through the storage port; `--update-baseline` and `--max-warnings`; the build stopping on errors that remain after the baseline.
- `vscode`: the three levels in both Problems views.

<!-- keimeno: #aqw1av6xp9 -->
## Consequences

- A project can adopt a new check, a document type or a stricter level without fixing everything first, and still catch every new problem.
- The reasons for exceptions are in Git, next to the content, and reviewed as content is.
- A team can make a check stricter or quieter to fit its documents.
- Every code needs its kind and level in one list, which is a one-time task for the more than a hundred codes there are today, and one more line for every new check.
- `stanza.yaml` gets `checks`, the project a new file, and the annotation the key `suppress`.

<!-- keimeno: #7tjprt00rj -->
## Alternatives considered

- **A baseline of line numbers,** as many linters have. A line moves at every edit above it, so the baseline would break on unrelated changes. Block IDs are stable; counts are the fallback.
- **A baseline of every diagnostic by its message.** Messages change with the wording of the code and name values that change, such as a number in a sequence.
- **Suppressions only in the baseline.** Then a reason sits far from the block it is about, and moving the block between documents loses it.
- **Suppressions in comments in the text,** as in source code. Stanza's annotation already holds what belongs to a block; a second kind of comment would be one more thing to parse and keep in the normal form.
- **Every diagnostic adjustable, problems of reading included.** A build that goes on past a file it cannot read gives a document that is wrong without a sign.

<!-- keimeno: #nm4zyq25pm -->
## Not covered

- Levels per folder or per document type; one level per code for the project is enough until a project needs more.
- A command in the editor that suppresses a diagnostic with a reason; the annotation is written by hand first.
- Showing the accepted diagnostics on request, in the editor or with a flag of `stanza validate`.
