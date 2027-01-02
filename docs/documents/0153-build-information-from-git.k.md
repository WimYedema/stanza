---
keimeno-format: 1
title: "Build information from Git"
type: "adr"
decided: "2026-12-17"
items:
  - "B-29"
number: "0153"
packages:
  - "core"
  - "project"
  - "cli"
  - "vscode"
refines:
  - "0084"
  - "0019"
status: "Accepted"
summary: "The `version` and a new `date` token of headers, footers and covers come from the project's Git: the tag at the commit, or the last tag with a draft marker; the date is the commit's, never the clock; the front matter and `--doc-version` override them."
topic: "Project and CLI"
---

<!-- keimeno: #fp9bqjha1f -->
# Build information from Git

Backlog item B-29. Refines ADR 0084, which reads the revision of each document from Git for its stamp, and ADR 0019, the tokens of the header and footer. Decided with the product owner on 2026-12-17.

<!-- keimeno: #av3zsbp0dj -->
## Context

The token `version` of headers, footers and covers stays empty: the build has no version to give it. A version typed into each document goes stale, and a date taken from the clock would break the rule that the same input gives the same bytes. Git already knows both: the tags of the repository and the date of each commit, and ADR 0084 reads it for the stamp.

<!-- keimeno: #53cza68mwv -->
## Decision

**The version** of a build is, in this order:

1. `--doc-version <text>` on `stanza build`, for the whole build.
1. `version` in the front matter of a document, for that document.
1. From Git: the tag on the commit that is built, without a leading `v`, when the files of the project have no changes; else the last tag before it with  `draft` after it ("1.2 draft"); with no tag, `draft`.
1. Nothing, outside Git: the token stays empty, as now.

Only tags that start with a digit or `v` and a digit count, so other tags do not become versions.

**A new token `date`** shows the date of the build: `--date` on `stanza build`, as now; else the date of the commit that is built, in the date format of the stylesheet (ADR 0111). With changes that are not committed it is still that date, as the version says draft. Never the clock.

**In VS Code**, export on save and Build Project read the same from the Git of the window, as the stamp does (ADR 0084). The document editor draws `version` and `date` as the build would, read-only, as ADR 0143 has them.

**The revision history table** of B-209 builds on the same tags and is decided in its own ADR.

<!-- keimeno: #tgcrpsvj3c -->
## Consequences

- A tagged commit gives the same version and date on every machine, so a build of a tag is reproducible.
- A document shows "draft" until its project is tagged, which is the point of the marker.
- A shallow clone without tags, as some CI checkouts are, gives `draft`: the build says so in a note, and `--doc-version` sets it.
- The stylesheet can show `date` without a `field:date` in each document.
