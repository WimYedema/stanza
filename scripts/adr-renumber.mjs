// Gives the ADRs of this branch whose numbers master has taken the next free numbers (ADR 0150).
// Usage: node scripts/adr-renumber.mjs [--base origin/master] [--apply]
//   Compares the branch, as the working tree has it, with the base: an ADR file that the base does
//   not have, with a number that an ADR of the base has, gets the next number free in both. Its
//   file is renamed, its `number` field changed, and the number changed in each line that the
//   branch added, in any file, since the point where it left the base. A line the branch added
//   that names the base's ADR of that number changes too, so read the list it prints. Without
//   --apply it only prints. Fetch first; it reads only the refs that are there.
// Needs no build.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const apply = args.includes('--apply');
const baseAt = args.indexOf('--base');
const base = baseAt >= 0 ? args[baseAt + 1] : 'origin/master';
const git = (...words) => execFileSync('git', words, { cwd: root, encoding: 'utf8' });
const DOCUMENTS = 'docs/documents';
const adrNumber = (file) => /^(\d{4})-.*\.stanza\.md$/.exec(file)?.[1];

const fork = git('merge-base', 'HEAD', base).trim();
const baseFiles = git('ls-tree', '--name-only', `${base}:${DOCUMENTS}`).split('\n').filter(Boolean);
const forkFiles = new Set(
  git('ls-tree', '--name-only', `${fork}:${DOCUMENTS}`).split('\n').filter(Boolean),
);
const ours = readdirSync(join(root, DOCUMENTS)).filter((file) => adrNumber(file) !== undefined);
const taken = new Set([...baseFiles, ...ours].map(adrNumber).filter(Boolean));
const baseNumbers = new Map(
  baseFiles.flatMap((file) => (adrNumber(file) === undefined ? [] : [[adrNumber(file), file]])),
);

// The branch's own ADRs: those the fork point did not have and the base does not have either.
const clashes = ours.filter(
  (file) => !forkFiles.has(file) && !baseFiles.includes(file) && baseNumbers.has(adrNumber(file)),
);
if (clashes.length === 0) {
  console.log(`No ADR of this branch has a number that ${base} has taken.`);
  process.exit(0);
}
let next = Math.max(...[...taken].map(Number));
const renumbered = clashes.map((file) => {
  next += 1;
  const to = String(next).padStart(4, '0');
  return { file, from: adrNumber(file), to, renamed: file.replace(/^\d{4}/, to) };
});

/** The lines the branch added to each file since the fork point, the working tree included. */
function addedLines() {
  const added = new Map();
  let file;
  for (const line of git('diff', '-U0', '--no-color', fork, '--').split('\n')) {
    const header = /^\+\+\+ b\/(.*)$/.exec(line);
    if (header !== null) {
      file = header[1];
      added.set(file, new Set());
    } else if (file !== undefined && line.startsWith('+') && !line.startsWith('+++')) {
      added.get(file).add(line.slice(1));
    }
  }
  for (const untracked of git('ls-files', '--others', '--exclude-standard').split('\n')) {
    if (untracked === '' || untracked.startsWith('docs/reviews/')) continue;
    const text = readFileSync(join(root, untracked), 'utf8');
    added.set(untracked, new Set(text.split('\n')));
  }
  return added;
}

const changes = [];
for (const [file, lines] of addedLines()) {
  const path = join(root, file);
  if (!existsSync(path)) continue;
  const text = readFileSync(path, 'utf8');
  let changed = false;
  const out = text.split('\n').map((line, index) => {
    if (!lines.has(line)) return line;
    let result = line;
    for (const { from, to } of renumbered)
      result = result.replace(new RegExp(`\\b${from}\\b`, 'g'), to);
    if (result !== line) {
      changed = true;
      changes.push(`${file}:${String(index + 1)}: ${result.trim().slice(0, 140)}`);
    }
    return result;
  });
  if (changed && apply) writeFileSync(path, out.join('\n'));
}

for (const { file, from, to, renamed } of renumbered) {
  console.log(`ADR ${from} -> ${to}: ${file} -> ${renamed} (${base} has ${baseNumbers.get(from)})`);
  if (apply) renameSync(join(root, DOCUMENTS, file), join(root, DOCUMENTS, renamed));
}
console.log(changes.length === 0 ? 'No lines to change.' : `Lines:\n${changes.join('\n')}`);
console.log(
  apply
    ? 'Done; run npm run docs:fix and check the lines above.'
    : 'Nothing changed: give --apply.',
);
