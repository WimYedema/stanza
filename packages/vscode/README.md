# Stanza

> **Alpha pre-release.** Expect rough edges and breaking changes. Keep your documents in Git.

A visual editor for structured documents that live in Git. A Stanza document is a Markdown file (`*.stanza.md`); Stanza opens it as a page with styles, numbering and references, and writes a Word file (DOCX) next to it in the project's `build/` folder on every save. The Markdown file stays the source, so documents diff, review and merge like code.

Everything runs locally. No account or network connection is needed, and nothing leaves your machine.

## Getting started

1. Open a folder.
2. Run **Stanza: New Document** from the Command Palette and give a title. In a folder without a project this makes one first: it writes `stanza.yaml`, a default stylesheet in `styles/default.yaml` and your document in `documents/`, and opens the document.
3. Edit. Save to write the DOCX into `build/`, or use **Export DOCX** in the editor's top bar, or **Open in Word** in the editor title bar.

Already have content? Use **Stanza: Import Word Document** for a `.docx`, or **Stanza: Adopt Markdown File** for an existing Markdown file. They make a project too when there is none. To set up a project and its look before you write, run **Stanza: New Project**, which opens the stylesheet; **Back to document** leads to the first document.

`*.stanza.md` files open in the Stanza editor by default. The page is drawn as a sheet with the cover, header and footer of its page template. Its zoom is in the status bar: click it for the steps or **Fit width**, which follows the width of the editor.

To edit a stylesheet visually, right-click it and choose **Open With → Stanza Styles**, or run **Stanza: Edit Styles**.

To see the data of a project (its data sets, their records and problems, the record types and the document types), right-click `stanza.yaml` and choose **Open With → Stanza Data**, or run **Stanza: Open Data Editor**. In **Record types**, select a field to edit it in the inspector; the inspector shows what a change does to the records and views before you keep it. Alt+↑ and Alt+↓ move the selected field. In **Document types**, select a section to edit its rule (heading, level, whether it is required, what it may hold); the inspector lists the documents that break it and shows what a change would make fit or break. **+ New section** adds an optional one; Alt+↑ and Alt+↓, or dragging, move the selected section, shown with what the move does before you keep it. In **Data sets**, a record of a data file that Stanza owns is edited in the inspector, and **+ New record** adds one with the next key and **Remove record** removes one, after showing the records that refer to it. The file is written in its normal form; like a change of `stanza.yaml`, a change waits until you save, counts among the unsaved changes and shows in **Diff**. Saving the data editor (Ctrl+S) saves the data files it changed with `stanza.yaml`.

## Commands

| Command                            | Shortcut in the editor |
| ---------------------------------- | ---------------------- |
| Stanza: New Project                |                        |
| Stanza: New Document               |                        |
| Stanza: Import Word Document       |                        |
| Stanza: Adopt Markdown File        |                        |
| Stanza: Push for Review            |                        |
| Stanza: Pull Review Comments       |                        |
| Stanza: Edit Styles                |                        |
| Stanza: Open Data Editor           |                        |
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

Format and Assign IDs change the document in front as `stanza format` and `stanza format --assign-ids` do, as one edit that Undo takes back. Build Project writes one DOCX per document into `build/`, as `stanza build` does, and Validate Project checks the project as `stanza validate` does; both show what they find in the Problems panel.

## Settings

- `stanza.exportOnSave` (default `true`): write the DOCX of a document into the build folder of its project when the document is saved.

Add `build/` to the `.gitignore` of a project.

## Following links

Hover a Stanza link for its destination and the Ctrl/Cmd-click hint. Holding Ctrl (Cmd on macOS) underlines the hovered link and shows a pointer. Ordinary clicks remain editing actions.

Both `#id` and `relative-file.stanza.md#id` resolve by a project-wide block ID, so links keep working when headings are renamed or documents move. A stale filename shows a warning in Problems with a quick fix for the path; navigation and DOCX export already use the actual location. For bulk fixes, the Stanza command line has `stanza format . --fix-references`.

File-only `.stanza.md` links open that document. Missing or duplicate IDs and Markdown title fragments produce errors rather than guesses.

## Project link schemes

Declare URL templates in the project's `stanza.yaml`:

```yaml
link-schemes:
  jira: https://example.atlassian.net/browse/{id}
```

Use the **Link** button with `jira://PROJ-123`. The Markdown keeps `[ticket](jira://PROJ-123)`; the editor and the DOCX use `https://example.atlassian.net/browse/PROJ-123`. Ctrl/Cmd-click opens the address in the browser, and hover shows it.

Scheme names are lowercase and may not be built-in schemes. Templates must be HTTP(S), without credentials, with exactly one `{id}` after the host. Unknown schemes and missing IDs appear in Problems and block export. Pasted links with an unsupported destination keep their text and lose the link, with a notice.

## Document properties

Click the grey desk around the page, the cover, the title block, a header or a footer to show the properties of the document in the inspector's **Properties** tab. **Document: ›** at the top of that tab, and the first level of the path bar under the top bar, do the same. The properties are part of the editor, not of the printed document.

Edit title, authors, classification, page template and custom properties. The panel shows which values are set in the document, which are inherited from `stanza.yaml` (with **Override** and **Use project default**), and which known fields are not set yet. Showing defaults never writes them.

Custom properties are plain text (also multiline) or lists of text. Values are never reinterpreted: `0012` and `true` stay text. **Open project metadata definition** opens `stanza.yaml`.

**Apply** makes one undoable edit; **Cancel** discards the draft. Save as usual to keep the change. If the document changes on disk while you have a draft, you are asked to reload or cancel rather than overwrite the newer version.

## Maintaining the document list

The `documents` list in `stanza.yaml` sets the order of the documents in a project. Run **Stanza: Initialize Document List**, from the Command Palette or the project's context menu in the Stanza view, to create it from the documents that exist.

New Document, Import Word Document and Adopt Markdown File add to the list. In the Stanza view in the Explorer, right-click a document for **Move Document Up**, **Move Document Down** or **Move Document to Group**. These change the list only, not file names or content.

The inspector's **Problems** tab lists the problems of the open document, those at the selection first, with their count on the tab. Click one to go to its block; a quick fix, such as declaring a variant or updating a moved reference path, is a button under it. When a mark is refused because the style does not offer it, a note at the cursor says so, with **Declare variant** and **Dismiss**; Tab moves into the note.

Problems offers quick fixes to add an unlisted document or, after you confirm, to remove an entry whose file is gone. Changes to `stanza.yaml` are undoable and are not saved automatically; a notification offers **Save project file**.

## Opening documents

A large project opens in two steps: the document is shown read-only at once, and becomes editable when the project-wide checks are done. Opening a document never reformats or rewrites it. The **Stanza** output channel reports how long both steps took from the moment the document was opened, and how long Stanza took to start; the timings stay on your machine.

## Reviewing in Word

Use **Push** at the top of the inspector's **Review** tab, or **Stanza: Push for Review**, to build a document and write it to a review folder, such as one that OneDrive syncs with SharePoint (or `stanza review push <document> <folder>`). The next push replaces the file there, so its link and history stay, unless reviewers saved it since and you have not pulled that version yet; then you choose to replace it anyway or to write a new file beside it. A push writes a clean copy: comments in the file it replaces are not carried over, and Stanza tells you how many before it does so; they stay in the review document. **Pull** next to it brings the comments back from that same file, and the status beside the buttons says which of the two is due, such as "● 3 new comments" when reviewers have saved the file. You can also send the DOCX from `build/` yourself; reviewers comment in Word as usual. Every DOCX records which document and Git revision it was built from, and carries its own source, so the comments can be traced back. Run **Stanza: Pull Review Comments** with the commented file: it writes a review document in `reviews/`, with one heading per comment thread, linked to the commented text, and with replies, resolved state and reactions. Changes that reviewers made to the text are listed, never applied. Only display names are written, never email addresses. Review documents are checked like other documents and are not built.

The inspector's **Review** tab shows the comments of every review of a document. The open ones are numbered in the order of the text, with the same numbers on markers in the right margin of the page. Click a marker to open its thread in the tab and highlight the passage; put the cursor in a highlighted passage to select its thread. **Resolve** and **Reopen** change only the status line in the review document and save it; when the review document has unsaved changes of its own, Stanza asks first. **Open review** goes to the thread in the review document. A comment whose text was rewritten or whose block is gone is listed under **Text gone**: select the passage it is about and use **Reattach to selection**, which writes the new place into the review document. Changes that reviewers made in Word are listed, never applied, and resolved comments are folded under a count.

Exported documents are protected so that reviewers can only comment. Word for the web cannot comment on a protected document, so for review in SharePoint or OneDrive in the browser, set `review-protection: none` in `stanza.yaml` (or build with `stanza build --protection none`). Changes that reviewers then make to the text are listed by the pull, never applied.

## Known limitations

- GitHub's own anchors for block IDs are not supported yet.
- Links to outside addresses are not checked for existence.
- Version, date and revision from Git are shown as unavailable in the document properties until they are generated.
- **Open in Word** is not available in remote or web sessions.
- The first time VS Code starts with a `.stanza.md` file after Stanza is installed, it may show the file as text, because VS Code does not know Stanza's editor yet at that moment. Right-click the tab and choose **Reopen Editor With...** and then **Stanza Editor**. From the next start on, the file opens in Stanza.
- The text of a pulled comment is plain text; its bold, italic and links are not kept yet.

## License

MIT. Source and issues: [github.com/WimYedema/stanza](https://github.com/WimYedema/stanza).
