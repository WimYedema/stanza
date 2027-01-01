// Moves the done items of the backlog to the release notes of a version (ADR 0150).
// Usage: node scripts/release-notes.mjs 0.7.0 [--since 2026-12-13]
//   Each item of `backlog.stanza.md` with a `done` field moves, in the order of its done date, to
//   `release-notes-0-7-0.stanza.md`, which is made when it is not there. With --since, the items of
//   `backlog-done.stanza.md` done on or after that date move too, as those done after 0.6.0 do for
//   0.7.0. Run `npm run docs:fix` after it, which gives a new document its IDs.
// Needs no build.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const documents = fileURLToPath(new URL('../docs/documents/', import.meta.url));
const args = process.argv.slice(2);
const version = args.find((arg) => /^\d+\.\d+\.\d+$/.test(arg));
const sinceAt = args.indexOf('--since');
const since = sinceAt >= 0 ? args[sinceAt + 1] : undefined;
if (version === undefined || (sinceAt >= 0 && !/^\d{4}-\d{2}-\d{2}$/.test(since ?? ''))) {
  console.error('Usage: node scripts/release-notes.mjs <version> [--since YYYY-MM-DD]');
  process.exit(1);
}

const path = (file) => join(documents, file);
const read = (file) => readFileSync(path(file), 'utf8').replaceAll('\r\n', '\n');

/**
 * The item sections of a document at a heading level: each from its annotation, if any, to the
 * next annotation or heading of that level or above, with its key and done date.
 */
function sections(text, level) {
  const found = [];
  const heading = new RegExp(
    `^(<!-- stanza: #\\w+ -->\\n)?${'#'.repeat(level)} (B-\\d+): .*$`,
    'gm',
  );
  for (const match of text.matchAll(heading)) {
    const start = match.index;
    const rest = text.slice(start + match[0].length);
    const next = new RegExp(`^(<!-- stanza: #\\w+ -->\\n)?#{1,${String(level)}} `, 'm').exec(rest);
    const end = next === null ? text.length : start + match[0].length + next.index;
    const body = text.slice(start, end);
    const done = /^- done: (\d{4}-\d{2}-\d{2})$/m.exec(body)?.[1];
    found.push({ key: match[2], start, end, body: body.trimEnd(), done });
  }
  return found;
}

/** The text without the sections, and the sections as they go into the notes, at level 2. */
function take(file, level, wanted) {
  const text = read(file);
  const moved = sections(text, level).filter(wanted);
  let rest = text;
  for (const section of [...moved].reverse()) {
    rest = rest.slice(0, section.start) + rest.slice(section.end);
  }
  const lifted = moved.map((section) => ({
    ...section,
    body: section.body.replace(/^### (B-\d+): /m, '## $1: '),
  }));
  return { rest, moved: lifted };
}

const open = take('backlog.stanza.md', 3, (section) => section.done !== undefined);
const old =
  since === undefined
    ? { rest: undefined, moved: [] }
    : take('backlog-done.stanza.md', 2, (section) => (section.done ?? '') >= since);
const moved = [...old.moved, ...open.moved].sort((a, b) => a.done.localeCompare(b.done));
if (moved.length === 0) {
  console.log('No done items to move.');
  process.exit(0);
}

const notesFile = `release-notes-${version.replaceAll('.', '-')}.stanza.md`;
const notes = existsSync(path(notesFile))
  ? read(notesFile)
  : [
      '---',
      'stanza-format: 1',
      `title: "Release ${version}"`,
      'type: "release-notes"',
      '---',
      '',
      `# Release ${version}`,
      '',
      `The backlog items done for release ${version}, in the order they were done (ADR 0150).`,
      '',
    ].join('\n');
const written = `${notes.trimEnd()}\n\n${moved.map((section) => section.body).join('\n\n')}\n`;
writeFileSync(path(notesFile), written);
writeFileSync(path('backlog.stanza.md'), open.rest.replace(/\n{3,}/g, '\n\n'));
if (old.rest !== undefined) {
  writeFileSync(path('backlog-done.stanza.md'), old.rest.replace(/\n{3,}/g, '\n\n'));
}
console.log(`Moved to ${notesFile}: ${moved.map((section) => section.key).join(', ')}.`);
console.log('Run npm run docs:fix to give the new document its IDs.');
