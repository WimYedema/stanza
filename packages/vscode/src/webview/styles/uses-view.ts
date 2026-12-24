import type { StyleKind, UseView } from '../../shared/styles-protocol.js';
import { el } from '../shared/dom.js';

/**
 * The Uses in project view (ADR 0107): every use of the selected style in the documents of the
 * project, by document, each with its kind (named by the block, by default, or through a style
 * based on it) and the text of its block, a link that opens the document there. It is there to
 * look at before a change. With no style selected it asks for one.
 */

export interface UsesViewOptions {
  readonly root: HTMLElement;
  /** Asks the host for the uses of a style. */
  readonly request: (kind: StyleKind, name: string) => void;
  /** Opens a document of the project at a top-level block. */
  readonly open: (file: string, block: number) => void;
}

export interface UsesView {
  /**
   * The style to show the uses of, with the name the person sees, or none. The uses are asked for
   * when the style changes, and drawn when they come.
   */
  setStyle(
    style: { readonly kind: StyleKind; readonly name: string; readonly title: string } | undefined,
  ): void;
  /** The uses the host sent; those of another style than the one shown are left. */
  setUses(kind: StyleKind, name: string, uses: readonly UseView[]): void;
}

const FAMILY: Record<StyleKind, string> = {
  'paragraph-style': 'paragraph style',
  'character-style': 'character style',
  'table-style': 'table style',
  'break-style': 'break style',
  'note-style': 'note style',
  'cell-style': 'cell style',
};

/** The kind of a use in a few words. */
export function useKindText(use: UseView): string {
  if (use.kind === 'inherited') return `through ${use.via ?? 'a style based on it'}`;
  return use.kind === 'direct' ? 'named' : 'by default';
}

export function createUsesView({ root, request, open }: UsesViewOptions): UsesView {
  let style:
    { readonly kind: StyleKind; readonly name: string; readonly title: string } | undefined;
  let uses: readonly UseView[] | undefined;

  function draw(): void {
    if (style === undefined) {
      root.replaceChildren(
        el(
          'p',
          'uses-empty',
          'Select a style in the Styles view to see where the project uses it.',
        ),
      );
      return;
    }
    const head = el('h2', undefined, `Uses of ${style.title}`);
    if (style.kind === 'cell-style') {
      root.replaceChildren(
        head,
        el(
          'p',
          'uses-empty',
          'Documents do not name a cell style: the values of a choice have it. The Inspect tab lists them.',
        ),
      );
      return;
    }
    if (uses === undefined) {
      root.replaceChildren(head, el('p', 'uses-empty', 'Looking through the documents…'));
      return;
    }
    if (uses.length === 0) {
      root.replaceChildren(
        head,
        el('p', 'uses-empty', `No document uses the ${FAMILY[style.kind]} ${style.name}.`),
      );
      return;
    }
    const files = [...new Set(uses.map((use) => use.file))];
    const summary = el(
      'p',
      'uses-summary',
      `${String(uses.length)} ${uses.length === 1 ? 'use' : 'uses'} in ${String(files.length)} ${
        files.length === 1 ? 'document' : 'documents'
      }.`,
    );
    const groups = files.map((file) => {
      const section = el('section', 'uses-document');
      section.append(el('h3', undefined, file));
      const list = el('ul');
      for (const use of uses?.filter((each) => each.file === file) ?? []) {
        const link = el('button', 'use-link');
        link.type = 'button';
        link.title = `Open ${file} at this block`;
        link.append(
          el('span', 'use-text', use.text === '' ? '(no text)' : use.text),
          el('span', `use-kind ${use.kind}`, useKindText(use)),
        );
        link.addEventListener('click', () => {
          open(use.file, use.block);
        });
        const item = el('li');
        item.append(link);
        list.append(item);
      }
      section.append(list);
      return section;
    });
    root.replaceChildren(head, summary, ...groups);
  }

  draw();
  return {
    setStyle(next) {
      const same = next?.kind === style?.kind && next?.name === style?.name;
      style = next;
      if (!same) {
        uses = undefined;
        if (next !== undefined) request(next.kind, next.name);
      }
      draw();
    },
    setUses(kind, name, next) {
      if (style?.kind !== kind || style.name !== name) return;
      uses = next;
      draw();
    },
  };
}
