// Prints a backlog item or an ADR without reading the backlog or the ADR index whole (B-368).
// Usage: node scripts/docs.mjs B-277          the item, from the backlog files, with the titles
//                                             of what it depends on and the ADRs that name it
//        node scripts/docs.mjs 0126 [--full]  the ADR, what it refines and what refines it, each
//                                             way transitively, one line each; --full adds the text
//        node scripts/docs.mjs --find words   the items and ADRs whose title or summary has the words
// Needs no build.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const documents = fileURLToPath(new URL('../docs/documents/', import.meta.url));
const args = process.argv.slice(2);
const full = args.includes('--full');
const find = args.includes('--find');
const words = args.filter((arg) => !arg.startsWith('--'));

/** The text of a document without the annotations that give its blocks their IDs. */
const read = (file) =>
  readFileSync(join(documents, file), 'utf8').replace(/^<!-- stanza: #\w+ -->\n/gm, '');

/** The fields of the front matter of a document: strings, and lists of strings. */
function frontMatter(text) {
  const fields = {};
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (match === null) return fields;
  let list;
  for (const line of match[1].split('\n')) {
    const item = /^\s+- "?(.*?)"?$/.exec(line);
    if (item !== null && list !== undefined) {
      list.push(item[1]);
      continue;
    }
    const field = /^([\w-]+):\s*"?(.*?)"?$/.exec(line);
    if (field === null) continue;
    if (field[2] === '') fields[field[1]] = list = [];
    else {
      fields[field[1]] = field[2];
      list = undefined;
    }
  }
  return fields;
}

/**
 * The items of the backlog, `backlog-done` and the release notes, by key: heading, fields, text,
 * the file and whether it is done. An open item with a `done` field is done and not yet released
 * (ADR 0150).
 */
function backlog() {
  const items = new Map();
  const notes = readdirSync(documents).filter((file) =>
    /^release-notes-.*\.stanza\.md$/.test(file),
  );
  for (const [file, moved] of [
    ['backlog.stanza.md', false],
    ['backlog-done.stanza.md', true],
    ...notes.map((note) => [note, true]),
  ]) {
    const text = read(file);
    const heading = /^(#{2,3}) (B-\d+): (.*)$/gm;
    const starts = [...text.matchAll(heading)];
    for (const [index, start] of starts.entries()) {
      // An item runs to the next heading of its level or above.
      const rest = text.slice(start.index + start[0].length);
      const next = new RegExp(`^#{1,${String(start[1].length)}} `, 'm').exec(rest);
      const body = (next === null ? rest : rest.slice(0, next.index)).trim();
      const fields = Object.fromEntries(
        [...body.matchAll(/^- ([\w-]+): (.*)$/gm)].map((field) => [field[1], field[2]]),
      );
      const done = moved || fields.done !== undefined;
      items.set(start[2], { key: start[2], title: start[3], body, fields, done, file, index });
    }
  }
  return items;
}

/** The ADRs by number: title, status, summary, refines, items, and their file. */
function adrs() {
  const found = new Map();
  for (const file of readdirSync(documents)) {
    if (!/^\d{4}-.*\.stanza\.md$/.test(file)) continue;
    const text = read(file);
    const fields = frontMatter(text);
    found.set(fields.number ?? file.slice(0, 4), {
      number: fields.number ?? file.slice(0, 4),
      title: fields.title ?? file,
      status: fields.status ?? '',
      summary: fields.summary ?? '',
      refines: fields.refines ?? [],
      items: fields.items ?? [],
      file,
      text: text.replace(/^---\n[\s\S]*?\n---\n/, '').trim(),
    });
  }
  return found;
}

const adrLine = (adr, indent = '') =>
  `${indent}${adr.number} ${adr.title} [${adr.status}]: ${adr.summary}`;
const itemLine = (item) => `${item.key}: ${item.title}${item.done ? ' (done)' : ''}`;

/** The ADRs reached from one by a step, transitively, nearest first, each once. */
function chain(all, start, step) {
  const seen = new Set([start]);
  const order = [];
  let frontier = [start];
  while (frontier.length > 0) {
    const next = [];
    for (const number of frontier) {
      for (const reached of step(number)) {
        if (seen.has(reached) || !all.has(reached)) continue;
        seen.add(reached);
        order.push(reached);
        next.push(reached);
      }
    }
    frontier = next;
  }
  return order;
}

function showItem(key) {
  const item = backlog().get(key);
  if (item === undefined) return fail(`No backlog item ${key}.`);
  console.log(`${item.key}: ${item.title}${item.done ? ' (done)' : ''}`);
  console.log(`(${item.file})\n\n${item.body}`);
  const items = backlog();
  const depends = (item.fields['depends-on'] ?? '').split(/,\s*/).filter(Boolean);
  if (depends.length > 0) {
    console.log('\nDepends on:');
    for (const other of depends) {
      const found = items.get(other);
      console.log(`  ${found === undefined ? `${other} (not found)` : itemLine(found)}`);
    }
  }
  const dependents = [...items.values()].filter((other) =>
    (other.fields['depends-on'] ?? '').split(/,\s*/).includes(key),
  );
  if (dependents.length > 0) {
    console.log('\nDepended on by:');
    for (const other of dependents) console.log(`  ${itemLine(other)}`);
  }
  const named = [...adrs().values()].filter((adr) => adr.items.includes(key));
  if (named.length > 0) {
    console.log('\nADRs:');
    for (const adr of named) console.log(adrLine(adr, '  '));
  }
}

function showAdr(number) {
  const all = adrs();
  const adr = all.get(number);
  if (adr === undefined) return fail(`No ADR ${number}.`);
  console.log(`${adrLine(adr)}\n(${adr.file}; items: ${adr.items.join(', ') || 'none'})`);
  if (full) console.log(`\n${adr.text}`);
  const refines = chain(all, number, (n) => all.get(n)?.refines ?? []);
  const refinedBy = chain(all, number, (n) =>
    [...all.values()].filter((other) => other.refines.includes(n)).map((other) => other.number),
  );
  for (const [label, numbers] of [
    ['Refines, and what those refine', refines],
    ['Refined by, and what refines those (the later ones win)', refinedBy],
  ]) {
    if (numbers.length === 0) continue;
    console.log(`\n${label}:`);
    for (const n of numbers) {
      const other = all.get(n);
      console.log(adrLine(other, '  '));
      if (full) console.log(`\n${other.text}\n`);
    }
  }
}

function search(query) {
  const terms = query.map((word) => word.toLowerCase());
  const matches = (text) => terms.every((term) => text.toLowerCase().includes(term));
  for (const item of backlog().values()) {
    if (matches(item.title)) console.log(itemLine(item));
  }
  for (const adr of adrs().values()) {
    if (matches(`${adr.title} ${adr.summary}`)) console.log(adrLine(adr));
  }
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

if (find) search(words);
else if (/^B-\d+$/i.test(words[0] ?? '')) showItem(words[0].toUpperCase());
else if (/^\d{1,4}$/.test(words[0] ?? '')) showAdr(words[0].padStart(4, '0'));
else {
  console.error(
    'Usage: node scripts/docs.mjs B-277 | 0126 [--full] | --find <words>\n' +
      'A backlog item, an ADR and its chain, or a search of titles and summaries.',
  );
  process.exitCode = 2;
}
