// Traces a message of the protocols between the extension host and its webviews (B-369): where its
// type is declared in `packages/vscode/src/shared/`, and the lines outside it that send it
// (`type: 'name'`) or handle it (`case 'name'`, `.type === 'name'`).
// Usage: node scripts/trace-message.mjs review-threads   one message
//        node scripts/trace-message.mjs                  the declared types never sent or
//                                                handled, which fails `npm run check` (ADR 0174)
// Tests are left out. Needs no build.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'packages/vscode/src');
const shared = join(src, 'shared');

/** The lines of the TypeScript files under a folder, tests left out. */
function lines(folder) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.ts') && !/\.(test|testing)\.ts$/.test(entry.name)) {
        const file = relative(root, path).split(sep).join('/');
        readFileSync(path, 'utf8')
          .split('\n')
          .forEach((text, index) => found.push({ file, line: index + 1, text }));
      }
    }
  };
  walk(folder);
  return found;
}

const all = lines(src);
const inShared = (entry) => entry.file.startsWith('packages/vscode/src/shared/');
const quoted = (name) => `'${name}'`;
const declares = (entry, name) =>
  inShared(entry) && new RegExp(`\\btype: ${quoted(name)}`).test(entry.text);
const sends = (entry, name) =>
  !inShared(entry) && new RegExp(`\\btype: ${quoted(name)}`).test(entry.text);
const handles = (entry, name) =>
  !inShared(entry) &&
  new RegExp(`case ${quoted(name)}:|\\.type === ${quoted(name)}`).test(entry.text);
const show = (entry) => `  ${entry.file}:${String(entry.line)}: ${entry.text.trim()}`;

const [name] = process.argv.slice(2);
if (name !== undefined) {
  for (const [label, test] of [
    ['Declared', declares],
    ['Sent', sends],
    ['Handled', handles],
  ]) {
    const found = all.filter((entry) => test(entry, name));
    console.log(`${label}:${found.length === 0 ? ' nowhere' : ''}`);
    for (const entry of found) console.log(show(entry));
  }
} else {
  // A message's type is one string, so `'string' | 'list'` is not one.
  const declared = new Set(
    lines(shared).flatMap((entry) =>
      [...entry.text.matchAll(/\breadonly type: '([a-z][a-z-]*)'\s*[;}]/g)].map(
        (match) => match[1],
      ),
    ),
  );
  let quiet = true;
  for (const type of [...declared].sort()) {
    const sent = all.some((entry) => sends(entry, type));
    const handled = all.some((entry) => handles(entry, type));
    if (sent && handled) continue;
    quiet = false;
    console.log(
      `${type}: ${!sent && !handled ? 'never sent or handled' : sent ? 'never handled' : 'never sent'}`,
    );
  }
  if (!quiet) process.exitCode = 1;
  else console.log(`Each of the ${String(declared.size)} declared types is sent and handled.`);
}
