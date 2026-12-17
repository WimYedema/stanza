/**
 * `stanza hints` (ADR 0152): the hints of each document of a project, as the Hints tab lists them,
 * so that a project can be looked through after an update. Hints are not checks: the command
 * changes nothing and exits 0 whatever it finds, unless the project cannot be read.
 */
import { loadProject, projectHints, type ProjectStorage } from '@stanza/project';
import { plural } from './common.js';
import type { Io } from '../run.js';

/** `stanza hints [project]` (ADR 0152): prints a line for each hint, and how many there are. */
export async function hintsCommand(
  io: Io,
  storage: ProjectStorage,
  files: readonly string[] | undefined,
): Promise<number> {
  const loaded = await loadProject(storage);
  if (loaded.settings === undefined || loaded.stylesheet === undefined) {
    io.stderr('stanza: the project file or its stylesheet cannot be read; run stanza validate.\n');
    return 1;
  }
  const hints = await projectHints(storage, loaded, files);
  for (const hint of hints) {
    const where = hint.line === undefined ? hint.path : `${hint.path}:${String(hint.line)}`;
    io.stdout(`${where}: ${hint.kind}: ${hint.label}\n`);
  }
  const documents = new Set(hints.map((hint) => hint.path)).size;
  io.stdout(
    hints.length === 0
      ? 'No hints.\n'
      : `${plural(hints.length, 'hint')} in ${plural(documents, 'document')}. Use them in the Hints tab of the editor.\n`,
  );
  return 0;
}
