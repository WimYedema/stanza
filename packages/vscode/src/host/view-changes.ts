/**
 * Changing the data of a view from the view (ADR 0191), as the document editor asks for it: a value
 * written where its record is, and the other places that show the same data.
 */
import type * as vscode from 'vscode';
import { indexReferences, parseRowTarget } from '@stanza/core';
import { changeRecord, plainDataSets, type LoadedProject } from '@stanza/project';
import type { DataPlaceView, RecordValueChange, RecordValueOutcome } from '../shared/protocol.js';
import { placedViews } from './data-model.js';
import { storageOf } from './project-files.js';
import { writeInFile } from './write-in-file.js';

/**
 * Writes a value where its record is, and nothing else: what shows the same data elsewhere follows
 * when it is saved or formatted. `own` is the document in front, which is edited and not saved.
 */
export async function changeViewValue(
  root: vscode.Uri,
  project: LoadedProject,
  own: string,
  { set, record, field, value, seen, undo }: RecordValueChange,
): Promise<RecordValueOutcome> {
  const answer = await changeRecord(project, storageOf(root), {
    set,
    record,
    values: { [field]: value },
    seen: { [field]: seen },
  });
  if (answer.outcome === 'refused') return answer;
  if (answer.outcome === 'unfit' && undo !== true) {
    const messages = answer.problems.map((problem) => problem.message);
    return { outcome: 'refused', message: [...new Set(messages)].join(' ') };
  }
  const { path } = answer;
  const changed = answer.files.find((file) => file.path === path);
  const isOwn = path === own;
  const keep = isOwn ? () => undefined : undefined;
  const written =
    changed === undefined ? { saved: true } : await writeInFile(root, path, changed.text, keep);
  if ('refused' in written) return { outcome: 'refused', message: written.refused };
  return {
    outcome: 'changed',
    path,
    own: isOwn,
    saved: written.saved,
    was: answer.was?.[field] ?? '',
  };
}

/**
 * The places that show a set, in the order of the documents, without the view `except` of the
 * document `own`: the views of it, whatever their filter, since a change can bring a record in, and
 * the blocks with a reference that shows a property of one of its records (ADR 0178).
 */
export function dataPlaces(
  project: LoadedProject,
  set: string,
  own: string,
  except: string | undefined,
): readonly DataPlaceView[] {
  const loaded = plainDataSets(project.data).find((each) => each.catalogued && each.name === set);
  const targets = new Set(
    (loaded?.records ?? []).flatMap(({ source }) =>
      source?.nodeId === undefined
        ? []
        : [source.row === undefined ? source.nodeId : `${source.nodeId}/${source.row}`],
    ),
  );
  const isRecord = (target: string): boolean => {
    const row = parseRowTarget(target);
    return targets.has(row === undefined ? target : `${row.table}/${row.key}`);
  };
  const views = placedViews(project).filter(
    (placed) =>
      placed.view.data === set &&
      !(except !== undefined && placed.document === own && placed.nodeId === except),
  );
  return project.documents.flatMap(({ path, document }) => {
    const blocks = new Set<string | undefined>();
    for (const { reference, blockId } of indexReferences(document).properties) {
      if (reference.target !== undefined && isRecord(reference.target)) blocks.add(blockId);
    }
    return [
      ...views
        .filter((placed) => placed.document === path)
        .map(({ nodeId, name }): DataPlaceView => ({
          kind: 'view',
          path,
          ...(nodeId !== undefined ? { nodeId } : {}),
          ...(name !== undefined ? { name } : {}),
        })),
      ...[...blocks].map((nodeId): DataPlaceView => ({
        kind: 'reference',
        path,
        ...(nodeId !== undefined ? { nodeId } : {}),
      })),
    ];
  });
}
