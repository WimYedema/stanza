---
keimeno-format: 1
title: "Reference location hints"
type: "adr"
number: "0077"
packages:
  - "project"
  - "vscode"
refines:
  - "0068"
  - "0073"
status: "Accepted"
summary: "Hints of the file of a reference, diagnostics of stale paths with fixes, and Ctrl/Cmd-click."
topic: "Project and CLI"
---

<!-- keimeno: #8hrhdtvdkq -->
# Reference location hints

Refines ADRs 0068 and 0073.

<!-- keimeno: #pqwv1pde7r -->
## Context

ADR 0068 lets a reference name a block in its document by ID, and ADR 0073 adds a path for a block in another document. What the path means when it no longer matches, and how links to a whole file behave, were left open.

<!-- keimeno: #4cfeq4xfqf -->
## Decision

- A reference may be `#id` or `relative-file.phrase.md#id`. The ID is definitive across the project; the relative path is only a checked location hint. Keep `#id` valid, especially within a document. Cross-document links written with a path use the target's current relative path.
- Resolve by ID, never by title or filename. Missing IDs and duplicate IDs are errors, never guesses. A stale path is a warning with an explicit quick fix. Navigation and DOCX export use the actual target without rewriting source.
- File-only relative `.phrase.md` links identify a document, not a referenceable object. Check that the file exists within the project; navigation opens it and DOCX links to its output. Paths cannot escape the project. Encode path segments in links.
- Title fragments remain unsupported and actionable errors. Web and mail links keep their existing behavior.
- A quick fix changes the stale path in its document; `format --fix-references` explicitly fixes stale paths in the selected documents or project. Refuse lossy rewrites. Opening, validating and exporting never repair source.
- Ctrl/Cmd-click shows hover and modifier hints, acknowledges navigation immediately and uses the current project snapshot, not validation on every click. Flush pending edits first; refresh snapshots when project files change.

<!-- keimeno: #5020gx79a7 -->
## Consequences

Document format stays at 1: the link mark already holds an href and both existing references and file links round-trip unchanged. No persisted shape changes or migration; regression tests cover old syntax and deterministic serialization. GitHub anchors are separate, deferred work.
