# Using Stanza

The details of the Stanza extension for VS Code, by topic. The [readme](README.md) says what Stanza is and how to start.

## The editors

`*.k.md` files open in the Stanza editor by default. The page is drawn as a sheet with the cover, header and footer of its page template. Its zoom is in the status bar: click it for the steps or **Fit width**, which follows the width of the editor.

To edit a stylesheet visually, right-click it and choose **Open With → Stanza Styles**, or run **Stanza: Edit Styles**.

To see the data of a project (its data sets, their records and problems, the record types and the document types), right-click `keimeno.yaml` and choose **Open With → Stanza Data**, or run **Stanza: Open Data Editor**. In **Record types**, select a field to edit it in the inspector; the inspector shows what a change does to the records and views before you keep it. Alt+↑ and Alt+↓ move the selected field. In **Document types**, select a section to edit its rule (heading, level, whether it is required, what it may hold); the inspector lists the documents that break it and shows what a change would make fit or break. **+ New section** adds an optional one; Alt+↑ and Alt+↓, or dragging, move the selected section, shown with what the move does before you keep it. In **Data sets**, a record of a data file that Stanza owns is edited in the inspector, and **+ New record** adds one with the next key and **Remove record** removes one, after showing the records that refer to it. The file is written in its normal form; like a change of `keimeno.yaml`, a change waits until you save, counts among the unsaved changes and shows in **Diff**. Saving the data editor (Ctrl+S) saves the data files it changed with `keimeno.yaml`.

## Projects from an older version

The file format of Stanza is called Keimeno, and its files have names of their own: documents end in `.k.md`, and the project file is `keimeno.yaml`. Projects made with Stanza 0.8 or older have `.stanza.md` files and a `stanza.yaml`, which the editor does not open.

When you open such a project, Stanza offers to migrate it. You can also run **Stanza: Migrate Project** from the Command Palette, or `stanza migrate` on the command line. It gives the files their new names and changes the old names inside them; the text, the IDs and the references stay as they are. Commit or copy the project first. Word files that you sent out for review before can still be imported.

## Projects from a newer version

When a colleague uses something that your version of Stanza does not know yet, the file says so with a higher format number, and Stanza asks you to update. Until then it does not change the file. If it is `keimeno.yaml` or the stylesheet, the whole project waits for the update; if it is a document, only that document does.

## Commands

| Command                            | Shortcut in the editor |
| ---------------------------------- | ---------------------- |
| Stanza: Open Tutorial              |                        |
| Stanza: New Project                |                        |
| Stanza: New Document               |                        |
| Stanza: Import Word Document       |                        |
| Stanza: Adopt Markdown File        |                        |
| Stanza: Send for Review            |                        |
| Stanza: Get Review Comments        |                        |
| Stanza: Get Comments of All Documents |                     |
| Stanza: Edit Styles                |                        |
| Stanza: Open Data Editor           |                        |
| Stanza: Project Settings           |                        |
| Stanza: Export DOCX                | top bar                |
| Stanza: Format                     |                        |
| Stanza: Assign IDs                 |                        |
| Stanza: Build Project              |                        |
| Stanza: Validate Project           |                        |
| Stanza: Zoom                       | status bar             |
| Stanza: Zoom In / Zoom Out         |                        |
| Stanza: Reset Zoom                 |                        |
| Stanza: Initialize Document List   |                        |
| Stanza: Add Agent Instructions     |                        |
| Stanza: Go to Heading              | `Ctrl+Shift+O`         |
| Stanza: Go to Line                 | `Ctrl+G`               |
| Stanza: Link                       | `Ctrl+Shift+K`         |
| Stanza: Define Term                |                        |
| Stanza: Open in Word               | editor title bar       |
| Stanza: Unlock or Lock Table       | on the table           |
| Stanza: Add Author Comment         | context menu           |
| Stanza: Show or Hide Author Comments |                      |

Format and Assign IDs change the document in front as `stanza format` and `stanza format --assign-ids` do, as one edit that Undo takes back. Build Project writes one DOCX per document into `build/`, as `stanza build` does, and Validate Project checks the project as `stanza validate` does; both show what they find in the Problems panel.

## Settings

- `stanza.exportOnSave` (default `true`): write the DOCX of a document into the build folder of its project when the document is saved.

Add `build/` to the `.gitignore` of a project.

## Following links

Hover a Stanza link for its destination and the Ctrl/Cmd-click hint. Holding Ctrl (Cmd on macOS) underlines the hovered link and shows a pointer. Ordinary clicks remain editing actions.

Both `#id` and `relative-file.k.md#id` resolve by a project-wide block ID, so links keep working when headings are renamed or documents move. A stale filename shows a warning in Problems with a quick fix for the path; navigation and DOCX export already use the actual location. For bulk fixes, the Stanza command line has `stanza format . --fix-references`.

File-only `.k.md` links open that document. Missing or duplicate IDs and Markdown title fragments produce errors rather than guesses.

## Project link schemes

Declare URL templates in the project's `keimeno.yaml`:

```yaml
link-schemes:
  jira: https://example.atlassian.net/browse/{id}
```

Use the **Link** button with `jira://PROJ-123`. The Markdown keeps `[ticket](jira://PROJ-123)`; the editor and the DOCX use `https://example.atlassian.net/browse/PROJ-123`. Ctrl/Cmd-click opens the address in the browser, and hover shows it.

Scheme names are lowercase and may not be built-in schemes. Templates must be HTTP(S), without credentials, with exactly one `{id}` after the host. Unknown schemes and missing IDs appear in Problems and block export. Pasted links with an unsupported destination keep their text and lose the link, with a notice.

## Project settings

**Stanza: Project Settings** shows the settings of the project in a form. It is also in the menu of a project in the Stanza view, and it is the view **Project** of the data editor.

- **Project**: the title and the stylesheet.
- **For every document**: the authors, the classification and the page layout that a document has when it has none of its own.
- **Review**: the SharePoint link of the review folder, and whether reviewers can comment in the browser.
- **Properties of every document**: what can be filled in for each document, such as a department, and whether it is required.
- **Link shortcuts**: short links to another system, such as `jira://PROJ-123`.

A text is written when you leave its field, and a choice at once. Empty a field to remove the setting. Another stylesheet, a property and a link shortcut are first shown in the inspector with what the change does: the documents that would no longer fit are listed, and nothing is written until you choose **Keep the change**. A property that gets another name or is removed stays as it was in the documents. Ctrl+S saves the project file.

## Document properties

Click the grey desk around the page, the cover, the title block, a header or a footer to show the properties of the document in the inspector's **Properties** tab. **Document: ›** at the top of that tab, and the first level of the path bar under the top bar, do the same. The properties are part of the editor, not of the printed document.

Edit title, authors, classification, page template and custom properties. The panel shows which values are set in the document, which are inherited from `keimeno.yaml` (with **Override** and **Use project default**), and which known fields are not set yet. Showing defaults never writes them.

Custom properties are plain text (also multiline) or lists of text. Values are never reinterpreted: `0012` and `true` stay text. **Project settings…** opens the settings of the project, and **Change for the project…** beside a value that the project gives opens them at that value.

**Apply** makes one undoable edit; **Cancel** discards the draft. Save as usual to keep the change. If the document changes on disk while you have a draft, you are asked to reload or cancel rather than overwrite the newer version.

## Maintaining the document list

The `documents` list in `keimeno.yaml` sets the order of the documents in a project. Run **Stanza: Initialize Document List**, from the Command Palette or the project's context menu in the Stanza view, to create it from the documents that exist.

New Document, Import Word Document and Adopt Markdown File add to the list. In the Stanza view in the Explorer, right-click a document for **Move Document Up**, **Move Document Down** or **Move Document to Group**. These change the list only, not file names or content.

The inspector's **Problems** tab lists the problems of the open document, those at the selection first, with their count on the tab. Click one to go to its block; a quick fix, such as declaring a variant or updating a moved reference path, is a button under it. When a mark is refused because the style does not offer it, a note at the cursor says so, with **Declare variant** and **Dismiss**; Tab moves into the note.

Problems offers quick fixes to add an unlisted document or, after you confirm, to remove an entry whose file is gone. Changes to `keimeno.yaml` are undoable and are not saved automatically; a notification offers **Save project file**.

## Opening documents

A large project opens in two steps: the document is shown read-only at once, and becomes editable when the project-wide checks are done. Opening a document never reformats or rewrites it. The **Stanza** output channel reports how long both steps took from the moment the document was opened, and how long Stanza took to start; the timings stay on your machine.

## Author comments

An author comment is a note for the next author of a document, such as why a paragraph has the words it has. It is in the file and in no Word document, also not in one that you send for review. It is not secret: whoever reads the file sees it.

Put the cursor in a block and choose **Stanza: Add Author Comment** in the context menu or the Command Palette. The comment stands in the right margin beside its block, with its first words, or as an icon where the margin is narrow. Click it to read, change or remove it. It moves and is deleted with its block. One on the first block is about the document, and stands at the top of the page. **Stanza: Show or Hide Author Comments** turns them off for you, not in the file.

In the Markdown it is an ordinary comment above the block, `<!-- text -->`.

## Review through SharePoint

Reviewers comment on your document in Word, on their computer or in the browser, and their comments come back beside your text.

1. **Get the SharePoint folder on your computer.** In SharePoint or Teams, open the folder where the reviewed files should be and choose **Add shortcut to OneDrive**. With the OneDrive app running, the folder appears in your OneDrive in the File Explorer or the Finder. If that button is not there, **Sync** does the same. Any other folder that you share with your reviewers works too.
2. **Send the document.** Open it in the Stanza editor, go to the **Review** tab and choose **Send for review…**. The first time, Stanza asks for the review folder: choose the folder of step 1. It is used for every document of the project, and Stanza does not ask again.
3. **Share the file.** Open the folder in SharePoint and share the Word file with your reviewers as you share any other file. **Add SharePoint link…** keeps the link of the folder in the project: you can then open the folder from Stanza, and a colleague who works on the project sees which folder to choose. The link is saved as `review-folder` in `keimeno.yaml`, where everyone who can read the project can read it.
4. **Get the comments.** When a reviewer has saved the file and OneDrive has brought it to your computer, the **Review** tab says so, such as "● 3 new comments". Choose **Get comments**. The comments are numbered in the margin of the page and listed in the tab.
5. **Send the next version.** Change your text, resolve the comments you have dealt with, and choose **Send for review** again. The file keeps its place and its link, so there is nothing to share again. The new file starts without the old comments; Stanza tells you so first.

With several documents in review, open **Documents in review** at the end of the tab, and get the comments of all of them with one button.

## Reviewing in Word

The buttons are at the top of the inspector's **Review** tab. [Review through SharePoint](#review-through-sharepoint) goes through a whole review step by step; this section has the details.

**Send for review** makes the Word file of a document and puts it in the review folder of the project. The next time it replaces the file there, so its link and history in SharePoint stay. If reviewers saved the file since and you have not got those comments yet, you choose to replace it anyway or to write a new file beside it. The new file is a clean copy: comments in the file it replaces are not carried over, and Stanza tells you how many before it does so; they stay in the review document. The **▾** beside the button has the other ways: a new file, another folder for this document only, and another review folder for the project. Two documents with the same file name get the name of their folder in front, such as `chapters-intro.docx`.

**Get comments** brings the comments back from that same file, and the status beside the buttons says which of the two is due, such as "● 3 new comments" when reviewers have saved the file. Comments go into a review document in `reviews/`, with one heading per comment thread, linked to the commented text, and with replies, resolved state and reactions. Changes that reviewers made to the text are listed, never applied. Only display names are written, never email addresses. Review documents are checked like other documents and are not built.

**Documents in review**, under the comments, lists every document of the project that has a file in the review folder, also those that a colleague sent, and where each stands. **Get comments of all documents** there, or **Stanza: Get Comments of All Documents**, goes through all of them. A file that cannot be read does not stop the others.

You can also send the DOCX from `build/` yourself, and run **Stanza: Get Review Comments** with the file that comes back. Every DOCX records which document and Git revision it was built from, and carries its own source, so the comments can be traced back.

On the command line, `stanza review send <document> <folder>` sends a document, `stanza review get <file.docx>` gets the comments of one file, and `stanza review get <folder>` those of every document in a folder.

The inspector's **Review** tab shows the comments of every review of a document. The open ones are numbered in the order of the text, with the same numbers on markers in the right margin of the page. Click a marker to open its thread in the tab and highlight the passage; put the cursor in a highlighted passage to select its thread. **Resolve** and **Reopen** change only the status line in the review document and save it; when the review document has unsaved changes of its own, Stanza asks first. **Open review** goes to the thread in the review document. A comment whose text was rewritten or whose block is gone is listed under **Text gone**: select the passage it is about and use **Reattach to selection**, which writes the new place into the review document. Changes that reviewers made in Word are listed, never applied, and resolved comments are folded under a count.

Exported documents are open: reviewers can comment in Word on the desktop and in Word for the web, and can change the text. **Get comments** lists the changes they make to the text and never applies them. If all your reviewers use Word on the desktop and should only comment, set `review-protection: comments` in `keimeno.yaml` (or build with `stanza build --protection comments`). Word for the web cannot comment on a document that is protected in this way; the **Review** tab says so when you send one, and **Allow comments in the browser…** there takes the protection away.
