---
keimeno-format: 1
title: "A color is made where it is used"
type: "adr"
decided: "2027-01-01"
items:
  - "B-554"
number: "0205"
packages:
  - "format"
  - "vscode"
refines:
  - "0050"
  - "0066"
  - "0067"
status: "Accepted"
summary: "A color can be added to the theme, or changed, from the property that uses it; styles still name colors of the theme only."
topic: "VS Code extension"
---

<!-- keimeno: #34b736q610 -->
# A color is made where it is used

B-554. Refines ADR 0050, which adds and changes colors in the Theme view only, and ADRs 0066 and 0067, whose list of names links to that view.

<!-- keimeno: #87mv4hby5a -->
## Context

Giving a warning note another background takes a visit to the Theme view, a name in kebab-case, a hex code, the way back, and a choice from a list of names without swatches. ADR 0050 kept the controls of a token out of the panel of a style for the sake of the code. The rule that matters is that of ADR 0065: a style names a color and never holds a raw value. It does not need the detour.

<!-- keimeno: #y9zxnnwtbw -->
## Decision

**The list of colors shows a swatch beside each name**, for every color in the style editor, those of cover rows and areas included. The colors that styles of the same kind use come first.

**New color…** ends the list. It opens a small form under the property: a color, by chooser or hex code, and a name, suggested from the style and the property. Add and use puts the color in the theme and gives it to the property, as one change that Undo takes back.

**Change this color…** opens the same form for the color that is set. When other styles use it, the form names them and offers two ways: Change it everywhere, or Only here, as a new color.

**A name is typed as people write it.** "Warning background" becomes `warning-background`, which the form shows. A name that is taken gets a number.

The Theme view stays the overview, with the same form. The keyboard reaches the list with the arrow keys, and Escape closes it.

<!-- keimeno: #zr17r86xbm -->
## Consequences

- The theme may gain colors that differ little. Their names and the count of uses in the Theme view make them visible.
- The list is no longer one of the browser, so its keys and what a screen reader says are ours to build and test.
- Fonts keep their list, and are added in the Theme view: a project has few.

<!-- keimeno: #j6rwctt4sz -->
## Alternatives considered

- **A raw color in a style.** Quicker once, but the same color then lives in many places, which ADR 0065 rules out.
- **A button to the Theme view and back.** It keeps the detour.
