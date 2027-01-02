/**
 * What the commands of the command line share: the usage, the forms of files and dates, and the
 * report of diagnostics, summaries and exit codes.
 */
import { stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { DOCUMENT_SUFFIX, hasErrors, type ProjectDiagnostic } from '@stanza/project';
import type { Io } from '../run.js';

export const USAGE = `Usage: stanza <command> [project] [options]

Commands:
  validate [project]   Check the project and report problems.
  build [project]      Check the project and write one DOCX file per document.
  hints [project]      List the hints of each document, as the Hints tab of the editor does:
                       what could be a heading, a reference, a table with column types. It
                       changes nothing, and exits 0. --file narrows it to documents.
  format [path]        Rewrite documents in canonical form. The path is a project, or a
                       single ${DOCUMENT_SUFFIX} file. A document that holds something the
                       model cannot keep is reported and left as it is.
  import <file.docx> [project]
                       Add the content of a Word document to the project as a new
                       ${DOCUMENT_SUFFIX} document in documents/, named after the file, with IDs
                       given. An existing document is never replaced: a taken name gets a
                       number. What could not be carried over is listed.
  import cover <file.dotx|docx> [project] [--name <template>]
                       Add the cover of a Word template to the stylesheet as a new page
                       template (by default named after the file), with the styles, color and
                       font tokens it needs and its pictures in assets/<template>/. The first
                       page becomes a cover grid whose row heights are estimates, and text in
                       [square brackets] becomes metadata fields. Nothing is replaced.
  adopt <file.md> [project]
                       Add an ordinary Markdown file to the project as a new ${DOCUMENT_SUFFIX}
                       document, in the same way as import. The original is not changed. What
                       the dialect cannot hold is listed.
  new document <title> [project] [--type <type>]
                       Add a document to the project in documents/, named after its title,
                       and add it to the list of documents. With --type, it is a document of
                       that type: it gets the next number, the sections the type requires as
                       headings, and the file name the type gives. Nothing is replaced.
  records list <set> [project]
                       List the records of a set of the catalogue, one per line, with their
                       fields; long text is left out unless --fields names it.
  records get <set> <key> [project]
                       Show one record: its fields, and its text under them.
  records set <set> <key> [project] <field>=<value> ...
                       Change fields of one record, wherever it is: in a data file that Stanza
                       owns, a table, a section, or the front matter of a document. An empty
                       value takes the field away; commas separate the values of a list. When
                       a value does not fit, it is reported and nothing is written.
  records new <set> [project] <field>=<value> ...
                       Add a record with the next key: at the end of its file, table or group,
                       or as a new document.
  review inspect <file.docx> [project]
                       Read the comments of a reviewed DOCX that the project exported, and
                       list each one by document and heading, through the bookmarks of the
                       block IDs. Comments that cannot be placed and blocks without a bookmark
                       are reported. Nothing is changed.
  review get <file.docx> [project]
                       Write the comments of a reviewed DOCX into a new review document in
                       reviews/: one heading per thread, linked to its block, with replies,
                       status and reactions. Changes to the text found in the file are listed,
                       never applied. The reviewed document and earlier reviews do not change.
  review get <folder> [project]
                       The same for every document of the project that has a Word file in the
                       folder and was saved by a reviewer since, with a line for each.
  review send <document> <destination> [project]
                       Build one document and write it for review to a folder, as
                       <name>.docx, or to a .docx file, outside the project. A file that is
                       there is replaced, unless it was saved in Word since it was sent and
                       its comments were not brought in, or it is of another document.
  diagrams [project]   Draw every Mermaid diagram whose stored picture is missing or out of
                       date, with Microsoft Edge or Google Chrome as installed (or the
                       browser in STANZA_BROWSER), and store it in assets/diagrams/ as SVG
                       and PNG. Pictures that no diagram uses are removed. Nothing is
                       fetched; without a browser nothing changes.
  migrate [project]    Turn a project from before the file format was named Keimeno into
                       a Keimeno project: stanza.yaml becomes keimeno.yaml, *.stanza.md
                       becomes *.k.md, and the markup in them uses the new names. IDs do
                       not change. Nothing is written when a new name is taken.

Options for build:
  --out <dir>          Output directory, relative to the project (default: build).
  --date <date>        The date written into the files, as YYYY-MM-DD or with a time and
                       zone. The default is 1980-01-01, so that output is always the same.
  --protection <kind>  none (reviewers can comment in Word for the web too, and change the
                       text) or comments (they can only comment, in Word on the desktop), in
                       place of review-protection in the project file (default: none).
  --doc-version <text> The version the documents show, in place of the one in their front
                       matter and the one from Git: the tag of the commit, or the last tag and
                       "draft". The date they show is --date, else the date of the commit.

Options for records:
  --filter <field>=<value>
                       List only the records with this value, of a choice or yes-no field, as
                       a view does; repeat it for more fields, or for more values of one.
  --sort <fields>      Sort by these fields, separated by commas; -field is the other way
                       round, as in --sort=-done,number.
  --fields <fields>    Show these fields, separated by commas, in this order.
  --json               Write JSON: the key, the values in the form Stanza writes them, and
                       where the record is. The first three options are for list.
  --into <document>    The document a new record goes into, when the set is in more than one.
  --text-file <path>   For set and new: the long text of the record, as Markdown, from a file or
                       with - from the standard input. <field>=<path> names the field when the
                       type has more than one of rich text.

Options for review send:
  --new                Write a new file beside the one that is there, named with the day,
                       instead of replacing it.
  --force              Replace the file that is there, whatever it holds.
  --date, --protection As for build.

Options for format, migrate and diagrams:
  --check              Write nothing; list the documents that are not canonical, the files
                       that migrate would change, or the diagrams to draw. Needs no browser.

Options for format:
  --assign-ids         Also give every heading and table without an ID a new one, unique in
                       the project. With --check, a missing ID counts as not canonical.
                       Needs a project, not a single file.
  --fix-stylesheet     Also move the hex colors and font lists in the styles of the stylesheet
                       into tokens (errors raw-color and raw-font), with a token named after
                       each value that has none. Comments and layout stay. With --check, the
                       stylesheet is listed and not changed. Needs a project.
  --fix-references     Explicitly update stale reference filename hints by immutable ID.
                       Needs a project; respects --file and --check.

Options for validate and format:
  --file <path>        Select a .k.md file relative to the project; repeat for more files.
                       Needs a project directory. Validation keeps project-wide ID/reference
                       context; formatting writes only selected files.

Options for validate:
  --max-diagnostics <N>
                       Print at most N diagnostics (positive integer); still check everything
                       in scope, report total counts and return the full exit status.
  --max-warnings <N>   Exit with 1 when more than N warnings remain (0 or more), for a CI
                       that wants warnings to stop growing.
  --update-baseline    Write keimeno-baseline.yaml: it accepts every diagnostic of a check
                       found now, and nothing else. Entries with a reason are kept while
                       they match. With --file, the entries of other files are kept.

Other options:
  -h, --help           Show this help.
  -v, --version        Show the versions of stanza and of the DOCX library.

The project is a directory with a keimeno.yaml file; the default is the current directory.
The levels of checks are set under checks: in keimeno.yaml (error, warning, info or off).
Diagnostics in keimeno-baseline.yaml, or suppressed on a block with suppress="code: reason",
are not shown and do not stop a build; the summary counts them.
Exit codes: 0 no errors, 1 errors in the project (or, with --check, documents that are not
canonical, a project to migrate or diagrams to draw; or diagrams Mermaid could not draw), 2
wrong usage, a file that cannot be read, or no browser to draw diagrams with.
`;

/** Says what was wrong with the command line, then how to use it; the exit code is 2. */
export function usageError(io: Io, message: string): number {
  io.stderr(`stanza: ${message}\n\n${USAGE}`);
  return 2;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;

/** A date or a date with a time and zone, within the years the zip format can hold. */
export function parseDate(text: string): Date | undefined {
  if (!DATE_PATTERN.test(text)) return undefined;
  const date = new Date(text);
  const year = date.getUTCFullYear();
  return Number.isNaN(date.getTime()) || year < 1980 || year > 2099 ? undefined : date;
}

export const isWordFile = (file: string): boolean => extname(file).toLowerCase() === '.docx';
export const isWordTemplate = (file: string): boolean =>
  /^\.(docx|dotx|docm|dotm)$/i.test(extname(file));
export const isMarkdownFile = (file: string): boolean => /^\.(md|markdown)$/i.test(extname(file));

export const plural = (count: number, word: string): string =>
  `${String(count)} ${word}${count === 1 ? '' : 's'}`;

export function formatDiagnostic(d: ProjectDiagnostic): string {
  const where = d.line === undefined ? d.file : `${d.file}:${String(d.line)}`;
  const path = d.path === undefined ? '' : ` [${d.path}]`;
  const fix =
    d.fix?.kind === 'declare-variant'
      ? ` Suggestion: declare the "${d.fix.mark}" variant on style "${d.fix.style}" if intended.`
      : d.fix?.kind === 'reference-path'
        ? ` Suggestion: replace "${d.fix.href}" with "${d.fix.replacement}", or run "stanza format --fix-references".`
        : d.fix?.kind === 'use-tokens'
          ? ' Suggestion: run "stanza format --fix-stylesheet".'
          : d.fix?.kind === 'document-list'
            ? ` Suggestion: ${d.fix.action === 'append' ? 'add' : 'remove'} "${d.fix.document}" ${d.fix.action === 'append' ? 'to' : 'from'} the documents list in keimeno.yaml.`
            : '';
  return `${where}: ${d.severity} ${d.code}: ${d.message}${path}${fix}\n`;
}

export function summary(
  documents: number,
  diagnostics: readonly ProjectDiagnostic[],
  checks: { readonly accepted: number; readonly suppressed: number; readonly stale: number },
): string {
  const errors = diagnostics.filter((d) => d.severity === 'error').length;
  const warnings = diagnostics.filter((d) => d.severity === 'warning').length;
  const infos = diagnostics.filter((d) => d.severity === 'info').length;
  const others = [
    ...(infos > 0 ? [`${String(infos)} information`] : []),
    ...(checks.accepted > 0 ? [`${String(checks.accepted)} accepted by the baseline`] : []),
    ...(checks.suppressed > 0 ? [`${String(checks.suppressed)} suppressed`] : []),
    ...(checks.stale > 0
      ? [`${String(checks.stale)} stale baseline ${checks.stale === 1 ? 'entry' : 'entries'}`]
      : []),
  ];
  const more = others.length === 0 ? '' : `; ${others.join(', ')}`;
  const hint = diagnostics.some((d) => d.code === 'raw-color' || d.code === 'raw-font')
    ? 'Run "stanza format --fix-stylesheet" to move those colors and fonts into tokens.\n'
    : '';
  return `${hint}Checked ${plural(documents, 'document')}: ${plural(errors, 'error')}, ${plural(warnings, 'warning')}${more}.\n`;
}

export function exitCode(diagnostics: readonly ProjectDiagnostic[]): number {
  if (diagnostics.some((d) => d.code === 'file-unreadable')) return 2;
  return hasErrors(diagnostics) ? 1 : 0;
}

export const isDirectory = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
};
