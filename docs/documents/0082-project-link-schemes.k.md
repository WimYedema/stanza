---
keimeno-format: 1
title: "Project link schemes"
type: "adr"
number: "0082"
packages:
  - "core"
  - "project"
refines:
  - "0007"
  - "0023"
  - "0075"
status: "Accepted"
summary: "Link schemes of a project: templates, URLs resolved offline, destinations in the editor and in DOCX."
topic: "Format and domain"
---

<!-- keimeno: #gbd0f47ftf -->
# Project link schemes

Refines ADRs 0007, 0023 and 0075.

<!-- keimeno: #245hghth63 -->
## Context

ADR 0075 makes links to web addresses. Teams link to the same systems again and again, such as an issue tracker, and write the full address each time, though only an ID differs.

<!-- keimeno: #y2b2amyxyb -->
## Decision

- Optional `link-schemes` in `phrase.yaml` maps lowercase URI scheme names to HTTP(S) URL templates, for example `jira: https://example.atlassian.net/browse/{id}`. Each template contains exactly one `{id}`, outside the authority. Reserved schemes (`http`, `https`, `mailto`, `phrase`, `file`, `data`, `javascript`, `vbscript`) cannot be overridden. Invalid names, templates and unknown placeholders are errors.
- `[ticket](jira://PROJ-123)` is an ordinary semantic link. Its non-empty ID is everything after `://`, URI-decoded once and encoded as one URL component when substituted. Malformed escapes, whitespace and control characters are errors. No guessing, fetching, authentication or remote validation occurs.
- A shared pure resolver supplies browser and DOCX destinations. Unknown schemes and missing IDs are actionable diagnostics, blocking export but never rewriting or removing authored links. HTTP(S), mail and existing document/block references retain their meaning.
- Editor commands and paste accept configured schemes under existing style rules. Displayed links and Ctrl/Cmd-click use resolved addresses; clipboard data retains the authored short destination. Project configuration changes refresh destinations without changing document source or selection.
- This is an additive project-format-1 property; documents and stylesheets remain format 1. Older readers reject the unknown project property instead of silently interpreting it. Existing projects need no migration.

<!-- keimeno: #hbmwd5vyf6 -->
## Consequences

Templates are project configuration, not content formatting. Source and Git diffs keep short links; generated outputs contain real addresses. Link checking remains a separate explicit command (item 151); shared records and remote areas remain separate work.
