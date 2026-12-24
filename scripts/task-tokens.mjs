// Sums what the work on a branch cost, from the transcripts Claude Code keeps on this computer (B-458).
// Usage: node scripts/task-tokens.mjs <branch>... [--transcripts <folder>]
//   A step is one answer of the model. Its context is what it read: fresh input, and what was
//   written to and read from the cache. Steps of subagents count too. More branches are summed, for
//   a task that took more than one. The last two lines are the fields of the task, to be written
//   into its section by the pull request that marks it done.
//   Transcripts are deleted after about 30 days, and those of cloud sessions are not here. Only
//   numbers are printed, never the text of a transcript.
// Needs no build.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const at = args.indexOf('--transcripts');
const folder =
  at >= 0
    ? args[at + 1]
    : join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'projects');
const branches = new Set(args.filter((_, index) => at < 0 || (index !== at && index !== at + 1)));

function stop(message) {
  console.error(message);
  process.exit(1);
}
if (branches.size === 0 || folder === undefined || [...branches].some((b) => b.startsWith('-'))) {
  stop('Usage: node scripts/task-tokens.mjs <branch>... [--transcripts <folder>]');
}
if (branches.has('master')) stop('master is the work of every task; name the branch of one.');
if (!existsSync(folder)) stop(`There are no transcripts at ${folder}.`);

const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).filter((file) =>
  file.endsWith('.jsonl'),
);

/** The usage of each step by the ID of its message, which stands on a line per part of the answer. */
const steps = new Map();
const places = new Set();
let unread = 0;
for (const file of files) {
  for (const line of readFileSync(join(folder, file), 'utf8').split('\n')) {
    if (line.trim() === '') continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      // The last line of a session that is still running may be half written.
      unread += 1;
      continue;
    }
    const usage = entry.message?.usage;
    if (entry.type !== 'assistant' || usage === undefined || !branches.has(entry.gitBranch)) {
      continue;
    }
    const count = (name) => (typeof usage[name] === 'number' ? usage[name] : 0);
    const id = entry.message.id ?? entry.uuid;
    // A later line of the same answer has the count of its output so far, so the highest is right.
    steps.set(id, {
      context:
        count('input_tokens') +
        count('cache_creation_input_tokens') +
        count('cache_read_input_tokens'),
      output: Math.max(count('output_tokens'), steps.get(id)?.output ?? 0),
    });
    if (typeof entry.cwd === 'string') places.add(entry.cwd);
  }
}

const names = [...branches].join(', ');
if (steps.size === 0) {
  stop(
    `No step on ${names} in ${String(files.length)} transcripts. They are deleted after about 30 days, and cloud sessions are not in them.`,
  );
}
const sum = (name) => [...steps.values()].reduce((total, step) => total + step[name], 0);
const written = (value) => value.toLocaleString('en-US');
const context = sum('context');
const output = sum('output');
console.log(`${names}, worked on in ${[...places].sort().join(', ')}`);
console.log(`  steps              ${written(steps.size)}`);
console.log(`  context tokens     ${written(context)}`);
console.log(`  context per step   ${written(Math.round(context / steps.size))}`);
console.log(`  output tokens      ${written(output)}`);
if (unread > 0) console.log(`  lines not read     ${written(unread)}`);
console.log('');
console.log(`- steps: ${String(steps.size)}`);
console.log(`- tokens: ${String(context + output)}`);
