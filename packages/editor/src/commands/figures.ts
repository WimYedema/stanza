/**
 * The commands on figures: insert, change and caption them (ADR 0102).
 */
import type { FigureSize, Stylesheet } from '@stanza/core';
import type { Node as EditorNode } from '@tiptap/pm/model';
import { NodeSelection, TextSelection, type EditorState } from '@tiptap/pm/state';
import {
  afterBlockAndCaption,
  captionIndex,
  captionPositions,
  NEW_CAPTION_META,
} from '../captions.js';
import { NO_BLOCK, type Plan, done, refuse } from './plan.js';
import { selectedView } from './blocks.js';
import type { EditorCommand } from '../commands.js';
import { CAPTION_NODE } from '../schema.js';

/** The figure that is selected as a whole, as a click on it selects it. */
export function selectedFigure(state: EditorState): { node: EditorNode; pos: number } | undefined {
  const { selection } = state;
  return selection instanceof NodeSelection && selection.node.type.name === 'figure'
    ? { node: selection.node, pos: selection.from }
    : undefined;
}

interface FigureFields {
  readonly src: string;
  /** The source of a diagram, in place of `src` (ADR 0104). */
  readonly mermaid?: string;
  readonly alt: string;
  readonly decorative: boolean;
  readonly size: FigureSize;
}

/** The same rules as the checks of the document, so that a figure is never made wrong. */
function figureProblem(fields: FigureFields): string | undefined {
  const diagram = fields.mermaid !== undefined;
  if (diagram && fields.mermaid.trim() === '') return 'A diagram needs its Mermaid source.';
  if (!diagram && fields.src.trim() === '') return 'A figure needs an image.';
  if (!fields.decorative && fields.alt.trim() === '') {
    return `Say what the ${diagram ? 'diagram' : 'image'} shows, or mark it as decorative.`;
  }
  return undefined;
}

const figureAttrs = (fields: FigureFields): Record<string, unknown> => ({
  ...(fields.mermaid !== undefined ? { mermaid: fields.mermaid, src: '' } : { src: fields.src }),
  // A decorative figure has no alt text (ADR 0102).
  alt: fields.decorative ? '' : fields.alt.trim(),
  decorative: fields.decorative ? true : null,
  size: fields.size === 'half' ? 'half' : null,
});

export function planInsertFigure(
  state: EditorState,
  command: Extract<EditorCommand, { type: 'insert-figure' | 'insert-diagram' }>,
): Plan {
  const type = state.schema.nodes['figure'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  const fields: FigureFields = {
    ...(command.type === 'insert-diagram'
      ? { src: '', mermaid: command.mermaid }
      : { src: command.src }),
    alt: command.alt,
    decorative: command.decorative === true,
    size: command.size ?? 'full',
  };
  const problem = figureProblem(fields);
  if (problem !== undefined) return refuse('invalid-argument', problem);
  // After the top-level block of the selection, or after the selected figure.
  const selected = selectedFigure(state);
  const { $from } = state.selection;
  if (selected === undefined && $from.depth === 0) return refuse('not-applicable', NO_BLOCK);
  const start = selected?.pos ?? $from.before(1);
  const block = selected?.node ?? $from.node(1);
  const empty =
    block.type.name === 'paragraph' && block.content.size === 0 && block.attrs['id'] === null;
  // Never between a figure or table and its caption (ADR 0102).
  const after = afterBlockAndCaption(state.doc, state.doc.resolve(start).index(0));
  const tr = state.tr;
  const figure = type.create(figureAttrs(fields));
  if (empty) tr.replaceWith(start, start + block.nodeSize, figure);
  else tr.insert(after, figure);
  tr.setSelection(NodeSelection.create(tr.doc, empty ? start : after));
  return done(tr);
}

/** The top-level figure or table that a caption would belong to, at the selection. */
function captionTarget(state: EditorState): { node: EditorNode; pos: number } | undefined {
  const figure = selectedFigure(state) ?? selectedView(state);
  if (figure !== undefined) return figure;
  const { $from } = state.selection;
  if ($from.depth === 0) return undefined;
  const top = $from.node(1);
  return top.type.name === 'table' ? { node: top, pos: $from.before(1) } : undefined;
}

export function planInsertCaption(state: EditorState, stylesheet: Stylesheet): Plan {
  const paragraph = state.schema.nodes['paragraph'];
  const target = captionTarget(state);
  if (paragraph === undefined || target === undefined) {
    return refuse('not-applicable', 'Select a figure or a view, or put the cursor in a table.');
  }
  const positions = captionPositions(stylesheet);
  const owner = state.doc.resolve(target.pos).index(0);
  const existing = captionIndex(state.doc, owner);
  const tr = state.tr;
  if (existing !== undefined) {
    let start = 0;
    for (let index = 0; index < existing; index += 1) start += state.doc.child(index).nodeSize;
    tr.setSelection(TextSelection.create(tr.doc, start + state.doc.child(existing).nodeSize - 1));
    return done(tr);
  }
  // Where the stylesheet draws captions of this kind (ADR 0102); a view's are a table's (ADR 0111).
  const kind = target.node.type.name === 'figure' ? 'figure' : 'table';
  const side = positions[kind];
  const at = side === 'above' ? target.pos : target.pos + target.node.nodeSize;
  const caption = state.schema.nodes[CAPTION_NODE[side]];
  if (caption === undefined) return refuse('not-applicable', NO_BLOCK);
  tr.insert(at, caption.create()).setMeta(NEW_CAPTION_META, at);
  tr.setSelection(TextSelection.create(tr.doc, at + 1));
  return done(tr);
}

export function planSetFigure(
  state: EditorState,
  command: Extract<EditorCommand, { type: 'set-figure' }>,
): Plan {
  const selected = selectedFigure(state);
  if (selected === undefined) return refuse('not-applicable', 'Select a figure first.');
  const { attrs } = selected.node;
  // A diagram is drawn from its source (ADR 0104); it has no image to replace.
  const diagram = typeof attrs['mermaid'] === 'string';
  if (diagram && command.src !== undefined) {
    return refuse(
      'not-applicable',
      'A diagram is drawn from its source; it has no image to replace.',
    );
  }
  if (!diagram && command.mermaid !== undefined) {
    return refuse('not-applicable', 'Only a diagram has a Mermaid source.');
  }
  const decorative = command.decorative ?? attrs['decorative'] === true;
  const fields: FigureFields = {
    src: command.src ?? String(attrs['src']),
    ...(diagram ? { mermaid: command.mermaid ?? String(attrs['mermaid']) } : {}),
    alt: command.alt ?? String(attrs['alt']),
    decorative,
    size: command.size ?? (attrs['size'] === 'half' ? 'half' : 'full'),
  };
  const problem = figureProblem(fields);
  if (problem !== undefined) return refuse('invalid-argument', problem);
  const tr = state.tr.setNodeMarkup(selected.pos, undefined, {
    ...attrs,
    ...figureAttrs(fields),
  });
  tr.setSelection(NodeSelection.create(tr.doc, selected.pos));
  return done(tr);
}
