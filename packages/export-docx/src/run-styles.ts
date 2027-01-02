import {
  LEAD_IN,
  SCRIPT_MARKS,
  VARIANT_MARKS,
  isScriptMark,
  resolveParagraphStyle,
  resolveTextProps,
  type Diagnostic,
  type Mark,
  type StyleName,
  type Stylesheet,
  type TextProps,
} from '@stanza/core';
import type { ICharacterStyleOptions, IRunStylePropertiesOptions } from 'docx';
import { runProps } from './docx-props.js';
import { wordStyleId, wordStyleName } from './style-ids.js';

/** What a run needs on top of its paragraph: at most a character style and explicit properties. */
export type RunFormat = { readonly style?: string } & IRunStylePropertiesOptions;

const TOGGLES = ['bold', 'italics', 'allCaps', 'smallCaps'] as const;

const capitalized = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

interface Canonical {
  readonly marks: readonly Mark[];
  readonly segments: readonly string[];
  readonly displayNames: readonly string[];
}

const titleCase = (name: string): string => name.split('-').map(capitalized).join(' ');

/**
 * Variant marks in the canonical order, then subscript or superscript, then character styles by name; links lose their target. A
 * character style is shown by its label, when it has one. In a lead-in (ADR 0189) strong is named
 * as the lead-in.
 */
function canonicalMarks(
  marks: readonly Mark[],
  labelOf: (name: StyleName) => string | undefined,
  inLeadIn: boolean,
): Canonical {
  const variants = VARIANT_MARKS.filter((kind) => marks.some((mark) => mark.type === kind));
  const scripts = SCRIPT_MARKS.filter((kind) => marks.some((mark) => mark.type === kind));
  const styles = [
    ...new Set(marks.flatMap((mark) => (mark.type === 'style' ? [mark.name] : []))),
  ].sort();
  const canonical: Mark[] = [
    ...variants.map((kind): Mark =>
      kind === 'link' ? { type: 'link', href: '' } : { type: kind },
    ),
    ...scripts.map((type): Mark => ({ type })),
    ...styles.map((name): Mark => ({ type: 'style', name })),
  ];
  const variantNames = variants.map((kind) => (kind === 'strong' && inLeadIn ? LEAD_IN : kind));
  const names: readonly string[] = [...variantNames, ...scripts, ...styles];
  return {
    marks: canonical,
    segments: names.map((name) => name.split('-').map(capitalized).join('')),
    displayNames: [
      ...variantNames.map(titleCase),
      ...scripts.map(titleCase),
      ...styles.map((name) => labelOf(name) ?? titleCase(name)),
    ],
  };
}

/** What a run has that its paragraph has not, with capitals of the paragraph it lacks as `false`. */
function different(
  run: IRunStylePropertiesOptions,
  base: IRunStylePropertiesOptions,
): IRunStylePropertiesOptions {
  const full: IRunStylePropertiesOptions = {
    ...(base.allCaps === true ? { allCaps: false } : {}),
    ...(base.smallCaps === true ? { smallCaps: false } : {}),
    ...run,
  };
  const keys = Object.keys(full) as (keyof IRunStylePropertiesOptions)[];
  return Object.fromEntries(
    keys
      .filter((key) => JSON.stringify(full[key]) !== JSON.stringify(base[key]))
      .map((key) => [key, full[key]]),
  );
}

/**
 * Word combines a bold, italic or capitals that is on in the paragraph style with the same property
 * in a character style by an exclusive or, and a character style cannot switch such a property off.
 * This is the one place where the output carries explicit run properties.
 */
export function splitToggles(
  changes: IRunStylePropertiesOptions,
  base: IRunStylePropertiesOptions,
): { readonly style: IRunStylePropertiesOptions; readonly direct: IRunStylePropertiesOptions } {
  const off = TOGGLES.filter((key) => changes[key] === false);
  const style = Object.fromEntries(
    Object.entries(changes).filter(([key]) => !off.some((toggle) => toggle === key)),
  );
  const direct = Object.fromEntries(
    off.filter((key) => base[key] === true).map((key) => [key, false]),
  );
  return { style, direct };
}

/**
 * Text properties that a container, such as a table header row, adds to the paragraph style, and
 * the words that keep the generated styles of that container apart from those of body text.
 */
export interface RunContext {
  /** Added to the IDs of generated styles, such as `TableHeader`. */
  readonly id: string;
  /** Added to their names, such as `Table Header`. */
  readonly name: string;
  readonly base: TextProps;
}

/**
 * Chooses the formatting of runs: one generated character style for each combination of paragraph
 * style, marks and character styles that occurs, holding only what differs from the paragraph.
 */
export class RunStyles {
  private readonly generated = new Map<string, { key: string; options: ICharacterStyleOptions }>();

  constructor(
    private readonly stylesheet: Stylesheet,
    private readonly declaredIds: ReadonlySet<string>,
    private readonly diagnostics: Diagnostic[],
  ) {}

  /** `inLeadIn` for a run of the strong text at the start of a block, which may be a lead-in. */
  format(
    paragraphStyle: StyleName,
    marks: readonly Mark[],
    context?: RunContext,
    inLeadIn = false,
  ): RunFormat {
    const paragraph = resolveParagraphStyle(this.stylesheet, paragraphStyle);
    const leadIn = inLeadIn && paragraph?.variants[LEAD_IN] !== undefined;
    const canonical = canonicalMarks(
      marks,
      (name) => this.stylesheet.characterStyles.get(name)?.label,
      leadIn,
    );
    if (canonical.marks.length === 0) return {};
    const full = resolveTextProps(
      this.stylesheet,
      paragraphStyle,
      canonical.marks,
      context?.base,
      leadIn,
    );
    if (paragraph === undefined || full === undefined) return {};

    const tokens = this.stylesheet.tokens;
    const base = runProps(tokens, { ...paragraph.text, ...context?.base });
    const { style: look, direct } = splitToggles(different(runProps(tokens, full), base), base);
    // Word's own raised or lowered text (ADR 0213), in the character style as all else of the run.
    const style: IRunStylePropertiesOptions = {
      ...look,
      ...(marks.some((mark) => mark.type === 'subscript') ? { subScript: true } : {}),
      ...(marks.some((mark) => mark.type === 'superscript') ? { superScript: true } : {}),
    };
    if (Object.keys(style).length === 0) return direct;

    const id = wordStyleId(paragraphStyle) + (context?.id ?? '') + canonical.segments.join('');
    // A character style named `lead-in` has the words of a lead-in, and is not the same look; one
    // named `superscript` is not the mark either.
    const script = marks.find((mark) => isScriptMark(mark.type))?.type ?? '';
    const key = `${paragraphStyle}|${context?.id ?? ''}|${leadIn ? 'lead-in' : ''}|${script}|${canonical.segments.join('|')}`;
    const existing = this.generated.get(id);
    if (existing === undefined) {
      if (this.declaredIds.has(id)) this.collision(id, paragraphStyle);
      this.generated.set(id, {
        key,
        options: {
          id,
          name: [
            wordStyleName(
              paragraphStyle,
              this.stylesheet.paragraphStyles.get(paragraphStyle)?.label,
            ),
            context?.name,
            ...canonical.displayNames,
          ]
            .filter((part) => part !== undefined)
            .join(' '),
          run: style,
        },
      });
    } else if (existing.key !== key) {
      this.collision(id, paragraphStyle);
    }
    return { style: id, ...direct };
  }

  /** The generated character styles, ordered by ID. */
  styles(): readonly ICharacterStyleOptions[] {
    return [...this.generated.values()]
      .map(({ options }) => options)
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  private collision(id: string, paragraphStyle: StyleName): void {
    this.diagnostics.push({
      severity: 'error',
      code: 'style-id-collision',
      message: `A generated character style for "${paragraphStyle}" would reuse the Word style "${id}".`,
    });
  }
}
