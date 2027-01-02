import { describe, expect, it } from 'vitest';
import { parseStylesHostMessage, parseStylesWebviewMessage } from './styles-protocol.js';

describe('parseStylesWebviewMessage', () => {
  it('takes the messages of the protocol', () => {
    expect(parseStylesWebviewMessage({ type: 'ready' })).toEqual({ type: 'ready' });
    expect(parseStylesWebviewMessage({ type: 'open-as-text', extra: 1 })).toEqual({
      type: 'open-as-text',
    });
  });

  it.each([null, 'ready', [], { type: 'other' }, { type: 5 }, {}])('refuses %j', (value) => {
    expect(parseStylesWebviewMessage(value)).toBeUndefined();
  });

  it('takes a change of a property, with a word, a number, a flag, a list or a mapping', () => {
    const path = ['paragraph-styles', 'body', 'size'];
    for (const value of [
      12,
      'center',
      true,
      ['Calibri', 'Arial'],
      { multiple: 1.15 },
      { width: 0.75, color: { nested: 'x' } },
    ]) {
      expect(parseStylesWebviewMessage({ type: 'set', path, value })).toEqual({
        type: 'set',
        path,
        value,
      });
    }
    expect(parseStylesWebviewMessage({ type: 'unset', path })).toEqual({ type: 'unset', path });
    for (const source of ["- text: 'A'", null]) {
      expect(parseStylesWebviewMessage({ type: 'set-block', path, source })).toEqual({
        type: 'set-block',
        path,
        source,
      });
    }
  });

  it('takes a new property with a change or alone, and refuses a wrong name (ADR 0206)', () => {
    const property = { name: 'cost-center', label: 'Cost center' };
    for (const message of [
      { type: 'set', path: ['a'], value: 'x', property },
      { type: 'set-block', path: ['a'], source: '[]', property },
      { type: 'declare-property', property },
    ]) {
      expect(parseStylesWebviewMessage(message)).toEqual(message);
      for (const wrong of [null, { name: 'Cost center', label: 'x' }, { name: 'x', label: ' ' }]) {
        expect(parseStylesWebviewMessage({ ...message, property: wrong })).toBeUndefined();
      }
    }
    const properties = { type: 'properties', properties: { listed: true, fields: [property] } };
    expect(parseStylesHostMessage(properties)).toEqual(properties);
    expect(
      parseStylesHostMessage({ type: 'properties', properties: { fields: [property] } }),
    ).toBeUndefined();
  });

  it('takes the changes of a layout, and which documents use which (ADR 0217)', () => {
    for (const message of [
      { type: 'add-layout', name: 'letter', from: 'page' },
      { type: 'rename-layout', name: 'page', to: 'letter' },
      { type: 'remove-layout', name: 'page' },
    ]) {
      expect(parseStylesWebviewMessage(message)).toEqual(message);
      expect(parseStylesWebviewMessage({ ...message, name: '' })).toBeUndefined();
    }
    const layouts = { fallback: 'page', used: { page: 2 }, named: {}, stays: { page: 'Used.' } };
    expect(parseStylesHostMessage({ type: 'layouts', layouts })).toEqual({
      type: 'layouts',
      layouts,
    });
    expect(
      parseStylesHostMessage({ type: 'layouts', layouts: { ...layouts, used: { page: '2' } } }),
    ).toBeUndefined();
  });

  it('takes a new color with a change, and refuses one that is not a color (ADR 0205)', () => {
    const path = ['a'];
    const color = { name: 'sand', hex: '#F4E9D8' };
    for (const message of [
      { type: 'set', path, value: 'sand', color },
      { type: 'set-block', path, source: '[]', color },
    ]) {
      expect(parseStylesWebviewMessage(message)).toEqual(message);
      for (const wrong of [
        null,
        'sand',
        { name: 'sand' },
        { name: '', hex: '#F4E9D8' },
        { name: 'sand', hex: 'F4E9D8' },
      ]) {
        expect(parseStylesWebviewMessage({ ...message, color: wrong })).toBeUndefined();
      }
    }
  });

  it.each([
    { type: 'set', path: [], value: 1 },
    { type: 'set', path: 'body', value: 1 },
    { type: 'set', path: ['a', 5], value: 1 },
    { type: 'set', path: ['a'] },
    { type: 'set', path: ['a'], value: null },
    { type: 'set', path: ['a'], value: Number.NaN },
    { type: 'set', path: ['a'], value: [1] },
    { type: 'set', path: ['a'], value: 'x'.repeat(501) },
    { type: 'set', path: ['a'], value: { a: { b: { c: { d: 1 } } } } },
    { type: 'set', path: Array.from({ length: 9 }, () => 'a'), value: 1 },
    { type: 'unset', path: [] },
    { type: 'unset' },
    { type: 'set-block', path: ['a'] },
    { type: 'set-block', path: ['a'], source: 5 },
    { type: 'set-block', path: [], source: '[]' },
    { type: 'set-block', path: ['a'], source: 'x'.repeat(100_001) },
  ])('refuses %j', (value) => {
    expect(parseStylesWebviewMessage(value)).toBeUndefined();
  });

  it('takes the adding and the deleting of a style', () => {
    expect(
      parseStylesWebviewMessage({ type: 'add-style', kind: 'paragraph-style', name: 'note' }),
    ).toEqual({ type: 'add-style', kind: 'paragraph-style', name: 'note' });
    expect(
      parseStylesWebviewMessage({
        type: 'add-style',
        kind: 'table-style',
        name: 'grid',
        basedOn: 'table',
      }),
    ).toEqual({ type: 'add-style', kind: 'table-style', name: 'grid', basedOn: 'table' });
    expect(
      parseStylesWebviewMessage({ type: 'delete-style', kind: 'character-style', name: 'x' }),
    ).toEqual({ type: 'delete-style', kind: 'character-style', name: 'x' });
  });

  it.each([
    { type: 'add-style', kind: 'page-template', name: 'a' },
    { type: 'add-style', kind: 'table-style' },
    { type: 'add-style', kind: 'table-style', name: '' },
    { type: 'add-style', kind: 'table-style', name: 'a', basedOn: 5 },
    { type: 'add-style', kind: 'table-style', name: 'x'.repeat(201) },
    { type: 'delete-style', kind: 'color', name: 'a' },
    { type: 'delete-style', name: 'a' },
    { type: 'delete-style', kind: 'table-style' },
  ])('refuses %j', (value) => {
    expect(parseStylesWebviewMessage(value)).toBeUndefined();
  });
});

describe('between the editors and Uses in project (ADR 0107)', () => {
  const use = {
    file: 'documents/a.k.md',
    block: 2,
    kind: 'inherited',
    via: 'note',
    text: 'T',
  };

  it('takes Back to document, a request for uses and opening a use', () => {
    expect(parseStylesWebviewMessage({ type: 'back-to-document' })).toEqual({
      type: 'back-to-document',
    });
    const request = { type: 'request-uses', kind: 'paragraph-style', name: 'note' };
    expect(parseStylesWebviewMessage(request)).toEqual(request);
    const openUse = { type: 'open-use', file: 'documents/a.k.md', block: 3 };
    expect(parseStylesWebviewMessage(openUse)).toEqual(openUse);
  });

  it.each([
    { type: 'request-uses', kind: 'color', name: 'brand' },
    { type: 'open-use', file: '../secret.k.md', block: 0 },
    { type: 'open-use', file: '/etc/a.k.md', block: 0 },
    { type: 'open-use', file: 'C:/a.k.md', block: 0 },
    { type: 'open-use', file: 'a\\b.k.md', block: 0 },
    { type: 'open-use', file: 'notes.txt', block: 0 },
    { type: 'open-use', file: 'a.k.md', block: -1 },
  ])('refuses %j', (value) => {
    expect(parseStylesWebviewMessage(value)).toBeUndefined();
  });

  it('takes the origin, the uses, and a text for the sample of a selected style', () => {
    expect(parseStylesHostMessage({ type: 'origin', document: 'a.k.md' })).toEqual({
      type: 'origin',
      document: 'a.k.md',
    });
    expect(parseStylesHostMessage({ type: 'origin' })).toEqual({ type: 'origin' });
    const uses = { type: 'uses', kind: 'paragraph-style', name: 'body', uses: [use] };
    expect(parseStylesHostMessage(uses)).toEqual(uses);
    const select = { type: 'select-style', kind: 'paragraph-style', name: 'note', text: 'T' };
    expect(parseStylesHostMessage(select)).toEqual(select);
  });

  it.each([
    { type: 'origin', document: 5 },
    { type: 'uses', kind: 'paragraph-style', name: 'body', uses: [{ ...use, kind: 'other' }] },
    {
      type: 'uses',
      kind: 'paragraph-style',
      name: 'body',
      uses: [{ ...use, file: '../a.k.md' }],
    },
    { type: 'uses', kind: 'paragraph-style', name: 'body' },
    { type: 'select-style', kind: 'paragraph-style', name: 'note', text: 5 },
  ])('refuses %j', (value) => {
    expect(parseStylesHostMessage(value)).toBeUndefined();
  });
});

describe('parseStylesHostMessage', () => {
  it('takes the messages of the protocol', () => {
    expect(parseStylesHostMessage({ type: 'init', text: 'a' })).toEqual({
      type: 'init',
      text: 'a',
    });
    expect(parseStylesHostMessage({ type: 'text', text: '' })).toEqual({ type: 'text', text: '' });
    const images = { 'assets/logo.png': 'data:image/png;base64,iVA=' };
    expect(parseStylesHostMessage({ type: 'images', images })).toEqual({ type: 'images', images });
    // A GIF is left out and named; the logo is still shown.
    expect(
      parseStylesHostMessage({
        type: 'images',
        images: { ...images, 'a.gif': 'data:image/gif;base64,R0' },
      }),
    ).toEqual({
      type: 'images',
      images,
      dropped: [{ key: 'a.gif', reason: 'it is not a data URL of a PNG or JPEG' }],
    });
    const refused = {
      type: 'refused',
      title: 'T',
      reasons: [{ message: 'M', line: 3 }, { message: 'N' }],
    };
    expect(parseStylesHostMessage(refused)).toEqual(refused);
    expect(parseStylesHostMessage({ type: 'edit-refused', message: 'No.' })).toEqual({
      type: 'edit-refused',
      message: 'No.',
    });
    expect(
      parseStylesHostMessage({ type: 'select-style', kind: 'table-style', name: 'table' }),
    ).toEqual({ type: 'select-style', kind: 'table-style', name: 'table' });
    expect(
      parseStylesHostMessage({
        type: 'select-style',
        kind: 'paragraph-style',
        name: 'caption',
        mark: 'link',
      }),
    ).toEqual({ type: 'select-style', kind: 'paragraph-style', name: 'caption', mark: 'link' });
    const layout = { type: 'document-layout', name: 'report', document: 'pump-test.k.md' };
    expect(
      parseStylesWebviewMessage({ type: 'apply-preset', template: 'page', preset: 'band' }),
    ).toEqual({ type: 'apply-preset', template: 'page', preset: 'band' });
    expect(parseStylesWebviewMessage({ type: 'apply-preset', template: 'page' })).toBeUndefined();
    const place = { type: 'place-title', template: 'page', cover: true, titleBlock: false };
    expect(parseStylesWebviewMessage(place)).toEqual(place);
    expect(parseStylesWebviewMessage({ ...place, cover: 'yes' })).toBeUndefined();
    expect(parseStylesHostMessage(layout)).toEqual(layout);
    expect(parseStylesHostMessage({ ...layout, open: true })).toEqual({ ...layout, open: true });
  });

  it.each([
    { type: 'select-style', kind: 'color', name: 'brand' },
    { type: 'select-style', kind: 'table-style' },
    { type: 'select-style', name: 'table' },
    { type: 'select-style', kind: 'paragraph-style', name: 'body', mark: 'bold' },
    { type: 'document-layout', name: 'report', document: 5 },
    { type: 'document-layout', name: '', document: 'a.k.md' },
  ])('refuses %j', (value) => {
    expect(parseStylesHostMessage(value)).toBeUndefined();
  });

  it.each([
    null,
    { type: 'init' },
    { type: 'text', text: 1 },
    { type: 'refused', title: 'T' },
    { type: 'refused', title: 'T', reasons: [{ line: 1 }] },
    { type: 'refused', title: 5, reasons: [] },
    { type: 'edit-refused' },
    { type: 'edit-refused', message: 1 },
    { type: 'other' },
  ])('refuses %j', (value) => {
    expect(parseStylesHostMessage(value)).toBeUndefined();
  });
});

describe('the messages of the Styles view (ADR 0107)', () => {
  it('takes Diff from the page', () => {
    expect(parseStylesWebviewMessage({ type: 'diff' })).toEqual({ type: 'diff' });
  });

  it('takes the samples and the count of changes from the host', () => {
    const samples = {
      type: 'samples',
      paragraphStyles: { body: 'The new intake.' },
      characterStyles: { status: { before: 'Pump B is ', run: 'IN SERVICE', after: ' again.' } },
    };
    expect(parseStylesHostMessage(samples)).toEqual(samples);
    expect(parseStylesHostMessage({ type: 'changes', count: 2 })).toEqual({
      type: 'changes',
      count: 2,
    });
  });

  it('takes the uses of the styles from the host', () => {
    const usage = {
      type: 'usage',
      usage: {
        'paragraph-style': { body: { blocks: 3, documents: 2, inherited: 1 } },
        'character-style': {},
        'table-style': { table: { blocks: 0, documents: 0, inherited: 0 } },
        'break-style': { break: { blocks: 1, documents: 1, inherited: 0 } },
        'note-style': { tip: { blocks: 1, documents: 1, inherited: 0 } },
        'cell-style': {},
      },
      cellValues: { alarm: ['risk › status: high'] },
    };
    expect(parseStylesHostMessage(usage)).toEqual(usage);
  });

  it.each([
    { type: 'samples', paragraphStyles: { body: 3 }, characterStyles: {} },
    { type: 'samples', paragraphStyles: {}, characterStyles: { status: { run: 'x' } } },
    { type: 'changes', count: -1 },
    { type: 'changes', count: 1.5 },
    { type: 'usage', usage: { 'paragraph-style': {}, 'character-style': {} } },
    {
      type: 'usage',
      usage: {
        'paragraph-style': { body: { blocks: 1, documents: -1, inherited: 0 } },
        'character-style': {},
        'table-style': {},
      },
    },
  ])('refuses %j', (value) => {
    expect(parseStylesHostMessage(value)).toBeUndefined();
  });
});
