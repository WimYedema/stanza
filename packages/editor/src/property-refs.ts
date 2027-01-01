import { Extension, getMarkRange } from '@tiptap/core';
import type { Node as EditorNode, Mark as EditorMark } from '@tiptap/pm/model';
import {
  NodeSelection,
  Plugin,
  PluginKey,
  TextSelection,
  type EditorState,
} from '@tiptap/pm/state';
import type { NodeView } from '@tiptap/pm/view';
import {
  isNodeId,
  parsePropertyAtom,
  parseReferenceLink,
  propertyAtom,
  propertyLabel,
  splitRecordHeading,
  type PropertyName,
  type PropertyTarget,
  type PropertyText,
  type Stylesheet,
} from '@stanza/core';
import { captionIndex, captionText, editorNumbers } from './captions.js';
import { NO_BLOCK, done, refuse, type Plan } from './commands/plan.js';
import { DRAWN_CLASS } from './drawn.js';
import { recordHeadingPositions, type EditorRecords } from './record-sections.js';
import { recordsIn } from './records-source.js';
import { PROPERTY_REF_CLASS, PROPERTY_REF_NODE } from './schema.js';

/**
 * References that show a property (ADR 0178) in the editor: an atom that is drawn as the value of
 * its property now, never typed or stored. The titles of this document come from the document as it
 * is on the page; the rest from what the host last read. A reference at the cursor can be changed
 * between the text its author typed, a number and a property.
 */

export const PROPERTY_REF_MISSING_CLASS = 'stanza-property-ref-missing';
export const PROPERTY_REF_EMPTY_CLASS = 'stanza-property-ref-empty';

export const PROPERTY_REF_CSS = (scope: string): string => `.${scope} .${PROPERTY_REF_CLASS} {
  user-select: none;
}

.${scope} .${PROPERTY_REF_CLASS}.${PROPERTY_REF_MISSING_CLASS} {
  text-decoration: underline wavy #d16969;
}

.${scope} .${PROPERTY_REF_CLASS}.${PROPERTY_REF_EMPTY_CLASS} {
  color: #767676;
}
`;

const readerKey = new PluginKey<() => PropertyReader | undefined>('stanza-property-refs');

/** Gives what a reference shows, from the project as it was last read. */
export type PropertyReader = (of: PropertyTarget) => PropertyText;

/** What an atom of the editor shows, or undefined when its attributes name nothing. */
export function propertyOf(node: EditorNode): PropertyTarget | undefined {
  const { property, target } = node.attrs as Readonly<Record<string, unknown>>;
  const atom = typeof target === 'string' && target !== '' ? `:${target}` : '';
  return parsePropertyAtom(`${String(property)}${atom}`);
}

/** The title of a block of the document as it is on the page, by its ID; undefined when not there. */
function ownTitle(
  doc: EditorNode,
  id: string,
  records: EditorRecords | undefined,
): string | undefined {
  let title: string | undefined;
  doc.forEach((node, pos, index) => {
    if (title !== undefined || node.attrs['id'] !== id) return;
    if (node.type.name === 'heading') {
      const text = node.textContent.trim();
      const own = recordHeadingPositions(doc, records).has(pos)
        ? splitRecordHeading(text)?.title
        : undefined;
      title = own ?? text;
      return;
    }
    const caption = captionIndex(doc, index);
    if (caption !== undefined) title = captionText(doc.child(caption), new Map()).trim();
  });
  return title;
}

const NOT_READ: PropertyText = { kind: 'empty', message: 'the project is not read yet' };

/** What a reference shows in the editor now. */
export function shownProperty(
  doc: EditorNode,
  of: PropertyTarget,
  read: PropertyReader | undefined,
  records: EditorRecords | undefined,
): PropertyText {
  if (of.property === 'title' && of.target !== undefined) {
    const text = ownTitle(doc, of.target, records);
    if (text === '') return { kind: 'empty', message: 'it has no text' };
    if (text !== undefined) return { kind: 'text', text };
  }
  return read?.(of) ?? NOT_READ;
}

function draw(root: HTMLElement, node: EditorNode, shown: PropertyText): void {
  const label = String(node.attrs['label']);
  root.className = `${PROPERTY_REF_CLASS} ${DRAWN_CLASS}`;
  root.classList.toggle(PROPERTY_REF_MISSING_CLASS, shown.kind === 'unknown');
  root.classList.toggle(PROPERTY_REF_EMPTY_CLASS, shown.kind === 'empty');
  root.textContent = shown.kind === 'text' ? shown.text : label;
  const of = propertyOf(node);
  const name = of === undefined ? label : propertyLabel(of.property);
  const whose = of?.target === undefined ? 'this document' : 'what it refers to';
  root.title =
    shown.kind === 'text'
      ? `Shows ${name} of ${whose}. It changes when that is changed.`
      : `Shows nothing: ${shown.message}.`;
}

export interface PropertyRefViewOptions {
  readonly read: () => PropertyReader | undefined;
  readonly records: () => EditorRecords | undefined;
}

export const PropertyRefView = Extension.create<PropertyRefViewOptions>({
  name: 'propertyRefView',
  addOptions: () => ({ read: () => undefined, records: () => undefined }),
  addProseMirrorPlugins() {
    const { read, records } = this.options;
    // The references on the screen, which a change anywhere can give another value.
    const drawn = new Map<NodeView, { root: HTMLElement; node: () => EditorNode }>();
    const redraw = (doc: EditorNode, root: HTMLElement, node: EditorNode): void => {
      const of = propertyOf(node);
      draw(
        root,
        node,
        of === undefined
          ? { kind: 'unknown', message: 'it names no property' }
          : shownProperty(doc, of, read(), records()),
      );
    };
    return [
      new Plugin<() => PropertyReader | undefined>({
        key: readerKey,
        // What the project says, for what asks what a reference shows from the state alone.
        state: { init: () => read, apply: (_tr, reader) => reader },
        props: {
          nodeViews: {
            [PROPERTY_REF_NODE]: (initial, view) => {
              const root = view.dom.ownerDocument.createElement('span');
              let node = initial;
              redraw(view.state.doc, root, node);
              const nodeView: NodeView = {
                dom: root,
                update: (next) => {
                  if (next.type !== node.type) return false;
                  node = next;
                  redraw(view.state.doc, root, node);
                  return true;
                },
                ignoreMutation: () => true,
                destroy: () => {
                  drawn.delete(nodeView);
                },
              };
              drawn.set(nodeView, { root, node: () => node });
              return nodeView;
            },
          },
        },
        view: () => ({
          update: (view) => {
            for (const { root, node } of drawn.values()) redraw(view.state.doc, root, node());
          },
        }),
      }),
    ];
  },
});

/** What a reference shows: the text its author typed, the number of its target, or a property. */
export type ReferenceShows = 'text' | 'number' | PropertyName;

/** The reference at the cursor. */
export interface ReferenceAt {
  readonly shows: ReferenceShows;
  /** What it points at, a block or `<table>/<key>`; undefined for a value of this document. */
  readonly target?: string;
  /** Its text as the page shows it. */
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

/** The atom of a computed reference that is selected, or that the cursor is right after. */
function atomAt(state: EditorState): { node: EditorNode; pos: number } | undefined {
  const { selection } = state;
  const isReference = (node: EditorNode | null | undefined): node is EditorNode =>
    node?.type.name === PROPERTY_REF_NODE || node?.type.name === 'numberRef';
  if (selection instanceof NodeSelection) {
    return isReference(selection.node) ? { node: selection.node, pos: selection.from } : undefined;
  }
  const { nodeBefore, pos } = selection.$from;
  return selection.empty && isReference(nodeBefore)
    ? { node: nodeBefore, pos: pos - nodeBefore.nodeSize }
    : undefined;
}

/** The reference at the cursor: an atom selected or just before it, or the link it is in. */
export function referenceAt(state: EditorState, stylesheet: Stylesheet): ReferenceAt | undefined {
  const atom = atomAt(state);
  if (atom !== undefined) {
    const { node, pos } = atom;
    const place = { from: pos, to: pos + node.nodeSize };
    const label = String(node.attrs['label']);
    if (node.type.name === 'numberRef') {
      const target = String(node.attrs['target']);
      const numbers = editorNumbers(state.doc, stylesheet, recordsIn(state));
      return { shows: 'number', target, text: numbers.get(target) ?? label, ...place };
    }
    const of = propertyOf(node);
    if (of === undefined) return undefined;
    const shown = shownProperty(state.doc, of, readerKey.getState(state)?.(), recordsIn(state));
    return {
      shows: of.property,
      ...(of.target !== undefined ? { target: of.target } : {}),
      text: shown.kind === 'text' ? shown.text : label,
      ...place,
    };
  }
  const link = state.schema.marks['link'];
  const range = link === undefined ? undefined : getMarkRange(state.selection.$from, link);
  if (range === undefined || link === undefined) return undefined;
  const mark = link.isInSet(state.doc.nodeAt(range.from)?.marks ?? []);
  const target = mark && parseReferenceLink(String(mark.attrs['href']))?.target;
  if (target === undefined) return undefined;
  const text = state.doc.textBetween(range.from, range.to, ' ', ' ');
  return { shows: 'text', target, text, from: range.from, to: range.to };
}

const plainMarks = (marks: readonly EditorMark[]): EditorMark[] =>
  marks.filter((mark) => mark.type.name !== 'link' && mark.type.name !== 'code');

/** Why text at the selection cannot hold a property, if it cannot (ADR 0178). */
function placeRefused(state: EditorState): Plan | undefined {
  const { parent } = state.selection.$from;
  if (!parent.isTextblock) return refuse('not-applicable', NO_BLOCK);
  if (parent.type.spec.code === true) {
    return refuse('not-applicable', 'Put the cursor in text: a code block takes no reference.');
  }
  if (parent.type.name === 'heading' || parent.type.name.startsWith('caption')) {
    return refuse(
      'not-applicable',
      'A heading or a caption cannot show a property yet. Type the text, or put it in a paragraph.',
    );
  }
  if (parent.type.name !== 'paragraph') {
    return refuse('not-applicable', 'Only a paragraph, a list or a cell can show a property.');
  }
  return undefined;
}

/** A reference that shows a property, in place of the selection or at the cursor. */
export function planPropertyReference(
  state: EditorState,
  of: PropertyTarget,
  replaces: string | undefined,
): Plan {
  const refused = placeRefused(state);
  if (refused !== undefined) return refused;
  const type = state.schema.nodes[PROPERTY_REF_NODE];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (parsePropertyAtom(propertyAtom(of)) === undefined) {
    return refuse('invalid-argument', `"${propertyAtom(of)}" names no property.`);
  }
  const { $from, $to } = state.selection;
  const typed =
    replaces !== undefined &&
    state.selection.empty &&
    state.doc.textBetween(Math.max(0, $from.pos - replaces.length), $from.pos) === replaces;
  const from = typed ? $from.pos - replaces.length : $from.pos;
  const attrs = {
    property: of.property,
    target: of.target ?? '',
    label: propertyLabel(of.property),
  };
  const marks = plainMarks(state.storedMarks ?? $from.marks());
  const tr = state.tr.replaceWith(from, $to.pos, type.create(attrs, null, marks));
  tr.setSelection(TextSelection.create(tr.doc, from + 1));
  return done(tr);
}

/** Changes what the reference at the cursor shows, in place. */
export function planReferenceShows(
  state: EditorState,
  shows: ReferenceShows,
  stylesheet: Stylesheet,
): Plan {
  const at = referenceAt(state, stylesheet);
  if (at === undefined) return refuse('not-applicable', 'Put the cursor in a reference.');
  const { target, from, to } = at;
  if (target === undefined) {
    return refuse('not-applicable', 'A value of this document points at nothing else to show.');
  }
  const marks = plainMarks(state.doc.nodeAt(from)?.marks ?? []);
  const { nodes, marks: markTypes } = state.schema;
  let made: EditorNode | undefined;
  if (shows === 'text') {
    const link = markTypes['link']?.create({ href: `#${target}` });
    made = state.schema.text(at.text, link === undefined ? marks : link.addToSet(marks));
  } else if (shows === 'number') {
    if (!isNodeId(target) || !editorNumbers(state.doc, stylesheet, recordsIn(state)).has(target)) {
      return refuse('not-applicable', 'What it refers to has no number in this document.');
    }
    const kind = state.doc.children.find((node) => node.attrs['id'] === target)?.type.name;
    const label = kind === 'figure' ? 'figure' : kind === 'heading' ? 'number' : 'table';
    made = nodes['numberRef']?.create({ target, label }, null, marks);
  } else {
    const refused = placeRefused(state);
    if (refused !== undefined) return refused;
    made = nodes[PROPERTY_REF_NODE]?.create(
      { property: shows, target, label: propertyLabel(shows) },
      null,
      marks,
    );
  }
  if (made === undefined) return refuse('not-applicable', NO_BLOCK);
  const tr = state.tr.replaceWith(from, to, made);
  const end = from + made.nodeSize;
  tr.setSelection(TextSelection.create(tr.doc, shows === 'text' ? end - 1 : end));
  return done(tr);
}
