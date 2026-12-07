---
stanza-format: 1
title: "Mermaid diagrams as figures"
type: "adr"
decided: "2026-12-01"
items:
  - "266"
  - "267"
  - "268"
  - "269"
number: "0104"
packages:
  - "format"
  - "project"
  - "export-docx"
  - "editor"
refines:
  - "0102"
status: "Accepted"
summary: "Mermaid diagrams as figures, drawn to SVG and PNG in `assets/diagrams/`."
topic: "Format and domain"
---

<!-- stanza: #w4ebgds5sc -->
# Mermaid diagrams as figures

Backlog item 266, done 2026-12-01, with items 267 to 269 after it; refines ADR 0102. The size rule (never enlarged) is to be reviewed with item 267. Item 268 built the editor on 2026-12-02; how it draws is under "The editor".

<!-- stanza: #s8ayjwgr3k -->
## Context

Authors want diagrams that they write as text and keep under version control: flowcharts, sequence diagrams, state diagrams. Mermaid is the common notation for that, and GitHub draws a ` ```mermaid ` fence as a diagram, so the file still reads well without Stanza. Today such a fence is an ordinary code block.

ADR 0102 made figures: an image with an ID, alt text, a size, a caption, a number, references with computed text, and a place in the lists of figures (ADR 0103). A diagram is a figure whose picture is made from source. It should get all of that without a second set of rules.

Mermaid lays a diagram out in a browser: it measures text with the fonts it has. `stanza build` has no browser and fetches nothing (product vision), and the same input must give the same bytes. So the build cannot draw a diagram. The picture has to be drawn where a browser is, the editor's webview or a headless browser that is already installed, and stored in the project, and the build uses the stored picture.

Word draws SVG since Word 2016, with a PNG for programs that do not. Word does not draw HTML inside SVG, which Mermaid uses for labels by default.

<!-- stanza: #jw0h490ntq -->
## Decision

<!-- stanza: #rp2g3wmbvn -->
### A diagram in the file

A diagram is a top-level ` ```mermaid ` fence with an annotation. Its caption, if it has one, is the next paragraph with the style `caption`, as for a figure:

````markdown
<!-- stanza: #p4c8w2m7ra alt="An order goes from placed to paid to shipped; a cancelled order ends." -->
```mermaid
stateDiagram-v2
  [*] --> Placed
  Placed --> Paid
  Paid --> Shipped
  Placed --> Cancelled
  Shipped --> [*]
```

<!-- stanza: .caption -->
The states of an order.
````

- **It is a figure** in every other way: the ID is required, `alt` is required unless `decorative="true"`, `size` is `full` (the default) or `half`, and a caption gives it a number in the same sequence as the image figures. References (`![figure](stanza:number:p4c8w2m7ra)`) and the lists of figures treat it as any figure.
- **The alt text is an attribute,** since a fence has no brackets for it. It should say what the diagram says, not that it is a diagram.
- **The source is kept exactly,** character for character, as a code block's is. Stanza does not format Mermaid.
- **Only at the top level,** as figures are. A `mermaid` fence in a list item or a table cell stays an ordinary code block.
- **Document format 2,** as for figures. A top-level `mermaid` fence is a diagram in any document, as an image alone in a paragraph is a figure in any document: a format-1 document that has one gets the warning that it needs format 2, and formatting or saving it writes format 2. (Changed with item 267: at first a `mermaid` fence in a format-1 document was to stay a code block, but then the same text would read differently after the format changed.) A top-level `mermaid` fence without an ID gets one when IDs are assigned (ADR 0020), as a figure would.

<!-- stanza: #awef1nc6fv -->
### The model

The `figure` block of ADR 0102 gets a second kind of content: the Mermaid source instead of an image path. Numbers, captions, references, lists, the checks of alt text and size, and the fit on the page are then shared, not repeated.

<!-- stanza: #nza7bdzahs -->
### The stored picture

- **Each diagram has two files,** `assets/diagrams/<id>-<hash>.svg` and `assets/diagrams/<id>-<hash>.png`, under the project's root. They are committed with the document.
- **The hash covers what the picture is drawn from:** the source, the Mermaid version that Stanza ships, and the theme as resolved values (font family, font size, colours) and the drawing options. It is the first 12 hexadecimal characters of a SHA-256 of a fixed text form of those. A check can then tell from the file name alone whether the picture is current, without a browser.
- **Mermaid draws under the element ID `diagram-<id>`,** not the block ID itself (item 323). Mermaid's CSS selects by that ID, and a CSS ID selector cannot start with a digit, as a block ID can; such a diagram was drawn without its CSS. The prefix is in the hash, so the pictures drawn before it are out of date and drawn again.
- **The ID is in the name** so that an older picture of the same diagram can be found: to use while the new one is not drawn, and to remove.
- **Drawing writes both files and removes the diagram's other files** in `assets/diagrams/`. A diagram that is deleted leaves its files; `stanza diagrams` (item 269) removes files that belong to no diagram in the project, and `--check` reports them.
- **The PNG is drawn at three times the SVG's size,** 288 pixels per inch at its own size, so it is sharp enough (ADR 0102 asks for 150) at any size it is printed.
- **The hash names the inputs, not the output.** Two machines with other fonts can draw different bytes for the same hash. The stored picture is the one used, so the build stays deterministic, and a picture is not redrawn because another machine would draw it a little differently.

<!-- stanza: #zpy38zj228 -->
### The theme

- **The look comes from the stylesheet, never from the diagram.** Mermaid draws with its `base` theme and theme variables that Stanza sets from tokens.
- **The font** is the font and size of the style `body`, so the text of a diagram matches the text around it.
- **The colours** come from an optional section `diagrams` in the stylesheet, which names a colour token for each role:

```yaml
diagrams:
  colors:
    fill: light       # nodes
    fill-alt: surface # second and third kinds of node, clusters
    border: band
    line: ink         # edges and arrows
    text: ink
```

- **Without the section,** or for a role it leaves out, Stanza's own greys are used, in the manner of Mermaid's `neutral` theme, which suit any document. The background is always transparent, so the page shows through.
- **Colours are tokens,** as everywhere in a stylesheet (ADR 0065); a hex value there is `raw-color`. The section is optional with defaults, so the stylesheet format stays 1.

<!-- stanza: #0z6p8ya6es -->
### What the diagram may not set

- **A `%%{init: …}%%` directive, or `config` in the diagram's front matter,** would set the theme, fonts or options from the document. It is the error `diagram-config`. Stanza draws with its own options and ignores them.
- **`style`, `classDef` and `linkStyle` lines** set colours on single nodes, which is direct formatting. They are the warning `diagram-direct-style`; the diagram is still drawn with them. Mermaid has no way to name a colour by a token, so refusing them would leave no way to tell kinds of node apart by colour. ADR 0122 allows them since item 324: the warning is gone.

<!-- stanza: #kwnn9429p6 -->
### Drawing options

- **Strict mode** (`securityLevel: 'strict'`): no click handlers, no scripts, no HTML in labels.
- **Labels are SVG text** (`htmlLabels: false`), since Word does not draw HTML inside SVG.
- **No fetching:** Mermaid is bundled with Stanza at an exact version; fonts are those installed on the machine.

<!-- stanza: #sqvnn8sk33 -->
### Who draws

- **The editor,** in its webview (item 268): when the author closes the source editor of a diagram, and when a document opens with a diagram whose picture is missing or out of date. The webview draws the SVG and the PNG, and the extension host writes the files.
- **`stanza diagrams`** (item 269): every diagram of the project whose picture is missing or out of date, with a headless browser that is already installed: Microsoft Edge, then Google Chrome, through `playwright-core`, or the browser that `STANZA_BROWSER` names. It never downloads a browser, and its pages may fetch nothing; Mermaid is the copy that Stanza ships. A diagram that Mermaid cannot draw is reported with Mermaid's error and keeps its older picture. Pictures of no diagram, and older pictures of the diagrams drawn, are removed. `--check` needs no browser, writes nothing, and fails when anything is out of date or unused, for CI.
- **The build never draws.** It reads the stored files.

<!-- stanza: #9533q7sbmt -->
### Checks

- **`diagram-missing`** (error): no picture of this diagram is stored, current or older. The build writes nothing, as for any error. The message says to open the document in the editor or run `stanza diagrams`.
- **`diagram-out-of-date`** (warning): there is a picture of this ID, but not for the current hash. The build uses it. The same message.
- **`diagram-picture-invalid`** (error): the stored SVG has no size, or the PNG is not a PNG.
- **`diagram-config`** (error), as above. The warning `diagram-direct-style` was removed by ADR 0122.
- **`alt-not-diagram`** (warning): `alt` in the annotation of an image, whose alt text is in its brackets.
- **The figure checks of ADR 0102** apply: missing alt text, `figure-too-tall`. `figure-low-resolution` does not, since the PNG is the fallback and the SVG has no pixels.
- **A Mermaid syntax error** is found by drawing, which needs a browser, so the checks without one cannot see it. The editor shows it under the source (item 268); `stanza diagrams` reports it with its line and keeps the old picture.

<!-- stanza: #5f5fda6gkw -->
### DOCX

- **The picture is the SVG with the PNG as its fallback** (Word's `svgBlip` extension), which widens ADR 0102's "PNG or JPEG only" for diagrams. Image figures stay PNG or JPEG.
- **Its size** is the SVG's own size, never enlarged, so the text in it keeps the body size: `size` is the most it may take, the full or half text width. A wider diagram is scaled down to that width, and then to fit the page with its caption, as figures are (ADR 0102). The product owner will review this rule once diagrams can be built (item 267).
- **The paragraph, bookmark, caption and keep rules** are those of a figure.

<!-- stanza: #4x5306mznq -->
### The editor

Item 268 builds it, after items 252 and 253: the diagram drawn on the page from its source; Edit source opens a monospace editor under it with a live preview, Mermaid's errors with their line, and the last good drawing kept until the source is valid; alt text, size and caption in the inspector. Mermaid is loaded only when a document has a diagram, so that documents without one keep the open-time budgets of ADR 0101.

How item 268 built it:

- **Mermaid is a file of its own,** `dist/mermaid.min.js`, the same file the command line draws with, copied by the build of the extension, which checks its version. It is not a chunk of the bundle, since every chunk is fetched with the page (item 243). The page loads it with a script element that carries the nonce of the page, the first time a diagram is drawn.
- **The policy of the page is unchanged.** It refuses the styles that Mermaid puts in the page while it draws, and Mermaid measures its text with them, so the boxes would come out the wrong size. The page draws each diagram twice: the CSS that the first drawing wrote into its SVG goes into a style element with the nonce, and the second drawing is measured with it. Its SVG is the one the command line draws, to the byte for the diagrams tried. The refused styles still show as errors in the console of the webview.
- **The PNG** is the SVG drawn on a canvas at three times its size each way.
- **What is drawn when:** Done (or Ctrl+Enter) puts the source in the document and draws it; Cancel (or Escape) leaves the diagram as it was. When the checks report `diagram-missing`, `diagram-out-of-date` or `diagram-picture-invalid`, the page draws that diagram from its source in the editor, so opening a document or changing the look of diagrams in the stylesheet redraws. A source with one look is drawn once, so a source that Mermaid cannot draw is not tried again on every check.
- **The host stores** the SVG and PNG under the hash of the source and the look of the stylesheet now, and removes the older pictures of that diagram. A drawing made with another look, from before the stylesheet changed, is not stored; the page draws it again.
- **Inserting:** Diagram in the insert group asks for the alt text, decorative and size, as Figure does, inserts a small flowchart, and opens its source. A double click on a diagram, Edit source in the Object tab, or Diagram with a diagram selected open the source.

<!-- stanza: #zthk6zsyv9 -->
## Consequences

- Diagrams are text in the document, reviewed as text in a pull request, drawn by GitHub on the web and by Stanza in DOCX with the look of the stylesheet.
- A repository holds the pictures as well as the source. A change of the source changes two binary files; the old ones are removed, so the folder does not grow.
- Updating Mermaid in Stanza, or changing the body font or a diagram colour token, makes every diagram out of date. That is a warning, and `stanza diagrams` redraws them in one go. Mermaid is updated on purpose, not with every release.
- A project built on a machine without a browser builds from the stored pictures. Who changes a diagram needs the editor or a browser for Playwright.
- Sequence diagrams take their font from Mermaid's top-level `fontFamily` and `fontSize`, not from the theme, so Stanza sets both (found with item 269; Mermaid 12.3.0 ignored the sequence diagram's own font settings).
- Fonts that are missing on the drawing machine are replaced by the browser, and the layout follows the font it used. The stored picture shows what was drawn.
- Not tested in Word for the web, Word for Mac or LibreOffice. That Word draws Mermaid's SVG with text labels correctly needs a check in Word before item 267 is done.

<!-- stanza: #1x7a5kgcfd -->
## Alternatives considered

- **Drawing in the build with a bundled browser.** It breaks offline and deterministic builds and makes the build depend on a browser.
- **A diagram as an image figure with its source in a separate `.mmd` file.** The source would not be in the document, and GitHub would not draw it from the document.
- **Pictures not committed, drawn on each machine.** Every build machine would need a browser, which is what the build avoids.
- **PNG only.** Simpler for Word, but blurry when scaled and not searchable; SVG with a PNG fallback was decided.
- **The hash inside the annotation instead of the file name.** Drawing would then change the document, and a redraw would show up as an edit of the text.
- **HTML labels.** Mermaid's default, better at wrapping, but Word does not draw them.
- **Refusing `style` and `classDef`.** Purer, but leaves no way to set node kinds apart until there is a way to name tokens in a diagram.

<!-- stanza: #d7ne2g1wwj -->
## Order of work

1. Item 267: the diagram in the file, the model, the checks and DOCX, with a hand-drawn picture in a test.
1. Item 269: `stanza diagrams` and `--check`, so that pictures can be drawn before the editor can.
1. Item 268: editing as text in the editor, after items 252 and 253.
