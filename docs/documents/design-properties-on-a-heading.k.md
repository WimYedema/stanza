---
keimeno-format: 1
title: "Design: properties on a heading"
---

<!-- keimeno: #cw3s2jtq1e -->
# Design: properties on a heading

For backlog item B-414, task W-15, proposed by the UX designer on 2026-12-24. The product owner agreed to it on the same day, with the three choices at its end, and ADR 0177 records it. It builds on ADR 0176 (records under one section), ADR 0127 (Create data set and Add property), ADR 0145 (a table becomes data from its columns) and ADR 0167 (what the Properties tab shows first).

<!-- keimeno: #c87vabswxz -->
## Who and when

An author has a section "Requirements" with a subsection for each requirement. They want to say of each one what its priority is. They do not think of data, of a type or of a set. Some have written `- priority: high` under a few headings already; most have not.

A second author knows that the sections are a list, and wants to choose the names, the types and the IDs before anything is written.

<!-- keimeno: #wzw7m8gw3q -->
## Where it lives

In the Properties tab, for the heading at the cursor or for the section that the way up names.

- **+ New property** is the short way, for the first author. It is in the First band, in the section Properties, after Style. It asks for one property.
- **Set up properties…** is the way with questions, for the second author. It opens the section Properties for sections, under More, where Create data set is today. The hint "Add properties to these sections…" opens the same.

"+ New property" is also the last button under the properties of a section that has them (ADR 0148). It is one thing with one name: in both places it gives the section a property that it does not have yet.

<!-- keimeno: #gnvwwaymqa -->
## What it looks like

<!-- keimeno: #xht34nxxxy -->
### A heading of prose

```
↑ Design note › § Requirements › § Single sign-on
Heading 3
▾ Style
  [Heading 3 ▾] [Edit style]
▾ Properties
  [+ New property]  [Set up properties…]
▾ Reference
  [Copy reference]  Not referred to in this document.
More (3)
```

<!-- keimeno: #jgfg1t4r8v -->
### After + New property

The button opens a form in its place, with the focus on Name.

```
▾ Properties
  Name  [Priority        ]
  Type  [Choice ▾]
  The 4 sections under "Requirements" get this property.
  Writes the type requirements to types/requirements.yaml and saves it.
  [Add property]  [Cancel]
```

When sections next to it already have `name: value` lines, those are named, since they become properties too:

```
  Found in 3 of them, and set up too: Priority (Choice), Owner (Text).
```

When a name is typed that was found, its type is the one guessed from the values. Typing a new one starts at Text.

<!-- keimeno: #mym5ky92n7 -->
### After Add property

- The heading above, "Requirements", says that its sections have properties. The four sections are drawn as sections with properties are.
- The section at the cursor gets the line for the new property, empty, with the cursor in its value. The other sections do not get an empty line: their offer under the heading has "+ Priority".
- The rest of the document stays as it is, also the text between "Requirements" and the first section.

<!-- keimeno: #n5498yjhh9 -->
### A section that has properties

The Properties section is as it is today. "+ New property" is under it and does what the button on the page does: an empty line, with the cursor in it.

<!-- keimeno: #3n471xw1xa -->
### Set up properties…

```
▾ Properties for sections
  Say what the 4 sections under "Requirements" hold.
  Each section is a  [New type ▾]
  Name               [requirements]
                     Type            Required
  Priority           [Choice ▾]      [x]
  Owner              [Text ▾]        [ ]
  IDs                [ ] Give each section an ID, from [R-]1
  Writes the type requirements and its 2 properties to
  types/requirements.yaml and saves it.
  [Set up properties]
```

- **Each section is a** is there when the project has a type whose properties the lines name, as for a table (ADR 0145). It is chosen then, and nothing is written outside the document.
- **IDs** is on when a heading starts with an ID, such as `REQ-1:`, and the prefix is that of the first. The headings without one get the next. It is off when none does. "+ New property" follows the same rule: it never gives IDs to headings that had none.

<!-- keimeno: #fb83nc8xh3 -->
## Which headings

<!-- keimeno: #na6taejd22 -->
| The heading | + New property | Set up properties… |
| --- | --- | --- |
| Under another heading that is not the title | The headings beside it, under that one | The same |
| Directly under the title, or with none above it, in a document without a type | Not there | A type for the whole document, as today (ADR 0127) |
| Directly under the title, in a document with a type | Not there | The headings beside it, under the title |
| With none above it, in a document with a type | Not there | Not there |
| In a document whose type gives its sections properties | Not there, but on a section with properties | Not there |
| Inside a section that has properties | Not there. The tab shows the properties of that section, as it does today | Not there |

The title is a level 1 heading when it is the only one. A document with several has chapters, and each chapter can have sections with properties.

"+ New property" is not on the chapters of a note, because there the headings beside it are Background, Requirements and Risks. One click would make a requirement of each. This is why the sentence with the number of sections is in the form as well.

<!-- keimeno: #mfp59mjhjx -->
## States

- **One section only:** "The section under "Requirements" gets this property."
- **No name, or one that is taken:** Add property is disabled. The line under the form says "Give the property a name." or "These sections have Owner already."
- **`stanza.yaml` or the type file has unsaved changes:** nothing is written, and the message says which file to save, as today.
- **The project is not read yet, or the document cannot be edited:** both buttons are disabled, with the reason in the tooltip.
- **The type's name is taken:** it gets a number, `requirements-2`, as for a table. In Set up properties… it can be changed.
- **Another section of the document has properties already:** a type for the whole document would refuse it (ADR 0176), so Set up properties… directly under the title says: "Requirements has sections with properties already, so the whole document cannot be one list."

<!-- keimeno: #n9k7w7e7c3 -->
## The words

- Buttons: "+ New property", "Set up properties…", "Add property", "Cancel", "Set up properties".
- Tooltip of "+ New property": "Give this section and the ones beside it a property, such as Priority".
- Tooltip of "Set up properties…": "Choose the properties, their types and IDs for these sections".
- The message after it: "Stanza: the 4 sections under "Requirements" have the properties Priority and Owner now. Their type is in types/requirements.yaml, which is saved." with **Undo**.
- When it was refused: "Stanza: the sections were not given properties." and the reason.
- The names of types are those of the table "The words in use" in the UX principles: Text, Number, Date, Month, Checkbox, Choice, Multiple values. For a Choice, a field "Choices" asks for its values, with a comma between them.

Undo takes back everything the action wrote: what "Requirements" says, the empty line, the IDs, and the type file. When the type file was changed since, it stays and the message says so, as for a table. Undo in the document itself takes back only the document, as for a table.

<!-- keimeno: #pyhn97rx1z -->
## The keys

- `Alt+Enter` opens the Properties tab. Its first control is then the style, as today; Tab goes on to "+ New property".
- In the form, Enter in Name or Type adds the property. Escape closes the form and gives the focus back to "+ New property". A second Escape goes back to the text.
- After Add property the focus is in the value on the page, so the author can type it at once.
- The live region reads the message, and the sentence with the number of sections when the form opens.

<!-- keimeno: #rzqm7qhmc8 -->
## The files

The document: `records="requirements"` in the annotation of the heading above, the line for the new property, and IDs where the rule above says so. The document is then written as `stanza-format: 3`, which an older Stanza refuses to open (ADR 0176). The project: one file, `types/requirements.yaml`. Both are said before the click, in the form.

<!-- keimeno: #sypkd9gfgd -->
## The principles

- **4 and 10, what is not here and why:** a heading inside a section with properties shows them. Where sections elsewhere in the document are why there is no list, the tab says so. In the other places where the buttons are absent, nothing is said. A line on every chapter of every document would be the crowding that ADR 0167 removed.
- **5, frequency decides distance:** most headings never get a property, so a button on each one is closer than its use asks for. It is there because an author who does not know that sections can have properties finds it nowhere else. It is one line. The design bends the principle here.
- **17, never surprise with the files:** the form says how many sections change and which file is written.
- **18 and 19, one thing, one name:** the same words as for a table and on the page.

<!-- keimeno: #pf053gytgq -->
## What it changes

- ADR 0167 gets "+ New property" in the First band of a heading, and ADR 0127 gets Set up properties… for sections under a heading. A short ADR records both once the design is agreed.
- For the architect: the plan (W-16) needs the heading above, the sections beside this one, the properties found with the types guessed from all their values as for a table, whether there are IDs, and a type of the project that fits. The message (W-17) carries the heading, the new property or the choices of the author, and nothing the host can work out itself.

<!-- keimeno: #s7kq0hb4dg -->
## For the product owner

1. **+ New property on every heading below the chapters,** in the First band, as drawn. The other choice is under More with Set up properties…, which is quieter, and is found only by who looks for it.
1. **Not on the headings directly under the title,** where one click would turn every chapter into a record. Set up properties… is there for a document that is one list.
1. **The type takes the name of the heading above,** "Requirements", as a table's type takes its caption. The page then says "New Requirements". The other choice is one more field in the form, "Each section is a", filled in with the heading.
