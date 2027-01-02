---
keimeno-format: 1
title: "Design: review through SharePoint"
---

<!-- keimeno: #n0aj4x8jv9 -->
# Design: review through SharePoint

For backlog items B-563 and B-564, proposed by the UX designer on 2027-01-02, with ADR 0211. Agreed by the product owner on 2027-01-02, with the link in the project. It builds on ADR 0088 (pushing for review), ADR 0105 (the Review tab) and ADR 0210 (Word files are open by default). It comes from reading the code and the guide, not from a trial.

<!-- keimeno: #a6nm5gqact -->
## Who and when

- An author who knows Word, and not Git, has a document ready and wants colleagues to comment on it in SharePoint. They do this for the first time, or again after some weeks.
- A colleague opens the same project on another computer and wants to do the same.
- An author with several documents in review wants to know which have new comments, without opening each one.

<!-- keimeno: #qyq1rc6pjn -->
## Where it lives

In the Review tab of the inspector, where the review buttons are now. Nothing new appears in the top bar. "Documents in review" is a part of the same tab, folded, under the comments of the open document.

<!-- keimeno: #hxh7t81eza -->
## The words

The same words in the tab, the commands, the messages, the command line and the guide:

<!-- keimeno: #p0yg22v7n4 -->
| Now | New |
| --- | --- |
| Push | Send for review |
| Pull | Get comments |
| Stanza: Push for Review | Stanza: Send for Review |
| Stanza: Pull Review Comments | Stanza: Get Review Comments |
|  | Stanza: Get Comments of All Documents |
| Not pushed | Not sent |
| Pushed, no changes | Sent, no changes |
| Changed since push | Changed since sent |
| Push to Another Folder… | Send to another folder… |
| Push as a New File | Send as a new file |
| `stanza review push` | `stanza review send` |
| `stanza review pull` | `stanza review get` |

The menu beside "Send for review" also has "Open review folder", "Change review folder…" and "Add SharePoint link…". The command line refuses the old words and names the new ones.

<!-- keimeno: #e97s94r4vp -->
## One document

**Before the first time.** The tab says what will happen, so that the folder dialog is no surprise. "Send for review…" is the primary action and opens the dialog; "Get comments" is off.

"Reviewers comment in Word, on their computer or in the browser. Their comments come back here, beside your text."

"Stanza puts the Word file in a review folder, the same one for every document of this project. Choose a folder that OneDrive syncs with SharePoint, or any other folder you share."

Under it is a link to the guide, "How to get a SharePoint folder on this computer". The title of the dialog is "Choose the review folder of this project" and its button is "Use this folder". Once there is a folder, "Send for review" has no dialog, and the command from the palette has none either.

**Just sent.** A box stays in the tab until the first comments of the document come in, since a notification is gone before the author has shared the file:

"Next: share the file"

"pump-replacement.docx is in the review folder. Share it from SharePoint with the people who review it. When one of them saves a comment, you see it here."

Its buttons are "Show file" and "Add SharePoint link…". With a link, the second one is "Open in SharePoint", which opens the folder in the browser.

**Comments are in.** As now, with the new words. The count is of new comments: today it counts every comment in the file, also those that came in before.

**The folder is not there,** such as after moving it: "The review folder is not on this computer any more: …", with "Choose review folder…".

<!-- keimeno: #qyqnpn3mpm -->
## One review folder for the project

Two things are kept, in two places (ADR 0211):

- **The link of the SharePoint folder, in the project:** `review-folder` in `keimeno.yaml`. It is the same for everyone, and it is optional. "Add SharePoint link…" asks for it in one line, and says "This is saved in keimeno.yaml, so that everyone who works on this project sees it."
- **The place of that folder on the computer, in VS Code:** each person chooses it once per project.

A colleague then sees, before the first time: "This project is reviewed in a SharePoint folder. Stanza asks once where that folder is on this computer." The words "a SharePoint folder" are the link. Stanza only opens the link in the browser when it is clicked, and never fetches it.

A folder that was chosen for a document before the update stays the folder of that document. The first document without one proposes the folder used last.

Two documents can have the same file name in different folders of the project. The second one sent gets the name of its folder in front, such as `chapters-intro.docx`.

<!-- keimeno: #ann6jcn0pn -->
## All documents

**Documents in review** lists every document of the project that has a file in the review folder, by its title, with its status in the words above. Stanza finds them by the stamp in each Word file (ADR 0084). So nothing has to be kept about which document was sent, and a document that a colleague sent is in the list too. A document that was sent from this computer and has no file any more is listed as "File is gone". A click on a title opens the document.

**Get comments of all documents** goes through the list. Each row says what it found:

<!-- keimeno: #bng8x69z7m -->
| Found | The row says |
| --- | --- |
| New comments | 3 comments added |
| A save with changes to the text only | Changes in Word listed |
| Nothing since the last time | Nothing new |
| No file | File is gone |
| A file that cannot be read | Could not be read, with the reason in the tooltip |

A line above the list sums up: "5 new comments in 2 documents. 1 file is gone." A file that fails does not stop the others. A document without a new save is not touched, so a second run writes nothing. Word files in the folder that are not of this project are counted in one line under the list.

A row of a document whose file is gone has "Remove", which takes it off the list.

OneDrive may have to download a file first. The button then says "Getting comments…", and the editor stays usable.

On the command line, `stanza review get <folder> [project]` does the same for a folder, prints a line per document, and ends with exit code 1 when a file could not be read. `stanza review get <file.docx>` stays as it is.

<!-- keimeno: #nbt198ktnt -->
## The guide and the readme

The guide gets a section "Review through SharePoint" in five steps: get the folder on the computer, send, share, get the comments, send the next version. It names "Add shortcut to OneDrive" in SharePoint first, which Microsoft recommends over "Sync". The readme names SharePoint and the browser in the point on review.

<!-- keimeno: #qa2f58ve35 -->
## The keyboard and the screen reader

The list is a list of buttons in the order of the document list, reached with Tab. The line that sums up is a status and is read out. A row says its title and its status together.

<!-- keimeno: #y5dy1shes6 -->
## The principles

- 5 (frequency decides distance): the explanation and the next step are only there when they are due.
- 10 (every constraint has an exit): each status that stops the author has a button.
- 17 (never surprise with the files): only "Add SharePoint link…" writes the project file, and it says so.
- 19 (the author's words): "send" and "get comments" in place of the words of Git.

<!-- keimeno: #1pg1ee1wth -->
## Not in this design

- Uploading without a synced folder (B-210), and finding the folder on the computer from its link (B-134). With the link in the project, B-134 can later take away the one question that is left.
- Keeping the open comments in the file that is sent again (B-218).

<!-- keimeno: #n02zh2edat -->
## Decided

The project keeps the link. Without it, everything else works, but a colleague is asked for a folder without being told which, and "Open in SharePoint" is not there. Against it: in a public repository the link shows the name of the organisation. It is optional for that reason.
