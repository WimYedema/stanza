---
keimeno-format: 1
title: "Changing the records of any set"
type: "adr"
decided: "2026-12-24"
items:
  - "B-466"
number: "0175"
packages:
  - "format"
  - "project"
  - "cli"
  - "vscode"
refines:
  - "0112"
  - "0118"
  - "0174"
status: "Accepted"
summary: "project offers two calls, changeRecord and addRecord, that find a record of any set by its key and give the new text of the file it is in; the command line and the data editor both use them, and what a value does wrong is an answer the caller must look at."
topic: "Project and CLI"
---

<!-- keimeno: #pjpy87f8e6 -->
# Changing the records of any set

B-466, task W-01. Refines ADR 0112, whose edits of an owned data file become one case of this; ADR 0118, whose records in sections are so far changed only by typing; and ADR 0174, since the contract of `project` grows.

<!-- keimeno: #92pjp6rqxf -->
## Context

Scripts and agents change the backlog of this repository with string replacements, and learn what they broke from `docs:check`. The data editor changes records, but only those of a data file that Stanza owns. A record can also be a section, a row of a table, or a document, and nothing outside the document editor can change those.

<!-- keimeno: #abvrbreene -->
## Decision

<!-- keimeno: #p8t4zac9h8 -->
### Two calls

`project` offers them. Both take the loaded project, its storage and what to do, and write nothing:

```ts
changeRecord(project, storage, {
  set: 'backlog',
  record: { key: 'B-466' },
  values: { size: 'L', done: '' }, // an empty value takes the field away
});
addRecord(project, storage, {
  set: 'backlog',
  values: { title: 'Records on the command line', theme: 'Later', size: 'M' },
  into: 'documents/backlog.stanza.md',
  generate, // the source of new IDs and of keys of Stanza's own
});
```

The answer is one of three, so that a caller cannot miss the second:

- `changed`: the key of the record, and the path and new text of each file that changes;
- `unfit`: the same, with the problems the values give: a value its field does not allow, a required field left empty, a key that another record has, a reference to a record that is not there;
- `refused`: a message, and nothing else.

The command line writes only what is `changed`. The data editor also writes what is `unfit`, and marks it, as it does today.

<!-- keimeno: #zk63b1nd1e -->
### Which record, and where

- A record is named by its key. For a record without one, or with a key that others have, the data editor gives its place and the count of records (B-467). The command line does not.
- A set is named as in a view. A file that Stanza does not own, and the revisions from Git, are refused.
- A new record gets the next key of the whole set. In sections it comes at the end of its group, and a group that has no heading yet is refused; in a table or a data file it comes at the end; in a set of documents it is a new document, as `stanza new document --type` makes it.
- `into` names the document when the set is in more than one. Without it such a set refuses, and names them.
- A change of the group of a record would move it. That is refused until B-462 decides how records are moved.

<!-- keimeno: #m18kypkqce -->
### What stays as it was

A document is written back in canonical form. One that is not canonical is refused with the advice to run `stanza format`, so that a change of one field never changes another line. An owned data file is written in its normal form, as now.

<!-- keimeno: #vzs6ad8dbk -->
### Long text

A rich-text field takes Markdown, with what the field may hold: paragraphs and lists. On the command line `--text-file <path>` gives it, `-` for standard input, for the one rich-text field of the type; a type with more takes `--text-file <field>=<path>`.

<!-- keimeno: #5yed6x76dj -->
### The commands

```
stanza records set backlog B-466 docs size=L done=2026-12-24
stanza records new backlog docs title="Records on the command line" theme=Later size=M --into documents/backlog.stanza.md
```

An argument with `=` is a field; the one without is the project. They print the file and the key, or the problems with exit code 1. A comma separates the values of a list, as in the file.

<!-- keimeno: #8w15q921s6 -->
## Consequences

- A script or an agent changes one field of one item, and either the file is right or nothing changed.
- The data editor can later change sections and tables by the same call.
- A project is loaded whole for one change: under a second for the 193 documents here.

<!-- keimeno: #39k5mwhkjv -->
## Alternatives considered

- A call per kind of source: each caller would have to know where a set keeps its records.
- An option that says whether a value that does not fit is written: easy to give wrongly, and silent when it is.
- Changing the lines of the text without reading the document: faster, and a second reader of the dialect that would drift from the first.
