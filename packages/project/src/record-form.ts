import {
  indexReferences,
  retargetReferences,
  type Document,
  type NodeId,
  type ProjectSettings,
  type RecordType,
} from '@stanza/core';
import {
  sectionColumns,
  sectionsAsTable,
  setNameOf,
  tableAsSections,
  type SectionColumnChoices,
  type SectionColumns,
} from '@stanza/format';
import type { LoadedDataSet } from './data.js';

/**
 * A table of data becomes sections, or sections a table (ADR 0179), in a whole project: the
 * document in its new form, the set its records are in, and the references of every document to
 * them, which follow. It plans and writes nothing.
 */

/** What becomes what: the table and its columns, or the heading above the sections. */
export type RecordFormRequest =
  | {
      readonly into: 'sections';
      readonly id: NodeId;
      /** Which columns are the heading and the text; those to start with when left out. */
      readonly columns?: SectionColumns;
    }
  | { readonly into: 'table'; readonly id: NodeId };

/** What a project needs to have for it. */
export interface RecordFormProject {
  readonly settings: Pick<ProjectSettings, 'recordTypes' | 'documentTypes'>;
  readonly documents: readonly { readonly path: string; readonly document: Document }[];
  readonly data: readonly Pick<LoadedDataSet, 'name' | 'catalogued' | 'source'>[];
}

export interface PlannedReferences {
  readonly path: string;
  readonly document: Document;
  readonly count: number;
}

export interface RecordFormChange {
  readonly recordType: RecordType;
  readonly records: number;
  /** The document that holds them, in its new form. */
  readonly document: Document;
  /** How many references to them there are in it. */
  readonly references: number;
  /** The other documents with references to them, with those changed. */
  readonly others: readonly PlannedReferences[];
  /** The set of the records afterwards. */
  readonly set: string;
  /** The set they were in, when it has others too and they become a set of their own. */
  readonly leaves?: string;
  /** The entry of the catalogue that names the table, which goes. */
  readonly entry?: string;
  /** Of sections: where they are, and what the form asks and says. */
  readonly sections?: {
    readonly choices: SectionColumnChoices;
    readonly columns: SectionColumns;
    readonly heading: string;
    readonly added: boolean;
    readonly moved: number;
    readonly richer?: string;
  };
}

/** What is in the way, with the columns to choose others from when that may help. */
export interface RecordFormRefused {
  readonly refused: string;
  readonly choices?: SectionColumnChoices;
  readonly columns?: SectionColumns;
}

/** A set of tables or of sections, by the table or heading `id` in it. */
function setOf(
  data: RecordFormProject['data'],
  id: NodeId,
): { readonly name: string; readonly catalogued: boolean; readonly alone: boolean } | undefined {
  for (const { name, catalogued, source } of data) {
    if (source.kind === 'table' && source.id === id) return { name, catalogued, alone: true };
    const places =
      source.kind === 'tables'
        ? source.tables
        : source.kind === 'headings'
          ? source.headings
          : undefined;
    if (places?.some((place) => place.id === id) !== true) continue;
    return { name, catalogued: false, alone: places.length === 1 };
  }
  return undefined;
}

/**
 * The plan for the document at `path`, whose text now is `document`, or what is in the way.
 */
export function planRecordForm(
  project: RecordFormProject,
  path: string,
  document: Document,
  request: RecordFormRequest,
  generate: () => NodeId,
): RecordFormChange | RecordFormRefused {
  const recordTypes = project.settings.recordTypes ?? [];
  const { id, into } = request;
  const block = document.blocks.find((each) => each.id === id);
  const typeName =
    block?.type === 'table'
      ? block.recordType
      : block?.type === 'heading'
        ? block.records?.type
        : undefined;
  const recordType = recordTypes.find((type) => type.name === typeName);
  if (block === undefined || recordType === undefined) {
    return {
      refused:
        into === 'sections'
          ? 'It is no table of data at the top level of the document.'
          : 'The sections under this heading have no properties.',
    };
  }
  // A set is of tables or of sections (ADR 0176): beside others they become a set of their own.
  const now = setOf(project.data, id);
  const taken = new Set(project.data.map((set) => set.name));
  const kept = now === undefined || now.alone;
  const set = kept
    ? (now?.name ?? recordType.name)
    : setNameOf(`${recordType.name}-${into === 'sections' ? 'sections' : 'table'}`, taken);
  const context = {
    recordTypes,
    documentTypes: project.settings.documentTypes ?? [],
    ...(set === recordType.name ? {} : { set }),
    generate,
  };

  let sections: RecordFormChange['sections'];
  let made;
  if (request.into === 'sections') {
    if (block.type !== 'table') return { refused: 'It is no table of data.' };
    const choices = sectionColumns(block, recordType);
    if (choices === undefined) {
      return { refused: 'The table has no column of text, which the headings of sections need.' };
    }
    const columns = request.columns ?? choices.start;
    const planned = tableAsSections(document, id, columns, context);
    if ('refused' in planned) return { ...planned, choices, columns };
    made = planned;
    const { heading, added, moved, richer } = planned;
    sections = {
      choices,
      columns,
      heading,
      added,
      moved,
      ...(richer !== undefined ? { richer } : {}),
    };
  } else {
    const planned = sectionsAsTable(document, id, context);
    if ('refused' in planned) return planned;
    made = planned;
  }

  // A row of a type without a field `title` shows it by the name of its field.
  const titled = recordType.fields.some((field) => field.name === 'title');
  const moved = { targets: made.targets, ...(titled ? {} : { title: made.title }) };
  const own = retargetReferences(made.document, moved);
  const others = project.documents
    .filter((each) => each.path !== path)
    .map((each) => ({ path: each.path, ...retargetReferences(each.document, moved) }));
  const gone = new Set<string>(made.gone);
  for (const each of [{ path, document: own.document }, ...others]) {
    const lost = indexReferences(each.document).references.find(({ target }) => gone.has(target));
    if (lost === undefined) continue;
    return {
      refused: `The reference "${lost.text}" in ${each.path} points at text that would become part of a ${into === 'table' ? 'cell' : 'section'}, where it cannot. Point it at the whole ${into === 'table' ? 'section' : 'row'} first.`,
    };
  }
  return {
    recordType,
    records: made.records,
    document: own.document,
    references: own.count,
    others: others.filter(({ count }) => count > 0),
    set,
    ...(kept ? {} : { leaves: now.name }),
    ...(now?.catalogued === true ? { entry: now.name } : {}),
    ...(sections !== undefined ? { sections } : {}),
  };
}
