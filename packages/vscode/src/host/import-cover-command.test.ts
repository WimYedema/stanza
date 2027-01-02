import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import { IMPORT_COVER_COMMAND, registerImportCover } from './import-cover-command.js';
import { reset, world } from './vscode-fake.testing.js';

vi.mock('vscode', async () => {
  const fake = await import('./vscode-fake.testing.js');
  return fake.createFakeVscode();
});

const PROJECT = `keimeno-format: 1
title: 'Project'
stylesheet: 'styles/default.yaml'
`;
const STYLESHEET = `keimeno-format: 1
paragraph-styles:
  body: {}
  heading-1: {}
  heading-2: {}
  heading-3: {}
  heading-4: {}
  heading-5: {}
  heading-6: {}
  code: {}
  list-bulleted: {}
  list-numbered: {}
table-styles:
  table: {}
`;
const SHEET = '/w/p/styles/default.yaml';
const WORD_FILE = '/w/docs/Board report.dotx';

/** A small template: a title placeholder in a style with a color, a field, and a page break. */
function template(): Uint8Array {
  const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const document =
    `<w:document xmlns:w="${w}"><w:body>` +
    '<w:p><w:pPr><w:pStyle w:val="Cover"/></w:pPr><w:r><w:t>[Document title]</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>Number: [Document number]</w:t></w:r></w:p>' +
    '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' +
    '<w:p><w:r><w:t>Body.</w:t></w:r></w:p>' +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
    '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708"/>' +
    '</w:sectPr></w:body></w:document>';
  const styles =
    `<w:styles xmlns:w="${w}"><w:style w:type="paragraph" w:styleId="Cover">` +
    '<w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="40"/><w:color w:val="1F4E79"/></w:rPr>' +
    '</w:style></w:styles>';
  const rels =
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';
  return zipSync({
    'word/document.xml': strToU8(document),
    'word/styles.xml': strToU8(styles),
    'word/_rels/document.xml.rels': strToU8(rels),
  });
}

let lines: string[];
const log = {
  appendLine: (line: string) => lines.push(line),
  show: () => lines.push('(shown)'),
} as unknown as vscode.OutputChannel;

async function run(): Promise<void> {
  registerImportCover(log);
  const handler = world.commandHandlers.get(IMPORT_COVER_COMMAND);
  if (handler === undefined) throw new Error('The command is not registered.');
  await (handler as () => Promise<void>)();
}

beforeEach(() => {
  lines = [];
  reset({ '/w/p/keimeno.yaml': PROJECT, [SHEET]: STYLESHEET }, SHEET, STYLESHEET);
  world.binary.set(WORD_FILE, template());
  world.dialogFolder = WORD_FILE;
  world.inputValue = 'report';
});

describe('Stanza: Import Cover from Word Template (B-527)', () => {
  it('adds the cover as a layout to the open stylesheet, and shows it', async () => {
    await run();
    expect(world.errors).toEqual([]);
    expect(world.inputOptions).toMatchObject({ value: 'board-report' });
    expect(world.text).toContain('page-templates:\n  report:\n');
    // An edit that Undo takes back, and that is saved when the author does.
    expect(world.files.get(SHEET)).toBe(STYLESHEET);
    expect(world.commands).toEqual(['vscode.openWith']);
    expect(world.infos[0]).toMatch(
      /^Stanza: imported the cover of Board report\.dotx as the page layout report\./,
    );
    expect(lines[0]).toBe('Imported the cover of Board report.dotx as the page layout report.');
    expect(lines.join('\n')).toContain('document-number');
  });

  it('starts from the stylesheet as it is in the editor, also when it is not saved', async () => {
    world.text = `${STYLESHEET}# Not saved\n`;
    await run();
    expect(world.text).toContain('# Not saved');
    expect(world.text).toContain('  report:');
  });

  it('changes nothing when the author stops at the file or the name', async () => {
    world.inputValue = undefined;
    await run();
    world.dialogFolder = undefined;
    await run();
    expect(world.text).toBe(STYLESHEET);
    expect(world.infos).toEqual([]);
    expect(world.errors).toEqual([]);
  });

  it('says why a file cannot be imported', async () => {
    world.binary.set(WORD_FILE, strToU8('no'));
    await run();
    expect(world.text).toBe(STYLESHEET);
    expect(world.errors[0]).toMatch(/^Stanza: nothing was imported\. /);
  });

  it('checks the name while it is typed', async () => {
    await run();
    await run();
    const options = world.inputOptions as unknown as vscode.InputBoxOptions;
    const check = (value: string) => options.validateInput?.(value);
    expect(check('report')).toBe('There is a layout report already.');
    expect(check('A report')).toMatch(/^Write a name in small letters/);
    expect(check('letter')).toBeUndefined();
  });
});
