---
keimeno-format: 1
title: "The project settings in the data editor"
type: "adr"
decided: "2027-01-02"
items:
  - "B-528"
number: "0215"
packages:
  - "format"
  - "vscode"
refines:
  - "0114"
status: "Accepted"
summary: "The data editor gets a fourth view, Project, that edits the settings of keimeno.yaml; the properties of every document move there from Record types."
topic: "VS Code extension"
---

<!-- keimeno: #2kvksnys81 -->
# The project settings in the data editor

B-528. Refines ADR 0114, which gives the data editor the data part of `keimeno.yaml` only.

<!-- keimeno: #dkf1hdyjpq -->
## Context

The title of a project, its stylesheet, its defaults, the properties of every document, the link schemes and the settings for review are only changed by writing YAML. The data editor edits the same file, but leaves these out. It shows the properties of every document under Record types, without a way to change them.

<!-- keimeno: #tx0ap4sw5m -->
## Decision

- **A view Project.** The data editor has a fourth view with the settings above. `design-project-settings` has its layout and its words.
- **The properties of every document are in that view** and no longer under Record types.
- **Single values are edited in the centre.** A property and a link scheme are rows, edited in the inspector as the fields of a record type are.
- **The same edits.** A change is an edit of the text of `keimeno.yaml` that keeps its comments and order (ADR 0035). A setting that is emptied is removed.
- **A change that documents no longer fit is shown before it is kept,** as ADR 0114 does for a record type.

<!-- keimeno: #n9xefp3qf4 -->
## Consequences

- No setting for which an author has a use needs YAML, except the levels of checks (B-529).
- The data editor is no longer only about data. Its name stays; authors reach the view by "Project Settings".

<!-- keimeno: #3y0km8zqs0 -->
## Alternatives considered

- **An editor of its own for the settings.** Easier to name, but a fourth custom editor, and two editors for one file.
- **The settings in the inspector of a document.** They are close to the text there, but a change for every document would look like one for this document.
- **The settings of VS Code.** They belong to a person or a workspace, and the command line does not read them.
