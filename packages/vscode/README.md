# Stanza

**Write structured documents in VS Code. Keep them as Markdown in Git. Share them as Word files.**

Stanza is for people who write reports, plans, specifications or procedures, keep them in Git, and have readers who work in Word.

> **Alpha pre-release.** Expect rough edges and breaking changes. Keep your documents in Git.

## Write on the page, keep the text

![The Stanza editor in VS Code: a page with numbered headings, a note, a flowchart and a table with its buttons, and an inspector on the right](https://raw.githubusercontent.com/WimYedema/stanza/master/packages/vscode/media/readme/editor.png)

You write on the page, with its styles, numbering, header and footer. The file under it is Markdown, so your documents diff, review and merge like code. Every save writes a Word file.

![The same document twice: on the left its Markdown file, on the right a page of its Word file](https://raw.githubusercontent.com/WimYedema/stanza/master/packages/vscode/media/readme/markdown-and-word.png)

## What it does

- **One look for all documents.** Fonts, colors, spacing, headers and covers live in a stylesheet that the documents of a project share. You pick styles, not fonts and sizes, so documents stay alike.
- **Numbers and references that stay right.** Headings, figures and tables are numbered for you. Type `@` to refer to one; the reference follows when things move.
- **Tables, figures, notes and diagrams.** Add rows and columns on the table itself, put in a picture, or draw a flowchart from Mermaid text.
- **Tables from data.** Keep risks, actions or requirements as records in a file or a table, and show them in any document, filtered, sorted and grouped.
- **Review in Word, through SharePoint.** Put the Word file in a SharePoint folder with one button. Reviewers comment in Word or in the browser, as they always do, and Stanza brings the comments back to the text they are about.
- **Your existing documents.** Import a Word document, or start from a Markdown file. The cover of a Word template can be imported too, with the command line.

Everything runs on your machine. You need no account and no network connection.

### Change the look in one place

![The style editor: the headings of a stylesheet with a sample of each, and the size, color and spacing of heading 1 in the inspector](https://raw.githubusercontent.com/WimYedema/stanza/master/packages/vscode/media/readme/styles.png)

### Show the same data in every document

A table of records is locked until you unlock it. A change then goes to the records, and every table that shows them follows.

![A table of open risks in groups by impact, unlocked, with one cell selected](https://raw.githubusercontent.com/WimYedema/stanza/master/packages/vscode/media/readme/data.png)

### Bring the comments back from Word

![The Review tab: three comments from Word, numbered, with markers in the margin and the text they are about highlighted](https://raw.githubusercontent.com/WimYedema/stanza/master/packages/vscode/media/readme/review.png)

## Getting started

New to Stanza? Run **Stanza: Open Tutorial** from the Command Palette (`Ctrl+Shift+P`, or `Cmd+Shift+P` on macOS). It is a document that you change yourself, in about fifteen minutes, in a folder of its own.

To start with your own document:

1. Open a folder.
2. Run **Stanza: New Document** from the Command Palette (`Ctrl+Shift+P`, or `Cmd+Shift+P` on macOS) and give a title. In a folder without a Stanza project, this makes one first.
3. Write. Save to get the Word file, in the `build/` folder of the project.

Already have content? Run **Stanza: Import Word Document** for a `.docx`, or **Stanza: Adopt Markdown File** for a Markdown file. To choose the look before you write, run **Stanza: New Project**.

The document in the pictures is the example [`pump-replacement`](https://github.com/WimYedema/stanza/tree/master/examples/pump-replacement). The [other examples](https://github.com/WimYedema/stanza/tree/master/examples) show covers, title blocks and a risk register.

## More to read

- [Using Stanza](https://github.com/WimYedema/stanza/blob/master/packages/vscode/GUIDE.md): commands, settings, links, document properties, data and review in detail.
- [Changelog](https://github.com/WimYedema/stanza/blob/master/packages/vscode/CHANGELOG.md): what is new in each version.

## Known limitations

- GitHub's own anchors for block IDs are not supported yet.
- Links to outside addresses are not checked for existence.
- Version, date and revision from Git are shown as unavailable in the document properties until they are generated.
- **Open in Word** is not available in remote or web sessions.
- The first time VS Code starts with a `.k.md` file after Stanza is installed, it may show the file as text, because VS Code does not know Stanza's editor yet at that moment. Right-click the tab and choose **Reopen Editor With...** and then **Stanza Editor**. From the next start on, the file opens in Stanza.
- The text of a reviewer's comment is plain text; its bold, italic and links are not kept yet.

## License

MIT. Questions, bugs and ideas are welcome as [issues on GitHub](https://github.com/WimYedema/stanza/issues).
