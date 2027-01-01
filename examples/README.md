# Example projects

Each directory here is a complete Stanza project. They do two jobs:

- **Showcase.** Open one in VS Code with the Stanza extension, or build it and open the DOCX in Word, to see what a feature looks like in practice.
- **Tests.** `packages/project/src/examples.test.ts` builds every project here on each test run. A project must build without errors or warnings, to the same bytes each time. A change that breaks an example fails the tests.

Build them all with `npm run examples` (after `npm run build`), or one with:

```sh
node packages/cli/dist/main.js build examples/corporate-report
```

The DOCX files go to `build/` inside each project, which Git ignores.

| Project | Shows |
| --- | --- |
| `corporate-report` | A cover in rows (ADR 0089): a logo near the top corner with cover margins of its own, the title and subtitle in the lower part of the page, and a metadata table at the bottom. A4, numbered headings, a table of contents with page numbers, header and footer. |
| `classic-cover` | A classic centred cover in rows on Letter paper: the title a third of the way down, the authors in the middle, an emblem and the organisation at the bottom. Centring comes from the paragraph styles, not the rows. |
| `background-cover` | A cover on a background image (ADR 0097): a picture of a gradient with a slanted facet and a line fills the whole cover page behind the text, stretched to it, and the title and authors are rows of white text on it. The picture is made-up, by `scripts/make-cover-background.py`, in the proportions of an A4 page. |
| `banded-cover` | Colored bands (ADR 0093): a cover without margins whose rows run to the edges of the page, a band at the top, the title on white, a thin rule as a row of 5 pt, and a dark band with white text from the paragraph styles. |
| `technical-note` | A cover grid (ADR 0092) with a colored strip down the left edge (ADR 0093), and a header grid on the body pages (ADR 0095) with a small logo, the title and subtitle on two lines and the number on the right, closer to the edge: the logo beside the document number and date, the title across both columns low on the page, and a metadata table beside the status and classification at the bottom. The `areas` of the stylesheet are a small picture of the page. The text has a figure (ADR 0102) at the full text width, references to it, to a table and to a numbered heading (ADR 0133), a made-up diagram drawn by `scripts/make-figure-diagram.py`, and a Mermaid flowchart (ADR 0104) in the colours of the stylesheet's `diagrams` section, with its pictures in `assets/diagrams`. After changing it, draw it again in the editor or with `node packages/cli/dist/main.js diagrams examples/technical-note`. |
| `imported-report` | A cover and body header and footer imported from a Word template (ADR 0094, ADR 0095) with `stanza import cover`: `template/report-template.docx` is a made-up corporate template, `template/base.yaml` the stylesheet before the import, and `styles/report.yaml` the stylesheet after it. The document lists where the result differs from the template. |
| `risk-register` | Tables drawn from data (ADRs 0108, 0111, 0112). The risks are in `data/risks.yaml`, a file that Stanza owns, writes in its normal form and numbers with `stanza format --assign-ids`. The owners are in `data/owners.csv`, a made-up export of another tool with `;` and decimal commas, which Stanza only reads. The actions are a typed table in the document, of a record type in a file of its own, `types/action.yaml` (ADR 0151). Views show the open risks in groups by impact (ADR 0184), one risk as a key-value table, the owners and the actions still to do, filtered and sorted; the costs and budgets are plain numbers whose unit, and for the budgets the two decimals, are in `keimeno.yaml` (ADR 0188); the stylesheet's `values` say how numbers, dates and yes or no are written. Open the document in VS Code and change a data file to see the views drawn again. |
| `plain-memo` | No cover, but a title block (ADR 0090): the template writes a small logo, the title and a table of from, to, date and classification at the top of the first page, and the text follows. Its risks are a list with lead-ins (ADR 0189). |
| `pump-replacement` | A short plan with the things most documents have: numbered headings, a note, a Mermaid flowchart, a table, references to both by their number, and a view of the open risks in `data/risks.yaml`, in groups by impact. The pictures of the readme show it. |

## The pictures of the readme

`pump-replacement` is the document in the pictures of the two readmes. When it or the editor changes, take them again; `packages/vscode/DEVELOPMENT.md` says how.

## Adding an example

- Keep each project small and about one idea; give its stylesheet a comment that says what it shows.
- Use made-up names, people and logos only. The logos here are abstract shapes drawn for these examples.
- Assign IDs with `node packages/cli/dist/main.js format --assign-ids examples/<name>`.
- Add the project to the table above and to the list in `examples.test.ts`.

## Making `imported-report` again

`examples.test.ts` checks that importing the template into `template/base.yaml` gives `styles/report.yaml` and the logo exactly. When the import changes on purpose, make the example again and look at the build before you commit it:

```sh
cp examples/imported-report/template/base.yaml examples/imported-report/styles/report.yaml
rm -r examples/imported-report/assets/report
node packages/cli/dist/main.js import cover examples/imported-report/template/report-template.docx examples/imported-report --name report
node packages/cli/dist/main.js build examples/imported-report
```

The template was written with `reportTemplate` in `packages/import-docx/src/cover-template.testing.ts`, with the logo of `corporate-report`.

