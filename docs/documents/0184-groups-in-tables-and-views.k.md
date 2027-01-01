---
keimeno-format: 1
title: "Groups in tables and views"
type: "adr"
decided: "2026-12-24"
items:
  - "B-206"
  - "B-208"
  - "B-463"
number: "0184"
packages:
  - "core"
  - "format"
  - "css"
  - "export-docx"
  - "project"
  - "editor"
  - "vscode"
refines:
  - "0012"
  - "0048"
  - "0111"
  - "0120"
status: "Accepted"
summary: "A view may group its rows by any field, drawn with a row above each group or with merged cells; a table written by hand may have group rows and a footer row, marked in its annotation; the table style gives both their look."
topic: "Format and domain"
---

<!-- keimeno: #tswggfx4c9 -->
# Groups in tables and views

B-206, B-208 and B-463. Refines ADR 0111, whose views filter and sort but do not group, ADR 0120, for how the rows of such a view are written, ADR 0048, whose annotation gets two words, and ADR 0012, whose tables have a header row and equal rows only.

<!-- keimeno: #m6tjgtee2j -->
## Context

A backlog is read by release one day and by theme the next, and a list of requirements per category. Today each group needs a view of its own, with a heading and a filter. In a table written by hand an author fakes a group with a bold row, and a total with a bold last row.

The spike of B-205 looked at both ways to draw a group in long tables. A row above the group works on every page, when it is kept with the row after it. A merged cell beside the group also crosses a page without harm, but its text is only on the first page of the group.

<!-- keimeno: #bdmqvh9hc6 -->
## Decision

**A view may group by one field.**

```yaml
data: backlog
fields: [title, size]
group: { by: release, as: rows }
sort: [size]
```

- `group: release` is the short form. `as` is `rows`, the default, or `cells`. `-release` turns the order of the groups round.
- `by` may be any field with one value: text, number, date, month, checkbox, choice or link. Fields with several values and rich text are refused. The groups come in the order that `sort` gives that field; `sort` then orders the rows in a group.
- `rows` draws a row across the table above each group, with the value, or "Label: value" for a checkbox. `cells` draws the field as the first column, one merged cell per group. The field is not drawn a second time, also when `fields` names it.
- Records without a value come last, under the word `none` of the stylesheet's `values`, "None" when left out.
- A key-value view has no groups. Groups in groups are left for later.

**The file stays flat.** The rows written under a view (ADR 0120) have the group as their first column, repeated in each row, for both forms. So the table diffs and sorts as data, and GitHub shows it whole.

**A table written by hand may have group rows and a footer row.** Its annotation says so: `group-rows` makes each row with text only in its first cell a group row, and `footer-row` makes the last row the footer. GitHub shows a normal table. Neither is for a table of data, where each row is a record; that takes a view. Stanza calculates no totals.

**The table style gives the look**, as it does for the header row: `group-row` and `footer-row`, each with a background and text properties. Left out, both are bold with no background.

**In the DOCX** a group row is one cell across the table, kept with the next row so that it never ends a page. Merged cells are vertical merges, and their rows are not kept together, since that leaves half pages empty. The group is not repeated on the next page.

**In the editor**, a view has "Group by" and "Show groups as: Rows, Merged cells" in the Properties tab. The Table menu has "Group row" and "Footer row", on or off for the row at the cursor. "Group row" on a row with text in other cells says to empty those first.

<!-- keimeno: #77mch867an -->
## Consequences

- To slice a list by another field, an author changes one choice.
- A reader of a long table with merged cells can turn a page and not see the group. "Merged cells" says in the editor that it suits short groups.
- Switching on `group-rows` turns every row with only its first cell filled into a group row. The editor says how many, and Undo takes it back.
- Other merges in tables written by hand stay out, so B-169 can be closed.

<!-- keimeno: #4hypezrp7q -->
## Alternatives considered

- **Merged cells as the default.** Closer to a spreadsheet, but the group is lost on the second page.
- **Numbers of the group rows in the annotation**, `group-rows="3,7"`. Exact, but wrong as soon as someone adds a row in the file.
- **`merge-repeats` on a column of any table.** One property more, for what a view with a group does.
- **A heading and a table per group.** Good for long groups, and already possible with a filter for each.
