---
keimeno-format: 1
title: "The data editor"
type: "adr"
decided: "2026-12-04"
items:
  - "B-302"
  - "B-303"
  - "B-304"
  - "B-305"
  - "B-306"
  - "B-307"
  - "B-299"
  - "B-281"
number: "0114"
packages:
  - "vscode"
  - "project"
status: "Accepted"
summary: "The data editor: a custom editor for the data part of `stanza.yaml`."
topic: "VS Code extension"
---

<!-- keimeno: #5nx2g6a0zs -->
# The data editor

Built by items 302 to 307, and the view in the Object tab by item 299. Backlog item 281, from its mockup (https://claude.ai/artifact/C7K7FUHkj3HMEVQLBCp8qr, page "Data editor"), after the product owner's remarks on where a field is edited. Builds on ADRs 0108 to 0113 (the data model) and on the layout of the style editor (ADR 0107) and the document editor (ADR 0105).

<!-- keimeno: #qy6ev2x3b7 -->
## Context

ADRs 0108 to 0113 give a project record types, document types, a catalogue of sets of data, levels of checks, views, data files and forms. All of it is written in `stanza.yaml`, in the files of the catalogue and in the documents. A person can write that YAML by hand, but cannot see from it which sets have problems, what a change to a type would break, or which views show a set.

The note `data-model` asked for one place that shows the catalogue and the types, as the style editor shows the stylesheet. The UX principles (`ux-principles`) give every editor the same shape: a top bar with views, a centre, and one inspector with a breadcrumb. The mockup of item 281 draws four artboards at 1440 px: the data sets with one selected, the record types with a field selected, the document types with a section selected, and a view selected in the document editor. The product owner remarked that a field was shown both in the centre and in the inspector. Editing it in the centre was drawn and then dropped against the UX principles: the centre shows the field as a summary, and the inspector edits it. The product owner asked whether the record type could live in the inspector of the data sets instead; it keeps a view of its own, for the reasons under Alternatives considered.

<!-- keimeno: #pe2pz8cb8m -->
## Decision

<!-- keimeno: #m819r6t97r -->
### The editor

The data editor is a custom editor of VS Code for the data part of `stanza.yaml`: `record-types`, `document-types`, `data` and `checks`. It opens from "Stanza: Open Data Editor", from `stanza.yaml`, and from a typed table, a form or a view in the document editor ("Edit record type", "Show data set"). "Back to document" returns to the document and the place the person came from, as in the style editor (ADR 0107).

A change is a text edit of `stanza.yaml` that keeps its comments and order (ADR 0035), made through the same host as the style editor's; it is saved, undone and shown in Diff as any edit of a file. The editor never writes a document; it writes a data file only when the catalogue owns it (ADR 0112).

<!-- keimeno: #107cnzg15c -->
### The top bar

Back to document, three views (Data sets, Record types, Document types), Find, which filters every view by the names of sets, types and fields, and the count of problems of the whole catalogue, with those that the baseline accepts (ADR 0110). The count, clicked, leaves in each view only the sets, types and sections that have problems. With unsaved changes, their count and Diff, as in the style editor.

<!-- keimeno: #z0tk8406ep -->
### Data sets

The centre lists the sets of the catalogue, grouped by where they are: in documents, data files, documents of a type. Each shows its name, its source, its type, its number of records, whether a data file is read-only or owned, and its problems. A set that is selected shows its records beside the list, read-only, with the rows that have problems marked; each row links to where the record is written: the table in its document, the document, or the line of the data file. A long set shows its first rows and a link to all.

The inspector shows the set: its name, source and record type (a link that opens the type in Record types), where the type is named (the catalogue or the table's annotation), its key, its problems, the views that show it, and the records of other sets that refer to it. "+ New data set" adds an entry to the catalogue.

Each problem has a way out (UX principle 10): "Open row" goes to the record in its document, where the document editor offers the fix, and a value that is not allowed can be added to the type here. The data editor writes no document and no baseline.

A row that is selected takes the inspector, with the breadcrumb Data sets › set › key. It shows the record's fields and where it is written. The records of an owned data file (ADR 0112) are the exception: there the inspector edits the record, with the fields of its record type in their order, since the file is Stanza's; "+ New record" adds one.

<!-- keimeno: #rk6wbkmz6a -->
### Record types

The centre lists the record types beside the type selected, and `metadata-fields` under "Every document". The selected type is a table of its fields: name, label, type, whether it is required, and how many records have a value. The table is read-only, a picture of the type, as the specimen is of the stylesheet (UX principle 11); a choice shows its values. A field is selected to edit it in the inspector. Alt+↑ and Alt+↓, or dragging, move the selected field in the order. "+ New field" adds one and selects it. Under the table, what uses the type: its sets, the fields of other types that refer to it, its forms, its views, the document types whose metadata it is.

The inspector edits the selected field: its name, label, type and whether it is required, then what only its type has: the values of a choice, added, removed and moved in order (the order of a sort, ADR 0111), each with how many records have it; the record type a reference refers to; what a list is a list of; whether a date is a month. The list of types gives the built-in field types first, always in the same order, then a reference to each record type of the project (UX principle 3). Under that, where the field is used (its records, the views that filter or sort on it), and what the change being made does.

<!-- keimeno: #j470en7amb -->
### What a change does

A change of a type that existing records would no longer fit is shown before it is kept: removing a value of a choice, making a field required, changing a field's type, removing a field. The inspector counts, per set, the records that would no longer fit, with links, and names the views it would change, such as a filter on a value that is gone. The change can be kept: the records then show as problems (ADR 0110), or the baseline accepts them. Renaming a field across the data is later (ADR 0108).

<!-- keimeno: #4rqyevrxmp -->
### Document types

The centre lists the document types beside the type selected. The selected type shows its record type, its key and sequence with the next number, its file name with an example, and its sections in order, each with its level, the content it may hold and how many documents of the type break it. Dashed lines mark where sections the type does not name are allowed (ADR 0109). A section is selected to edit its rule in the inspector: its heading, level, whether it is required, and what it may hold; with the documents that break it, as links, and what a change of the rule would make fit or break.

In all three views the centre shows and the inspector edits, as in the style editor (UX principles 11 and 18): a field, a section and a record of an owned file are selected in the centre and edited on the right. Changing a type is rare and deliberate, which is what the inspector is for (UX principle 5). The centre shows a summary, never a second form.

<!-- keimeno: #bt8z8tt86h -->
### Views in the document editor

A view is defined where it is used (ADR 0111). In the document editor, a selected view shows its definition in the Object tab (ADR 0105): the set, grid or key-value, the fields with check boxes in their order, a filter as the values of a choice field to pick from, the sort, and a warning when the set has problems. "Show data set" opens the data editor at the set; "Edit the view as YAML" goes to the block's text. The drawn table is read-only and each row links to its record.

<!-- keimeno: #whr8gsrgpf -->
### Code

- `vscode`: the custom editor, its host, its webview and its views, next to the style editor; the commands that open it.
- `format`: text edits of `record-types`, `document-types`, `data` and `checks` that keep comments (ADR 0035).
- `core`: what a change of a type does to the records of the project; the counts per field and value.
- `project`: the sets as the editor shows them, with their problems; edits of the records of owned files.
- `editor`: the view in the Object tab.

<!-- keimeno: #6fygbf1j4b -->
## Consequences

- A project's data is seen in one place: its sets, their problems, their types and who uses them.
- A change to a type shows its cost before it is made.
- The data editor and the style editor share a layout, so a person who knows one finds the other.
- The data editor is a third custom editor to keep, with a host and a webview; it reuses the style editor's top bar, inspector and text edits where it can.

<!-- keimeno: #z50apr6jpc -->
## Alternatives considered

- **The record type in the inspector of the Data sets view,** with no view of its own. One view fewer, but a type can serve several sets, forms and document types, so a change made under one set would look local while it is not; some types have no set, such as one used only by a form or a document type; and the inspector is too narrow for a table of fields, which then could not hold the details of one field. A type needs a place of its own.
- **A field edited in the table, in place,** with the values of a choice as chips in the row, as a draft of the mockup had it, or with only the details of its type in the inspector. It avoids showing the field in the table and the inspector at once, but it makes Record types the one view whose centre is a form, so a field behaves unlike a section or a style (UX principles 11 and 18); a long list of values makes the row wrap; and a field edited partly in the row and partly in the inspector is edited in two places.
- **Records edited in the data editor for every set.** Data is edited at its source (note `data-model`); a record of a document is edited in that document, and a file of another tool is never written.
- **Views defined in the data editor.** A view belongs to the document that shows it; the document editor's inspector already holds the properties of a block.

<!-- keimeno: #0e5rdfnk4r -->
## Not covered

- Renaming a field across the data.
- Editing records of a set in a document from the data editor.
- A visual editor for the YAML of `checks` beyond its list.
- The baseline in the data editor: it is written by `stanza validate --update-baseline` (ADR 0110).
