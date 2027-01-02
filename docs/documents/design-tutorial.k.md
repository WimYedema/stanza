---
keimeno-format: 1
title: "Design: the tutorial"
---

<!-- keimeno: #2dcds79c72 -->
# Design: the tutorial

For backlog item B-550, proposed by the UX designer on 2027-01-02, with ADR 0222, and agreed by the product owner on the same day, with the ticks. It uses the house style of B-551 and is made for the editor as the open pull requests leave it: the style editor of B-553 to B-556 and the review of B-563.

What was decided while building it is in the last section.

<!-- keimeno: #8jrtmbrj76 -->
## Who and when

- Someone who has just installed Stanza, knows Word, and may not know VS Code well. They have a quarter of an hour and want to know whether it is for them.
- Someone who was asked to try the beta and to say what they think.
- Someone who did the tutorial before and wants to look something up, or start again.

<!-- keimeno: #a1f9bp6by3 -->
## How they come to it

- **The Welcome page of VS Code.** A walkthrough "Get started with Stanza" with three steps, each with one button: "Open the tutorial", "Start a document of your own" and "Bring in a Word document".
- **The Stanza view in the Explorer, when the folder has no project.** Now it says "No Stanza project in the workspace". It becomes: "There is no Stanza project in this folder yet.", with the buttons "Open the tutorial", "New Document" and "Import Word Document".
- **The Command Palette:** "Stanza: Open Tutorial".
- **The readme,** as the first line of Getting started.

Nothing opens unasked.

<!-- keimeno: #j76czr9c9k -->
## Where its project is made

In a folder of its own, `Stanza tutorial` in the Documents folder, so it is apart from the reader's work and the Word file is easy to find. A question comes first:

"Stanza makes a small project for the tutorial, in Documents/Stanza tutorial. Your own files are not touched. If VS Code asks whether you trust the folder, answer yes: Stanza does not run without it."

Its buttons are "Open the tutorial" and "Choose another folder…". The folder opens in a window of its own, unless the window is empty, as ADR 0196 has it for a new project.

When the tutorial is there already, the question is "You have the tutorial already.", with "Go on" and "Start again". When `Stanza tutorial` holds something else, the new folder is `Stanza tutorial 2`.

<!-- keimeno: #rzmf48dytp -->
## The page

There is no cover, so that the first step is in sight at once. The document is in the house style, with two additions of its own:

- **Text on an orange background is there to practice on.** It is a paragraph style, "Yours to change". All other text is instruction.
- **"You see"** is the label of a note under each step, which says what the result looks like. It is the Tip of the stylesheet, with another label.

The fonts are Georgia and Calibri, and not Source Serif 4 and Source Sans 3: a reader who has not installed those would get a replacement chosen by Word in the first Word file they make.

<!-- keimeno: #5hps5sxkkh -->
## The steps

Each step can be done without the one before it. The names in bold in the text are the names on the buttons.

<!-- keimeno: #1jdfvye25z -->
| Step | What the reader does | What it teaches | Done when | Minutes |
| --- | --- | --- | --- | --- |
| 1 Correct a word | Changes "wirte" to "write" | You write on the page | The line has "write" and not "wirte" | 1 |
| 2 Add a row to a table | Chooses + Row below and types a task | The top bar follows the cursor; looks are given | The table has a third row with text | 2 |
| 3 Refer to the table | Types @ and chooses the table | Numbers are never typed | The line has a reference to the table | 2 |
| 4 Make a line a heading | Chooses Heading 2 in the first list | Structure is chosen; numbers and references follow | "Before the day" is a heading | 2 |
| 5 Change the look | Edit style, another color, back | One stylesheet for all documents | The color of heading 1 is another than at the start | 4 |
| 6 Get the Word file | Saves and chooses Open in Word | Others get an ordinary Word file | Open in Word was used; where that is not there, the document was saved | 3 |

Step 4 is the one to remember. The sentence "The times of the day are in section 4.1" is there from the start. When the line above becomes heading 4.1, the next one becomes 4.2, and the sentence says 4.2 without being touched.

The last section, "Where to go from here", leads to a document of one's own, to the later parts, and to the place for feedback.

<!-- keimeno: #nm59szf4v1 -->
## Seeing that a step worked

**A tick** stands in the left margin beside the heading of a step that is done. Undo takes it away.

**A bar** stands under the path bar, in the look of the other message bars:

<!-- keimeno: #a67jz5ywth -->
| When | The bar says | Its buttons |
| --- | --- | --- |
| At the start | Tutorial: 0 of 6 steps done | Next: Correct a word; Start again… |
| On the way | Tutorial: 2 of 6 steps done | Next: Refer to the table; Start again… |
| All done | Tutorial: all 6 steps done | Start a document of your own; Tell us what was unclear; Start again… |
| A step was deleted | Tutorial: a step is missing from the document. | Undo; Start again… |

"Next" goes to the first step that is not done. Only this document has the bar.

<!-- keimeno: #0jp0qn2bkw -->
## Starting again

"Start again…" asks: "Put the tutorial back as it was? The document and the stylesheet are replaced; the ones you have now go to the recycle bin." Its buttons are "Start again" and "Cancel". Other files that the reader made in the folder stay. It is about the part in front: in "Get comments from Word" the comments that came in go too, and the file in the review folder stays.

<!-- keimeno: #cdy54gqne3 -->
## The later parts

Each is a document of its own in the same project, with a few steps and the same ticks. The last section links to those that exist.

1. **Get comments from Word.** Send for review to a folder, put a comment in the Word file as a reviewer would, and choose Get comments. One person can do it alone, without SharePoint; the part ends with where SharePoint comes in.
1. **Keep a list as data.** Set a column to a choice, and show the same rows in a second table.
1. **Make a cover.** Title on a cover page, and a value such as the version on it.

The first part comes with the tutorial, since the test by someone new (B-549) includes a review. The other two can follow.

<!-- keimeno: #e5v6ba640n -->
## Feedback

"Tell us what was unclear" opens a new issue on GitHub in the browser, with a short form: which step, what you expected, what happened. It fills in the version of Stanza and nothing else. An issue is public and needs an account on GitHub, and the form says so.

<!-- keimeno: #gzt57gz41v -->
## The keyboard and the screen reader

The bar is a toolbar reached with Tab, and its text is a status: "Step 2 done. 2 of 6 steps done." is read out. The tick has the name "Done". Every step can be done with the keyboard. On macOS the text has Cmd in place of Ctrl.

<!-- keimeno: #jrrgdvdaep -->
## The test

- The document is valid in the normal form, and has no warnings and no hints, as it is delivered and with all steps done. The draft failed on this: a table of three columns gets the hint "Set column types…" as soon as it has a third row, so the table has two.
- Each step is done in the editor by the test, as the text says. Only its own tick comes, and Undo takes it away.
- Every name in bold is the name of a button, a list entry, a tab, a command or a key that is there. The names come from the labels in the source of the editors, from `package.json` and from the stylesheet, so renaming a button fails the test. The draft failed on this too: it said that Enter adds a row, which is so only in a table of data.
- The Word file builds.

<!-- keimeno: #r2bqskpsnw -->
## The principles

- 9 (fit the host): the walkthrough, the Welcome page and the view are those of VS Code.
- 10 (every constraint has an exit): the empty view offers ways to start, and a step that is missing has Undo.
- 15 (keyboard): see above.
- 17 (never surprise with the files): a folder of its own, a question first, and no progress in the file.
- 18 (one look): the bar is a message bar. The tick is new in the margin, and is used only here.

<!-- keimeno: #0m1ehvw2ph -->
## Not in this design

- A tutorial in other languages.
- Pictures or films in the document.
- Running without trust in the folder. Stanza does not say that it can, so VS Code turns it off there.

<!-- keimeno: #rbtrpd652a -->
## Decided when building

- **A document of one's own gets its own folder.** In the tutorial, "Start a document of your own" runs New Project. New Document would put the document in the project of the tutorial.
- **The Documents folder** is `Documents` in the home folder. Where OneDrive or the system has it under another name, the tutorial comes in the home folder itself. The question says where.
- **What was there before "Start again"** goes to the recycle bin as one folder, `Stanza tutorial (before starting again)`. Where there is no recycle bin, that folder stays beside the tutorial, and a message says so.
- **The pictures in the walkthrough** are of the tutorial and of the readme.
