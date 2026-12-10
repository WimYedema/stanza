/**
 * `stanza diagrams` (ADR 0104): draws the pictures of a project's diagrams, or checks them.
 */
import {
  drawDiagrams,
  planDiagrams,
  type DiagramDrawer,
  type DrawResult,
  type PlannedDiagram,
  type ProjectDiagnostic,
  type ProjectStorage,
} from '@stanza/project';
import { openMermaidDrawer } from '../mermaid-drawer.js';
import { plural, formatDiagnostic } from './common.js';
import type { Io } from '../run.js';

/**
 * A Mermaid error on one line: its first line, which names the line of the source, and its last,
 * which says what was expected. The lines between show the place with a pointer, which a
 * diagnostic on one line cannot keep.
 */
function oneLine(error: string): string {
  const lines = error
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  const first = lines[0] ?? '';
  const last = lines.at(-1) ?? '';
  return lines.length > 1 ? `${first} ${last}` : first;
}

/**
 * `stanza diagrams` (ADR 0104): draws the diagrams whose pictures are missing or out of date and
 * removes the pictures no diagram uses; with `check`, only lists them. 0 when everything is
 * current or was drawn, 1 when something is out of date (`--check`) or could not be drawn, and 2
 * when the project cannot be read or there is no browser.
 */
export async function diagrams(
  io: Io,
  storage: ProjectStorage,
  remove: (path: string) => Promise<void>,
  check: boolean,
): Promise<number> {
  const plan = await planDiagrams(storage);
  if (plan.diagnostics.length > 0) {
    io.stdout(plan.diagnostics.map(formatDiagnostic).join(''));
    return 2;
  }
  const todo = plan.diagrams.filter((d) => d.state !== 'current');
  const where = (d: PlannedDiagram): string => `${d.file} #${d.id}`;
  if (check) {
    for (const d of todo)
      io.stdout(`${d.state === 'missing' ? 'missing' : 'out of date'}: ${where(d)}\n`);
    for (const path of plan.unused) io.stdout(`unused: ${path}\n`);
    io.stdout(
      `Checked ${plural(plan.diagrams.length, 'diagram')}: ${String(todo.length)} to draw, ${plural(plan.unused.length, 'unused file')}.\n`,
    );
    if (todo.length > 0 || plan.unused.length > 0) {
      io.stdout('Run "stanza diagrams" to draw them and remove the unused files.\n');
      return 1;
    }
    return 0;
  }
  if (todo.length === 0 && plan.unused.length === 0) {
    io.stdout(`Checked ${plural(plan.diagrams.length, 'diagram')}: all pictures are current.\n`);
    return 0;
  }
  let drawer: DiagramDrawer = {
    draw: () => Promise.resolve({ error: 'not drawn' }),
    png: () => Promise.resolve(new Uint8Array()),
  };
  let close = (): Promise<void> => Promise.resolve();
  if (todo.length > 0) {
    const opened = await (io.openDrawer ?? openMermaidDrawer)();
    if (!opened.ok) {
      io.stderr(`stanza: cannot draw diagrams: ${opened.message} Nothing was changed.\n`);
      return 2;
    }
    ({ drawer, close } = opened);
  }
  let result: DrawResult;
  try {
    result = await drawDiagrams(storage, plan, drawer, remove);
  } finally {
    await close();
  }
  const failed: ProjectDiagnostic[] = [];
  for (const entry of result.drawn) {
    if (entry.ok) io.stdout(`drew ${where(entry.diagram)}\n`);
    else {
      failed.push({
        file: entry.diagram.file,
        nodeId: entry.diagram.id,
        severity: 'error',
        code: 'diagram-not-drawn',
        message: `Mermaid could not draw the diagram; its older picture, if any, is kept. ${oneLine(entry.error)}`,
      });
    }
  }
  for (const path of result.removed) io.stdout(`removed ${path}\n`);
  io.stdout(failed.map(formatDiagnostic).join(''));
  const drawn = result.drawn.filter((entry) => entry.ok).length;
  io.stdout(
    `Drew ${plural(drawn, 'diagram')}, removed ${plural(result.removed.length, 'file')}${failed.length > 0 ? `; ${String(failed.length)} could not be drawn` : ''}.\n`,
  );
  return failed.length > 0 ? 1 : 0;
}
