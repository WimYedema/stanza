/**
 * The stylesheet of a new project (ADR 0042): a plain look with the styles that the model reserves,
 * the headings numbered, a grid table, and an A4 page with a header, a page number and a title
 * block; a second template, page-cover, adds the classic cover (ADR 0144). It is text so
 * that it can be edited by hand, and its comments say where to start.
 */
export const DEFAULT_STYLESHEET = `keimeno-format: 1

# Colors and fonts are named here once, and the styles below refer to them by name.
tokens:
  colors:
    brand: '#2E75B6'
    heading: '#404040'
    muted: '#7F7F7F'
    rule: '#BFBFBF'
    surface: '#F2F2F2'
    cover-accent: '#1F4E79'
    cover-deep: '#0F2A3F'
    cover-muted: '#5F6B7A'
    cover-light: '#FFFFFF'
    note: '#2E75B6'
    note-surface: '#EAF2FA'
    tip: '#2E8B57'
    tip-surface: '#EAF5EE'
    important: '#7B4FC2'
    important-surface: '#F1ECF9'
    warning: '#C28A1C'
    warning-surface: '#FFF4E0'
    caution: '#C2412D'
    caution-surface: '#FBECE9'
    positive: '#1E6B40'
    positive-surface: '#DDF0E4'
    attention: '#7A5200'
    attention-surface: '#FFEFCC'
    critical: '#9B2C1C'
    critical-surface: '#F9DEDA'
  fonts:
    body: ['Calibri', 'Arial']
    mono: ['Consolas', 'Courier New']

paragraph-styles:
  # Every other paragraph style is based on body.
  body:
    font: body
    size: 11
    space-after: 6
    line-spacing: { multiple: 1.15 }
    variants:
      strong: { bold: true }
      emphasis: { italic: true }
      code: { font: mono, size: 10 }
      link: { color: brand, underline: true }

  heading-1:
    based-on: body
    size: 18
    bold: true
    numbered: true
    color: heading
    space-before: 24
    space-after: 8
    keep-with-next: true
    variants:
      strong: false
      emphasis: { italic: true }

  heading-2:
    based-on: heading-1
    size: 14
    space-before: 16
    space-after: 6

  heading-3:
    based-on: heading-2
    size: 12

  heading-4:
    based-on: heading-3
    italic: true
    # Emphasis in italic text is upright, so that it shows.
    variants:
      emphasis: { italic: false }

  # The levels below look like heading-4: their numbers tell them apart.
  heading-5:
    based-on: heading-4

  heading-6:
    based-on: heading-5

  code:
    based-on: body
    font: mono
    size: 10
    keep-together: true
    background: surface
    variants:
      strong: false
      emphasis: false
      code: false
      link: false

  list-bulleted:
    based-on: body
    space-after: 3
    indent-left: 36
    first-line-indent: -18

  list-numbered:
    based-on: list-bulleted

  table-cell:
    based-on: body
    space-after: 0
    line-spacing: { multiple: 1 }

  header-footer:
    based-on: body
    size: 9
    color: muted
    space-after: 0

  toc-1:
    based-on: body
    space-after: 3

  toc-2:
    based-on: toc-1
    indent-left: 18

  toc-3:
    based-on: toc-1
    indent-left: 36
  # The title block at the top of the first page shows the title and the authors in these.
  title:
    based-on: body
    size: 24
    bold: true
    color: heading
    space-after: 4
    line-spacing: { multiple: 1 }
    keep-with-next: true
  title-meta:
    based-on: body
    color: muted
    space-after: 18
  # The cover of the template page-cover.
  cover-title:
    based-on: body
    size: 30
    bold: true
    color: cover-accent
    space-after: 8
    line-spacing: { multiple: 1 }
  cover-subtitle:
    based-on: body
    size: 15
    color: cover-muted
    space-after: 0
  cover-meta:
    based-on: body
    size: 11
    color: cover-muted
    space-after: 2
  cover-title-centre:
    based-on: cover-title
    alignment: center
  cover-subtitle-centre:
    based-on: cover-subtitle
    alignment: center
  cover-meta-centre:
    based-on: cover-meta
    alignment: center

# A character style marks a few words, for example <span class="marker">like this</span>.
character-styles:
  marker:
    bold: true
    color: brand
  # The text of the cell styles below.
  positive-text:
    label: 'Positive text'
    bold: true
    color: positive
  attention-text:
    label: 'Attention text'
    bold: true
    color: attention
  critical-text:
    label: 'Critical text'
    bold: true
    color: critical

table-styles:
  table:
    label: 'Plain table'
    cell-style: table-cell
    border:
      outer: { width: 0.75, color: rule }
      inside-horizontal: { width: 0.5, color: rule }
    header-row:
      bold: true
      background: surface
      repeat: true
    cell-padding: 4
    space-after: 6

  table-grid:
    label: 'Grid table'
    based-on: table
    border:
      inside-vertical: { width: 0.5, color: rule }

  # A glossary (Contents ▸ Glossary) takes this style: no lines, the terms in bold.
  glossary:
    label: 'Glossary'
    cell-style: table-cell
    header-row:
      bold: true
      repeat: true
    cell-padding: 4
    space-after: 6

# The frames of notes, one per kind (> [!WARNING]); a kind without a style is drawn as note.
note-styles:
  note:
    label: 'Note'
    border: { width: 1, color: note }
    background: note-surface
    padding: 6
    space-after: 6
  tip:
    label: 'Tip'
    based-on: note
    border: { width: 1, color: tip }
    background: tip-surface
  important:
    label: 'Important'
    based-on: note
    border: { width: 1, color: important }
    background: important-surface
  warning:
    label: 'Warning'
    based-on: note
    border: { width: 1, color: warning }
    background: warning-surface
  caution:
    label: 'Caution'
    based-on: note
    border: { width: 1, color: caution }
    background: caution-surface

# The looks of cells by their value. A choice of a record type gives a value one of them:
# styles: { done: positive }.
cell-styles:
  positive:
    label: 'Positive'
    background: positive-surface
    text: positive-text
  attention:
    label: 'Attention'
    background: attention-surface
    text: attention-text
  critical:
    label: 'Critical'
    background: critical-surface
    text: critical-text

# A document chooses its template in its properties: page, or page-cover for a cover page.
page-templates:
  page:
    size: A4
    margins: { top: 72, right: 72, bottom: 72, left: 72 }
    header:
      style: header-footer
      left: '[](keimeno:title)'
    footer:
      style: header-footer
      right: 'Page [1](keimeno:page) of [1](keimeno:pages)'
    title-block:
      - style: title
        text: '[Untitled](keimeno:title)'
      - style: title-meta
        text: '[](keimeno:authors)'
  page-cover:
    size: A4
    margins: { top: 72, right: 72, bottom: 72, left: 72 }
    header:
      style: header-footer
      left: '[](keimeno:title)'
    footer:
      style: header-footer
      right: 'Page [1](keimeno:page) of [1](keimeno:pages)'
    title-block:
      - style: title
        text: '[Untitled](keimeno:title)'
      - style: title-meta
        text: '[](keimeno:authors)'
    cover:
      rows:
        - height: 1fr
        - height: 2fr
          content:
            - style: cover-title-centre
              text: '[Untitled](keimeno:title)'
            - style: cover-subtitle-centre
              text: '[](keimeno:field:subtitle)'
        - height: 2fr
          content:
            - style: cover-meta-centre
              text: '[](keimeno:authors)'
        - height: 1fr
          valign: bottom
          content:
            - style: cover-meta-centre
              text: '[](keimeno:field:date)'

table-of-contents:
  page-numbers: true
`;
