---
stanza-format: 1
title: "ADR index"
---

<!-- stanza: #t4tt9cmbdc -->
# ADR index

Read the ADR for the topic you work on. Later ADRs refine earlier ones, so read the whole chain: each ADR names the ADRs it refines, and its line under the title says how. The tables are written by `npm run docs:fix` from the fields of the ADRs (ADR 0119); do not edit them. A new ADR needs a `topic`, a `summary`, its `packages` and what it `refines`.

ADRs are `docs/documents/NNNN-*.stanza.md`. Other documents:

- `architecture` (boundaries).
- `product-vision`.
- `ux-principles`: UX and design principles for the editors; read before UI work.
- `data-model`: records, record types and how documents show them; read before work on tables, forms, metadata or data files.
- `backlog` (open work) and `backlog-done` (history), records in sections (ADR 0118).
- `spike-findings`.

<!-- stanza: #sj8v5v5pcw -->
## Not decided yet

The ADRs with the status Proposed. They are not decisions yet.

```stanza-view
data: adrs
fields: [number, topic, summary]
filter: { status: Proposed }
sort: [number]
```

<!-- stanza: written -->
| Number | Topic | Summary |
| --- | --- | --- |
| [0058](0058-page-break-guides.stanza.md) | VS Code extension | Document view: findings on page layout in the editor (open). |

<!-- stanza: #dfbbe0fmp8 -->
## Format and domain

```stanza-view
data: adrs
fields: [number, packages, summary, refines]
filter: { topic: Format and domain }
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0001](0001-markdown-dialect.stanza.md) | core, format | The Markdown dialect: what is written and how (read first). |  |
| [0003](0003-editor-state-and-domain-model.stanza.md) | core, editor | Editor state versus the domain model. |  |
| [0004](0004-domain-document-model.stanza.md) | core | The document model. |  |
| [0005](0005-dialect-and-normal-form-details.stanza.md) | format | Details of the dialect and its normal form. | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [Domain document model](0004-domain-document-model.stanza.md) |
| [0007](0007-project-file-and-metadata.stanza.md) | core, project | The project file and the declarations of metadata. |  |
| [0011](0011-heading-numbering.stanza.md) | core, export-docx, css | Heading numbering. |  |
| [0018](0018-table-of-contents.stanza.md) | core, format, export-docx | The \`stanza-toc\` block, a table of contents. | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [Typed stylesheet](0006-typed-stylesheet.stanza.md) |
| [0020](0020-assign-ids-option.stanza.md) | format, project, cli | Assigning missing IDs, an option of \`format\`. | [The format command](0015-format-command.stanza.md) |
| [0024](0024-ids-of-new-blocks.stanza.md) | format, editor | IDs of new blocks in the editor. | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [Editor schema and adapter](0022-editor-schema-and-adapter.stanza.md) |
| [0033](0033-style-property-list.stanza.md) | core | The list of style properties. |  |
| [0034](0034-style-labels.stanza.md) | core | Labels of styles. |  |
| [0048](0048-rich-tables.stanza.md) | core, format | Tables with paragraphs and lists in cells (\`stanza-table\`). | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [Domain document model](0004-domain-document-model.stanza.md) |
| [0068](0068-references-inside-a-document.stanza.md) | core, format, export-docx | References inside a document. | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [DOCX bookmarks](0009-docx-bookmarks.stanza.md) |
| [0081](0081-metadata-values-in-body.stanza.md) | core, format | Plain metadata values as inline references, document format 2, implemented in stages. | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [Domain document model](0004-domain-document-model.stanza.md), [Markdown dialect and normal form, implementation details](0005-dialect-and-normal-form-details.stanza.md), [Header and footer slots](0017-header-and-footer-slots.stanza.md), [Cover page](0019-cover-page.stanza.md) |
| [0082](0082-project-link-schemes.stanza.md) | core, project | Link schemes of a project: templates, URLs resolved offline, destinations in the editor and in DOCX. | [Project file and metadata declarations](0007-project-file-and-metadata.stanza.md), [Editor commands and paste](0023-editor-commands-and-paste.stanza.md), [Making a link to a web address in the editor](0075-making-a-link-in-the-editor.stanza.md) |
| [0102](0102-figures-and-captions.stanza.md) | core, format, export-docx, editor | Figures, captions of figures and tables, their numbers, and references to them. | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [Domain document model](0004-domain-document-model.stanza.md), [References inside a document](0068-references-inside-a-document.stanza.md), [Metadata values in body text](0081-metadata-values-in-body.stanza.md) |
| [0103](0103-lists-of-figures-and-tables.stanza.md) | core, format, export-docx | Lists of figures and of tables (\`stanza-toc\` with \`of\`). | [Table of contents](0018-table-of-contents.stanza.md), [Figures and captions](0102-figures-and-captions.stanza.md) |
| [0104](0104-mermaid-diagrams.stanza.md) | format, project, export-docx, editor | Mermaid diagrams as figures, drawn to SVG and PNG in \`assets/diagrams/\`. | [Figures and captions](0102-figures-and-captions.stanza.md) |
| [0108](0108-record-types-keys-and-the-catalogue.stanza.md) | core, format, project | Record types in \`stanza.yaml\`, the types of fields, keys, the catalogue of sets of data, and typed tables (read the note \`data-model\` first). | [Project file and metadata declarations](0007-project-file-and-metadata.stanza.md) |
| [0109](0109-document-types.stanza.md) | core, project | Document types: the record type of the metadata, required sections, numbered documents and their file names. |  |
| [0111](0111-views.stanza.md) | core, format, project, editor | Views: a \`stanza-view\` block with YAML, drawn as a table, and \`values\` in the stylesheet. |  |
| [0112](0112-data-files.stanza.md) | project | Data files: CSV, JSON and YAML as sets of the catalogue, written only when owned. |  |
| [0113](0113-forms.stanza.md) | core, format, editor | Forms: a two-column table with \`form="\<record type>"\`, one row per field. |  |
| [0118](0118-records-in-sections.stanza.md) | core, format, project, editor | Records in sections: each section at a level of a document of a type with \`records\` is a record. |  |
| [0120](0120-views-written-into-the-file.stanza.md) | core, format, project, editor, vscode | Views written into the file: the rows of a view as a table marked \`written\`, kept up to date by \`stanza format\` and on save. | [Views](0111-views.stanza.md) |
| [0121](0121-references-to-rows-of-tables.stanza.md) | core, format, export-docx, editor, project | A reference to a row of a typed table names the table and the key of the row (\`#\<table ID>/\<key>\`); paragraphs in cells get no IDs. | [References inside a document](0068-references-inside-a-document.stanza.md), [References between documents](0073-references-between-documents.stanza.md), [Views written into the file](0120-views-written-into-the-file.stanza.md) |
| [0122](0122-colours-set-in-a-diagram.stanza.md) | core, project | A diagram may set its own colours with \`classDef\`, \`style\` and \`linkStyle\`; the theme, fonts and options still come from the stylesheet. | [Mermaid diagrams as figures](0104-mermaid-diagrams.stanza.md) |
| [0123](0123-the-id-a-diagram-is-drawn-under.stanza.md) | core, cli, vscode | Mermaid draws a diagram under \`diagram-\<id>\`, not its block ID, and the prefix is in the hash of its picture. | [Mermaid diagrams as figures](0104-mermaid-diagrams.stanza.md) |
| [0126](0126-record-keys-in-the-heading.stanza.md) | core, format, project, editor | A document type may put the key of its records in their headings, as \`\<key>: \<title>\`. | [Records in sections](0118-records-in-sections.stanza.md) |
| [0133](0133-references-to-numbered-headings.stanza.md) | core, format, export-docx, editor | A computed reference to a numbered heading shows only its number; "chapter" and "section" from the stylesheet open the picker; atoms are \`stanza:\<property>[:\<name>][:\<target>]\`. | [Figures and captions](0102-figures-and-captions.stanza.md), [Heading numbering](0011-heading-numbering.stanza.md) |
| [0142](0142-reference-fields-hold-keys.stanza.md) | format, editor, project, vscode | A reference field of a record in a section holds the key as text; the editor and the build draw each key that names a record as a link to it, and \`stanza format\` writes a written link as its key. | [Records in sections](0118-records-in-sections.stanza.md), [References to rows of tables](0121-references-to-rows-of-tables.stanza.md), [The editor's schema keeps captions and field names in place](0137-the-editor-s-schema-keeps-captions-and-f.stanza.md) |

<!-- stanza: #v9etm4erq9 -->
## Stylesheet and pages

```stanza-view
data: adrs
fields: [number, packages, summary, refines]
filter: { topic: Stylesheet and pages }
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0006](0006-typed-stylesheet.stanza.md) | core, format | The typed stylesheet (read first). |  |
| [0016](0016-page-templates.stanza.md) | core, export-docx | Page templates. | [Typed stylesheet](0006-typed-stylesheet.stanza.md), [Project file and metadata declarations](0007-project-file-and-metadata.stanza.md), [Code blocks and tables in list items](0013-docx-blocks-in-list-items.stanza.md) |
| [0017](0017-header-and-footer-slots.stanza.md) | core, export-docx | Header and footer slots of a page template. | [Page templates](0016-page-templates.stanza.md) |
| [0019](0019-cover-page.stanza.md) | core, export-docx | The cover page. | [Page templates](0016-page-templates.stanza.md), [Header and footer slots](0017-header-and-footer-slots.stanza.md) |
| [0021](0021-browser-css.stanza.md) | css | Browser CSS from the stylesheet. | [Typed stylesheet](0006-typed-stylesheet.stanza.md) |
| [0035](0035-stylesheet-text-edits.stanza.md) | format | Edits of the text of a stylesheet that keep its comments. | [Style choice and allowing a mark in a style](0026-style-choice-and-variants.stanza.md) |
| [0059](0059-banded-table-rows.stanza.md) | core, export-docx, css | Banded table rows. |  |
| [0065](0065-tokens-only-colors-and-fonts.stanza.md) | core | Colors and fonts only from tokens. | [Typed stylesheet](0006-typed-stylesheet.stanza.md) |
| [0074](0074-move-raw-values-into-tokens.stanza.md) | format, cli, vscode | Moving raw colors and fonts into tokens (\`format --fix-stylesheet\`, a quick fix). | [Colors and fonts only from tokens](0065-tokens-only-colors-and-fonts.stanza.md) |
| [0089](0089-cover-rows-and-images.stanza.md) | core, export-docx | The cover divided into rows, with images and cover margins. | [Cover page](0019-cover-page.stanza.md) |
| [0090](0090-title-block.stanza.md) | core, export-docx | A title block at the top of the first body page. | [Cover rows and images](0089-cover-rows-and-images.stanza.md) |
| [0092](0092-cover-columns-and-areas.stanza.md) | core, export-docx | Columns and named areas of the cover (a cover grid). | [Cover rows and images](0089-cover-rows-and-images.stanza.md) |
| [0093](0093-cover-area-backgrounds.stanza.md) | core, export-docx | Background colors of the rows and areas of the cover. | [Cover rows and images](0089-cover-rows-and-images.stanza.md), [Cover columns and areas](0092-cover-columns-and-areas.stanza.md) |
| [0095](0095-header-and-footer-grids.stanza.md) | core, export-docx | A header or footer as a grid, with a distance from the edge. | [Page templates](0016-page-templates.stanza.md), [Header and footer slots](0017-header-and-footer-slots.stanza.md) |
| [0097](0097-cover-background-image.stanza.md) | core, export-docx | A background image behind the whole cover page. | [Cover rows and images](0089-cover-rows-and-images.stanza.md), [Cover columns and areas](0092-cover-columns-and-areas.stanza.md) |
| [0099](0099-cover-text-that-does-not-fit.stanza.md) | core, project | A warning when the text of a document is too long for an area of the cover. | [Cover rows and images](0089-cover-rows-and-images.stanza.md), [Cover columns and areas](0092-cover-columns-and-areas.stanza.md) |
| [0130](0130-checks-of-how-a-stylesheet-looks.stanza.md) | core, format | Warnings about how a stylesheet looks, as checks of ADR 0110, each at the property to set; a style suppresses one with \`suppress\` and a reason. | [Typed stylesheet](0006-typed-stylesheet.stanza.md), [Check levels, a baseline and suppressions](0110-check-levels-baseline-and-suppressions.stanza.md) |
| [0131](0131-numbered-heading-levels-need-not-look-di.stanza.md) | core, project | \`headings-alike\` does not warn when both levels are numbered; the default stylesheet numbers every heading level and stops making them smaller below level 4. | [Checks of how a stylesheet looks](0130-checks-of-how-a-stylesheet-looks.stanza.md) |
| [0144](0144-title-matter-by-default-and-a-check-of-a.stanza.md) | core, format, project, vscode | The stylesheet of a new project has a title block and a template with a cover; a page template with neither gets the stylesheet check \`no-title-matter\`, which a template can suppress with a reason. | [Starting a project](0042-starting-a-project.stanza.md), [Title block](0090-title-block.stanza.md), [Checks of how a stylesheet looks](0130-checks-of-how-a-stylesheet-looks.stanza.md) |
| [0147](0147-a-new-document-s-title-and-the-bases-of.stanza.md) | core, project | A new document without a type has no title heading when its page template shows the title; the checks of how a stylesheet looks count the styles that page styles are based on as page styles. | [Adding a document to a project](0044-new-document.stanza.md), [Checks of how a stylesheet looks](0130-checks-of-how-a-stylesheet-looks.stanza.md), [Title matter by default, and a check of a template without it](0144-title-matter-by-default-and-a-check-of-a.stanza.md) |
| [0149](0149-space-after-a-table.stanza.md) | core, format, css, export-docx, vscode | A table style may set \`space-after\`, the space under a table and its caption below; Word gets it as the space before the paragraph after the table. | [DOCX tables and page breaks in styles](0012-docx-tables.stanza.md), [The list of style properties](0033-style-property-list.stanza.md) |

<!-- stanza: #bnpyan4abm -->
## DOCX export

```stanza-view
data: adrs
fields: [number, packages, summary, refines]
filter: { topic: DOCX export }
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0008](0008-docx-export-mapping.stanza.md) | export-docx | How the document model maps to DOCX (read first). |  |
| [0009](0009-docx-bookmarks.stanza.md) | export-docx | Bookmarks in DOCX, for the IDs of blocks. |  |
| [0010](0010-docx-lists.stanza.md) | export-docx | Lists in DOCX. |  |
| [0012](0012-docx-tables.stanza.md) | export-docx | Tables in DOCX, and page breaks in styles. |  |
| [0013](0013-docx-blocks-in-list-items.stanza.md) | export-docx | Code blocks and tables in list items, in DOCX. | [DOCX lists](0010-docx-lists.stanza.md), [DOCX tables and page breaks in styles](0012-docx-tables.stanza.md) |
| [0030](0030-docx-review-protection.stanza.md) | export-docx | Review protection of a DOCX. |  |
| [0085](0085-protection-by-destination.stanza.md) | export-docx | The setting \`review-protection\` (\`comments\` or \`none\`), since Word for the web cannot comment on a protected file. | [DOCX review protection](0030-docx-review-protection.stanza.md) |
| [0140](0140-hidden-bookmarks.stanza.md) | export-docx, import-docx | A block's bookmark in the DOCX is hidden, \`\_stanza\_\<id>\`, since Word for desktop removes a visible one when it updates a table of contents; pulling comments reads the old names too. | [Rename to Stanza](0083-rename-to-stanza.stanza.md), [Pulling review comments from Word](0084-pulling-review-comments.stanza.md) |
| [0141](0141-table-of-contents-entries-link-to-their.stanza.md) | export-docx | An entry of a table of contents or a list with page numbers links to a bookmark of its own, \`\_Toc\_\<id>\`, beside the block's, since Word deletes the bookmarks the entries link to when it updates the list. | [Hidden bookmarks](0140-hidden-bookmarks.stanza.md) |

<!-- stanza: #3st7e0yx15 -->
## Word import

```stanza-view
data: adrs
fields: [number, packages, summary, refines]
filter: { topic: Word import }
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0043](0043-word-import.stanza.md) | import-docx | The scope of the one-time import of a Word document. |  |
| [0045](0045-docx-reading.stanza.md) | import-docx | Reading a Word document for import. |  |
| [0046](0046-word-import-tables-and-toc.stanza.md) | import-docx | Tables and the table of contents in the Word import. |  |
| [0047](0047-word-import-command.stanza.md) | import-docx, project, cli | The command that imports a Word document into a project. |  |
| [0049](0049-word-import-line-breaks.stanza.md) | import-docx | Line breaks that separate paragraphs, in the Word import. |  |
| [0060](0060-adopt-markdown.stanza.md) | import-docx, project | Adopting a Markdown file, with the same pipeline as the import. |  |
| [0084](0084-pulling-review-comments.stanza.md) | import-docx, project, cli | Pulling review comments from a reviewed DOCX into a review document (\`review pull\`). |  |
| [0088](0088-pushing-for-review.stanza.md) | project, cli | Pushing a document for review (\`stanza review push\`). |  |
| [0094](0094-import-cover-from-template.stanza.md) | import-docx, project, cli | Importing the cover of a Word template (\`stanza import cover\`), and its header and footer. |  |
| [0098](0098-import-anchored-shapes.stanza.md) | import-docx | Importing shapes anchored to the page of a cover: text boxes, rectangles and pictures. | [Importing a cover from a Word template](0094-import-cover-from-template.stanza.md) |

<!-- stanza: #m1nxq9kz3t -->
## Project and CLI

```stanza-view
data: adrs
fields: [number, packages, summary, refines]
filter: { topic: Project and CLI }
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0002](0002-host-and-dependencies.stanza.md) |  | The host environment and the policy for dependencies. |  |
| [0014](0014-project-package-and-cli.stanza.md) | project, cli | The project package and the command line. | [Host environment and dependency policy](0002-host-and-dependencies.stanza.md) |
| [0015](0015-format-command.stanza.md) | project, cli, format | The format command. | [Editor state and the domain model](0003-editor-state-and-domain-model.stanza.md), [Project package and command line](0014-project-package-and-cli.stanza.md) |
| [0042](0042-starting-a-project.stanza.md) | project, cli | Starting a new project. |  |
| [0044](0044-new-document.stanza.md) | project, cli | Adding a new document to a project. |  |
| [0052](0052-style-usage-index.stanza.md) | project | The style usage index. |  |
| [0061](0061-agent-instructions.stanza.md) | project, cli | \`AGENTS.md\` for coding agents. |  |
| [0064](0064-documentation-as-project.stanza.md) |  | The documentation as a Stanza project. |  |
| [0072](0072-list-of-documents.stanza.md) | project | The list of documents of a project (order, groups). | [Project file and metadata declarations](0007-project-file-and-metadata.stanza.md), [Project package and command line](0014-project-package-and-cli.stanza.md) |
| [0076](0076-agent-editing-workflow.stanza.md) | project, cli | The agent editing workflow: checks and formatting of selected files, bounded diagnostics. | [Project package and command line](0014-project-package-and-cli.stanza.md), [The format command](0015-format-command.stanza.md), [Assigning missing IDs](0020-assign-ids-option.stanza.md), [Agent instructions for a project](0061-agent-instructions.stanza.md) |
| [0077](0077-reference-location-hints.stanza.md) | project, vscode | Hints of the file of a reference, diagnostics of stale paths with fixes, and Ctrl/Cmd-click. | [References inside a document](0068-references-inside-a-document.stanza.md), [References between documents](0073-references-between-documents.stanza.md) |
| [0078](0078-document-startup.stanza.md) | project, vscode | Shared project snapshots, staged startup of a document and local startup timings. | [The VS Code editor](0025-vscode-editor.stanza.md), [Reference location hints](0077-reference-location-hints.stanza.md) |
| [0079](0079-document-list-maintenance.stanza.md) | project, vscode | Starting and keeping the list of documents, outline moves and quick fixes. | [The list of documents of a project](0072-list-of-documents.stanza.md) |
| [0083](0083-rename-to-stanza.stanza.md) |  | The rename from Phrase to Stanza, the \`legacy-format\` diagnostic and \`stanza migrate\`; in older ADRs, Phrase means Stanza. | [Native Markdown dialect](0001-markdown-dialect.stanza.md), [Project file and metadata declarations](0007-project-file-and-metadata.stanza.md), [DOCX bookmarks](0009-docx-bookmarks.stanza.md), [Header and footer slots](0017-header-and-footer-slots.stanza.md), [The VS Code editor](0025-vscode-editor.stanza.md), [Agent instructions for a project](0061-agent-instructions.stanza.md) |
| [0101](0101-responsiveness-budgets.stanza.md) | project, vscode | Responsiveness budgets, the reference setup and corpus, and benchmarks apart from the unit tests. | [Document startup](0078-document-startup.stanza.md) |
| [0110](0110-check-levels-baseline-and-suppressions.stanza.md) | core, project, cli | Check levels, problems of reading, the baseline and suppressions with a reason. |  |
| [0119](0119-the-adr-index-from-the-adrs.stanza.md) | project | The ADR index made from fields on the ADRs, as a Stanza document of views. |  |

<!-- stanza: #ktmy42nh6t -->
## Editor

```stanza-view
data: adrs
fields: [number, packages, summary, refines]
filter: { topic: Editor }
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0022](0022-editor-schema-and-adapter.stanza.md) | editor | The schema of the editor and its adapter to the document model (read first). | [Editor state and the domain model](0003-editor-state-and-domain-model.stanza.md), [Browser CSS from the stylesheet](0021-browser-css.stanza.md) |
| [0023](0023-editor-commands-and-paste.stanza.md) | editor | Editor commands and paste. | [Typed stylesheet](0006-typed-stylesheet.stanza.md), [Editor schema and adapter](0022-editor-schema-and-adapter.stanza.md) |
| [0026](0026-style-choice-and-variants.stanza.md) | editor, vscode | Style choice, variants and allowing a mark in a style. | [Typed stylesheet](0006-typed-stylesheet.stanza.md), [Editor commands and paste](0023-editor-commands-and-paste.stanza.md), [The VS Code editor](0025-vscode-editor.stanza.md) |
| [0029](0029-toolbar-groups-and-heading-depth.stanza.md) | editor, vscode | Toolbar groups, the block list and the heading depth rule. |  |
| [0031](0031-phrase-blocks-in-the-editor.stanza.md) | editor | Stanza blocks in the editor. |  |
| [0062](0062-outside-changes.stanza.md) | editor | Marks for changes from outside. |  |
| [0063](0063-open-at-line.stanza.md) | editor, vscode | Opening a document at a line (Go to Line). |  |
| [0069](0069-making-a-reference-in-the-editor.stanza.md) | editor | Making a reference in the editor. |  |
| [0070](0070-references-go-by-heading-text.stanza.md) | editor | References go by the text of headings only. | [Making a reference in the editor](0069-making-a-reference-in-the-editor.stanza.md) |
| [0071](0071-typing-at-to-make-a-reference.stanza.md) | editor | Typing @ to make a reference. |  |
| [0073](0073-references-between-documents.stanza.md) | editor, project | References between documents. |  |
| [0075](0075-making-a-link-in-the-editor.stanza.md) | editor | A link to a web address, the Link button. |  |
| [0115](0115-drawn-content.stanza.md) | editor, css, vscode | Drawn content in one light grey wash, with where it comes from on hover and in the inspector. |  |
| [0117](0117-paragraphs-and-breaks.stanza.md) | core, format, editor | Paragraphs and breaks: Enter in an empty paragraph makes a break; no empty paragraphs. | [Domain document model](0004-domain-document-model.stanza.md), [Markdown dialect and normal form, implementation details](0005-dialect-and-normal-form-details.stanza.md), [Editor schema and adapter](0022-editor-schema-and-adapter.stanza.md) |
| [0124](0124-moving-a-heading-or-a-list-item-a-level.stanza.md) | editor | A command \`move-level\` moves a heading with its section, or a list item with its nested items, one level out or in. | [Editor commands and paste](0023-editor-commands-and-paste.stanza.md) |
| [0125](0125-collapsed-sections-in-the-editor.stanza.md) | editor, vscode | A section can be collapsed under its heading in the editor; a view only, never in the file or the DOCX. | [The document editor's layout](0105-document-editor-layout.stanza.md) |
| [0128](0128-typing-shortcuts.stanza.md) | editor | Typed Markdown characters become lists, headings, code blocks, breaks and marks as they are typed; Backspace straight after takes it back. | [Editor commands and paste](0023-editor-commands-and-paste.stanza.md) |
| [0129](0129-empty-paragraphs-and-breaks-on-paste.stanza.md) | editor | Paste treats empty paragraphs as Word import does: a run between two body paragraphs becomes one break, others are dropped; a pasted break or \`hr\` stays a break. | [Editor commands and paste](0023-editor-commands-and-paste.stanza.md), [Paragraphs and breaks](0117-paragraphs-and-breaks.stanza.md) |
| [0132](0132-inline-hints.stanza.md) | core, editor, vscode | A hint offers one conversion for a block that was typed, pasted or edited, from a button in the left margin; it is not a check, and a dismissal is kept for the person, not in the project. | [The document editor's layout](0105-document-editor-layout.stanza.md), [Check levels, a baseline and suppressions](0110-check-levels-baseline-and-suppressions.stanza.md) |
| [0134](0134-hints-that-open-the-properties-tab.stanza.md) | core, editor, vscode | A hint whose conversion writes \`stanza.yaml\` (Create records, Add field) opens the Properties tab at that action instead of converting; the author confirms there. | [Inline hints](0132-inline-hints.stanza.md), [Records set up from the document](0127-records-set-up-from-the-document.stanza.md) |
| [0135](0135-typed-numbers-and-keys-become-references.stanza.md) | core, editor, vscode | Typed "figure 3", "section 2.3" or a key get a hint per match that makes a reference; a typed number with no target is a warning. | [Inline hints](0132-inline-hints.stanza.md), [References to numbered headings](0133-references-to-numbered-headings.stanza.md), [References to rows of tables](0121-references-to-rows-of-tables.stanza.md) |
| [0136](0136-the-case-of-the-label-in-a-reference.stanza.md) | core, format, editor, export-docx | A reference to a figure or table writes its label in lower case inside a sentence and as the stylesheet writes it at the start of one, unless the stylesheet keeps the label as written. | [Figures and captions](0102-figures-and-captions.stanza.md), [Typed numbers and keys become references](0135-typed-numbers-and-keys-become-references.stanza.md) |
| [0137](0137-the-editor-s-schema-keeps-captions-and-f.stanza.md) | editor, css | The schema of the editor lets a caption stand only next to its block and holds the name of a record field as an attribute, so no edit can put text where the document has none. | [Figures and captions](0102-figures-and-captions.stanza.md), [Records in sections](0118-records-in-sections.stanza.md) |
| [0138](0138-typing-on-a-selected-figure.stanza.md) | editor | Text typed on a selected figure, view or break goes into a new paragraph before it, and before a caption drawn above it; the block stays. | [The editor's schema keeps captions and field names in place](0137-the-editor-s-schema-keeps-captions-and-f.stanza.md) |
| [0139](0139-a-plain-break-that-every-font-draws.stanza.md) | core | The built-in break style draws \* \* \* instead of ⁂, since Word draws ⁂ as another sign in fonts that lack it. | [Paragraphs and breaks](0117-paragraphs-and-breaks.stanza.md) |
| [0148](0148-new-property-under-a-record-s-list.stanza.md) | editor | The buttons under the properties of a section in a data set end with + New property, which adds an empty line for a property the type does not have; the hint Add property then offers it to the type. | [Records in sections](0118-records-in-sections.stanza.md), [The editor's schema keeps captions and field names in place](0137-the-editor-s-schema-keeps-captions-and-f.stanza.md), [The words of the document editor for data](0146-the-words-of-the-document-editor-for-dat.stanza.md) |

<!-- stanza: #k6p6yfn39x -->
## VS Code extension

The note `ux-principles` gives the direction for both editors, with the differences from what is built. The ADRs below describe what is built; new ADRs, after the mockups of items 245 and 246, will supersede them where they differ.

```stanza-view
data: adrs
fields: [number, packages, summary, refines]
filter: { topic: VS Code extension }
sort: [number]
```

<!-- stanza: written -->
| Number | Packages | Summary | Refines |
| --- | --- | --- | --- |
| [0025](0025-vscode-editor.stanza.md) | vscode | The custom editor in VS Code (read first). | [Host environment and dependency policy](0002-host-and-dependencies.stanza.md), [Editor state and the domain model](0003-editor-state-and-domain-model.stanza.md) |
| [0027](0027-editor-toolbar-and-keys.stanza.md) | editor, vscode | Document view: the editor toolbar and keys. |  |
| [0028](0028-paper-look.stanza.md) | vscode | Document view: the paper look. |  |
| [0032](0032-export-on-save.stanza.md) | vscode, project | Export on save. |  |
| [0036](0036-style-editor-shell.stanza.md) | vscode | Style editor: the shell. |  |
| [0037](0037-style-editor-paragraph-panel.stanza.md) | vscode | Style editor: the paragraph panel. |  |
| [0038](0038-style-editor-groups-by-family.stanza.md) | vscode | Style editor: groups by family. |  |
| [0039](0039-style-editor-character-styles.stanza.md) | vscode | Style editor: character styles. |  |
| [0040](0040-style-editor-table-styles.stanza.md) | vscode | Style editor: table styles. |  |
| [0041](0041-style-editor-collapsible-groups.stanza.md) | vscode | Style editor: collapsible groups. |  |
| [0050](0050-style-editor-theme.stanza.md) | vscode | Style editor: the theme. |  |
| [0051](0051-style-editor-page-templates.stanza.md) | vscode | Style editor: page templates. |  |
| [0053](0053-style-editor-add-delete.stanza.md) | vscode | Style editor: adding and deleting styles. |  |
| [0054](0054-style-at-the-cursor.stanza.md) | vscode | Document view: the style at the cursor, as cards. |  |
| [0055](0055-style-line-and-edit-style-target.stanza.md) | vscode | Document view: one line for the state and the style, and Edit style at the style. | [The style at the cursor, in the document editor](0054-style-at-the-cursor.stanza.md) |
| [0056](0056-cursor-after-external-change.stanza.md) | vscode | The cursor after a change from outside. | [The VS Code editor](0025-vscode-editor.stanza.md) |
| [0057](0057-heading-numbers-and-diagnostics-in-editor.stanza.md) | editor, vscode | Document view: heading numbers and diagnostics. |  |
| [0058](0058-page-break-guides.stanza.md) | vscode | Document view: findings on page layout in the editor (open). |  |
| [0066](0066-style-editor-token-pickers.stanza.md) | vscode | Style editor: token pickers. | [The style editor, paragraph panel](0037-style-editor-paragraph-panel.stanza.md) |
| [0067](0067-style-editor-link-to-token.stanza.md) | vscode | Style editor: a link to the token. | [Style editor, token pickers](0066-style-editor-token-pickers.stanza.md) |
| [0080](0080-document-properties.stanza.md) | vscode | Document properties: explicit, inherited, missing and system metadata, staged buffer edits and stale-draft checks. | [Project file and metadata declarations](0007-project-file-and-metadata.stanza.md), [The VS Code editor](0025-vscode-editor.stanza.md) |
| [0086](0086-review-comments-in-the-editor.stanza.md) | vscode | Review comments in the editor: placing threads and resolving them. |  |
| [0091](0091-style-editor-cover.stanza.md) | vscode | Style editor: the cover and the title block (the whole block written again, \`setBlock\`). | [The style editor, page templates](0051-style-editor-page-templates.stanza.md) |
| [0096](0096-style-editor-grids.stanza.md) | vscode | Style editor: grids of the cover, header and footer, and the Page layout tab. | [The style editor, cover and title block](0091-style-editor-cover.stanza.md), [Cover columns and areas](0092-cover-columns-and-areas.stanza.md), [Header and footer grids](0095-header-and-footer-grids.stanza.md) |
| [0100](0100-cover-presets.stanza.md) | vscode | Style editor: cover presets to start from. | [The style editor, cover and title block](0091-style-editor-cover.stanza.md), [Editing grids in the style editor](0096-style-editor-grids.stanza.md) |
| [0105](0105-document-editor-layout.stanza.md) | vscode, editor | The layout of the document editor: top bar, path bar, inspector, review markers (read first for the editor around the page). | [Editor toolbar and keys](0027-editor-toolbar-and-keys.stanza.md), [The style at the cursor, in the document editor](0054-style-at-the-cursor.stanza.md), [One line for the state and the style, and Edit style at the style](0055-style-line-and-edit-style-target.stanza.md), [Document properties](0080-document-properties.stanza.md), [Review comments in the editor](0086-review-comments-in-the-editor.stanza.md) |
| [0106](0106-zoom-in-the-status-bar.stanza.md) | vscode | Document view: zoom in the status bar with Fit width, and always the sheet. | [The paper look in the editor](0028-paper-look.stanza.md), [The document editor's layout](0105-document-editor-layout.stanza.md) |
| [0107](0107-style-editor-layout.stanza.md) | vscode | The layout of the style editor: its views, the samples of every style, the marks grid and one inspector (read first for the style editor). | [Style choice and allowing a mark in a style](0026-style-choice-and-variants.stanza.md), [The style editor, shell](0036-style-editor-shell.stanza.md), [The style editor, paragraph panel](0037-style-editor-paragraph-panel.stanza.md), [The style editor, groups by family](0038-style-editor-groups-by-family.stanza.md), [The style editor, character styles](0039-style-editor-character-styles.stanza.md), [The style editor, table styles](0040-style-editor-table-styles.stanza.md), [The style editor, collapsible groups](0041-style-editor-collapsible-groups.stanza.md), [The style editor, theme](0050-style-editor-theme.stanza.md), [The style editor, adding and deleting styles](0053-style-editor-add-delete.stanza.md), [Style editor, token pickers](0066-style-editor-token-pickers.stanza.md), [Style editor, link to the token](0067-style-editor-link-to-token.stanza.md) |
| [0114](0114-the-data-editor.stanza.md) | vscode, project | The data editor: a custom editor for the data part of \`stanza.yaml\`. |  |
| [0116](0116-panels-fold-from-their-own-header.stanza.md) | vscode | Panels fold from their own header, in all three editors. | [The document editor's layout](0105-document-editor-layout.stanza.md), [The data editor](0114-the-data-editor.stanza.md) |
| [0127](0127-records-set-up-from-the-document.stanza.md) | format, editor, vscode | Create data set on a heading and Add field on a field line write stanza.yaml from the document editor. | [The data editor](0114-the-data-editor.stanza.md), [Records in sections](0118-records-in-sections.stanza.md) |
| [0143](0143-title-matter-written-on-the-page.stanza.md) | core, editor, vscode | The title block and the cover in the document editor are edited in place: each token that names a property of the document is a field; hints move typed title matter into the properties. | [Document properties](0080-document-properties.stanza.md), [Title block](0090-title-block.stanza.md), [Inline hints](0132-inline-hints.stanza.md) |
| [0145](0145-a-table-becomes-data-from-its-columns.stanza.md) | core, format, editor, vscode | The column menu of a plain table makes it a table of a record type with defaults, or Create data set with questions; Stanza's own key column is hidden in the editor and the DOCX. | [Record types, keys and the catalogue](0108-record-types-keys-and-the-catalogue.stanza.md), [Records set up from the document](0127-records-set-up-from-the-document.stanza.md), [Hints that open the Properties tab](0134-hints-that-open-the-properties-tab.stanza.md) |
| [0146](0146-the-words-of-the-document-editor-for-dat.stanza.md) | core, editor, vscode | The document editor names data in the author's words (principle 19 of \`ux-principles\`): properties, columns, rows, types such as Checkbox and Link to, an ID for a key and a bookmark for a block's ID; the data editor keeps the model's words. | [Records set up from the document](0127-records-set-up-from-the-document.stanza.md), [Hints that open the Properties tab](0134-hints-that-open-the-properties-tab.stanza.md), [A table becomes data from its columns](0145-a-table-becomes-data-from-its-columns.stanza.md) |
