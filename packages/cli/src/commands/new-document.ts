/**
 * `stanza new document` (ADRs 0044, 0109): a new document in a project.
 */
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { addDocument } from '@stanza/project';
import { nodeStorage } from '../node-storage.js';
import { usageError } from './common.js';
import { type Io } from '../run.js';

/** `stanza new document <title> [project] [--type <type>]` (ADRs 0044, 0109). */
export async function newDocumentCommand(
  io: Io,
  positionals: readonly string[],
  values: Readonly<Record<string, unknown>>,
): Promise<number> {
  const usage = (message: string): number => usageError(io, message);
  const [what, title, folder = '.', ...more] = positionals;
  if (what !== 'document' || title === undefined || title.trim() === '') {
    return usage('new needs document and a title, as in: stanza new document "A title" [project].');
  }
  if (more.length > 0) return usage(`unexpected argument "${more.join(' ')}".`);
  const other = Object.keys(values).filter((key) => key !== 'type');
  if (other.length > 0) return usage('new document takes --type only.');
  const type = typeof values['type'] === 'string' ? values['type'] : undefined;
  const storage = (io.openStorage ?? nodeStorage)(resolve(io.cwd, folder));
  const added = await addDocument(storage, {
    title,
    randomBytes: () => randomBytes(10),
    ...(type !== undefined ? { type } : {}),
  });
  if (!added.ok) {
    io.stdout(
      added.reason === 'exists'
        ? `Nothing was written: ${added.existing} exists already. Choose another title.\n`
        : added.reason === 'unknown-type'
          ? `Nothing was written: "${type ?? ''}" is no document type of the project${added.types.length === 0 ? ', which has none' : `; it has ${added.types.join(', ')}`}.\n`
          : added.reason === 'project'
            ? 'Nothing was written: the project cannot be read; run "stanza validate" to see why.\n'
            : 'Nothing was written: a title is needed.\n',
    );
    return 1;
  }
  io.stdout(`Wrote ${added.document}${added.key !== undefined ? `, number ${added.key}` : ''}.\n`);
  return 0;
}
