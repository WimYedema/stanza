// Prints each source file of the packages, or of a folder, with the first sentence of the comment
// that describes it: the comment before its first import, else a doc comment that stands alone,
// else the doc comment of its first export (B-367). Finding where something lives then takes one call.
// Usage: node scripts/module-map.mjs [folder ...]     a map of the folders, or of all packages
//        node scripts/module-map.mjs --check          lists the source files without a doc comment
// Tests, test fakes, `index.ts` and declaration files are left out. Needs no build.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const check = args.includes('--check');
const folders = args.filter((arg) => arg !== '--check');

const skipped = (name) =>
  /\.(test|testing)\.ts$/.test(name) || name === 'index.ts' || name.endsWith('.d.ts');

/** The source files under a folder, sorted, as paths from the root of the repository. */
function sourceFiles(folder) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== 'dist') walk(path);
      } else if (/\.tsx?$/.test(entry.name) && !skipped(entry.name)) {
        found.push(relative(root, path).split(sep).join('/'));
      }
    }
  };
  walk(join(root, folder));
  // By folder, then by name, so that each folder is listed once.
  const split = (file) => [
    file.slice(0, file.lastIndexOf('/')),
    file.slice(file.lastIndexOf('/') + 1),
  ];
  return found.sort((a, b) => {
    const [folderA, nameA] = split(a);
    const [folderB, nameB] = split(b);
    return folderA === folderB ? nameA.localeCompare(nameB) : folderA.localeCompare(folderB);
  });
}

/** The text of a doc comment, without its stars, as one line. */
const commentText = (comment) =>
  comment
    .replace(/^\/\*\*|\*\/$/g, '')
    .split('\n')
    .map((line) => line.replace(/^\s*\*\s?/, '').trim())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * The comment that describes a file: the one before its first import, else a doc comment that
 * stands alone, else that of its first export.
 */
function describe(text) {
  const body = text.replace(/^#!.*\n/, '');
  const firstImport = body.search(/^(?:import|export)\s/m);
  const head = firstImport < 0 ? '' : body.slice(0, firstImport);
  const headDoc = /\/\*\*[\s\S]*?\*\//.exec(head);
  if (headDoc !== null) return commentText(headDoc[0]);
  const headLines = /^((?:\/\/.*\n)+)/.exec(head);
  if (headLines !== null) {
    return headLines[1]
      .split('\n')
      .map((line) => line.replace(/^\/\/\s?/, '').trim())
      .join(' ')
      .trim();
  }
  // A doc comment that stands alone, with a blank line after it, describes the file.
  const alone = /^(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\n\n/m.exec(body);
  if (alone !== null) return commentText(alone[1]);
  // Else the doc comment right before the first declaration that is exported.
  const exported = /(\/\*\*(?:(?!\*\/)[\s\S])*\*\/)\s*\n\s*export\s+(?!\{|\*|type\s*\{)/.exec(body);
  return exported === null ? undefined : commentText(exported[1]);
}

/** The first sentence of a description, at most about one line long. */
function firstSentence(text) {
  const end = /[.!?](?=\s+[A-Z`(]|$)/.exec(text);
  const sentence = end === null ? text : text.slice(0, end.index + 1);
  return sentence.length > 150 ? `${sentence.slice(0, 147)}...` : sentence;
}

const packages = readdirSync(join(root, 'packages'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `packages/${entry.name}/src`);
const files = (folders.length > 0 ? folders : packages).flatMap(sourceFiles);

if (check) {
  const missing = files.filter(
    (file) => describe(readFileSync(join(root, file), 'utf8')) === undefined,
  );
  for (const file of missing) console.error(`${file}: no doc comment describes this file`);
  if (missing.length > 0) {
    console.error(`${String(missing.length)} source files without a doc comment (B-367).`);
    process.exit(1);
  }
  console.log(`Checked ${String(files.length)} source files: each has a doc comment.`);
} else {
  let folder = '';
  for (const file of files) {
    const slash = file.lastIndexOf('/');
    if (file.slice(0, slash) !== folder) {
      folder = file.slice(0, slash);
      console.log(`\n${folder}/`);
    }
    const description = describe(readFileSync(join(root, file), 'utf8'));
    console.log(
      `  ${file.slice(slash + 1)}: ${description === undefined ? '(none)' : firstSentence(description)}`,
    );
  }
}
