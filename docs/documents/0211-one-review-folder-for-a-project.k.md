---
keimeno-format: 1
title: "One review folder for a project"
type: "adr"
decided: "2027-01-02"
items:
  - "B-563"
  - "B-564"
number: "0211"
packages:
  - "core"
  - "format"
  - "project"
  - "cli"
  - "vscode"
refines:
  - "0088"
status: "Accepted"
summary: "A project has one review folder: its SharePoint link is in the project file, its place on the computer is not. The documents out for review are found by the stamps of the files in it, and the words are send and get comments."
topic: "Word import"
---

<!-- keimeno: #rpb4e1zzpa -->
# One review folder for a project

B-563 and B-564. Refines ADR 0088, which keeps a review folder per document and on one computer, and names the actions push and pull.

<!-- keimeno: #p273z8q4aq -->
## Context

An author chooses the review folder again for each document, and so does a colleague. Nothing in the project says which folder it is. The path of a folder that OneDrive syncs differs per computer, so the path cannot be in the project. Its address in SharePoint is the same for everyone.

To get the comments of all documents, Stanza has to know which documents are out for review and where their files are.

<!-- keimeno: #sqrp4h7d9n -->
## Decision

- **The link is in the project:** `review-folder` in `keimeno.yaml`, an `https` address, optional. Stanza opens it when asked and never fetches it.
- **The place is on the computer:** VS Code remembers one folder per project. A document can still be sent to a folder of its own, which is remembered as before.
- **The files tell what is out for review.** A document is in review when a file in the review folder has its stamp (ADR 0084). No list is kept in the project.
- **A name that another document has taken** gets the folder of the document in front, `chapters-intro.docx`.
- **The words** are "Send for review" and "Get comments", and `stanza review send` and `stanza review get`. `review get` also takes a folder, for all documents in it.

<!-- keimeno: #v05eq7e35h -->
## Consequences

- A new document needs no question. A colleague answers one question per project.
- Finding the documents in review reads each Word file in the folder, and OneDrive may download them for that.
- The link names the organisation to anyone who can read the project.
- Scripts that call `review push` or `review pull` have to change. Release 0.9 is the last one where that is cheap.
- When remote areas are built (B-132), the review folder becomes the first of them.

<!-- keimeno: #rj4njpcerp -->
## Alternatives considered

- **The folder on each computer only.** Nothing is written in the project, but a colleague is not told which folder to choose.
- **The path in the project, with an override per computer.** The path is right for one person only.
- **A list of the documents in review, in the project.** It changes with each send and causes conflicts in Git, and the files already say it.
