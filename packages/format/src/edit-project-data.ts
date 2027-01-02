import {
  isMap,
  isNode,
  isPair,
  isScalar,
  isSeq,
  parseDocument,
  type Pair,
  type YAMLMap,
  type YAMLSeq,
} from 'yaml';
import { validateProjectSettings, type Diagnostic, type ProjectSettings } from '@stanza/core';
import { parseRecordTypeFile } from './data-settings.js';
import { PROJECT_FORMAT_VERSION } from './front-matter.js';
import { notWrittenAsNewer } from './newer-format.js';
import { parseProject, type ProjectParseOptions } from './project.js';

/**
 * Edits of the text of `keimeno.yaml` (ADRs 0114, 0215): record types, their fields and the values
 * of a choice, document types and their sections, the sets of the catalogue, the levels of `checks`
 * and the settings of the project, each added, changed, moved and removed. As with the stylesheet (ADR 0035),
 * the text is edited where the part is, using the positions that the `yaml` library gives for the
 * nodes, so the other lines keep their comments, quoting and order. The result is refused if it has
 * an error that the text did not have.
 */

/** A value of `keimeno.yaml`: a word, a number, a flag, a list or a mapping of these. */
export type DataValue =
  string | number | boolean | readonly DataValue[] | { readonly [key: string]: DataValue };

/** A part of the data in `keimeno.yaml`. A section is named by its place in its type's list. */
export type DataPart =
  | { readonly part: 'record-type'; readonly recordType: string }
  | { readonly part: 'field'; readonly recordType: string; readonly field: string }
  | {
      readonly part: 'choice-value';
      readonly recordType: string;
      readonly field: string;
      readonly value: string;
    }
  | { readonly part: 'document-type'; readonly documentType: string }
  | { readonly part: 'section'; readonly documentType: string; readonly index: number }
  | { readonly part: 'data-set'; readonly set: string }
  | { readonly part: 'check'; readonly code: string }
  /** A property of every document, in `metadata-fields` (ADR 0206). */
  | { readonly part: 'metadata-field'; readonly field: string }
  /** A default of the project, in `defaults`, such as the page template (ADR 0217). */
  | { readonly part: 'default'; readonly name: 'page-template' }
  /** The set that holds the project's terms, `terms` (ADR 0158); its value is the set's name. */
  | { readonly part: 'terms' }
  /** A setting with a value of its own (ADR 0215): `set` adds it when it is not there. */
  | { readonly part: 'setting'; readonly setting: ProjectSettingKey }
  | { readonly part: 'link-scheme'; readonly scheme: string };

/** The settings of a project that are one value, as `keimeno.yaml` names them. */
export type ProjectSettingKey =
  | 'title'
  | 'stylesheet'
  | 'authors'
  | 'classification'
  | 'page-template'
  | 'review-folder'
  | 'review-protection';

/** The settings that are written under `defaults`. */
const DEFAULTS: ReadonlySet<ProjectSettingKey> = new Set([
  'authors',
  'classification',
  'page-template',
]);

/**
 * A change of a part. `add` makes it with `value` (a value of a choice needs none; a check's value
 * is its level), at its place among the others (`at`, at the end without it; a section goes to its
 * index). `set` replaces its declaration, `set-property` one property of it (undefined removes
 * it), `rename` gives it another name, `move` gives it another place among the others.
 */
export type DataChange =
  | { readonly kind: 'add'; readonly value?: DataValue; readonly at?: number }
  | { readonly kind: 'set'; readonly value: DataValue }
  | {
      readonly kind: 'set-property';
      readonly property: string;
      readonly value: DataValue | undefined;
    }
  | { readonly kind: 'rename'; readonly name: string }
  | { readonly kind: 'move'; readonly to: number }
  | { readonly kind: 'remove' };

export type DataEditFailure = {
  readonly ok: false;
  readonly code:
    | 'invalid-project'
    | 'not-found'
    | 'exists'
    | 'invalid-change'
    | 'invalid-value'
    | 'unsupported-layout'
    | 'invalid-result';
  readonly message: string;
};

export type DataEdit = { readonly ok: true; readonly text: string } | DataEditFailure;

class Refusal extends Error {
  constructor(
    readonly code: DataEditFailure['code'],
    message: string,
  ) {
    super(message);
  }
}

type Segment = string | number;
type Path = readonly Segment[];
type Collection = YAMLMap | YAMLSeq;

interface Edit {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
}

const layout = (): Refusal =>
  new Refusal(
    'unsupported-layout',
    'keimeno.yaml is laid out in a way that cannot be edited here. Edit it in text.',
  );

// ---- Positions ------------------------------------------------------------------------------

const rangeOf = (node: unknown): readonly [number, number, number] | undefined =>
  isNode(node) ? (node.range ?? undefined) : undefined;

const lineStart = (text: string, pos: number): number =>
  pos === 0 ? 0 : text.lastIndexOf('\n', pos - 1) + 1;
const lineEnd = (text: string, pos: number): number => {
  const end = text.indexOf('\n', pos);
  return end === -1 ? text.length : end;
};

/** Where the text of a node ends, without the blank lines and comments a block range runs over. */
function nodeEnd(node: unknown): number {
  if ((isMap(node) || isSeq(node)) && node.flow !== true) {
    const last: unknown = node.items.at(-1);
    if (last !== undefined) return isPair(last) ? pairEnd(last) : nodeEnd(last);
  }
  return rangeOf(node)?.[1] ?? 0;
}

const pairEnd = (pair: Pair): number => Math.max(rangeOf(pair.key)?.[1] ?? 0, nodeEnd(pair.value));

const isBlock = (node: unknown): boolean =>
  ((isMap(node) || isSeq(node)) && node.flow !== true) ||
  (isScalar(node) && String(node.type).startsWith('BLOCK'));

/** The text of a scalar that is a word or a number, such as a key or a value of a choice. */
const wordOf = (node: unknown): string | undefined =>
  isScalar(node) && (typeof node.value === 'string' || typeof node.value === 'number')
    ? String(node.value)
    : undefined;

const nameOf = (pair: Pair): string | undefined => wordOf(pair.key);

/** Where an item starts: its key, or the item after its dash. */
const itemAt = (item: unknown): number => {
  const at = isPair(item) ? rangeOf(item.key)?.[0] : rangeOf(item)?.[0];
  if (at === undefined) throw layout();
  return at;
};

const itemEnd = (item: unknown): number => (isPair(item) ? pairEnd(item) : nodeEnd(item));

/** The column of the items of a block collection: of their keys, or of their dashes. */
function blockColumn(text: string, collection: Collection): number {
  const first: unknown = collection.items[0];
  const at = itemAt(first);
  const start = lineStart(text, at);
  const before = text.slice(start, at);
  if (isMap(collection)) {
    if (before.trim() !== '') throw layout();
    return before.length;
  }
  if (!/^ *- +$/.test(before)) throw layout();
  return before.indexOf('-');
}

/** The first line of a block item: its key or its dash, which must begin its line. */
function blockLineStart(text: string, collection: Collection, item: unknown): number {
  const at = itemAt(item);
  const start = lineStart(text, at);
  const before = text.slice(start, at);
  if (!(isMap(collection) ? /^ *$/ : /^ *- +$/).test(before)) throw layout();
  return start;
}

/** A block item with the comment lines right above it, which travel with it when it moves. */
function chunkOf(text: string, collection: Collection, item: unknown): [number, number] {
  let start = blockLineStart(text, collection, item);
  while (start > 0) {
    const above = lineStart(text, start - 1);
    if (
      !text
        .slice(above, start - 1)
        .trimStart()
        .startsWith('#')
    )
      break;
    start = above;
  }
  return [start, lineEnd(text, itemEnd(item))];
}

/** The text of an item in a flow collection, from its key or value to the end of its value. */
const flowSpan = (item: unknown): [number, number] => [itemAt(item), itemEnd(item)];

// ---- Writing values -------------------------------------------------------------------------

const PLAIN = /^[A-Za-z_][A-Za-z0-9_-]*$/;
/** Words that YAML reads as something other than text, so they are quoted. */
const YAML_WORDS = new Set(['true', 'false', 'null', 'yes', 'no', 'on', 'off', 'y', 'n', '~']);

const hasControl = (text: string): boolean =>
  Array.from(text).some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f);

function wordText(value: string): string {
  if (hasControl(value)) throw new Refusal('invalid-value', 'A value cannot contain a line break.');
  if (PLAIN.test(value) && !YAML_WORDS.has(value.toLowerCase())) return value;
  return `'${value.replaceAll("'", "''")}'`;
}

function scalarText(value: string | number | boolean): string {
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Refusal('invalid-value', 'A number must be finite.');
    return String(value);
  }
  return wordText(value);
}

const isList = (value: DataValue): value is readonly DataValue[] => Array.isArray(value);
const isMapping = (value: DataValue): value is { readonly [key: string]: DataValue } =>
  typeof value === 'object' && !Array.isArray(value);

function flowText(value: DataValue): string {
  if (isList(value)) return `[${value.map(flowText).join(', ')}]`;
  if (isMapping(value)) {
    const entries = Object.entries(value);
    if (entries.length === 0) return '{}';
    return `{ ${entries.map(([key, inner]) => `${wordText(key)}: ${flowText(inner)}`).join(', ')} }`;
  }
  return scalarText(value);
}

/**
 * The places that are written as blocks, as the project files write them: the four parts at the
 * top, a record type and its fields, a document type and its list of sections. A field, a
 * section, a set and what is inside them are written on one line.
 */
const BLOCKS: ReadonlySet<string> = new Set([
  'record-types',
  'document-types',
  'data',
  'checks',
  'defaults',
  'metadata-fields',
  'link-schemes',
]);

function blockAt(path: Path): boolean {
  const [top, , below] = path;
  if (path.length === 1) {
    return typeof top === 'string' && BLOCKS.has(top);
  }
  if (top === 'record-types') return path.length === 2 || (path.length === 3 && below === 'fields');
  if (top === 'document-types') {
    return path.length === 2 || (path.length === 3 && below === 'sections');
  }
  return false;
}

const writesAsBlock = (path: Path, value: DataValue): boolean =>
  blockAt(path) &&
  ((isList(value) && value.length > 0) || (isMapping(value) && Object.keys(value).length > 0));

/** The lines of a pair of a block mapping, at `indent`. */
function pairLines(indent: number, path: Path, key: string, value: DataValue): string[] {
  const pad = ' '.repeat(indent);
  const at = [...path, key];
  if (!writesAsBlock(at, value)) return [`${pad}${wordText(key)}: ${flowText(value)}`];
  return [`${pad}${wordText(key)}:`, ...blockLines(indent + 2, at, value)];
}

/** The lines of an item of a block list, at `indent`. */
function itemLines(indent: number, path: Path, value: DataValue): string[] {
  const pad = ' '.repeat(indent);
  if (!writesAsBlock(path, value)) return [`${pad}- ${flowText(value)}`];
  const [first = '', ...rest] = blockLines(indent + 2, path, value);
  return [`${pad}- ${first.trimStart()}`, ...rest];
}

/** The lines of a value written as a block, at `indent`. */
function blockLines(indent: number, path: Path, value: DataValue): string[] {
  if (isList(value)) {
    return value.flatMap((item, index) => itemLines(indent, [...path, index], item));
  }
  if (isMapping(value)) {
    return Object.entries(value).flatMap(([key, inner]) => pairLines(indent, path, key, inner));
  }
  return [`${' '.repeat(indent)}${scalarText(value)}`];
}

// ---- Finding nodes --------------------------------------------------------------------------

interface Found {
  /** The node at the path; undefined for a pair whose value is empty. */
  readonly node: unknown;
  readonly parent: Collection;
  readonly index: number;
  /** The pair, when the parent is a mapping. */
  readonly pair: Pair | undefined;
}

function childOf(parent: unknown, segment: Segment): Found | undefined {
  if (isMap(parent) && typeof segment === 'string') {
    const index = parent.items.findIndex((pair) => nameOf(pair) === segment);
    const pair = parent.items[index];
    return pair === undefined ? undefined : { node: pair.value, parent, index, pair };
  }
  if (isSeq(parent) && typeof segment === 'number') {
    if (!Number.isInteger(segment) || segment < 0 || segment >= parent.items.length) {
      return undefined;
    }
    return { node: parent.items[segment], parent, index: segment, pair: undefined };
  }
  return undefined;
}

/**
 * The top of the text being edited: the mapping of `keimeno.yaml`, or that of a record type in a
 * file of its own (ADR 0151), which stands at `base`, its path in `keimeno.yaml`. Paths are written
 * as in `keimeno.yaml` either way.
 */
interface Root {
  readonly map: YAMLMap;
  readonly base: Path;
}

/** The path within the text, or undefined for a path outside what the text holds. */
function local(root: Root, path: Path): Path | undefined {
  if (path.length < root.base.length) return undefined;
  return root.base.every((segment, index) => path[index] === segment)
    ? path.slice(root.base.length)
    : undefined;
}

function find(root: Root, path: Path): Found | undefined {
  const inside = local(root, path);
  if (inside === undefined) return undefined;
  let node: unknown = root.map;
  let found: Found | undefined;
  for (const segment of inside) {
    found = childOf(node, segment);
    if (found === undefined) return undefined;
    node = found.node;
  }
  return found;
}

/** The node at a path, or the root for the empty path. */
const nodeAt = (root: Root, path: Path): unknown =>
  local(root, path)?.length === 0 ? root.map : find(root, path)?.node;

const isEmptyValue = (node: unknown): boolean =>
  node === undefined ||
  node === null ||
  (isScalar(node) && node.value === null) ||
  ((isMap(node) || isSeq(node)) && node.items.length === 0);

// ---- Planning edits -------------------------------------------------------------------------

/** Replaces the value at `path`, which is there: a value of a pair or an item of a list. */
function planReplace(text: string, root: Root, path: Path, value: DataValue): Edit {
  const found = find(root, path);
  if (found === undefined) throw layout();
  const { node, parent, pair } = found;
  const where = rangeOf(node);
  if (parent.flow === true) {
    if (where === undefined || (isEmptyValue(node) && !(isMap(node) || isSeq(node)))) {
      throw layout();
    }
    return { from: where[0], to: where[1], insert: flowText(value) };
  }
  const block = writesAsBlock(path, value);
  const inPlace =
    where !== undefined &&
    !block &&
    ((isScalar(node) && node.value !== null && !isBlock(node)) ||
      ((isMap(node) || isSeq(node)) && node.flow === true));
  if (inPlace) return { from: where[0], to: where[1], insert: flowText(value) };
  if (pair !== undefined) {
    const keyEnd = rangeOf(pair.key)?.[1];
    if (keyEnd === undefined || text[keyEnd] !== ':') throw layout();
    const keyAt = rangeOf(pair.key)?.[0] ?? keyEnd;
    const indent = keyAt - lineStart(text, keyAt) + 2;
    const empty = node === null || (isScalar(node) && node.value === null && node.source === '');
    const to = empty
      ? keyEnd + 1
      : isBlock(node)
        ? lineEnd(text, nodeEnd(node))
        : (where?.[1] ?? keyEnd + 1);
    const insert = block
      ? `\n${blockLines(indent, path, value).join('\n')}`
      : ` ${flowText(value)}`;
    return { from: keyEnd + 1, to, insert };
  }
  if (where === undefined || (isEmptyValue(node) && isScalar(node))) throw layout();
  const indent = blockColumn(text, parent) + 2;
  const [first = '', ...rest] = block ? blockLines(indent, path, value) : [flowText(value)];
  const to = isBlock(node) ? lineEnd(text, nodeEnd(node)) : where[1];
  return { from: where[0], to, insert: [first.trimStart(), ...rest].join('\n') };
}

/** `{ key: value }`, or `[value]` for a place in a list. */
const wrap = (segment: Segment, value: DataValue): DataValue =>
  typeof segment === 'number' ? [value] : { [segment]: value };

/**
 * Adds `value` under `parent` at `segment` (a new key, or the index of a list), at `at` among the
 * items of a mapping, or at the end. Parents that are missing are made on the way.
 */
function planInsert(
  text: string,
  root: Root,
  parentPath: Path,
  segment: Segment,
  value: DataValue,
  at?: number,
): Edit {
  const parent = nodeAt(root, parentPath);
  if (parent === undefined) {
    const above = parentPath.slice(0, -1);
    const last = parentPath.at(-1);
    if (last === undefined) throw layout();
    if (typeof segment === 'number' && segment !== 0) {
      throw new Refusal('invalid-value', `There is no place ${String(segment)} in an empty list.`);
    }
    return planInsert(text, root, above, last, wrap(segment, value));
  }
  if (isEmptyValue(parent)) {
    if (parent === root.map) throw layout();
    return planReplace(text, root, parentPath, wrap(segment, value));
  }
  if (!isMap(parent) && !isSeq(parent)) throw layout();
  if (isMap(parent) && typeof segment !== 'string') throw layout();
  if (isSeq(parent) && typeof segment !== 'number') throw layout();
  const count = parent.items.length;
  const index = typeof segment === 'number' ? segment : (at ?? count);
  if (!Number.isInteger(index) || index < 0 || index > count) {
    throw new Refusal(
      'invalid-value',
      `There is no place ${String(index)} among ${String(count)}.`,
    );
  }
  const before: unknown = parent.items[index];
  if (parent.flow === true) {
    const item =
      typeof segment === 'string' ? `${wordText(segment)}: ${flowText(value)}` : flowText(value);
    if (before !== undefined) {
      const from = flowSpan(before)[0];
      return { from, to: from, insert: `${item}, ` };
    }
    const end = flowSpan(parent.items[count - 1])[1];
    return { from: end, to: end, insert: `, ${item}` };
  }
  const column = blockColumn(text, parent);
  const path = [...parentPath, segment];
  const lines =
    typeof segment === 'string'
      ? pairLines(column, parentPath, segment, value)
      : itemLines(column, path, value);
  if (before !== undefined) {
    const from = chunkOf(text, parent, before)[0];
    return { from, to: from, insert: `${lines.join('\n')}\n` };
  }
  const end = lineEnd(text, itemEnd(parent.items[count - 1]));
  return { from: end, to: end, insert: `\n${lines.join('\n')}` };
}

/**
 * Removes the pair or item at `path`. Its lines go with the comment that ends them; the comments
 * above stay (ADR 0035). A collection with nothing left is written `{}` or `[]`.
 */
function planRemove(text: string, root: Root, path: Path): Edit | undefined {
  const found = find(root, path);
  if (found === undefined) return undefined;
  const { parent, index } = found;
  const item: unknown = parent.items[index];
  if (parent.items.length === 1 && path.length > 1) {
    return planReplace(text, root, path.slice(0, -1), isMap(parent) ? {} : []);
  }
  if (parent.flow === true) {
    const next: unknown = parent.items[index + 1];
    const [from, to] = flowSpan(item);
    if (next !== undefined) return { from, to: flowSpan(next)[0], insert: '' };
    const previous: unknown = parent.items[index - 1];
    if (previous === undefined) throw layout();
    return { from: flowSpan(previous)[1], to, insert: '' };
  }
  const start = blockLineStart(text, parent, item);
  const end = lineEnd(text, itemEnd(item));
  if (end < text.length) return { from: start, to: end + 1, insert: '' };
  return { from: Math.max(0, start - 1), to: end, insert: '' };
}

/**
 * Moves the pair or item at `path` to place `to` among its siblings. In a block, its lines move
 * with the comment lines right above it; the blank lines between items stay where they are.
 */
function planMove(text: string, root: Root, path: Path, to: number): Edit | undefined {
  const found = find(root, path);
  if (found === undefined) throw layout();
  const { parent, index } = found;
  const count = parent.items.length;
  if (!Number.isInteger(to) || to < 0 || to >= count) {
    throw new Refusal('invalid-value', `There is no place ${String(to)} among ${String(count)}.`);
  }
  if (to === index) return undefined;
  const items: unknown[] = parent.items;
  const spans = items.map((item) =>
    parent.flow === true ? flowSpan(item) : chunkOf(text, parent, item),
  );
  spans.forEach((span, at) => {
    const previous = spans[at - 1];
    if (span[0] > span[1] || (previous !== undefined && previous[1] > span[0])) throw layout();
  });
  const pieces = spans.map(([from, end]) => text.slice(from, end));
  const gaps = spans.slice(1).map(([from], at) => text.slice(spans[at]?.[1] ?? from, from));
  const [moved] = pieces.splice(index, 1);
  pieces.splice(to, 0, moved ?? '');
  const from = spans[0]?.[0] ?? 0;
  const end = spans.at(-1)?.[1] ?? from;
  const insert = pieces.map((piece, at) => `${piece}${gaps[at] ?? ''}`).join('');
  return { from, to: end, insert };
}

/** Gives the key of the pair at `path`, or the value of the item, a new name. */
function planRename(root: Root, path: Path, name: string): Edit {
  const found = find(root, path);
  if (found === undefined) throw layout();
  const target = found.pair === undefined ? found.node : found.pair.key;
  const where = rangeOf(target);
  if (where === undefined || !isScalar(target)) throw layout();
  return { from: where[0], to: where[1], insert: wordText(name) };
}

// ---- Parts ----------------------------------------------------------------------------------

const describePart = (part: DataPart): string => {
  switch (part.part) {
    case 'record-type':
      return `the record type "${part.recordType}"`;
    case 'field':
      return `the field "${part.field}" of "${part.recordType}"`;
    case 'choice-value':
      return `the value "${part.value}" of "${part.recordType}.${part.field}"`;
    case 'document-type':
      return `the document type "${part.documentType}"`;
    case 'section':
      return `section ${String(part.index + 1)} of "${part.documentType}"`;
    case 'data-set':
      return `the set "${part.set}"`;
    case 'check':
      return `the level of ${part.code}`;
    case 'metadata-field':
      return `the document property "${part.field}"`;
    case 'default':
      return `the default of ${part.name}`;
    case 'terms':
      return 'the set of terms';
    case 'setting':
      return `the setting ${part.setting}`;
    case 'link-scheme':
      return `the link shortcut "${part.scheme}"`;
  }
};

/** Where the values of a choice field are: on the field, or in `of` for a list of choices. */
function valuesPath(root: Root, recordType: string, field: string): Path {
  const fieldPath = ['record-types', recordType, 'fields', field];
  const declaration = nodeAt(root, fieldPath);
  if (!isMap(declaration)) {
    throw new Refusal('not-found', `There is no field "${field}" in "${recordType}".`);
  }
  const of = declaration.get('of', true);
  if (declaration.has('values') || !isMap(of)) return [...fieldPath, 'values'];
  return [...fieldPath, 'of', 'values'];
}

function indexOfValue(root: Root, values: Path, value: string): number | undefined {
  const list = nodeAt(root, values);
  if (!isSeq(list)) return undefined;
  const index = list.items.findIndex((item) => wordOf(item) === value);
  return index === -1 ? undefined : index;
}

/** The path of the collection that holds the part, and the part's key or index in it. */
function placeOf(root: Root, part: DataPart): { parent: Path; segment: Segment } {
  switch (part.part) {
    case 'record-type':
      return { parent: ['record-types'], segment: part.recordType };
    case 'field':
      return { parent: ['record-types', part.recordType, 'fields'], segment: part.field };
    case 'choice-value': {
      const values = valuesPath(root, part.recordType, part.field);
      const count = (() => {
        const list = nodeAt(root, values);
        return isSeq(list) ? list.items.length : 0;
      })();
      return { parent: values, segment: indexOfValue(root, values, part.value) ?? count };
    }
    case 'document-type':
      return { parent: ['document-types'], segment: part.documentType };
    case 'section':
      return { parent: ['document-types', part.documentType, 'sections'], segment: part.index };
    case 'data-set':
      return { parent: ['data'], segment: part.set };
    case 'check':
      return { parent: ['checks'], segment: part.code };
    case 'metadata-field':
      return { parent: ['metadata-fields'], segment: part.field };
    case 'default':
      return { parent: ['defaults'], segment: part.name };
    case 'terms':
      return { parent: [], segment: 'terms' };
    case 'setting':
      return { parent: DEFAULTS.has(part.setting) ? ['defaults'] : [], segment: part.setting };
    case 'link-scheme':
      return { parent: ['link-schemes'], segment: part.scheme };
  }
}

const NAMED: ReadonlySet<DataPart['part']> = new Set([
  'record-type',
  'field',
  'choice-value',
  'document-type',
  'data-set',
  'metadata-field',
  'link-scheme',
]);

/** The parts whose parent goes with the last of them: an empty one would mean something else. */
const WITH_PARENT: ReadonlySet<DataPart['part']> = new Set([
  'setting',
  'metadata-field',
  'link-scheme',
]);

function plan(text: string, root: Root, part: DataPart, change: DataChange): Edit[] {
  const { parent, segment } = placeOf(root, part);
  const path = [...parent, segment];
  // A type in a file of its own is the whole file.
  const exists = local(root, path)?.length === 0 || find(root, path) !== undefined;
  const what = describePart(part);
  const missing = (): Refusal =>
    new Refusal('not-found', `There is no ${what.replace(/^the /, '')}.`);

  if (part.part === 'choice-value' && change.kind !== 'add') {
    if (indexOfValue(root, parent, part.value) === undefined) throw missing();
  }
  if (change.kind === 'add') {
    if (part.part === 'choice-value') {
      if (exists) throw new Refusal('exists', `${capital(what)} is there already.`);
      return [planInsert(text, root, parent, change.at ?? segment, part.value)];
    }
    if (change.value === undefined)
      throw new Refusal('invalid-value', `Adding ${what} needs a value.`);
    if (part.part === 'section') {
      return [planInsert(text, root, parent, part.index, change.value)];
    }
    if (exists) throw new Refusal('exists', `${capital(what)} is there already.`);
    return [planInsert(text, root, parent, segment, change.value, change.at)];
  }
  if (part.part === 'setting' && !exists) {
    if (change.kind === 'remove') return [];
    if (change.kind !== 'set') throw missing();
    // The title stands at the top, after the format; the others come after what is there.
    const at = part.setting === 'title' ? 1 : undefined;
    return [planInsert(text, root, parent, segment, change.value, at)];
  }
  if (!exists) throw missing();
  switch (change.kind) {
    case 'set':
      if (part.part === 'choice-value') {
        throw new Refusal('invalid-change', 'A value of a choice is renamed, not set.');
      }
      return [planReplace(text, root, path, change.value)];
    case 'set-property': {
      if (
        part.part === 'choice-value' ||
        part.part === 'check' ||
        part.part === 'terms' ||
        part.part === 'setting' ||
        part.part === 'link-scheme'
      ) {
        throw new Refusal('invalid-change', `${capital(what)} has no properties.`);
      }
      const at = [...path, change.property];
      if (change.value === undefined) {
        const removed = planRemove(text, root, at);
        return removed === undefined ? [] : [removed];
      }
      if (find(root, at) !== undefined) return [planReplace(text, root, at, change.value)];
      return [planInsert(text, root, path, change.property, change.value)];
    }
    case 'rename': {
      if (!NAMED.has(part.part)) {
        throw new Refusal('invalid-change', `${capital(what)} has no name to change.`);
      }
      if (change.name.trim() === '') throw new Refusal('invalid-value', 'A name cannot be empty.');
      const taken =
        part.part === 'choice-value'
          ? indexOfValue(root, parent, change.name) !== undefined
          : find(root, [...parent, change.name]) !== undefined;
      if (change.name === (part.part === 'choice-value' ? part.value : segment)) return [];
      if (taken) throw new Refusal('exists', `"${change.name}" is there already.`);
      const renamed = planRename(root, path, change.name);
      if (part.part !== 'choice-value') return [renamed];
      // The cell style of the value goes along (ADR 0181).
      const style = [...parent.slice(0, -1), 'styles', part.value];
      return find(root, style) === undefined
        ? [renamed]
        : [renamed, planRename(root, style, change.name)];
    }
    case 'move': {
      const moved = planMove(text, root, path, change.to);
      return moved === undefined ? [] : [moved];
    }
    case 'remove': {
      const last = WITH_PARENT.has(part.part) && find(root, path)?.parent.items.length === 1;
      const removed = planRemove(text, root, last && parent.length > 0 ? parent : path);
      return removed === undefined ? [] : [removed];
    }
  }
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

// ---- Applying -------------------------------------------------------------------------------

function applyEdits(text: string, edits: readonly Edit[]): string {
  const ordered = [...edits].sort((a, b) => b.from - a.from);
  let result = text;
  let limit = text.length;
  for (const edit of ordered) {
    if (edit.to > limit) throw layout();
    result = result.slice(0, edit.from) + edit.insert + result.slice(edit.to);
    limit = edit.from;
  }
  return result;
}

type Problem = {
  readonly key: string;
  readonly message: string;
  readonly path: string | undefined;
};

const problemsOf = (diagnostics: readonly Diagnostic[]): Problem[] =>
  diagnostics
    .filter((diagnostic) => diagnostic.severity === 'error')
    .map((diagnostic) => ({
      key: [diagnostic.code, diagnostic.path ?? '', diagnostic.message].join('\u0000'),
      message: diagnostic.message,
      path: diagnostic.path,
    }));

/** One change of a part, as a step of {@link editProjectDataSteps}. */
export interface DataStep {
  readonly part: DataPart;
  readonly change: DataChange;
}

/**
 * Changes a part of the data in `keimeno.yaml` and gives the new text back. The lines that are not
 * about the change stay as they are, with their comments; the line ending of the file is kept. A
 * change that would give the file an error it did not have is refused (`invalid-result`), as are a
 * text that is not YAML, a part that is not there or is there already, and a layout that cannot be
 * edited without guessing. The record types in files of their own are read with the file.
 */
export function editProjectData(
  source: string,
  part: DataPart,
  change: DataChange,
  options: ProjectParseOptions = {},
): DataEdit {
  return editProjectDataSteps(source, [{ part, change }], options);
}

/**
 * Makes several changes, in order, as one: each step is planned on the text the steps before it
 * left, and only the result is checked, so steps that are invalid one by one can be made together,
 * such as renaming the key field of a type and its `key`.
 */
export function editProjectDataSteps(
  source: string,
  steps: readonly DataStep[],
  options: ProjectParseOptions = {},
): DataEdit {
  return editSteps(source, steps, {
    file: 'keimeno.yaml',
    base: [],
    problems: (text) => problemsOf(parseProject(text, options).diagnostics),
  });
}

/**
 * The record types of the project, with which a record type in a file of its own is checked: the
 * others, and the rest of the project file that names them.
 */
export type TypeFileContext = ProjectSettings;

/**
 * Changes a record type in a file of its own, `types/<name>.yaml` (ADR 0151), as
 * {@link editProjectDataSteps} changes one in `keimeno.yaml`: the steps name its parts as there.
 * A change that would give the type, or the project with it, an error it did not have is refused.
 */
export function editRecordTypeFile(
  source: string,
  name: string,
  steps: readonly DataStep[],
  context: TypeFileContext,
): DataEdit {
  const others = (context.recordTypes ?? []).filter((type) => type.name !== name);
  return editSteps(source, steps, {
    file: `types/${name}.yaml`,
    base: ['record-types', name],
    problems: (text) => {
      const read = parseRecordTypeFile(name, text);
      if (read.type === undefined) return problemsOf(read.diagnostics);
      const settings = { ...context, recordTypes: [...others, read.type] };
      return problemsOf([...read.diagnostics, ...validateProjectSettings(settings)]);
    },
  });
}

/** The text of a new file of a record type of its own: what an entry of `record-types` holds. */
export function recordTypeFileText(
  name: string,
  value: { readonly [key: string]: DataValue },
): string {
  return `${blockLines(0, ['record-types', name], value).join('\n')}\n`;
}

interface Target {
  /** The file's name, for the refusals. */
  readonly file: string;
  readonly base: Path;
  readonly problems: (text: string) => readonly Problem[];
}

function editSteps(source: string, steps: readonly DataStep[], target: Target): DataEdit {
  const crlf = source.includes('\r\n');
  const text = crlf ? source.replaceAll('\r\n', '\n') : source;
  try {
    let next = text;
    for (const { part, change } of steps) {
      const document = parseDocument(next);
      if (document.errors.length > 0) {
        if (next === text) {
          throw new Refusal(
            'invalid-project',
            `${target.file} is not valid YAML, so it was not changed.`,
          );
        }
        throw layout();
      }
      const map = document.contents;
      if (!isMap(map) || map.flow === true) throw layout();
      // A type in a file of its own has no number; that of `keimeno.yaml` counts for it (ADR 0209).
      const newer = notWrittenAsNewer(map.get('keimeno-format'), PROJECT_FORMAT_VERSION);
      if (newer !== undefined) throw new Refusal('invalid-project', newer);
      const edits = plan(next, { map, base: target.base }, part, change);
      if (edits.length > 0) next = applyEdits(next, edits);
    }
    if (next === text) return { ok: true, text: source };
    if (parseDocument(next).errors.length > 0) throw layout();
    const known = new Set(target.problems(text).map((error) => error.key));
    const added = target.problems(next).find((error) => !known.has(error.key));
    if (added !== undefined) {
      const where = added.path === undefined ? '' : ` [${added.path}]`;
      throw new Refusal(
        'invalid-result',
        `The change would make ${target.file} invalid: ${added.message}${where}`,
      );
    }
    return { ok: true, text: crlf ? next.replaceAll('\n', '\r\n') : next };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, code: error.code, message: error.message };
    throw error;
  }
}
