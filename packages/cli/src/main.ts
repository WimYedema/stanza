#!/usr/bin/env node
/** The `stanza` command: runs the command line on the arguments of the process. */
import { run } from './run.js';

// What reads the output may stop before the end, as `| head` does; that is no error.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') throw error;
  process.exit();
});

process.exitCode = await run(process.argv.slice(2), {
  cwd: process.cwd(),
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
});
