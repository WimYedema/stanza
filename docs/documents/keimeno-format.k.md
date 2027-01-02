---
keimeno-format: 1
title: "The Keimeno format"
---

<!-- keimeno: #etfraeys1e -->
# The Keimeno format

Keimeno is the format of the files that Stanza reads and writes: documents in a dialect of Markdown, a stylesheet, and a project file that ties them together. This document describes the format, for someone who writes a file by hand and for a tool that reads or writes one. It says what the files hold, not how Stanza shows them.

The decisions behind it are in the ADRs, and ADR 0208 says why the format has a name of its own. Where an ADR says something else than this document, this document has the format as it is now.

The examples are tests. All right examples together are one project, which has no errors or warnings, and the documents among them are in canonical form. A wrong example follows a line with the code that it is reported with. Examples are kept short, so most leave out the front matter of their document.

<!-- keimeno: #n4kgm7mp84 -->
## The files of a project

A project is a folder with a file `keimeno.yaml`. Everything else has a path relative to that folder, written with `/` and without `..`.

<!-- keimeno: #g2asyhzcnr -->
| File | Holds |
| --- | --- |
| `keimeno.yaml` | The project: its stylesheet, its defaults, and its types and data |
| `*.k.md` | One document each, in any folder |
| The stylesheet | All looks, at the path that `keimeno.yaml` names |
| `types/<name>.yaml` | One record type each, in place of an entry in `keimeno.yaml` |
| Data files | Records in CSV, JSON or YAML, at the paths that `keimeno.yaml` names |
| Images | PNG or JPEG, at the paths that documents and the stylesheet name |
| `assets/diagrams/` | The drawn pictures of the diagrams, which Stanza writes |
| `keimeno-baseline.yaml` | The findings that the project accepts, which Stanza writes |

All text is UTF-8. A reader takes line ends of Windows and a byte order mark; a writer uses a single line feed and no mark.

A name that an author makes up, such as that of a style, a field, a record type or a set of data, is in kebab-case: lowercase letters, digits and single hyphens, starting with a letter.

<!-- keimeno: #46tqjnzrkd -->
### Format numbers

Each document, `keimeno.yaml` and the stylesheet says which version of the format it needs, as `keimeno-format`. A file has the lowest number that covers what is in it, so an older reader can open every file that it understands.

<!-- keimeno: #szzfpgg7ch -->
| File | Number | When |
| --- | --- | --- |
| A document | 1 | Always, unless a line below applies |
| A document | 2 | It has a figure, a diagram or a reference that shows a number |
| A document | 3 | It has records under a heading, or a reference that shows a property |
| A document | 4 | It has an author comment |
| `keimeno.yaml` | 1 | Always; the files in `types/` have no number and count with it |
| The stylesheet | 1 | Always |

A reader that meets a higher number than it knows says that the file needs a newer program, reports nothing else about it, and does not write it. A new feature of the format raises the number of the files that use it.

Wrong, reported as `newer-format`:

```markdown
---
keimeno-format: 99
title: "From the future"
---

Text.
```

<!-- keimeno: #nctkqe0vk7 -->
## A document

A document is a text file in GitHub Flavored Markdown, with front matter in YAML. What Markdown has no word for is in HTML comments, in fenced blocks whose language starts with `keimeno-`, and in links that start with `keimeno:`. Any Markdown viewer shows the file as a readable text.

A document holds content and the names of styles. It never holds a font, a size, a color or a space.

```markdown
---
keimeno-format: 1
title: "Maintenance of the pumps"
authors:
  - "J. Example"
  - "A. Sample"
classification: "Internal"
page-template: "page"
reviewed-by:
  - "B. Tester"
site: "North"
---

<!-- keimeno: #4h8n2c6w0t -->
# Maintenance of the pumps

Check each pump *before* the winter.
```

<!-- keimeno: #3c5bnbp1gm -->
### Front matter

The file starts with a line `---`, and the front matter ends at the next such line. Each key has a text or a list of texts: `no`, `2027-01-02` and `1.0` are texts too.

<!-- keimeno: #fg8chf1jet -->
| Key | Holds |
| --- | --- |
| `keimeno-format` | The format number, a whole number; the one key that is always there |
| `title` | The title of the document |
| `authors` | A list of names |
| `classification` | Who may read the document |
| `reviews` | In a file with the comments of a review: the path of the document that was reviewed |
| `type` | The name of a document type of the project |

Any other key is a field of the project, with a kebab-case name. Three of these have a meaning of their own: `page-template` names a page template of the stylesheet, `version` is the version of the document, and `holds: "terms"` makes it the document with the terms of the project, which is checked and never built.

In canonical form the keys are in the order of the table and the other keys follow by name. Each text is in double quotes, a list has one item a line, and an empty list is `[]`.

Wrong, reported as `front-matter-invalid-key`:

```markdown
---
keimeno-format: 1
title: "Notes"
Site_Name: "North"
---

Text.
```

Wrong, reported as `front-matter-missing` and `break-at-edge`, since a lone `---` is a break:

```markdown
---
title: "No end line"

Text.
```

<!-- keimeno: #e5dhc9d2f4 -->
### Annotations

An annotation says what Markdown cannot say about a block. It is a comment on the line before the block, with no blank line between them in canonical form.

```markdown
<!-- keimeno: #7k3m9p2qxz .intro -->
This paragraph has an ID and a style.
```

Its parts are separated by spaces. `#` and ten characters is the ID of the block, and `.` and a name is its style. The others are:

<!-- keimeno: #1f7q7ka1m4 -->
| Key | On | Holds |
| --- | --- | --- |
| `type` | table | The record type of the rows, which makes each row a record |
| `records` | heading | The record type of the headings one level below, which makes each a record |
| `set` | table, heading | The name of the set of data that the records are in |
| `title` | heading | With `records`: the field that the headings hold, when it is not `title` |
| `body` | heading | With `records`: the field that holds the text under each heading |
| `form` | table | The record type of a form, which is one record |
| `widths` | table | A positive number for each column, as shares of the width: `"30 70"` |
| `align` | table | A word for each column: `left`, `center`, `right`, or `-` for that of the style |
| `fill` | table | A word for each column: `by-hand` for space to write in on paper, or `-` |
| `group-rows` | table | Alone, without a value: a row with text in its first cell only heads a group |
| `footer-row` | table | Alone, without a value: the last row is a footer |
| `size` | figure | `half` of the text width; without it a figure has the full width |
| `decorative` | figure | `"true"` for a picture that says nothing, which needs no alt text |
| `alt` | diagram | What the diagram shows, in words |
| `suppress` | any block | Checks that do not count here, each with its reason: `"code: reason; code: reason"` |
| `written` | table | Alone, without a value: the table holds the rows of the view before it |

A value is in double quotes. In `alt` and `suppress`, `&`, `"`, `<` and `>` are written as `&amp;`, `&quot;`, `&lt;` and `&gt;`. In canonical form `written` is first, then the ID and the style, and then the others in the order of the table. An annotation with nothing in it is not written.

Wrong, reported as `annotation-unknown-key`:

```markdown
<!-- keimeno: color="red" -->
This paragraph wants to be red.
```

<!-- keimeno: #1nk170kes3 -->
### Author comments

Any other comment on lines of its own is an author comment: a note for the next author of the document, that no reader of an output sees. It is in no Word document, and not in the source that goes with one.

```markdown
---
keimeno-format: 4
title: "Replacing a valve"
---

<!-- The workshop reads this on a phone. Keep the steps short. -->

Close the supply before you start.

<!-- Legal asked for these words. -->
<!--
The pressure is that of the new pumps.
The old ones had 25 bar.
-->
<!-- keimeno: .intro -->
The pressure is at most 35 bar.

<!-- Next year: the spare parts. -->
```

It belongs to the block after it, with no blank line between them in canonical form, and above the annotation of that block when it has one. It moves, is copied and is deleted with its block. One above the first block is about the document, and one after the last block is at the end of it; a blank line sets these apart.

Its text is plain, on one line with the marks of the comment or on lines of its own between them. It cannot have `-->` in it, which is written `-- >`. A comment cannot start with `keimeno:`, which makes an annotation, or with `stanza:` or `phrase:`, which made one before the format had this name.

It stands only between the blocks of a document. Other HTML is not part of the format.

Wrong, reported as `html-unsupported`:

```markdown
- Close the supply.

  <!-- Which supply? -->
```

Wrong, reported as `html-unsupported`:

```markdown
<div>Text.</div>
```

<!-- keimeno: #7q72868sc8 -->
### IDs

An ID is ten characters, each a digit or a lowercase letter other than `i`, `l`, `o` and `u`. It is made at random, and is unique in the whole project.

A heading, a figure and a table have an ID. Another block may have one. An ID belongs to its block for good: it stays when the block is moved, also to another document, and when its text or its kind changes. An ID of a block that is gone is not used again.

Wrong, reported as `annotation-invalid-id` and `missing-id`:

```markdown
<!-- keimeno: #pumps -->
# Pumps
```

Wrong, reported as `missing-id`:

```markdown
# Pumps

Text.
```

<!-- keimeno: #fx645ctftr -->
## Blocks

<!-- keimeno: #eb9ej0eq0y -->
| Block | Written as | Style when none is named |
| --- | --- | --- |
| Heading | `#` to `######` | `heading-1` to `heading-6`; that of a record `record-heading` |
| Paragraph | Lines of text | `body` |
| Bulleted list | `-` | `list-bulleted` |
| Numbered list | `1.` | `list-numbered` |
| Code | A fence of three backticks | `code` |
| Figure | `![alt text](path)`, alone | `figure` |
| Diagram | A fence `mermaid` | `figure` |
| Table | A pipe table, or a fence `keimeno-table` | `table`, a table style |
| Break | `***` | `break`, a break style |
| Note | `> [!NOTE]` | The note style of its kind |
| Contents | A fence `keimeno-toc` | None |
| View | A fence `keimeno-view` | `table`, a table style |

There are no block quotes, other than notes, and no blocks of HTML. A Markdown construct that is not in this document is reported, and not read as something else.

Wrong, reported as `unknown-keimeno-kind`:

````markdown
```keimeno-gallery
pumps
```
````

<!-- keimeno: #npc13t9jaj -->
### Headings, paragraphs and lists

A heading stands at the top level, and its number comes from the stylesheet, so it is not typed. Lines of a paragraph that follow each other are one paragraph, with a space where a line ends. An item of a list holds paragraphs, lists, code and tables. A numbered list starts at 1.

```markdown
<!-- keimeno: #9w2e5r8t1y -->
# Before you start

- Close the valve.
- Tell the operator:
  1. which pump stops;
  1. for how long.
```

A break, `***`, separates two parts of a text where a heading says too much. It has something on both sides and is not next to a heading. Space between paragraphs comes from the stylesheet, so there are no empty paragraphs.

```markdown
The pump stopped at noon.

***

A week later it ran again.
```

Wrong, reported as `break-at-edge`:

```markdown
The pump stopped at noon.

***
```

<!-- keimeno: #gbqj9wgf4v -->
### Code

The first word after the fence is the language; nothing may follow it. The text between the fences is kept as it is.

````markdown
```json
{ "pump": "P-101" }
```
````

<!-- keimeno: #0xt2rtfsph -->
### Notes

A note is set apart from the text in a frame. It is written as an alert of GitHub, with one of the kinds `NOTE`, `TIP`, `IMPORTANT`, `WARNING` and `CAUTION`. It holds paragraphs and lists, which have no annotations of their own.

```markdown
> [!WARNING]
> The pump starts by itself.
> - Lock the switch.
> - Hang the tag.
```

Wrong, reported as `blockquote-unsupported`:

```markdown
> A quotation is no note.
```

<!-- keimeno: #yp7w1er1q3 -->
### Figures and diagrams

A figure is an image alone in a paragraph at the top level. The path is relative to the document, and the text in brackets says what the picture shows, for someone who cannot see it.

A diagram is a figure too: a fence `mermaid` with the source in Mermaid, which has its words in `alt`. Fonts and colors come from the stylesheet; the diagram sets no theme. Its drawn picture is in `assets/diagrams/`.

A caption is the paragraph after a figure, a table or a view, in the style `caption`. The label and the number before it, as in "Figure 1", come from the stylesheet. A caption has no ID: what is referred to is the figure.

```markdown
<!-- keimeno: #2b5d8f1h4k size="half" -->
![A pump with its valve on the left](../assets/pump.png)

<!-- keimeno: .caption -->
The pump and its valve.

See ![figure](keimeno:number:2b5d8f1h4k) for the valve.
```

Wrong, reported as `figure-alt-missing`:

```markdown
<!-- keimeno: #3c6f9j2m5p -->
![](../assets/pump.png)
```

Wrong, reported as `caption-without-block`:

```markdown
Text.

<!-- keimeno: .caption -->
A caption of nothing.
```

<!-- keimeno: #wgwvw70sm9 -->
### Tables

A table whose cells hold one line of text each is a pipe table. Its first row is the header. The separator row is always `---`; alignment is in the annotation.

```markdown
<!-- keimeno: #6p9s2v5y8a widths="40 30 30" align="- right -" group-rows footer-row -->
| Part | Hours | Done by |
| --- | --- | --- |
| Pump |  |  |
| Seal | 2 | Mechanic |
| Bearing | 3 | Mechanic |
| Total | 5 |  |
```

A table with more in a cell is a fence `keimeno-table`. Its body is a bulleted list of rows, and each row is a bulleted list of cells. A cell holds paragraphs and lists, and an empty cell is a lone `-`. Every row has as many cells as the header.

````markdown
<!-- keimeno: #8c1f4j7n0r -->
```keimeno-table
- - Step
  - What to do
- - Stop
  - Close the valve.

    Then wait for:
    - the light;
    - the bell.
- - Start
  -
```
````

Wrong, reported as `table-ragged-row`:

````markdown
<!-- keimeno: #5e8h1m4q7t -->
```keimeno-table
- - Step
  - What to do
- - Stop
```
````

<!-- keimeno: #4ec9gtn8py -->
### Contents

A fence `keimeno-toc` is a list that is made from the document. Its body is one line or none: `depth: 2` for the headings down to a level from 1 to 6, which is 3 without it, or `of: figures`, `of: tables` or `of: terms` for a list of the figures, the tables or the terms that the document uses.

````markdown
```keimeno-toc
depth: 2
```

<!-- keimeno: #0t3w6z9c2f -->
# Pumps

Text.
````

Wrong, reported as `invalid-toc-options`:

````markdown
```keimeno-toc
depth: all
```

<!-- keimeno: #1v4x7b0d3g -->
# Pumps

Text.
````

<!-- keimeno: #4t8bkj951k -->
## Text

<!-- keimeno: #x16vytyhtq -->
| Mark | Written as |
| --- | --- |
| Emphasis | `*text*` |
| Strong | `**text**` |
| Code | `` `text` `` |
| Link | `[text](address)` |
| Subscript | `<sub>text</sub>` |
| Superscript | `<sup>text</sup>` |
| Character style | `<span class="name">text</span>` |

```markdown
A *new* **seal** of 20 cm<sup>2</sup> keeps the CO<sub>2</sub> in. Type `reset` to start, and <span class="marker">call the operator</span>.
```

Where `*` would be read wrongly because of the letters next to it, a paragraph has `<em>` and `<strong>` in its place. A character style is one of the stylesheet. Text is subscript or superscript, not one inside the other. There is no other HTML in text, no image in text, and no line break inside a paragraph.

A paragraph style says which of the marks emphasis, strong, code and link it offers, and a document uses no other in that style. Subscript, superscript and character styles are always allowed.

Wrong, reported as `inline-html-unsupported`:

```markdown
A <font color="red">red</font> light.
```

Wrong, reported as `hard-break-unsupported`:

```markdown
One line,\
and another.
```

Wrong, reported as `mark-not-allowed`:

```markdown
<!-- keimeno: #2w5y8c1e4h -->
# Strong in a **heading**
```

Wrong, reported as `unknown-style`:

```markdown
A <span class="shouting">loud</span> word.
```

<!-- keimeno: #68r27ex6pv -->
### Links and references

A link goes to a web address, to a mail address with `mailto:`, or to an address of a scheme of the project, such as `ticket://42`. Words in square brackets without an address are only words.

A reference is a link to a block of the project, by its ID:

<!-- keimeno: #tbwna4311r -->
| Written as | Goes to |
| --- | --- |
| `[text](#<ID>)` | The block with that ID |
| `[text](other.k.md#<ID>)` | The same; the file is a hint for a reader, and the ID decides |
| `[text](#<ID>/<key>)` | The row with that key in a table of records |
| `[text](other.k.md)` | A document, by its path from this one |

A reference can also show a text that the program fills in. It is written as an image, so that a viewer shows the words in brackets:

<!-- keimeno: #55whzsqh7k -->
| Written as | Shows |
| --- | --- |
| `![figure](keimeno:number:<ID>)` | The label and number of a figure or table in this document, or the number of a heading |
| `![title](keimeno:title:<ID>)` | The text of a heading or caption, or the title of a record |
| `![owner](keimeno:field:owner:<ID>)` | The field `owner` of a record; a row is `<ID>/<key>` |
| `![title](keimeno:title)` | The title of this document; `authors` and `classification` work the same |
| `![site](keimeno:field:site)` | The field `site` of this document |

```markdown
---
keimeno-format: 3
title: "Where to look"
site: "North"
---

This is ![title](keimeno:title) for site ![site](keimeno:field:site). Start with [the first steps](#9w2e5r8t1y), and read [the ticket](ticket://42) or [the manual](https://example.com/manual).
```

Wrong, reported as `broken-reference`:

```markdown
See [the steps](#zzzzzzzzzz).
```

Wrong, reported as `unknown-link-scheme`:

```markdown
See [the ticket](issue://42).
```

<!-- keimeno: #yjfnx59nj7 -->
## Data

Data are records of a record type, such as risks or requirements. A set of records is in one place, and views show it in documents. The types and the sets are in `keimeno.yaml`.

<!-- keimeno: #jy7sjvev72 -->
### Records in a table

A table with `type` in its annotation holds a record in each row. Its header has the names or the labels of the fields, in any order. `set` names the set of data.

In `documents/risks.k.md`:

```markdown
<!-- keimeno: #4x7a0d3g6k type="risk" set="risks" -->
| ID | Description | Impact | Measures |
| --- | --- | --- | --- |
| R-1 | The seal leaks | High | inspect, replace |
| R-2 | The motor stops | Low |  |
```

A table of a type that has no key field has a column `key`, with an ID for each row that Stanza writes.

A value is written the same way everywhere, whatever the language of the document:

<!-- keimeno: #qz47p75gm1 -->
| Type | Written as |
| --- | --- |
| `text` | One line of text |
| `rich-text` | Paragraphs and lists, in Markdown |
| `number` | Digits, with a point for the decimals and no unit: `-1250.5` |
| `choice` | One of the values of the field, as written there |
| `date` | `2027-01-31`, or a month `2027-01` where the field allows it |
| `yes-no` | `yes` or `no` |
| `reference` | The key of a record of the type that it refers to |
| `list` | The values with a comma between them |

Wrong, reported as `value-not-allowed`:

```markdown
<!-- keimeno: #5y8b1e4h7m type="risk" -->
| ID | Description | Impact |
| --- | --- | --- |
| R-9 | The roof leaks | Enormous |
```

<!-- keimeno: #m4v62hhrhh -->
### Records in sections

A heading with `records` makes each heading one level below it a record. Its heading is the title. A list of `name: value` lines comes first, with the names of the fields, and the text after the list is the field that `body` names.

```markdown
<!-- keimeno: #1q4t7w0z3c records="action" set="actions" body="notes" -->
# Actions

<!-- keimeno: #6v9y2b5d8g -->
## Order a seal

- due: 2027-03-01
- risk: R-1

Ask for the long one.

<!-- keimeno: #7w0z3c6f9j -->
## Clean the filter

- due: 2027-04-01
```

A document type can say the same of all its documents, with `records`. Then the heading above has no annotation, and a heading can start with the key of its record, as in `## R-3: The valve sticks`.

Wrong, reported as `record-field-unknown`:

```markdown
<!-- keimeno: #2r5v8x1a4d records="action" -->
# More actions

<!-- keimeno: #3s6w9y2b5e -->
## Paint the wall

- due: 2027-05-01
- colour: green
```

<!-- keimeno: #zj08z7td47 -->
### Forms

A table with `form` in its annotation is one record: two columns, with a row for each field, its label first. The header row is the first field.

```markdown
<!-- keimeno: #8x1a4d7g0k form="visit" -->
| Date | 2027-02-01 |
| --- | --- |
| Visitor | A. Sample |
| Passed | yes |
```

<!-- keimeno: #fab620eg17 -->
### Views

A fence `keimeno-view` shows records of a set. Its body is YAML:

<!-- keimeno: #26a0cwkj2e -->
| Key | Holds |
| --- | --- |
| `data` | The name of the set; always there |
| `layout` | `grid`, which is the default: a row for each record; or `key-value`: one record, a row for each field |
| `fields` | The fields to show, in order; all of them without it |
| `filter` | Fields with the value, or a list of values, that a record must have: `{ impact: High }` |
| `group` | A field to group the rows by, or a mapping of `by`, the field, and `as`, which is `rows` or `cells` |
| `sort` | A list of fields; `-` before a name turns the order round |
| `key` | For `key-value`: the key of the record |
| `written` | `false` when the rows are not written into the file |

Unless `written` is `false`, the rows are in the file as well, right after the view, as a table with `written` in its annotation. So a viewer that knows nothing of views shows them. Stanza writes that table; it is not edited, and is not a block of its own.

````markdown
```keimeno-view
data: risks
fields: [id, description]
filter: { impact: High }
```

<!-- keimeno: written -->
| ID | Description |
| --- | --- |
| [R-1](risks.k.md#4x7a0d3g6k/R-1) | The seal leaks |
````

Wrong, reported as `invalid-view`:

````markdown
```keimeno-view
data: risks
layout: cards
```
````

<!-- keimeno: #cg99yqg50w -->
### Data files

A set can come from a file in CSV, JSON or YAML. In CSV the first line has the names or labels of the fields; in JSON and YAML the records are a list of mappings. Stanza writes such a file only when the set says `owned: true`.

In `data/owners.csv`:

```csv
name,mail
Maintenance,maintenance@example.com
Operations,operations@example.com
```

<!-- keimeno: #0zfgxn80e7 -->
## The project file

`keimeno.yaml` is YAML. A key that is not in this section is an error. In the examples below each part is a part of the same file.

In `keimeno.yaml`:

```yaml
keimeno-format: 1
title: 'Pump station'
stylesheet: styles/default.yaml
defaults:
  authors: ['J. Example']
  page-template: page
metadata-fields:
  site: { type: string, label: 'Site' }
  reviewed-by: { type: list }
link-schemes:
  ticket: 'https://example.com/tickets/{id}'
```

<!-- keimeno: #trkqeh7bd8 -->
| Key | Holds |
| --- | --- |
| `keimeno-format` | The format number |
| `title` | The title of the project |
| `stylesheet` | The path of the stylesheet; always there |
| `defaults` | Values for documents that have none of their own: `classification`, `authors` and `page-template` |
| `metadata-fields` | The fields that the front matter of documents may have |
| `documents` | The documents in order: paths, and groups with a title, `group`, and their `items` |
| `link-schemes` | Names of address schemes, each with a web address in which `{id}` stands for the rest of the link |
| `review-protection` | What a reviewer can do in an exported file: `comments` or `none` |
| `review-folder` | The address in the browser of the folder where documents go for review, starting with `https://` |
| `record-types` | The record types, by name |
| `data` | The sets of data, by name |
| `document-types` | The document types, by name |
| `checks` | The level of a check, by its code: `error`, `warning`, `info` or `off` |
| `terms` | The name of the set with the terms of the project |

A field in `metadata-fields` has a `type`, which is `string` or `list`, and may have `required` and a `label`. Without `metadata-fields` any field is allowed. Without `documents` the documents are in the order of their paths.

Wrong in `keimeno.yaml`, reported as `unknown-property`:

```yaml
language: nl
```

<!-- keimeno: #xm60vrzx5h -->
### Record types

In `keimeno.yaml`:

```yaml
record-types:
  risk:
    label: 'Risk'
    key: id
    shows: description
    fields:
      id: { label: 'ID', type: text, sequence: 'R-0', required: true }
      description: { type: text, required: true }
      impact: { type: choice, values: [Low, High], styles: { High: critical } }
      cost: { type: number, unit: '€', decimals: 2 }
      measures: { type: list, of: text }
  action:
    fields:
      title: { type: text, required: true }
      due: { type: date, month: true }
      risk: { type: reference, to: risk }
      notes: { type: rich-text }
  owner:
    key: name
    fields:
      name: { type: text }
      mail: { type: text }
```

<!-- keimeno: #x4ybkaj2jv -->
| Key | Holds |
| --- | --- |
| `label` | What people read; the name with a capital without it |
| `key` | The field that tells the records apart; without it Stanza gives each record an ID |
| `shows` | The field that a reference to a record shows; its title without it |
| `fields` | The fields, by name, in the order of the columns |

A field has these keys:

<!-- keimeno: #pjxp1802tc -->
| Key | For | Holds |
| --- | --- | --- |
| `label` | all | What people read |
| `type` | all | One of the types of the table in "Records in a table" |
| `required` | all | `true` when every record must have a value |
| `sequence` | `text` | On the key: how the next key is made, a prefix and zeros, as in `'R-0'` |
| `unit` | `number` | The unit that the values are in |
| `decimals` | `number` | How many decimals are shown |
| `values` | `choice` | The values |
| `styles` | `choice` | A cell style for a value |
| `month` | `date` | `true` when a month without a day is allowed |
| `to` | `reference` | The record type that it refers to |
| `of` | `list` | The type of each value, with the keys of that type beside it |

A record type can also be a file of its own, whose name is the name of the type. It holds what an entry of `record-types` holds.

In `types/visit.yaml`:

```yaml
label: 'Visit'
fields:
  date: { type: date }
  visitor: { type: text }
  passed: { type: yes-no }
```

<!-- keimeno: #4tba1s70ve -->
### Sets of data

In `keimeno.yaml`:

```yaml
data:
  owners: { source: data/owners.csv, type: owner, read: { delimiter: ',' } }
```

A table or a heading that names its `set` in a document needs no entry here. An entry has one of `source`, `documents` and `sections`.

<!-- keimeno: #bjbsy9c2s6 -->
| Key | Holds |
| --- | --- |
| `source` | The path of a data file, or that of a document with `#` and the ID of a table |
| `documents` | A document type: each document of the type is a record, from its front matter |
| `sections` | A document type or a list of them: their records in sections, in one set |
| `type` | The record type of a file |
| `read` | For CSV: the `delimiter`, which is `,` without it, and the `decimal` mark, which is `.` |
| `records` | For JSON and YAML: the key of the list of records in a file that holds more |
| `owned` | `true` when Stanza may write the file |

<!-- keimeno: #3da0pyagty -->
### Document types

In `keimeno.yaml`:

```yaml
document-types:
  report:
    sections:
      - { heading: 'Summary', level: 1, content: text }
      - { heading: 'Details', level: 1, required: false, content: [text, figure, { table: risk }] }
```

<!-- keimeno: #q5traz3h7g -->
| Key | Holds |
| --- | --- |
| `record` | The record type of the front matter |
| `records` | Which headings are records: a mapping of `type`, `level`, `body`, `group` and `heading` |
| `file-name` | How a new file is named, with fields in braces |
| `sections` | The sections that the document has, in order |

In `records`, `heading` is the pattern of a heading with a key, such as `'{number}: {title}'`, and `group` has the `level` of a heading above the records and the `field` that it fills. A section has a `heading`, a `level`, which is 2 without it, `required`, which is `true` without it, and `content`: `text`, `table`, `code`, `figure`, `{ table: <record type> }`, `{ form: <record type> }` or a list of these.

```markdown
---
keimeno-format: 1
title: "Report of January"
type: "report"
---

<!-- keimeno: #9y2b5e8h1m -->
# Summary

All pumps ran.
```

Wrong, reported as `missing-section`:

```markdown
---
keimeno-format: 1
title: "Report of February"
type: "report"
---

<!-- keimeno: #0z3c6f9j2n -->
# Details

Two pumps stopped.
```

<!-- keimeno: #nsjxsbzk52 -->
### Terms

The set that `terms` names holds the words that the project defines. Its record type has a text field `term`, a field `definition` of rich text, and may have `forms`, a list of other forms of the term. A use of a term is a reference to its record, and `of: terms` in a `keimeno-toc` lists the terms that a document uses.

<!-- keimeno: #typn3y1ydv -->
### The baseline

`keimeno-baseline.yaml` is written by Stanza. For each file it has the codes of the findings that the project accepts, with a `count`, or the `ids` of the blocks, and a `reason`.

<!-- keimeno: #6hagac0swa -->
## The stylesheet

The stylesheet has all looks, by name. Lengths are in points. A color is `'#RRGGBB'`, in quotes since `#` starts a comment in YAML, or the name of a color in `tokens`. A font is the name of a font in `tokens`, or a list of families of which the first one that is there is used.

In `styles/default.yaml`:

```yaml
keimeno-format: 1
tokens:
  colors:
    ink: '#1F2937'
    line: '#9CA3AF'
    alert: '#B91C1C'
    pale: '#FEF2F2'
  fonts:
    text: ['Calibri', 'Arial']
    code: ['Consolas', 'Courier New']
paragraph-styles:
  body:
    font: text
    size: 11
    color: ink
    space-after: 6
    line-spacing: { multiple: 1.15 }
    variants:
      strong: { bold: true }
      emphasis: { italic: true }
      code: { font: code }
      link: { underline: true }
  intro: { based-on: body, label: 'Introduction', size: 13 }
  heading-1:
    based-on: body
    size: 18
    bold: true
    numbered: true
    keep-with-next: true
    space-before: 18
    space-after: 6
    variants: { strong: false }
  heading-2: { based-on: heading-1, size: 14 }
  heading-3: { based-on: heading-2, size: 12 }
  heading-4: { based-on: heading-3, size: 11 }
  heading-5: { based-on: heading-4 }
  heading-6: { based-on: heading-5 }
  code: { based-on: body, font: code, size: 10 }
  list-bulleted: { based-on: body, indent-left: 18, first-line-indent: -18 }
  list-numbered: { based-on: list-bulleted }
  table-cell: { based-on: body, space-after: 0 }
  title: { based-on: body, size: 24, bold: true }
  small: { based-on: body, size: 9 }
  toc-1: { based-on: body }
  toc-2: { based-on: toc-1, indent-left: 18 }
  toc-3: { based-on: toc-2, indent-left: 36 }
character-styles:
  marker: { bold: true, color: alert }
table-styles:
  table:
    cell-style: table-cell
    cell-padding: 4
    border:
      outer: { width: 0.75, color: line }
      inside-horizontal: { width: 0.5, color: line }
    header-row: { bold: true, repeat: true }
```

<!-- keimeno: #nsa60c02m0 -->
| Key | Holds |
| --- | --- |
| `keimeno-format` | The format number |
| `tokens` | The `colors` and `fonts`, by name |
| `paragraph-styles` | The styles of headings, paragraphs, lists, code, figures, captions and cells |
| `character-styles` | The styles of words in a text |
| `table-styles` | The styles of tables and views |
| `break-styles` | The looks of a break |
| `note-styles` | The frames of notes: `note`, `tip`, `important`, `warning` and `caution` |
| `cell-styles` | The looks of a cell with a certain value |
| `record-fields` | How the fields of a record in a section are drawn: a paragraph `style`, and a character style for the `label` |
| `page-templates` | Pages, with their margins, header, footer and cover |
| `table-of-contents` | `page-numbers`: whether lists of contents have them |
| `captions` | For `figure` and `table` the `label`, the `separator` after the number and the `position`, `above` or `below`; and `reference-case`, `sentence` or `label` |
| `headings` | The words for a numbered heading that an author types: `chapter` and `section` |
| `diagrams` | The `colors` of diagrams: `fill`, `fill-alt`, `border`, `line` and `text` |
| `values` | How views write values |

<!-- keimeno: #tvqbbtc3vc -->
### Styles

A style takes what it does not say from the one that `based-on` names, of the same kind. `label` is the name that people see, and `suppress` has codes of checks with the reason why they do not count for this style.

<!-- keimeno: #ehx3p47ygp -->
| Key | In | Holds |
| --- | --- | --- |
| `based-on` | every style | A style of the same kind |
| `label` | every style | The name that people see |
| `suppress` | every style | Codes of checks, each with a reason |
| `font` | text | A font |
| `size` | text | A number of points |
| `bold` | text | `true` or `false` |
| `italic` | text | `true` or `false` |
| `underline` | text | `true` or `false` |
| `capitals` | text | `all`, `small` or `none` |
| `color` | text, a line | A color |
| `highlight` | text | The color behind the letters |
| `space-before` | paragraph | Points above it |
| `space-after` | paragraph, table, note | Points below it |
| `space-between-same` | paragraph | `false` for no space between two paragraphs of this style |
| `indent-left` | paragraph | Points |
| `first-line-indent` | paragraph | Points; below zero for a hanging indent |
| `line-spacing` | paragraph | One of `multiple`, a factor, and `at-least` or `exactly`, in points |
| `alignment` | paragraph | `left`, `center`, `right` or `justify` |
| `keep-with-next` | paragraph | `true` to stay on the page of the next paragraph |
| `keep-together` | paragraph | `true` to stay on one page |
| `page-break-before` | paragraph | `true` to start a page |
| `background` | paragraph, note, cell, row | A color |
| `numbered` | paragraph | `true` for a heading with a number |
| `variants` | paragraph | The looks of the marks in this style |
| `cell-style` | table | The paragraph style of its cells |
| `border` | table, note | For a table the lines `outer`, `inside-horizontal` and `inside-vertical`; for a note one line |
| `header-row` | table | The look of the header; also `repeat`, to repeat it on each page |
| `group-row` | table | The look of the row above a group |
| `footer-row` | table | The look of a footer |
| `banded-rows` | table | The colors of `odd` and `even` rows |
| `cell-padding` | table | Points between the text and the lines |
| `fill-height` | table | The least height of a row with space to write in |
| `label-width` | table | The width of a column of labels: `auto`, a percentage such as `25%`, or points |
| `paragraph-style` | break, note | The paragraph style of its text |
| `padding` | note | Points between the text and the frame |
| `label-style` | note | The character style of the label |
| `text` | break, cell | For a break the text that is drawn, for a cell a character style |
| `rule` | break | A line that is drawn |

"Text" stands for paragraph and character styles, the variants, and the header, group and footer rows. A line, such as `rule`, is a mapping of a `width` in points and a `color`.

`variants` has a look for each of `strong`, `emphasis`, `code` and `link`, and for `lead-in`, strong words at the start of a paragraph. A mark that is not there is taken from the base. `false` leaves it off, and a mark that no style in the chain has is not allowed.

In `styles/default.yaml`:

```yaml
break-styles:
  break: { text: '* * *' }
note-styles:
  note: { label: 'Note', border: { width: 1, color: line }, padding: 6 }
  warning: { based-on: note, label: 'Warning', background: pale }
cell-styles:
  critical: { background: pale, text: marker }
captions:
  figure: { label: 'Figure', position: below }
values:
  number: { decimal: ',', group: '.' }
  date: 'D-M-YYYY'
```

`values` has `number` with the `decimal` mark and the mark between thousands, `group`; `date`, a pattern of `D` or `DD`, `M` or `MM`, and `YYYY`; `yes-no`, a list of two words; `none`, the word for no value; and `unit`, which is `header` or `value`, for where a column shows its unit.

Wrong in `styles/default.yaml`, reported as `unknown-property`:

```yaml
paragraph-styles:
  aside: { font-size: 12 }
```

Wrong in `styles/default.yaml`, reported as `unknown-base-style`:

```yaml
paragraph-styles:
  aside: { based-on: nowhere }
```

<!-- keimeno: #mzkbptbcvs -->
### Pages

A document has the page template that its `page-template` names, or else the one called `page`.

In `styles/default.yaml`:

```yaml
page-templates:
  page:
    size: A4
    margins: { top: 72, right: 72, bottom: 72, left: 72 }
    header: { style: small, left: '[](keimeno:title)', right: '[](keimeno:field:site)' }
    footer: { style: small, center: '[1](keimeno:page) / [1](keimeno:pages)' }
    title-block:
      - { style: title, text: '[Untitled](keimeno:title)' }
```

<!-- keimeno: #59naj49fx2 -->
| Key | Holds |
| --- | --- |
| `size` | `A4` or `Letter` |
| `margins` | `top`, `right`, `bottom` and `left` |
| `header` | A `style`, the `distance` from the edge, and the texts `left`, `center` and `right`, or a grid |
| `footer` | The same as `header` |
| `cover` | A page before the text: a list of entries, rows or a grid |
| `title-block` | A list of entries above the text on the first page |
| `suppress` | Codes of checks, each with a reason |

A text here can hold values, written as links: `[text when there is none](keimeno:title)`. They are `title`, `authors`, `version`, `date`, `classification` and `field:<name>`, and in a header or footer also `page`, `pages` and `section`.

An entry is a `text` with a paragraph `style`, an `image` with its path and `width`, or a `table` with a `style` and `rows`, each with a `label` and a `value`.

A cover in rows has `rows`, each with a `height`, a `valign` of `top`, `center` or `bottom`, a `background` and its entries as `content`. A height is in points, or a share of what is left, such as `1fr`. A grid has `columns` and `rows` with sizes, `areas`, which are lines with the name of the area in each column or `.` for none, and `area`, which has the `valign`, `background` and `content` of each name. Both may have `margins` of their own and a `background-image`. A header or a footer can be a grid too, with its `style` and `distance`.

In `styles/default.yaml`:

```yaml
page-templates:
  front:
    title-block:
      - { style: title, text: '[Untitled](keimeno:title)' }
    cover:
      margins: { top: 0 }
      columns: [1fr, 2fr]
      rows: [200, 1fr]
      areas: ['. name', 'side name']
      area:
        name: { valign: center, content: [{ style: title, text: '[Untitled](keimeno:title)' }] }
        side: { background: pale }
```

<!-- keimeno: #xrs38ze3he -->
## Canonical form

Each document has one canonical form, and a tool that writes documents writes that. So two versions of a file differ only where the content does, and a file that is read and written again stays the same. A reader takes more than the canonical form: `*` for a bullet, `_text_` for emphasis, a heading with a line under it, or marks for alignment in the separator row of a table.

- The front matter comes first, as described above, and then a blank line. The file ends with one line feed.
- There is one blank line between blocks, and none between an annotation or an author comment and its block.
- A paragraph, an item or a cell is on one line, however long.
- A heading is written with `#`. A bullet is `-` and each numbered item is `1.`. When two lists of one kind follow each other, the second has `*` or `1)`, so that they stay two lists.
- In an item, a list follows its paragraph without a blank line; other blocks have one between them. Items have a blank line between them only when an item has one inside it.
- Marks are opened in the order link, character style, strong, emphasis, subscript, superscript, code. Spaces at the edge of a mark stand outside it, and two neighbouring texts with the same marks are one.
- A character that Markdown would read as something else has a backslash before it, and no other character has one.
- A table whose cells are all one line of text is a pipe table, with one space on each side of a text; any other is a `keimeno-table`. In the document with the terms, every table is a `keimeno-table`.
- A list of records in a table, a form and the written rows of a view are in the same form as other tables.

The YAML files have no canonical form: their comments and layout belong to the author. Stanza changes only the part that it has to.
