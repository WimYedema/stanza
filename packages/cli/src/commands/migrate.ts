/**
 * `stanza migrate` (ADRs 0083, 0208): a project of an older format made into a Keimeno project.
 */
import { applyMigration, planMigration, type ProjectStorage } from '@stanza/project';
import { nodeRemove } from '../node-storage.js';
import { exitCode, plural, formatDiagnostic } from './common.js';
import { type Io } from '../run.js';

/** `stanza migrate [folder]` (ADRs 0083, 0208): turns an older project into a Keimeno project. */
export async function migrateCommand(
  io: Io,
  storage: ProjectStorage,
  root: string,
  check: boolean,
): Promise<number> {
  const plan = await planMigration(storage);
  io.stdout(plan.diagnostics.map(formatDiagnostic).join(''));
  if (plan.alreadyMigrated) {
    io.stdout('This project is in the Keimeno format already; there is nothing to migrate.\n');
    return 0;
  }
  if (plan.steps.length === 0) {
    io.stdout('Nothing was written.\n');
    return exitCode(plan.diagnostics);
  }
  for (const step of plan.steps) {
    const what = step.from === step.to ? step.to : `${step.from} -> ${step.to}`;
    io.stdout(`${check ? 'to migrate' : 'migrated'} ${what} (${plural(step.changes, 'change')})\n`);
  }
  if (!check) await applyMigration(storage, plan, nodeRemove(root));
  for (const note of plan.notes) io.stdout(`Note: ${note}\n`);
  const total = plural(plan.steps.length, 'file');
  io.stdout(
    check
      ? `${total} to migrate; run without --check to write them.\n`
      : `Migrated ${total}; IDs are unchanged. Run "stanza validate" and commit: Git shows the renames.\n`,
  );
  return check ? 1 : 0;
}
