/**
 * The records and data of the project as the document webview last heard them from the host: the
 * sets of data for the views (ADR 0111), the record types for forms (ADR 0113), and the records in
 * sections of the document's type (ADR 0118).
 */
import {
  DEFINITION_FIELD,
  TERM_FIELD,
  projectTerms,
  recordField,
  termsSet,
  withStyledRecordHeadings,
  type Document,
  type PlainDataSet,
  type RecordType,
  type Stylesheet,
} from '@stanza/core';
import type { EditorRecords, EditorTerm, RecordPlace } from '@stanza/editor';
import type { DataSetView, RecordsView } from '../../shared/protocol.js';
import { typeRecords } from './records.js';
import { cellLines, viewDrawer, type HeldRows } from './views.js';

export class ProjectRecords {
  /** The project's sets of data, as the host last sent them; undefined until the project is read. */
  dataSets: readonly DataSetView[] | undefined;
  /** The record types of the project. */
  recordTypes: readonly RecordType[] = [];
  /** The document types with records in their sections. */
  private views: readonly RecordsView[] = [];
  /** The type of this document. */
  private documentType: string | undefined;

  /** The stylesheet that the views are drawn with: the editor's, when there is one. */
  constructor(private readonly stylesheet: () => Stylesheet | undefined) {}

  /** Takes the document types with records in their sections. */
  setViews(views: readonly RecordsView[]): void {
    this.views = views;
  }

  /** Takes the type of the document, and says whether it changed, so the records are drawn again. */
  setDocumentType(type: string | undefined): boolean {
    if (type === this.documentType) return false;
    this.documentType = type;
    return true;
  }

  /**
   * What finds the records in sections of this document, for the editor: its type, or else the
   * headings that say so (ADR 0176), with the keys of their sets and where the records of the
   * project are, for the keys in reference fields (ADR 0142).
   */
  current(): EditorRecords {
    const { dataSets } = this;
    const places = dataSets === undefined ? {} : { places: recordPlaces(dataSets) };
    if (this.recordsOfType()) {
      const document = typeRecords(this.views, this.recordTypes, this.documentType);
      return { ...(document !== undefined ? { document } : {}), ...places };
    }
    const setKeys = (name: string): readonly string[] =>
      dataSets
        ?.find((set) => set.name === name)
        ?.records.flatMap((record) => (record.key === undefined ? [] : [record.key])) ?? [];
    return { types: this.recordTypes, setKeys, ...places };
  }

  /** Whether the document has a type that gives its sections properties (ADR 0118). */
  recordsOfType(): boolean {
    return this.views.some((view) => view.documentType === this.documentType);
  }

  /**
   * A document with its record headings in the style they are drawn in, which has no number: for
   * what lists the headings with their numbers.
   */
  styled(document: Document): Document {
    return withStyledRecordHeadings(document, {
      recordTypes: this.recordTypes,
      documentTypes: this.views.map((view) => ({
        name: view.documentType,
        records: { type: view.recordType, level: view.level },
        sections: view.named.map((heading) => ({ heading, level: view.level, required: false })),
      })),
    });
  }

  /** The set that holds the project's terms (ADR 0158), once the sets of data are known. */
  termsSet(): DataSetView | undefined {
    return this.dataSets === undefined ? undefined : termsSet(undefined, this.dataSets);
  }

  /**
   * The project's terms with their definitions as lines, for the editor (ADR 0158); undefined until
   * the sets of data are known. They are made again only when the sets are.
   */
  terms(): readonly EditorTerm[] | undefined {
    if (this.dataSets === undefined) return undefined;
    if (this.termsFrom === this.dataSets) return this.madeTerms;
    const sets = this.dataSets as readonly PlainDataSet[];
    const set = termsSet(undefined, sets);
    const label = (name: string, fallback: string): string =>
      (set === undefined ? undefined : recordField(set.type, name)?.label) ?? fallback;
    const labels = [label(TERM_FIELD, 'Term'), label(DEFINITION_FIELD, 'Definition')] as const;
    this.termsFrom = this.dataSets;
    this.madeTerms = projectTerms(undefined, sets).map((term) => ({
      ...term,
      lines: cellLines({ text: term.definition, rich: true }),
      labels,
    }));
    return this.madeTerms;
  }

  private termsFrom: readonly DataSetView[] | undefined;
  private madeTerms: readonly EditorTerm[] = [];

  /** What draws the views of the document, once the sets of data are known. */
  drawViews(
    heldRows?: (id: string, text: string) => HeldRows | undefined,
  ): ReturnType<typeof viewDrawer> | undefined {
    return this.dataSets === undefined
      ? undefined
      : viewDrawer(this.dataSets, this.stylesheet, heldRows);
  }
}

/** Where each record of a type with a key is, and its title: the first set that has it wins. */
export function recordPlaces(
  sets: readonly DataSetView[],
): (type: string, key: string) => RecordPlace | undefined {
  const places = new Map<string, RecordPlace>();
  for (const set of sets) {
    for (const record of set.records) {
      if (record.key === undefined || record.source === undefined) continue;
      const name = `${set.type.name}\n${record.key}`;
      if (places.has(name)) continue;
      const title = record.values[set.type.shows ?? 'title'];
      places.set(name, {
        source: record.source,
        ...(typeof title === 'string' && title !== '' ? { title } : {}),
      });
    }
  }
  return (type, key) => places.get(`${type}\n${key}`);
}
