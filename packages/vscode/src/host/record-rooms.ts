/**
 * Where the records of a set can move (ADR 0185): in their data file, their table, or their group in
 * the sections of their document. Nothing here reads a file.
 */
import { recordField } from '@stanza/core';
import { areasOf, type LoadedDataSet, type LoadedProject } from '@stanza/project';

/** Where the records of a set can move. */
export interface RecordRooms {
  /**
   * For each record in order, what it stays in: its data file, its table, or its group in the
   * sections of its document. Records with the same one can go before each other.
   */
  readonly of: readonly string[];
  /** The label of the field that says the group, when the sections have groups. */
  readonly group?: string;
}

/** Where the records of a set can move; undefined for one whose order is not that of its file. */
export function recordRooms(
  project: LoadedProject,
  loaded: LoadedDataSet,
): RecordRooms | undefined {
  const { source, set } = loaded;
  if (!loaded.catalogued) return undefined;
  const all = (room: string): RecordRooms => ({ of: set.records.map(() => room) });
  switch (source.kind) {
    case 'file':
      return project.settings?.data?.find((each) => each.name === loaded.name)?.owned === true
        ? all(source.path)
        : undefined;
    case 'table':
      return all(`${source.document}#${source.id}`);
    case 'tables':
      return {
        of: set.records.map((_, index) => {
          const table = source.tables[source.of[index] ?? -1];
          return table === undefined ? '' : `${table.document}#${table.id}`;
        }),
      };
    case 'sections':
    case 'headings': {
      const headings = source.kind === 'headings' ? source : undefined;
      const placeOf = (index: number): { path: string; under?: string } => {
        const heading = headings?.headings[headings.of[index] ?? -1];
        if (heading !== undefined) return { path: heading.document, under: heading.id };
        return { path: source.kind === 'sections' ? (source.paths[index] ?? '') : '' };
      };
      // The field of the group, by the document and the heading that the records are under.
      const fields = new Map<string, string | undefined>();
      const of = set.records.map((record, index) => {
        const { path, under } = placeOf(index);
        const room = `${path}#${under ?? ''}`;
        if (!fields.has(room)) {
          const document = project.documents.find((each) => each.path === path)?.document;
          const area =
            document === undefined
              ? undefined
              : areasOf(document, project.settings ?? {}).find((each) => each.area.under === under);
          fields.set(room, area?.area.records?.group?.field);
        }
        const field = fields.get(room);
        return field === undefined
          ? room
          : `${room}#${JSON.stringify(record.values.get(field) ?? '')}`;
      });
      const field = [...fields.values()].find((each) => each !== undefined);
      const group =
        field === undefined ? undefined : (recordField(set.type, field)?.label ?? field);
      return { of, ...(group !== undefined ? { group } : {}) };
    }
    case 'documents':
    case 'git':
      return undefined;
  }
}

/** A record in a section, for the outline: its set, its key and what it stays in. */
export interface SectionRecord {
  readonly set: string;
  readonly key: string;
  readonly room: string;
}

/** The records in the sections of the documents of a project, by the path and the ID of the heading. */
export function sectionRecordsOf(project: LoadedProject): ReadonlyMap<string, SectionRecord> {
  const found = new Map<string, SectionRecord>();
  for (const loaded of project.data) {
    const { source, set } = loaded;
    if (source.kind !== 'sections' && source.kind !== 'headings') continue;
    const rooms = recordRooms(project, loaded);
    if (rooms === undefined) continue;
    set.records.forEach((record, index) => {
      const path =
        source.kind === 'sections'
          ? source.paths[index]
          : source.headings[source.of[index] ?? -1]?.document;
      const { nodeId } = record.record;
      if (record.key === undefined || path === undefined || nodeId === undefined) return;
      const room = rooms.of[index] ?? '';
      found.set(`${path}#${nodeId}`, { set: loaded.name, key: record.key, room });
    });
  }
  return found;
}
