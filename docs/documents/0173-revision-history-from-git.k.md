---
keimeno-format: 1
title: "Revision history from Git"
type: "adr"
decided: "2026-12-23"
items:
  - "B-209"
number: "0173"
packages:
  - "core"
  - "project"
  - "cli"
  - "vscode"
refines:
  - "0111"
  - "0153"
status: "Accepted"
summary: "A view with data: revisions draws the revision history from the version tags of the project's Git, each with its version, the date of the tag and its change, only the tags in the history of the commit that is built; never written into the file."
topic: "Project and CLI"
---

<!-- keimeno: #nm9v6xjmjz -->
# Revision history from Git

B-209. Builds on ADR 0153, which takes the version and the date of a build from the tags of Git, and ADR 0111, under which a view draws a set of data as a table and is never written into the file.

<!-- keimeno: #h7q4g6bpwp -->
## Context

Many documents open with a revision history: version, date, what changed. Typed by hand, it goes stale and disagrees with the version on the cover. Git already holds each release as a tag, with a date and a message.

<!-- keimeno: #rj4bqgy1j1 -->
## Decision

- **A set of data named `revisions`**, which Stanza makes and nobody writes. A view shows it, as any set: ` ```stanza-view ` with `data: revisions`. Its type is `Revision`, with three fields: `version` (text), `date` (date) and `change` (text).
- **The rows** are the version tags of ADR 0153, those that start with a digit or `v` and a digit, which are in the history of the commit that is built. A tag made later does not show in the build of an earlier one, so a tagged revision builds the same table again. The version is the tag without a leading `v`. The date is the date of the tag when it is annotated, else that of its commit. The change is the first line of the tag's message when it is annotated, else the subject of its commit. Newest first, unless the view's `sort` says otherwise.
- **No row for the draft.** A build with changes or after the last tag shows the tags as they are; the cover already says "draft" (ADR 0153).
- **Outside Git, or with no version tag,** the view is an empty table with the note "No revisions: the project has no version tags in Git." The build gives the same note once.
- **A project may write its own set named `revisions`**, as a file of data. Then that set is used and Git is not read, as for any set. This is the way for a history that is not in Git.
- **In VS Code** the document editor reads the same from the Git of the window, as the stamp does (ADR 0084), and draws the view read-only.
- Nothing is fetched: validate and build read the local repository only.

<!-- keimeno: #c3m9qtt0h7 -->
## Consequences

- The history, the cover's version and its date come from one place.
- A shallow clone without tags, as some CI checkouts are, gives the empty table and its note; a full fetch of the tags fixes it.
- A tag message that says little gives a revision history that says little; the message is where to write the change.
