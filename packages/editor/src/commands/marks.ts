/**
 * The commands on the text: marks, links, references and character styles (ADR 0023).
 */
import {
  isNodeId,
  isScriptMark,
  parseRowTarget,
  parseReferenceLink,
  resolveLink,
  type LinkSchemes,
  type ScriptMarkName,
  type StyleName,
  type Stylesheet,
} from '@stanza/core';
import { getMarkRange } from '@tiptap/core';
import { toggleMark } from '@tiptap/pm/commands';
import { TextSelection, type EditorState } from '@tiptap/pm/state';
import { markAllowedAt, textStyle } from '../block-styles.js';
import { recordsIn } from '../records-source.js';
import { markActive, selectedBlocks } from '../selection.js';
import { NO_BLOCK, type Plan, done, fromCommand, markRefusal, refuse, refuseMark } from './plan.js';

/** Web pages, mail, project references and configured scheme links. */
export function isAllowedHref(href: string, schemes: LinkSchemes = {}): boolean {
  const text = href.trim();
  const hasControl = Array.from(text).some((char) => {
    const code = char.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
  if (text === '' || hasControl || /\s/.test(text)) return false;
  if (text.startsWith('#')) return text.length > 1;
  if (parseReferenceLink(text) !== undefined) return true;
  if (/^(https?|mailto):\S+/i.test(text)) return true;
  return /^[a-z][a-z0-9+.-]*:/i.test(text) && resolveLink(text, schemes).ok;
}

/** The marks that a key or a button puts on the selection and takes off it. */
export type ToggledMark = 'strong' | 'emphasis' | 'code' | ScriptMarkName;

export function planToggleMark(
  state: EditorState,
  mark: ToggledMark,
  stylesheet: Stylesheet,
): Plan {
  const type = state.schema.marks[mark];
  const blocks = selectedBlocks(state);
  const first = blocks[0];
  if (type === undefined || first === undefined) return refuse('not-applicable', NO_BLOCK);
  const { selection } = state;
  const has = markActive(state, type);
  if (!has) {
    if (blocks.some(({ node }) => node.type.name === 'codeBlock')) {
      return refuse('mark-not-allowed', 'Code blocks take no marks.');
    }
    // At a cursor the mark is only remembered for typing, so no change shows the problem later.
    const records = recordsIn(state);
    const style = textStyle(state.doc, first.pos, first.node, stylesheet, records);
    if (
      selection.empty &&
      !isScriptMark(mark) &&
      style !== undefined &&
      !markAllowedAt(state.doc, first.pos, first.node, mark, selection.from, stylesheet, records)
    ) {
      return refuseMark(
        stylesheet,
        'mark-not-allowed',
        markRefusal(stylesheet, style, mark),
        style,
        mark,
      );
    }
  }
  return fromCommand(state, toggleMark(type), NO_BLOCK);
}

export function planLink(
  state: EditorState,
  href: string,
  schemes: LinkSchemes = {},
  text?: string,
): Plan {
  const type = state.schema.marks['link'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!isAllowedHref(href, schemes)) {
    const target = resolveLink(href.trim(), schemes);
    return refuse(
      'invalid-argument',
      !target.ok
        ? target.message
        : 'A link goes to a web page (http or https), a mail address, a block (#id), a relative .k.md document, or a configured scheme://id.',
    );
  }
  // A cursor in a link changes where the whole link goes.
  const inLink = state.selection.empty ? getMarkRange(state.selection.$from, type) : undefined;
  const blocks = selectedBlocks(state);
  // A selected figure or view has no text to link.
  if (blocks.length === 0) return refuse('not-applicable', NO_BLOCK);
  if (state.selection.empty && inLink === undefined && (text ?? '').trim() === '') {
    return refuse('not-applicable', 'Select the text to link.');
  }
  if (blocks.some(({ node }) => node.type.name === 'codeBlock')) {
    return refuse('mark-not-allowed', 'Code blocks take no marks.');
  }
  const tr = state.tr;
  const mark = type.create({ href: href.trim() });
  if (state.selection.empty && inLink === undefined && text !== undefined) {
    return done(tr.replaceSelectionWith(state.schema.text(text.trim(), [mark]), false));
  }
  if (inLink !== undefined) tr.addMark(inLink.from, inLink.to, mark);
  else {
    for (const range of state.selection.ranges) tr.addMark(range.$from.pos, range.$to.pos, mark);
  }
  return done(tr);
}

export function planReference(
  state: EditorState,
  id: string,
  text: string,
  replaces: string | undefined,
): Plan {
  // A row of a table of a record type is `<table ID>/<key>` (ADR 0121).
  if (!isNodeId(id) && parseRowTarget(id) === undefined) {
    return refuse('invalid-argument', 'A reference needs the ID of a block, or a row of a table.');
  }
  if (!state.selection.empty) return planLink(state, `#${id}`);
  const type = state.schema.marks['link'];
  const { parent } = state.selection.$from;
  if (type === undefined || !parent.isTextblock) return refuse('not-applicable', NO_BLOCK);
  if (parent.type.name === 'codeBlock')
    return refuse('mark-not-allowed', 'Code blocks take no marks.');
  if (text.trim() === '' || /[\r\n]/.test(text)) {
    return refuse('invalid-argument', 'A reference needs text on one line.');
  }
  const link = state.schema.text(text, [type.create({ href: `#${id}` })]);
  const { $from } = state.selection;
  const length = replaces?.length ?? 0;
  const before = parent.textBetween(Math.max(0, $from.parentOffset - length), $from.parentOffset);
  // One step of the history: the text goes and the reference comes.
  const from = length > 0 && before === replaces ? $from.pos - length : $from.pos;
  return done(state.tr.replaceWith(from, $from.pos, link));
}

export function planRemoveLink(state: EditorState): Plan {
  const type = state.schema.marks['link'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  const tr = state.tr;
  if (state.selection.empty) {
    const range = getMarkRange(state.selection.$from, type);
    if (range === undefined) return refuse('not-applicable', 'Put the cursor in a link.');
    tr.removeMark(range.from, range.to, type);
  } else {
    for (const range of state.selection.ranges) {
      tr.removeMark(range.$from.pos, range.$to.pos, type);
    }
  }
  return tr.docChanged ? done(tr) : refuse('not-applicable', 'There is no link in the selection.');
}

export function planCharacterStyle(
  state: EditorState,
  name: StyleName,
  stylesheet: Stylesheet,
): Plan {
  const type = state.schema.marks['style'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!stylesheet.characterStyles.has(name)) {
    return refuse('unknown-style', `"${name}" is not a character style of the stylesheet.`);
  }
  const mark = type.create({ name });
  const { selection } = state;
  const has = selection.empty
    ? mark.isInSet(state.storedMarks ?? selection.$from.marks())
    : selection.ranges.some((range) => {
        let found = false;
        state.doc.nodesBetween(range.$from.pos, range.$to.pos, (node) => {
          if (node.isText && mark.isInSet(node.marks)) found = true;
        });
        return found;
      });
  const tr = state.tr;
  if (!has && selectedBlocks(state).some(({ node }) => node.type.name === 'codeBlock')) {
    return refuse('mark-not-allowed', 'Code blocks take no marks.');
  }
  if (selection.empty) {
    if (has) tr.removeStoredMark(mark);
    else tr.addStoredMark(mark);
    return done(tr);
  }
  for (const range of selection.ranges) {
    if (has) tr.removeMark(range.$from.pos, range.$to.pos, mark);
    else tr.addMark(range.$from.pos, range.$to.pos, mark);
  }
  return done(tr);
}

export function planNumberReference(
  state: EditorState,
  target: string,
  label: string,
  replaces: string | undefined,
): Plan {
  const type = state.schema.nodes['numberRef'];
  if (type === undefined) return refuse('not-applicable', NO_BLOCK);
  if (!isNodeId(target)) return refuse('invalid-argument', `"${target}" is not the ID of a block.`);
  const { $from, $to } = state.selection;
  if (!$from.parent.isTextblock || $from.parent.type.spec.code === true) {
    return refuse('not-applicable', 'Put the cursor in text: a code block takes no reference.');
  }
  // The marks of the text around it, but not a link or code: the reference is a link of its own.
  const marks = (state.storedMarks ?? $from.marks()).filter(
    (mark) => mark.type.name !== 'link' && mark.type.name !== 'code',
  );
  let from = $from.pos;
  if (
    replaces !== undefined &&
    state.selection.empty &&
    state.doc.textBetween(from - replaces.length, from) === replaces
  ) {
    from -= replaces.length;
  }
  const tr = state.tr.replaceWith(from, $to.pos, type.create({ target, label }, null, marks));
  tr.setSelection(TextSelection.create(tr.doc, from + 1));
  return done(tr);
}
