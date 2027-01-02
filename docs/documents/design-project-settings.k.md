---
keimeno-format: 1
title: "Design: the project settings in a form"
---

<!-- keimeno: #mfz01try53 -->
# Design: the project settings in a form

For backlog item B-528, proposed by the UX designer on 2027-01-02, with ADR 0215. Not agreed yet. It builds on ADR 0114 (the data editor), ADR 0080 (the properties of a document) and ADR 0211 (the review folder). It comes from reading the code, not from a trial.

<!-- keimeno: #9j13sfjed5 -->
## Who and when

- An author who starts a project and wants its title, the authors and the classification right once, for all documents.
- An author who sees in the properties of a document that a value comes from the project, and wants to change it there.
- The person who looks after the project, who adds a property that every document must have, such as a department.

None of them should need to know YAML. They do this a few times in the life of a project, so it does not belong near the text.

<!-- keimeno: #ssmq2aqsv0 -->
## Where it lives

A fourth view, **Project**, in the data editor, after Data sets, Record types and Document types. That editor already edits `keimeno.yaml` as text, with its comments kept, and has the undo, the save, the count of changes and the Diff. The properties of every document move there from Record types, where they can only be read today. So each part of `keimeno.yaml` has one home.

It is reached from:

- the command **Stanza: Project Settings**;
- the properties of a document, where "Open project metadata definition" becomes **Project settings…**, and a value that comes from the project gets **Change for the project…** beside "Override";
- the menu of a project in the Stanza view: **Project Settings**.

"Back to document" returns to where the author was, as now.

<!-- keimeno: #xbytevrfd7 -->
## What it looks like

The view has five parts, one under the other. A value is edited where it stands; there is no second place that shows it.

<!-- keimeno: #y5fsa35mbg -->
| Part | Settings |
| --- | --- |
| Project | Title; Stylesheet, with "Edit styles" |
| For every document | Authors; Classification; Page layout. Above them: "A document uses these unless it has its own." |
| Review | SharePoint link of the review folder; what reviewers can do |
| Properties of every document | A row for each property: its label, its type, whether it is required, and how many documents have it |
| Link shortcuts | A row for each: its name and its address |

- **Page layout** is a list of the page layouts of the stylesheet, and "The default of the stylesheet".
- **Stylesheet** is a list of the stylesheets in the project. A choice is checked before it is kept: "3 documents use styles that this stylesheet does not have: note, lead-in."
- **Reviewers** is a choice of two: "can comment in Word and in the browser, and can also change the text" and "can only comment, in Word on their computer".
- **A property or a link shortcut** is selected in its row and edited in the inspector, as a field of a record type is. A property has a name, a label, a type (Text or Multiple values) and "Required". "+ New property" and "+ New link shortcut" stand under the rows.

<!-- keimeno: #9tm3jmrege -->
## The states

- **Nothing set:** the field is empty and says in grey what then happens, such as "None" or "The default of the stylesheet". An empty part says what it is for: "Add a property that every document can have, such as a department."
- **Emptied:** the line leaves `keimeno.yaml`. The form never writes an empty value, and never writes a default that was only shown.
- **A wrong value** stays in the field, with the reason under it, and is not written.
- **A change that documents do not fit** is shown first, as for record types: "12 documents have no Department. They cannot be exported until they have one." with "Keep the change" and "Cancel". This goes for a property made required, one removed, and one with another type.
- **A property gets another name:** the line says that the 12 documents which have it keep the old name, and lists them. Nothing is renamed in documents, as with the fields of a record type.
- **`keimeno.yaml` has an error:** the editor says where and offers the text, as now.
- **The file changes outside,** by Git or a colleague: the form shows the new values. A field that is being edited keeps what was typed, and says that the value changed.

<!-- keimeno: #6354h4nm92 -->
## What is not in the form

One line at the end says what else the file holds: "Also in keimeno.yaml: the order of the documents (in the Stanza view) and the levels of 4 checks. Open as text".

<!-- keimeno: #91whr9459m -->
## The words

<!-- keimeno: #tbh2agsj0e -->
| In `keimeno.yaml` | In the form |
| --- | --- |
| `title` | Title |
| `stylesheet` | Stylesheet |
| `defaults` | For every document |
| `page-template` | Page layout |
| `metadata-fields` | Properties of every document |
| `string`, `list` | Text, Multiple values |
| `link-schemes` | Link shortcuts |
| `review-folder` | SharePoint link of the review folder |
| `review-protection` | Reviewers |

<!-- keimeno: #vka6h0c6r2 -->
## The files

Each change is one edit of `keimeno.yaml` that Undo takes back: a text when the author leaves the field, a choice at once. The file is saved with Ctrl+S, as in the rest of the data editor, and a build or an export uses what is saved. Comments, order and quotes of the other lines stay.

<!-- keimeno: #qtjdzq8qma -->
## The keyboard and the screen reader

Each part is a group with its heading as name, and each field has its label. Tab goes through the fields and into the rows; the arrow keys move between rows, Enter opens one in the inspector, and Escape goes back to its row. What is not allowed is read out when the field is left.

<!-- keimeno: #cb32wx4y84 -->
## The principles

- 1 (one home): the properties of every document leave Record types, and the document only shows the values.
- 10 (every constraint has an exit): a change that documents do not fit names them.
- 11 (the centre shows, the inspector edits): bent for the single values. The reason for the rule is that a thing is not shown in two places; a title has no picture beside its own text, and selecting it first to type it elsewhere would be one step for nothing. The rows follow the rule.
- 14 (context travels): "Change for the project…" opens at that field, and the way back is "Back to document".
- 19 (the author's words): the table above.

<!-- keimeno: #bzkpbfsw1a -->
## Not in this design

- The levels of checks (B-529) and the order of the documents.
- Renaming a property in the documents that have it.
- New types for a property, such as a date (wanted later than 0.9).

<!-- keimeno: #rfhg1sqnxx -->
## To decide

Whether the settings are a view of the data editor, or a page of their own. A page of its own is easier to name and could open beside the document, but would be a fourth editor to keep, and `keimeno.yaml` would then be edited in two places.
