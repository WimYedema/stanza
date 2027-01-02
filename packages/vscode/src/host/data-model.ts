import {
  labelWithUnit,
  RECORD_TITLE_FIELD,
  VIEW_STANZA_KIND,
  applyChecks,
  checkDocumentSectionRules,
  fieldCounts,
  headingKeyField,
  inlineText,
  newDocumentFileName,
  nextDocumentKey,
  nextInSequence,
  parseSequence,
  recordField,
  resolveCellStyle,
  resolveCharacterStyle,
  type Block,
  type ColorValue,
  type Stylesheet,
  type DocumentType,
  type FileDiagnostic,
  type ListItemBlock,
  type PlacedView,
  type ProjectSettings,
  type RawValue,
  type RecordField,
  type RecordSet,
  type RecordType,
} from '@stanza/core';
import { parseProject, readViewBlock } from '@stanza/format';
import { recordRooms } from './record-rooms.js';
import {
  sectionPaths,
  PROJECT_FILE,
  type LoadedDataSet,
  type LoadedProject,
  type SetProblem,
} from '@stanza/project';
import { projectView } from './project-settings.js';
import type {
  BlockUse,
  CellStyleView,
  DataModel,
  DataSetView,
  DocumentTypeView,
  FieldSourceKind,
  FieldSourceView,
  FieldValue,
  ProblemState,
  ProblemView,
  RecordReferral,
  RecordRowView,
  RecordTypeView,
  Referral,
  SectionBreakView,
  SetGroup,
  SourcePlace,
  ViewUse,
} from '../shared/data-protocol.js';

/**
 * What the data editor shows (ADR 0114), from the project as it was loaded: the sets of the
 * catalogue and the typed tables it does not name, with their records, their problems as the
 * project's checks leave them, the views that show them and the sets that refer to them; the
 * record types and the document types. Nothing here reads a file.
 */

/**
 * Calls `visit` with each block of the documents, at the top level and in list items, and the text
 * of the last heading before it, if there is one.
 */
function eachBlock(
  project: LoadedProject,
  visit: (path: string, block: Block, section: string | undefined) => void,
): void {
  for (const { path, document } of project.documents) {
    let section: string | undefined;
    const walk = (blocks: readonly (Block | ListItemBlock)[]): void => {
      for (const block of blocks) {
        if (block.type === 'list') {
          for (const item of block.items) walk(item.blocks);
          continue;
        }
        if (block.type === 'heading') section = block.content.map(inlineText).join('').trim();
        visit(path, block, section);
      }
    };
    walk(document.blocks);
  }
}

/** A view in a document, with what names it there: its caption, else its section's heading. */
interface NamedView extends PlacedView {
  readonly name?: string;
}

/** The views of the documents, where they are, in the order of the documents. */
export function placedViews(project: LoadedProject): readonly NamedView[] {
  const placed: NamedView[] = [];
  eachBlock(project, (path, block, section) => {
    if (block.type !== 'stanza' || block.kind !== VIEW_STANZA_KIND) return;
    const view = readViewBlock(block.text).view;
    if (view === undefined) return;
    const caption = block.caption?.map(inlineText).join('').trim();
    const name = caption !== undefined && caption !== '' ? caption : section;
    placed.push({
      document: path,
      ...(block.id !== undefined ? { nodeId: block.id } : {}),
      ...(name !== undefined && name !== '' ? { name } : {}),
      view,
    });
  });
  return placed;
}

const viewUse = (placed: NamedView): ViewUse => ({
  document: placed.document,
  ...(placed.nodeId !== undefined ? { nodeId: placed.nodeId } : {}),
  ...(placed.name !== undefined ? { name: placed.name } : {}),
  layout: placed.view.layout,
});

/** The views of the documents by the set they show. */
function viewUses(placed: readonly NamedView[]): ReadonlyMap<string, ViewUse[]> {
  const uses = new Map<string, ViewUse[]>();
  for (const each of placed) {
    uses.set(each.view.data, [...(uses.get(each.view.data) ?? []), viewUse(each)]);
  }
  return uses;
}

/** The forms of the documents (ADR 0113) by their record type. */
function formUses(project: LoadedProject): ReadonlyMap<string, BlockUse[]> {
  const uses = new Map<string, BlockUse[]>();
  eachBlock(project, (path, block) => {
    if (block.type !== 'table' || block.form === undefined) return;
    const use = { document: path, ...(block.id !== undefined ? { nodeId: block.id } : {}) };
    uses.set(block.form, [...(uses.get(block.form) ?? []), use]);
  });
  return uses;
}

/** The sets of the project as read, with their records as written, for the checks of a change. */
export function recordSets(project: LoadedProject, settings: ProjectSettings): RecordSet[] {
  return project.data.map((loaded) => {
    const entry = settings.data?.find((each) => each.name === loaded.name);
    return {
      name: loaded.name,
      type: loaded.set.type,
      records: loaded.set.records.map((record) => record.record),
      writesKeys:
        loaded.source.kind === 'table' ||
        loaded.source.kind === 'tables' ||
        loaded.source.kind === 'sections' ||
        loaded.source.kind === 'headings' ||
        entry?.owned === true,
    };
  });
}

const valueText = (value: string | readonly string[]): string =>
  typeof value === 'string' ? value : value.join(', ');

/** A value as it is written, as the inspector edits it; undefined for one that is empty. */
function writtenValue(raw: RawValue): FieldValue | undefined {
  if (raw === null) return undefined;
  if (typeof raw === 'boolean') return raw ? 'yes' : 'no';
  if (typeof raw === 'number') return String(raw);
  if (typeof raw === 'string') return raw;
  return raw.flatMap((item) => {
    const value = writtenValue(item);
    return value === undefined ? [] : typeof value === 'string' ? [value] : value;
  });
}

/** The key a new record of a set gets: the next number of its key field's sequence. */
function nextSetKey(loaded: LoadedDataSet): string | undefined {
  const { type } = loaded.set;
  const key = type.key === undefined ? undefined : recordField(type, type.key);
  const sequence = key?.sequence === undefined ? undefined : parseSequence(key.sequence);
  if (sequence === undefined) return undefined;
  return nextInSequence(
    sequence,
    loaded.set.records.flatMap((record) => record.key ?? []),
  );
}

function groupOf(loaded: LoadedDataSet): SetGroup {
  return loaded.source.kind === 'table' || loaded.source.kind === 'tables'
    ? 'tables'
    : loaded.source.kind === 'file'
      ? 'files'
      : 'documents';
}

function sourceText(loaded: LoadedDataSet): string {
  const { source } = loaded;
  if (source.kind === 'table') return `${source.document}#${source.id}`;
  if (source.kind === 'tables') {
    // Named in the tables' annotations, or after their type (ADR 0151).
    const documents = [...new Set(source.tables.map((table) => table.document))];
    const tables =
      source.tables.length === 1 ? 'a table' : `${String(source.tables.length)} tables`;
    return `${tables} of the type ${source.type}, in ${documents.join(', ')}`;
  }
  if (source.kind === 'file') return source.path;
  if (source.kind === 'sections')
    return `sections of documents of the type ${source.types.join(', ')}`;
  if (source.kind === 'headings') {
    // Named in the annotations of the headings above them, or after their type (ADR 0176).
    const documents = [...new Set(source.headings.map((heading) => heading.document))];
    return `sections of the type ${source.type}, in ${documents.join(', ')}`;
  }
  // The revisions, which Stanza makes from the version tags of Git (ADR 0173).
  if (source.kind === 'git') return 'the version tags of Git';
  return `documents of the type ${source.type}`;
}

export function recordSource(loaded: LoadedDataSet, place: number): SourcePlace | undefined {
  const { source } = loaded;
  const record = loaded.set.records[place - 1];
  if (source.kind === 'table') {
    return { path: source.document, nodeId: record?.record.nodeId ?? source.id };
  }
  if (source.kind === 'tables') {
    const table = source.tables[source.of[place - 1] ?? -1];
    return table === undefined ? undefined : { path: table.document, nodeId: table.id };
  }
  if (source.kind === 'documents') {
    const path = source.paths[place - 1];
    return path === undefined ? undefined : { path };
  }
  if (source.kind === 'sections' || source.kind === 'headings') {
    const path = sectionPaths(source)[place - 1];
    const nodeId = record?.record.nodeId;
    return path === undefined ? undefined : { path, ...(nodeId !== undefined ? { nodeId } : {}) };
  }
  if (source.kind === 'git') return undefined;
  const line = record?.record.line;
  return { path: source.path, ...(line !== undefined ? { line } : {}) };
}

const problemSource = (diagnostic: FileDiagnostic): SourcePlace => ({
  path: diagnostic.file,
  ...(diagnostic.nodeId !== undefined ? { nodeId: diagnostic.nodeId } : {}),
  ...(diagnostic.line !== undefined ? { line: diagnostic.line } : {}),
});

/** The field a problem of a record is about: the last part of its path. */
function fieldOf(loaded: LoadedDataSet, problem: SetProblem): string | undefined {
  const path = problem.diagnostic.path;
  if (path === undefined) return undefined;
  // `<set>.<place>.<field>`; the place of a record of a set of tables is counted in its table.
  if (problem.place !== undefined && path.startsWith(`${loaded.name}.`)) {
    const rest = path.slice(loaded.name.length + 1);
    const dot = rest.indexOf('.');
    return dot < 0 ? undefined : rest.slice(dot + 1);
  }
  return loaded.source.kind === 'documents' ? path : undefined;
}

/** A value of a choice that is not allowed, which the type can be given (ADR 0114). */
function notAllowed(
  loaded: LoadedDataSet,
  problem: SetProblem,
): ProblemView['notAllowed'] | undefined {
  if (problem.diagnostic.code !== 'value-not-allowed' || problem.place === undefined) {
    return undefined;
  }
  const field = fieldOf(loaded, problem);
  const raw =
    field === undefined
      ? undefined
      : loaded.set.records[problem.place - 1]?.record.values.get(field);
  return field !== undefined && typeof raw === 'string' && raw.trim() !== ''
    ? { field, value: raw.trim() }
    : undefined;
}

type Indexed = FileDiagnostic & { readonly index: number };

/**
 * The state of each problem after the project's levels, its baseline and its suppressions, by its
 * index; a problem a level turns off has none.
 */
function statesOf(
  project: LoadedProject,
  diagnostics: readonly FileDiagnostic[],
): ReadonlyMap<number, { state: ProblemState; severity: ProblemView['severity'] }> {
  const indexed: Indexed[] = diagnostics.map((diagnostic, index) => ({ ...diagnostic, index }));
  const result = applyChecks(indexed, project.checks.options);
  const states = new Map<number, { state: ProblemState; severity: ProblemView['severity'] }>();
  const mark = (list: readonly FileDiagnostic[], state: ProblemState): void => {
    for (const each of list) {
      const index = (each as Partial<Indexed>).index;
      if (index !== undefined) states.set(index, { state, severity: each.severity });
    }
  };
  mark(result.shown, 'shown');
  mark(result.accepted, 'accepted');
  mark(result.suppressed, 'suppressed');
  return states;
}

/** How many records of other sets refer to a record of this one, by set and field. */
function referrals(loaded: LoadedDataSet, all: readonly LoadedDataSet[]): Referral[] {
  const keys = new Set(loaded.set.records.flatMap((record) => record.key ?? []));
  const found: Referral[] = [];
  for (const other of all) {
    for (const field of other.set.type.fields) {
      const value = field.type.kind === 'list' ? field.type.of : field.type;
      if (value.kind !== 'reference' || value.to !== loaded.set.type.name) continue;
      const records = other.set.records.filter((record) => {
        const held = record.values.get(field.name);
        const list = held === undefined ? [] : typeof held === 'string' ? [held] : held;
        return list.some((key) => keys.has(key));
      }).length;
      if (records > 0) found.push({ set: other.name, field: field.name, records });
    }
  }
  return found;
}

/** The records of the project that refer to each key of a set's records, by the key. */
function recordReferrals(
  loaded: LoadedDataSet,
  all: readonly LoadedDataSet[],
): ReadonlyMap<string, RecordReferral[]> {
  const found = new Map<string, RecordReferral[]>();
  for (const other of all) {
    for (const field of other.set.type.fields) {
      const value = field.type.kind === 'list' ? field.type.of : field.type;
      if (value.kind !== 'reference' || value.to !== loaded.set.type.name) continue;
      for (const record of other.set.records) {
        const held = record.values.get(field.name);
        const keys = held === undefined ? [] : typeof held === 'string' ? [held] : held;
        for (const key of new Set(keys)) {
          const source = recordSource(other, record.place);
          found.set(key, [
            ...(found.get(key) ?? []),
            {
              set: other.name,
              place: record.place,
              ...(record.key !== undefined ? { key: record.key } : {}),
              field: field.name,
              ...(source !== undefined ? { source } : {}),
            },
          ]);
        }
      }
    }
  }
  return found;
}

const fieldColumn = (field: RecordField) => ({
  name: field.name,
  label: labelWithUnit(field.label, field.type),
  type: field.type,
});

function typeFrom(loaded: LoadedDataSet, settings: ProjectSettings): DataSetView['typeFrom'] {
  if (loaded.source.kind === 'documents' || loaded.source.kind === 'sections') {
    return 'document-type';
  }
  if (loaded.source.kind === 'file') return 'catalogue';
  const entry = settings.data?.find((each) => each.name === loaded.name);
  return entry?.type !== undefined ? 'catalogue' : 'annotation';
}

/**
 * The data editor's model of a project. `project.settings` must be there: without them the
 * project file has errors, and the editor says so instead.
 */
/** The cell styles of the stylesheet with how they look (ADR 0181), for the values of a choice. */
export function cellStyleViews(stylesheet: Stylesheet | undefined): CellStyleView[] {
  if (stylesheet === undefined) return [];
  const hex = (color: ColorValue | undefined): string | undefined =>
    color === undefined || color.kind === 'hex'
      ? color?.hex
      : stylesheet.tokens.colors.get(color.name);
  return [...(stylesheet.cellStyles ?? [])].map(([name, style]) => {
    const look = resolveCellStyle(stylesheet, name);
    const text =
      look?.textStyle === undefined ? undefined : resolveCharacterStyle(stylesheet, look.textStyle);
    const background = hex(look?.background);
    const color = hex(text?.color);
    return {
      name,
      label: style.label ?? name,
      ...(background !== undefined ? { background } : {}),
      ...(color !== undefined ? { color } : {}),
      ...(text?.bold === true ? { bold: true } : {}),
      ...(text?.italic === true ? { italic: true } : {}),
    };
  });
}

export function dataModel(
  project: LoadedProject,
  settings: ProjectSettings,
  /** The stylesheets that the project can use (ADR 0215). */
  stylesheets: readonly string[] = [settings.stylesheet],
): DataModel {
  const placed = placedViews(project);
  const views = viewUses(placed);

  // The problems of every set, and those of the catalogue that keep a set from being read.
  const perSet = project.data.map((loaded) => ({ loaded, problems: loaded.problems }));
  const loadedNames = new Set(project.data.map((loaded) => loaded.name));
  const unread = (settings.data ?? [])
    .filter((entry) => !loadedNames.has(entry.name))
    .map((entry) => ({
      entry,
      problems: project.checks.found
        .filter(
          (diagnostic) =>
            diagnostic.file === PROJECT_FILE &&
            (diagnostic.path === `data.${entry.name}` ||
              diagnostic.path?.startsWith(`data.${entry.name}.`) === true),
        )
        .map((diagnostic): SetProblem => ({ diagnostic })),
    }));
  const all = [...perSet.flatMap((each) => each.problems), ...unread.flatMap((u) => u.problems)];
  const states = statesOf(
    project,
    all.map((problem) => problem.diagnostic),
  );
  let index = 0;
  const problemViews = (problems: readonly SetProblem[], loaded?: LoadedDataSet): ProblemView[] =>
    problems.flatMap((problem) => {
      const state = states.get(index);
      index += 1;
      if (state === undefined) return [];
      const extra = loaded === undefined ? undefined : notAllowed(loaded, problem);
      return [
        {
          severity: state.severity,
          code: problem.diagnostic.code,
          message: problem.diagnostic.message,
          state: state.state,
          ...(problem.place !== undefined ? { place: problem.place } : {}),
          source: problemSource(problem.diagnostic),
          ...(extra !== undefined ? { notAllowed: extra } : {}),
        },
      ];
    });

  const sets: DataSetView[] = perSet.map(({ loaded, problems }) => {
    const shown = problemViews(problems, loaded);
    const owned =
      loaded.source.kind === 'file' &&
      settings.data?.find((each) => each.name === loaded.name)?.owned === true;
    const referring = owned ? recordReferrals(loaded, project.data) : undefined;
    const perRecord = new Map<number, number>();
    for (const problem of shown) {
      if (problem.place !== undefined && problem.state === 'shown') {
        perRecord.set(problem.place, (perRecord.get(problem.place) ?? 0) + 1);
      }
    }
    const rooms = recordRooms(project, loaded);
    const records: RecordRowView[] = loaded.set.records.map((record, at) => {
      const room = rooms?.of[at];
      const source = recordSource(loaded, record.place);
      const lists = [...record.values].flatMap(([name, value]): [string, readonly string[]][] =>
        typeof value === 'string' ? [] : [[name, value]],
      );
      return {
        place: record.place,
        ...(record.key !== undefined ? { key: record.key } : {}),
        values: Object.fromEntries(
          [...record.values].map(([name, value]) => [name, valueText(value)]),
        ),
        ...(lists.length > 0 ? { lists: Object.fromEntries(lists) } : {}),
        ...(source !== undefined ? { source } : {}),
        ...(room !== undefined ? { room } : {}),
        problems: perRecord.get(record.place) ?? 0,
        ...(owned
          ? {
              referredBy: record.key === undefined ? [] : (referring?.get(record.key) ?? []),
              written: Object.fromEntries(
                [...record.record.values].flatMap(([name, raw]) => {
                  const value = writtenValue(raw);
                  return value === undefined ? [] : [[name, value]];
                }),
              ),
            }
          : {}),
      };
    });
    const access = loaded.source.kind !== 'file' ? undefined : owned ? 'owned' : 'read-only';
    const nextKey = owned ? nextSetKey(loaded) : undefined;
    return {
      name: loaded.name,
      group: groupOf(loaded),
      catalogued: loaded.catalogued,
      source: sourceText(loaded),
      type: loaded.set.type.name,
      typeFrom: typeFrom(loaded, settings),
      ...(loaded.set.type.key !== undefined ? { key: loaded.set.type.key } : {}),
      ...(access !== undefined ? { access } : {}),
      ...(nextKey !== undefined ? { nextKey } : {}),
      ...(rooms?.group !== undefined ? { groupLabel: rooms.group } : {}),
      fields: loaded.set.type.fields.map(fieldColumn),
      records,
      problems: shown,
      views: loaded.catalogued ? (views.get(loaded.name) ?? []) : [],
      referredBy: referrals(loaded, project.data),
    } satisfies DataSetView;
  });
  for (const { entry, problems } of unread) {
    const type = settings.recordTypes?.find((each) => each.name === entry.type);
    sets.push({
      name: entry.name,
      group:
        entry.documents !== undefined
          ? 'documents'
          : entry.source?.includes('#') === true
            ? 'tables'
            : 'files',
      catalogued: true,
      source: entry.source ?? `documents of the type ${entry.documents ?? ''}`,
      type: entry.type ?? '',
      typeFrom: entry.documents !== undefined ? 'document-type' : 'catalogue',
      ...(type?.key !== undefined ? { key: type.key } : {}),
      fields: type?.fields.map(fieldColumn) ?? [],
      records: [],
      problems: problemViews(problems),
      views: views.get(entry.name) ?? [],
      referredBy: [],
    });
  }

  const typed = recordSets(project, settings);
  const forms = formUses(project);
  const typeView = (type: RecordType): RecordTypeView => {
    const own = typed.filter((set) => set.type.name === type.name);
    const counts = fieldCounts(type, own);
    const names = new Set(own.map((set) => set.name));
    const shown = placed.filter((each) => names.has(each.view.data));
    return {
      name: type.name,
      label: type.label,
      ...(type.key !== undefined ? { key: type.key } : {}),
      fields: type.fields.map((field, at) => {
        const count = counts[at];
        return {
          name: field.name,
          label: field.label,
          type: field.type,
          required: field.required,
          ...(field.styles !== undefined ? { styles: field.styles } : {}),
          ...(field.sequence !== undefined ? { sequence: field.sequence } : {}),
          filled: count?.filled ?? 0,
          ...(count?.values !== undefined ? { counts: count.values } : {}),
          views: shown
            .filter(
              (each) =>
                each.view.filter.some((filter) => filter.field === field.name) ||
                each.view.group?.field === field.name ||
                each.view.sort.some((sort) => sort.field === field.name),
            )
            .map(viewUse),
          ...sourcesView(fieldSources(settings, type.name, field.name)),
        };
      }),
      records: own.reduce((sum, set) => sum + set.records.length, 0),
      sets: sets.filter((set) => set.type === type.name).map((set) => set.name),
      referredBy: (settings.recordTypes ?? []).flatMap((other) =>
        other.fields.flatMap((field) => {
          const value = field.type.kind === 'list' ? field.type.of : field.type;
          return value.kind === 'reference' && value.to === type.name
            ? [{ type: other.name, field: field.name }]
            : [];
        }),
      ),
      forms: forms.get(type.name) ?? [],
      views: shown.map((each) => ({ ...viewUse(each), data: each.view.data })),
      documentTypes: (settings.documentTypes ?? [])
        .filter((each) => each.record === type.name)
        .map((each) => each.name),
    };
  };
  const recordTypes: RecordTypeView[] = (settings.recordTypes ?? []).map(typeView);
  const documentTypes: DocumentTypeView[] = (settings.documentTypes ?? []).map((type) =>
    documentTypeView(project, settings, type),
  );
  const problems = sets.flatMap((set) => set.problems);
  return {
    sets,
    recordTypes,
    documentTypes,
    documentTypeNames: documentTypes.map((type) => type.name),
    cellStyles: cellStyleViews(project.stylesheet),
    project: projectView(project, settings, stylesheets),
    problemCount: {
      shown: problems.filter((problem) => problem.state === 'shown').length,
      accepted: problems.filter((problem) => problem.state === 'accepted').length,
    },
  };
}

const sourcesView = (
  sources: readonly FieldSourceView[],
): { readonly sources?: readonly FieldSourceView[] } => (sources.length > 0 ? { sources } : {});

/**
 * Where each document type whose sections hold records of a record type takes a field's value
 * from (ADR 0118, ADR 0126): the heading one level up for its group, the text under the heading
 * for its body, the heading for the title and the key. A field that one type gives from the
 * document and another does not is, in the other, written in the record's own fields: that is
 * why it is filled in some records and empty in others.
 */
export function fieldSources(
  settings: ProjectSettings,
  recordType: string,
  field: string,
): readonly FieldSourceView[] {
  const holding = (settings.documentTypes ?? []).filter(
    (type) => type.records?.type === recordType,
  );
  const given = holding.map((type): FieldSourceView | undefined => {
    const rule = type.records;
    if (rule === undefined) return undefined;
    const kind: FieldSourceKind | undefined =
      rule.group?.field === field
        ? 'group'
        : rule.body === field
          ? 'body'
          : field === RECORD_TITLE_FIELD
            ? 'title'
            : rule.heading !== undefined && headingKeyField(rule.heading) === field
              ? 'key'
              : undefined;
    return kind === undefined ? undefined : { documentType: type.name, kind };
  });
  if (given.every((each) => each === undefined)) return [];
  return holding.map(
    (type, at) => given[at] ?? { documentType: type.name, kind: 'fields' as const },
  );
}

/** The title of the example of a document type's file name. */
export const EXAMPLE_TITLE = 'A new document';

/**
 * A document type as the editor shows it (ADR 0114): its record type, key and sequence with the
 * next key, its file name with an example, and its sections, each with the documents of the type
 * that break its rule and what the project's checks make of their problems.
 */
function documentTypeView(
  project: LoadedProject,
  settings: ProjectSettings,
  type: DocumentType,
): DocumentTypeView {
  const record = settings.recordTypes?.find((each) => each.name === type.record);
  const key = record?.key === undefined ? undefined : recordField(record, record.key);
  const documents = project.documents.filter(({ document }) => document.meta.type === type.name);
  const nextKey = nextDocumentKey(
    record,
    documents.map(({ document }) => document),
  );
  const example = newDocumentFileName(
    type,
    EXAMPLE_TITLE,
    new Map(key !== undefined && nextKey !== undefined ? [[key.name, nextKey]] : []),
  );

  const found = documents.flatMap(({ path, document }) =>
    checkDocumentSectionRules(document, type).map(({ rule, diagnostic }) => ({
      rule,
      diagnostic: { ...diagnostic, file: path } satisfies FileDiagnostic,
    })),
  );
  const states = statesOf(
    project,
    found.map((each) => each.diagnostic),
  );
  const rank: Readonly<Record<ProblemState, number>> = { shown: 0, accepted: 1, suppressed: 2 };
  const breaksOf = (rule: number): SectionBreakView[] => {
    const byPath = new Map<string, { problems: FileDiagnostic[]; state: ProblemState }>();
    found.forEach((each, index) => {
      const state = states.get(index)?.state;
      if (each.rule !== rule || state === undefined) return;
      const path = each.diagnostic.file;
      const before = byPath.get(path);
      byPath.set(path, {
        problems: [...(before?.problems ?? []), each.diagnostic],
        state: before === undefined || rank[state] < rank[before.state] ? state : before.state,
      });
    });
    return [...byPath].map(([path, { problems, state }]) => {
      const nodeId = problems.find((problem) => problem.nodeId !== undefined)?.nodeId;
      return {
        path,
        source: { path, ...(nodeId !== undefined ? { nodeId } : {}) },
        problems: problems.map((problem) => problem.message),
        state,
      };
    });
  };

  return {
    name: type.name,
    ...(type.record !== undefined ? { record: type.record } : {}),
    ...(key !== undefined ? { key: key.name } : {}),
    ...(key?.sequence !== undefined ? { sequence: key.sequence } : {}),
    ...(nextKey !== undefined ? { nextKey } : {}),
    ...(type.records !== undefined ? { records: type.records } : {}),
    ...(type.fileName !== undefined ? { fileName: type.fileName } : {}),
    example,
    documents: documents.length,
    sections: type.sections.map((section, rule) => ({
      heading: section.heading,
      level: section.level,
      required: section.required,
      ...(section.content !== undefined ? { content: section.content } : {}),
      breaks: breaksOf(rule),
    })),
  };
}

/**
 * How many parts of the data differ between the saved project file and the text being edited: a
 * record type, a document type, a set or a level of a check that was added, changed or removed,
 * and any other setting of the file that changed.
 */
export function dataChangeCount(saved: string, current: string): number {
  if (saved === current) return 0;
  const before = parseProject(saved).settings;
  const after = parseProject(current).settings;
  const named = (list: readonly { readonly name: string }[] | undefined) =>
    new Map((list ?? []).map((each) => [each.name, JSON.stringify(each)]));
  const differ = (a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): number =>
    [...new Set([...a.keys(), ...b.keys()])].filter((key) => a.get(key) !== b.get(key)).length;
  const checks = (settings: ProjectSettings) => new Map<string, string>(settings.checks ?? []);
  // Each setting of the view Project (ADR 0215), property and link on its own.
  const values = (settings: ProjectSettings) =>
    new Map(
      Object.entries({
        ...settings,
        ...settings.defaults,
        defaults: undefined,
        recordTypes: undefined,
        documentTypes: undefined,
        data: undefined,
        checks: undefined,
        fields: undefined,
        linkSchemes: undefined,
      }).flatMap(([name, value]): [string, string][] =>
        value === undefined ? [] : [[name, JSON.stringify(value)]],
      ),
    );
  const properties = (settings: ProjectSettings) =>
    new Map([...(settings.fields ?? [])].map(([name, field]) => [name, JSON.stringify(field)]));
  const links = (settings: ProjectSettings) => new Map(Object.entries(settings.linkSchemes ?? {}));
  const count =
    differ(named(before.recordTypes), named(after.recordTypes)) +
    differ(named(before.documentTypes), named(after.documentTypes)) +
    differ(named(before.data), named(after.data)) +
    differ(checks(before), checks(after)) +
    differ(values(before), values(after)) +
    differ(properties(before), properties(after)) +
    differ(links(before), links(after));
  // A change of comments or layout alone is still a change of the file.
  return Math.max(1, count);
}
