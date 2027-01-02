import { describe, expect, it } from 'vitest';
import {
  MAX_TEXT_LENGTH,
  droppedImagesText,
  parseHostMessage,
  parseReviewThread,
  parseWebviewMessage,
} from './protocol.js';

describe('parseWebviewMessage', () => {
  it('checks both source snapshots for guarded metadata edits', () => {
    const change = { type: 'metadata-change', before: 'old', text: 'new' };
    expect(parseWebviewMessage(change)).toEqual(change);
    expect(parseWebviewMessage({ ...change, before: 4 })).toBeUndefined();
    expect(parseWebviewMessage({ ...change, text: null })).toBeUndefined();
    expect(
      parseWebviewMessage({ ...change, before: 'x'.repeat(MAX_TEXT_LENGTH + 1) }),
    ).toBeUndefined();
    expect(parseWebviewMessage({ type: 'open-project' })).toEqual({ type: 'open-project' });
    const project = { type: 'open-project', setting: 'authors' };
    expect(parseWebviewMessage(project)).toEqual(project);
    expect(parseWebviewMessage({ type: 'pick-figure-image', purpose: 'replace' })).toEqual({
      type: 'pick-figure-image',
      purpose: 'replace',
    });
    expect(parseWebviewMessage({ type: 'pick-figure-image', purpose: 'other' })).toBeUndefined();
  });
  it('takes a drawn diagram only with an ID, its source, configuration, SVG and PNG', () => {
    const drawn = {
      type: 'diagram-drawn',
      id: 'p4c8w2m7ra',
      source: 'flowchart LR',
      config: '{}',
      svg: '<svg/>',
      png: 'iVBORw0KGgo=',
    };
    expect(parseWebviewMessage(drawn)).toEqual(drawn);
    expect(parseWebviewMessage({ ...drawn, id: '../evil' })).toBeUndefined();
    expect(parseWebviewMessage({ ...drawn, png: 'not base64!' })).toBeUndefined();
    expect(parseWebviewMessage({ ...drawn, svg: '' })).toBeUndefined();
  });
  it('takes action timings only with a list of durations for every measured action', () => {
    const timings = { type: [1, 2.5], enter: [3], style: [], strong: [0] };
    const applied = { type: 2, enter: 1, style: 0, strong: 1 };
    expect(parseWebviewMessage({ type: 'action-timings', timings, applied })).toEqual({
      type: 'action-timings',
      timings,
      applied,
    });
    expect(
      parseWebviewMessage({ type: 'action-timings', timings, applied: { ...applied, type: -1 } }),
    ).toBeUndefined();
    for (const bad of [
      { ...timings, enter: undefined },
      { ...timings, type: [-1] },
      { ...timings, style: [Infinity] },
      { ...timings, strong: ['fast'] },
      [1, 2],
    ]) {
      expect(
        parseWebviewMessage({ type: 'action-timings', timings: bad, applied }),
      ).toBeUndefined();
    }
  });
  it('takes the painted stages of startup and nothing else', () => {
    const at = 1_795_000_000_000.5;
    const steps = [{ name: 'editor', ms: 71.2 }];
    expect(parseWebviewMessage({ type: 'painted', stage: 'visible', at, steps })).toEqual({
      type: 'painted',
      stage: 'visible',
      at,
      steps,
    });
    expect(parseWebviewMessage({ type: 'painted', stage: 'editable', at })).toEqual({
      type: 'painted',
      stage: 'editable',
      at,
    });
    for (const stage of ['done', 1, undefined]) {
      expect(parseWebviewMessage({ type: 'painted', stage, at })).toBeUndefined();
    }
    for (const bad of [undefined, -1, Infinity, 'now']) {
      expect(parseWebviewMessage({ type: 'painted', stage: 'visible', at: bad })).toBeUndefined();
    }
    for (const bad of [[{ name: 'editor', ms: -1 }], [{ name: 3, ms: 1 }], 'steps']) {
      expect(
        parseWebviewMessage({ type: 'painted', stage: 'visible', at, steps: bad }),
      ).toBeUndefined();
    }
  });
  it('takes the messages of the protocol', () => {
    expect(parseWebviewMessage({ type: 'ready' })).toEqual({ type: 'ready' });
    expect(parseWebviewMessage({ type: 'format', extra: 1 })).toEqual({ type: 'format' });
    expect(parseWebviewMessage({ type: 'open-as-text' })).toEqual({ type: 'open-as-text' });
    expect(parseWebviewMessage({ type: 'export-docx' })).toEqual({ type: 'export-docx' });
    expect(parseWebviewMessage({ type: 'zoom-shown', zoom: 'fit', percent: 83 })).toEqual({
      type: 'zoom-shown',
      zoom: 'fit',
      percent: 83,
    });
    expect(parseWebviewMessage({ type: 'zoom-shown', zoom: 99, percent: 99 })).toBeUndefined();
    expect(parseWebviewMessage({ type: 'zoom-shown', zoom: 100, percent: 1.5 })).toBeUndefined();
    expect(parseWebviewMessage({ type: 'dismissed-hints', keys: ['a:id:b'] })).toEqual({
      type: 'dismissed-hints',
      keys: ['a:id:b'],
    });
    expect(parseWebviewMessage({ type: 'dismissed-hints', keys: [1] })).toBeUndefined();
    expect(
      parseWebviewMessage({ type: 'dismissed-hints', keys: ['x'.repeat(401)] }),
    ).toBeUndefined();
    expect(parseWebviewMessage({ type: 'follow-reference', target: 'a1b2c3d4e5' })).toEqual({
      type: 'follow-reference',
      target: 'a1b2c3d4e5',
    });
    expect(parseWebviewMessage({ type: 'edit-styles' })).toEqual({ type: 'edit-styles' });
    expect(parseWebviewMessage({ type: 'change', text: 'a\n' })).toEqual({
      type: 'change',
      text: 'a\n',
    });
    expect(parseWebviewMessage({ type: 'declare-variant', style: 'body', mark: 'strong' })).toEqual(
      {
        type: 'declare-variant',
        style: 'body',
        mark: 'strong',
      },
    );
  });

  it('takes the levels of a table of contents that need styles (B-525)', () => {
    const message = { type: 'add-contents-styles', depth: 5 };
    expect(parseWebviewMessage(message)).toEqual(message);
  });

  it.each([
    undefined,
    null,
    'ready',
    42,
    [],
    {},
    { type: 'nope' },
    { type: 'change' },
    { type: 'change', text: 5 },
    { type: 'change', text: 'x'.repeat(MAX_TEXT_LENGTH + 1) },
    { type: 'follow-reference', target: '' },
    { type: 'follow-reference', target: 5 },
    { type: 'declare-variant', style: 'body' },
    { type: 'add-contents-styles', depth: 7 },
    { type: 'add-contents-styles', depth: '4' },
    { type: 'declare-variant', style: 5, mark: 'strong' },
    { type: 'declare-variant', style: 'x'.repeat(201), mark: 'strong' },
  ])('refuses %j', (value) => {
    expect(parseWebviewMessage(value)).toBeUndefined();
  });
});

describe('parseHostMessage', () => {
  it('says the term of Define term was added, for the reference to it (ADR 0159)', () => {
    const added = { type: 'term-added', term: 'weir', href: 'terms.k.md#tm1a2b3c4d/weir' };
    expect(parseHostMessage(added)).toEqual(added);
    expect(parseHostMessage({ ...added, href: 3 })).toBeUndefined();
  });

  it('asks for a whole, bounded number of measured runs', () => {
    expect(parseHostMessage({ type: 'measure-actions', runs: 20 })).toEqual({
      type: 'measure-actions',
      runs: 20,
    });
    for (const runs of [0, -1, 2.5, 1001, '20']) {
      expect(parseHostMessage({ type: 'measure-actions', runs })).toBeUndefined();
    }
  });
  it('validates scheme settings on startup and configuration refresh', () => {
    const schemes = { jira: 'https://example.org/{id}' };
    const init = {
      type: 'init',
      documentText: '',
      stylesheetText: '',
      defaults: {},
      usedIds: [],
      projectReady: true,
      linkSchemes: schemes,
    };
    expect(parseHostMessage(init)).toEqual(init);
    expect(parseHostMessage({ type: 'link-schemes', schemes })).toEqual({
      type: 'link-schemes',
      schemes,
    });
    for (const bad of [null, [], { jira: 42 }]) {
      expect(parseHostMessage({ ...init, linkSchemes: bad })).toBeUndefined();
      expect(parseHostMessage({ type: 'link-schemes', schemes: bad })).toBeUndefined();
    }
  });

  it('distinguishes no declarations from an empty declaration and validates metadata messages', () => {
    const fields = [{ name: 'doc-no', type: 'string', required: true, label: 'Number' }];
    expect(parseHostMessage({ type: 'metadata-fields' })).toEqual({ type: 'metadata-fields' });
    expect(parseHostMessage({ type: 'metadata-fields', fields: [] })).toEqual({
      type: 'metadata-fields',
      fields: [],
    });
    expect(parseHostMessage({ type: 'metadata-fields', fields })).toEqual({
      type: 'metadata-fields',
      fields,
    });
    const init = {
      type: 'init',
      documentText: '',
      stylesheetText: '',
      defaults: {},
      usedIds: [],
      projectReady: true,
    };
    expect(parseHostMessage({ ...init, fields })).toEqual({ ...init, fields });
    for (const bad of [
      null,
      {},
      [{ name: 'Bad name', type: 'string', required: false }],
      [{ name: 'x', type: 'number', required: false }],
      [{ name: 'x', type: 'list', required: 'yes' }],
      [...fields, ...fields],
    ]) {
      expect(parseHostMessage({ type: 'metadata-fields', fields: bad })).toBeUndefined();
      expect(parseHostMessage({ ...init, fields: bad })).toBeUndefined();
    }
    const result = { type: 'metadata-result', ok: false, message: 'Stale', text: 'source' };
    expect(parseHostMessage(result)).toEqual(result);
    expect(parseHostMessage({ ...result, ok: 'yes' })).toBeUndefined();
    expect(parseHostMessage({ ...result, text: undefined })).toBeUndefined();
  });
  it('requires explicit preview readiness and a checked list of IDs before enabling editing', () => {
    const init = { type: 'init', documentText: '', stylesheetText: '', defaults: {}, usedIds: [] };
    expect(parseHostMessage(init)).toBeUndefined();
    expect(parseHostMessage({ ...init, projectReady: false })).toEqual({
      ...init,
      projectReady: false,
    });
    expect(parseHostMessage({ type: 'project-ready', usedIds: [4] })).toBeUndefined();
    expect(parseHostMessage({ type: 'project-ready', usedIds: ['aaaaaaaaaa'] })).toEqual({
      type: 'project-ready',
      usedIds: ['aaaaaaaaaa'],
    });
  });
  it('takes the messages of the protocol', () => {
    const init = {
      type: 'init',
      documentText: 'a',
      stylesheetText: 'b',
      defaults: { classification: 'Internal', authors: ['A'], pageTemplate: 'page-letter' },
      usedIds: ['x'],
      projectReady: true,
    };
    expect(parseHostMessage(init)).toEqual(init);
    expect(parseHostMessage({ type: 'defaults', defaults: {} })).toEqual({
      type: 'defaults',
      defaults: {},
    });
    expect(parseHostMessage({ type: 'external-text', text: 'a' })).toEqual({
      type: 'external-text',
      text: 'a',
    });
    expect(parseHostMessage({ type: 'stylesheet', text: 'a' })).toEqual({
      type: 'stylesheet',
      text: 'a',
    });
    expect(parseHostMessage({ type: 'used-ids', ids: [] })).toEqual({ type: 'used-ids', ids: [] });
    expect(parseWebviewMessage({ type: 'new-hints-seen' })).toEqual({ type: 'new-hints-seen' });
    const documents = [
      {
        path: 'documents/a.k.md',
        title: 'A',
        headings: [{ id: 'k7m2q9x4zb', kind: 'heading', level: 1, text: 'One', number: '1' }],
      },
    ];
    expect(parseHostMessage({ type: 'other-headings', documents })).toEqual({
      type: 'other-headings',
      documents,
    });
    expect(
      parseHostMessage({
        type: 'other-headings',
        documents: [
          {
            path: 'a',
            title: 'A',
            headings: [{ id: 'bad', kind: 'heading', level: 1, text: 'x' }],
          },
        ],
      }),
    ).toBeUndefined();
    expect(
      parseHostMessage({
        type: 'build-values',
        values: { version: '1.2 draft', date: '15-12-2026' },
      }),
    ).toEqual({ type: 'build-values', values: { version: '1.2 draft', date: '15-12-2026' } });
    expect(parseHostMessage({ type: 'build-values', values: { version: 3 } })).toBeUndefined();
    const images = {
      'assets/logo.png': 'data:image/png;base64,iVBORw0KGgo=',
      'assets/mark.jpg': 'data:image/jpeg;base64,/9j/4AAQ',
    };
    expect(parseHostMessage({ type: 'images', images })).toEqual({ type: 'images', images });
    const picked = {
      type: 'figure-image',
      purpose: 'insert',
      src: '../assets/pump.png',
      url: 'data:image/png;base64,iVBORw0KGgo=',
    };
    expect(parseHostMessage(picked)).toEqual(picked);
    expect(parseHostMessage({ ...picked, url: 'https://example.com/a.png' })).toBeUndefined();
    expect(parseHostMessage({ type: 'figure-images', images })).toEqual({
      type: 'figure-images',
      images,
    });
    // The stored picture of a diagram is an SVG, by the diagram's key (ADR 0104).
    const withDiagram = { ...images, 'mermaid:k3w7d2m9qa': 'data:image/svg+xml;base64,PHN2Zy8+' };
    expect(parseHostMessage({ type: 'figure-images', images: withDiagram })).toEqual({
      type: 'figure-images',
      images: withDiagram,
    });
    expect(parseHostMessage({ type: 'declared', ok: false, message: 'No.' })).toEqual({
      type: 'declared',
      ok: false,
      message: 'No.',
    });
    const refused = {
      type: 'refused',
      title: 'T',
      reasons: [{ message: 'M', line: 3 }, { message: 'N' }],
      canFormat: true,
    };
    expect(parseHostMessage(refused)).toEqual(refused);
  });

  it('leaves out each picture that fails its check, names it, and keeps the others', () => {
    const good = { '../assets/pump.png': 'data:image/png;base64,iVBORw0KGgo=' };
    const svg = 'data:image/svg+xml;base64,PHN2Zy8+';
    expect(
      parseHostMessage({
        type: 'figure-images',
        images: {
          ...good,
          'a.png': 'https://example.com/a.png',
          'a.svg': svg,
          'b.png': 5,
          'mermaid:k3w7d2m9qa': 'data:text/html;base64,PGI+',
        },
      }),
    ).toEqual({
      type: 'figure-images',
      images: good,
      dropped: [
        { key: 'a.png', reason: 'it is not a data URL of a PNG or JPEG' },
        { key: 'a.svg', reason: 'it is not a data URL of a PNG or JPEG' },
        { key: 'b.png', reason: 'it is not a data URL of a PNG or JPEG' },
        { key: 'mermaid:k3w7d2m9qa', reason: 'it is not a data URL of an SVG' },
      ],
    });
    // Covers have no diagrams, so an SVG there is left out even by a diagram's key.
    expect(parseHostMessage({ type: 'images', images: { 'mermaid:k3w7d2m9qa': svg } })).toEqual({
      type: 'images',
      images: {},
      dropped: [{ key: 'mermaid:k3w7d2m9qa', reason: 'it is not a data URL of a PNG or JPEG' }],
    });
    // What would make the message too large is left out; what came before it stays.
    const half = `data:image/png;base64,${'A'.repeat(MAX_TEXT_LENGTH / 2)}`;
    expect(parseHostMessage({ type: 'images', images: { 'a.png': half, 'b.png': half } })).toEqual({
      type: 'images',
      images: { 'a.png': half },
      dropped: [{ key: 'b.png', reason: 'the images together are too large' }],
    });
    expect(
      droppedImagesText([
        { key: 'a.png', reason: 'x' },
        { key: 'b.png', reason: 'y' },
      ]),
    ).toBe('2 pictures were not shown: a.png (x); b.png (y).');
  });

  it.each([
    null,
    { type: 'init', documentText: 'a', stylesheetText: 'b', defaults: {}, usedIds: [1] },
    { type: 'init', documentText: 'a', defaults: {}, usedIds: [] },
    { type: 'init', documentText: 'a', stylesheetText: 'b', usedIds: [] },
    { type: 'defaults' },
    { type: 'defaults', defaults: { classification: 5 } },
    { type: 'defaults', defaults: { authors: 'A' } },
    { type: 'external-text' },
    { type: 'used-ids', ids: 'x' },
    { type: 'images' },
    { type: 'figure-images' },
    { type: 'declared', ok: 'yes', message: '' },
    { type: 'declared', ok: true },
    { type: 'refused', title: 'T', reasons: [{ line: 1 }], canFormat: true },
    { type: 'refused', title: 'T', reasons: [], canFormat: 'yes' },
    { type: 'other' },
  ])('refuses %j', (value) => {
    expect(parseHostMessage(value)).toBeUndefined();
  });
});

describe('the reveal message', () => {
  it('takes the mark flag of an outside change, and refuses one that is not true or false', () => {
    expect(parseHostMessage({ type: 'external-text', text: 'a', mark: false })).toEqual({
      type: 'external-text',
      text: 'a',
      mark: false,
    });
    expect(parseHostMessage({ type: 'external-text', text: 'a', mark: 'no' })).toBeUndefined();
    expect(parseHostMessage({ type: 'external-text', text: 'a', cursor: 'stay' })).toEqual({
      type: 'external-text',
      text: 'a',
      cursor: 'stay',
    });
    expect(parseHostMessage({ type: 'external-text', text: 'a', cursor: 'go' })).toBeUndefined();
    expect(parseWebviewMessage({ type: 'history', step: 'undo' })).toEqual({
      type: 'history',
      step: 'undo',
    });
    expect(parseWebviewMessage({ type: 'history', step: 'close' })).toBeUndefined();
    expect(parseHostMessage({ type: 'external-text', mark: false })).toBeUndefined();
  });

  it('takes a block number, and nothing else', () => {
    expect(parseHostMessage({ type: 'reveal', block: 3 })).toEqual({ type: 'reveal', block: 3 });
    for (const block of [-1, 1.5, '2', undefined, Number.NaN]) {
      expect(parseHostMessage({ type: 'reveal', block })).toBeUndefined();
    }
    // And a row of the table there (ADR 0121).
    expect(parseHostMessage({ type: 'reveal', block: 3, row: 0 })).toEqual({
      type: 'reveal',
      block: 3,
      row: 0,
    });
    expect(parseHostMessage({ type: 'reveal', block: 3, row: -1 })).toBeUndefined();
  });
});

describe('the make-reference message', () => {
  it('has no content', () => {
    expect(parseHostMessage({ type: 'make-reference' })).toEqual({ type: 'make-reference' });
    expect(parseHostMessage({ type: 'define-term' })).toEqual({ type: 'define-term' });
    expect(parseHostMessage({ type: 'zoom', request: 'in' })).toEqual({
      type: 'zoom',
      request: 'in',
    });
    expect(parseHostMessage({ type: 'zoom', request: 150 })).toEqual({
      type: 'zoom',
      request: 150,
    });
    expect(parseHostMessage({ type: 'zoom', request: 140 })).toBeUndefined();
  });
});

describe('the sections message (ADR 0125)', () => {
  it('takes the four actions and nothing else', () => {
    for (const action of ['collapse', 'expand', 'collapse-all', 'expand-all']) {
      expect(parseHostMessage({ type: 'sections', action })).toEqual({ type: 'sections', action });
    }
    expect(parseHostMessage({ type: 'sections', action: 'fold' })).toBeUndefined();
    expect(parseHostMessage({ type: 'sections' })).toBeUndefined();
  });
});

describe('edit-layout (ADR 0207)', () => {
  it('takes the name of a layout, and nothing else', () => {
    const message = { type: 'edit-layout', layout: 'page-cover' };
    expect(parseWebviewMessage(message)).toEqual(message);
    for (const layout of [undefined, '', 5, 'x'.repeat(201)]) {
      expect(parseWebviewMessage({ type: 'edit-layout', layout })).toBeUndefined();
    }
  });
});

describe('edit-styles', () => {
  it('takes a request with a style, and one without', () => {
    expect(parseWebviewMessage({ type: 'edit-styles' })).toEqual({ type: 'edit-styles' });
    expect(
      parseWebviewMessage({
        type: 'edit-styles',
        style: { kind: 'table-style', name: 'table' },
      }),
    ).toEqual({ type: 'edit-styles', style: { kind: 'table-style', name: 'table' } });
    expect(
      parseWebviewMessage({ type: 'edit-styles', style: { kind: 'break-style', name: 'scene' } }),
    ).toEqual({ type: 'edit-styles', style: { kind: 'break-style', name: 'scene' } });
  });

  it('takes a mark of a paragraph style, for its cell in the marks grid (ADR 0107)', () => {
    const message = {
      type: 'edit-styles',
      style: { kind: 'paragraph-style', name: 'caption' },
      mark: 'strong',
    };
    expect(parseWebviewMessage(message)).toEqual(message);
  });

  it.each([
    { type: 'edit-styles', style: 'table' },
    { type: 'edit-styles', style: { kind: 'color', name: 'brand' } },
    { type: 'edit-styles', style: { kind: 'table-style' } },
    { type: 'edit-styles', style: { kind: 'table-style', name: '' } },
    { type: 'edit-styles', style: { kind: 'table-style', name: 'x'.repeat(201) } },
    { type: 'edit-styles', style: { kind: 'table-style', name: 'table' }, mark: 'strong' },
    { type: 'edit-styles', style: { kind: 'paragraph-style', name: 'body' }, mark: 'bold' },
    { type: 'edit-styles', style: { kind: 'paragraph-style', name: 'body' }, text: 5 },
    {
      type: 'edit-styles',
      style: { kind: 'paragraph-style', name: 'body' },
      text: 'x'.repeat(501),
    },
  ])('refuses %j', (value) => {
    expect(parseWebviewMessage(value)).toBeUndefined();
  });

  it('takes the text of the block the person came from (ADR 0107)', () => {
    const message = {
      type: 'edit-styles',
      style: { kind: 'paragraph-style', name: 'note' },
      text: 'The reserve pump is tested.',
    };
    expect(parseWebviewMessage(message)).toEqual(message);
  });

  it('is a request from the host too, for the command in the palette', () => {
    expect(parseHostMessage({ type: 'edit-styles' })).toEqual({ type: 'edit-styles' });
  });
});

describe('the diagnostics message', () => {
  it('takes the diagnostics of a document, with or without a path and an ID', () => {
    const message = {
      type: 'diagnostics',
      diagnostics: [
        { severity: 'warning', code: 'missing-id', message: 'No ID.', path: 'blocks[0]' },
        { severity: 'error', code: 'unknown-style', message: 'No style.', nodeId: 'k7m2q9x4zb' },
        { severity: 'error', code: 'x', message: 'Y.' },
        {
          severity: 'error',
          code: 'mark-not-allowed',
          message: 'No strong.',
          fix: { kind: 'declare-variant', style: 'body', mark: 'strong' },
        },
        {
          severity: 'warning',
          code: 'reference-moved',
          message: 'Moved.',
          fix: { kind: 'reference-path', href: 'a.md', replacement: 'b.md' },
        },
      ],
    };
    expect(parseHostMessage(message)).toEqual(message);
    expect(parseHostMessage({ type: 'diagnostics', diagnostics: [] })).toEqual({
      type: 'diagnostics',
      diagnostics: [],
    });
  });

  it.each([
    { type: 'diagnostics' },
    { type: 'diagnostics', diagnostics: 'x' },
    { type: 'diagnostics', diagnostics: [{ severity: 'fatal', code: 'a', message: 'b' }] },
    { type: 'diagnostics', diagnostics: [{ severity: 'error', code: 1, message: 'b' }] },
    { type: 'diagnostics', diagnostics: [{ severity: 'error', code: 'a', message: 'b', path: 5 }] },
    {
      type: 'diagnostics',
      diagnostics: [{ severity: 'error', code: 'a', message: 'b', nodeId: 5 }],
    },
    { type: 'diagnostics', diagnostics: [null] },
    {
      type: 'diagnostics',
      diagnostics: [{ severity: 'error', code: 'a', message: 'b', fix: { kind: 'use-tokens' } }],
    },
  ])('refuses %j', (value) => {
    expect(parseHostMessage(value)).toBeUndefined();
  });
});

describe('the messages of review threads (ADR 0086)', () => {
  it('takes an open or a resolve of a thread by its key, and nothing else', () => {
    expect(parseWebviewMessage({ type: 'open-review', key: 'r#a' })).toEqual({
      type: 'open-review',
      key: 'r#a',
    });
    expect(
      parseWebviewMessage({ type: 'set-thread-status', key: 'r#a', status: 'resolved' }),
    ).toEqual({ type: 'set-thread-status', key: 'r#a', status: 'resolved' });
    expect(parseWebviewMessage({ type: 'set-thread-status', key: 'r#a', status: 'gone' })).toBe(
      undefined,
    );
    expect(parseWebviewMessage({ type: 'open-review', key: '' })).toBeUndefined();
    expect(parseWebviewMessage({ type: 'open-review', key: 'x'.repeat(5000) })).toBeUndefined();
  });

  it('takes the fix of a reference path from the Problems tab (item 255)', () => {
    expect(parseWebviewMessage({ type: 'fix-reference-path', href: 'old.md' })).toEqual({
      type: 'fix-reference-path',
      href: 'old.md',
    });
    expect(parseWebviewMessage({ type: 'fix-reference-path', href: '' })).toBeUndefined();
  });

  it('takes a new place for a thread, checked (item 254)', () => {
    const place = {
      anchor: 'k7m2q9x4zb',
      kind: 'table',
      under: 'Pumps',
      position: { kind: 'cell', row: 2, column: 1 },
      quote: 'Domain',
    };
    expect(parseWebviewMessage({ type: 'reattach-thread', key: 'r#a', place })).toEqual({
      type: 'reattach-thread',
      key: 'r#a',
      place,
    });
    const bad = (more: Record<string, unknown>) =>
      parseWebviewMessage({ type: 'reattach-thread', key: 'r#a', place: { ...place, ...more } });
    expect(bad({ anchor: 'not an id' })).toBeUndefined();
    expect(bad({ kind: 'list' })).toBeUndefined();
    expect(bad({ quote: ' ' })).toBeUndefined();
    expect(bad({ quote: 'x'.repeat(202) })).toBeUndefined();
    expect(bad({ position: { kind: 'cell', row: 0, column: 1 } })).toBeUndefined();
    expect(bad({ name: 3 })).toBeUndefined();
  });

  it('takes a change made in Word in a thread, and nothing else for it', () => {
    const base = {
      key: 'k',
      review: 'reviews/a.k.md',
      title: 'Changed text',
      status: 'open',
      comments: [],
      notes: ['Was: One.'],
    };
    expect(parseReviewThread({ ...base, change: true })?.change).toBe(true);
    expect(parseReviewThread({ ...base, change: 'yes' })).toBeUndefined();
    expect(parseReviewThread(base)).not.toHaveProperty('change');
  });

  it('takes the review round both ways (ADR 0088)', () => {
    expect(parseWebviewMessage({ type: 'review-push', mode: 'new' })).toEqual({
      type: 'review-push',
      mode: 'new',
    });
    expect(parseWebviewMessage({ type: 'review-push', mode: 'elsewhere' })).toBeUndefined();
    expect(parseWebviewMessage({ type: 'review-pull' })).toEqual({ type: 'review-pull' });
    expect(parseWebviewMessage({ type: 'open-review-folder' })).toEqual({
      type: 'open-review-folder',
    });
    const round = {
      type: 'review-round',
      status: { kind: 'unpulled', comments: 3, savedAt: '2026-11-24 17:37' },
      folder: 'Review',
    };
    expect(parseHostMessage(round)).toEqual(round);
    expect(parseHostMessage({ type: 'review-round', status: { kind: 'current' } })).toEqual({
      type: 'review-round',
      status: { kind: 'current' },
    });
    expect(
      parseHostMessage({ type: 'review-round', status: { kind: 'unpulled', comments: -1 } }),
    ).toBeUndefined();
    expect(parseHostMessage({ type: 'review-round', status: { kind: 'gone' } })).toBeUndefined();
    expect(parseHostMessage({ type: 'review-done' })).toEqual({ type: 'review-done' });
    const placed = {
      type: 'review-round',
      status: { kind: 'current' },
      folder: 'Review',
      file: 'one.docx',
      link: 'https://example.com/r',
      protected: true,
    };
    expect(parseHostMessage(placed)).toEqual(placed);
    const list = {
      type: 'review-documents',
      documents: [
        { path: 'one.k.md', title: 'One', state: { kind: 'got', comments: 2, changes: 0 } },
        { title: 'broken.docx', state: { kind: 'unreadable', message: 'Why.' } },
      ],
      foreign: 1,
      summary: 'Two.',
    };
    expect(parseHostMessage(list)).toEqual(list);
    expect(
      parseHostMessage({ ...list, documents: [{ title: 'One', state: { kind: 'lost' } }] }),
    ).toBeUndefined();
    expect(parseWebviewMessage({ type: 'review-action', action: 'get-all' })).toEqual({
      type: 'review-action',
      action: 'get-all',
    });
    expect(parseWebviewMessage({ type: 'review-action', action: 'other' })).toBeUndefined();
    const forget = { type: 'review-document', path: 'one.k.md', action: 'forget' };
    expect(parseWebviewMessage(forget)).toEqual(forget);
    expect(parseWebviewMessage({ ...forget, action: 'delete' })).toBeUndefined();
  });

  it('takes the end of a resolve from the host', () => {
    expect(parseHostMessage({ type: 'thread-status-done', key: 'r#a' })).toEqual({
      type: 'thread-status-done',
      key: 'r#a',
    });
    expect(parseHostMessage({ type: 'thread-status-done' })).toBeUndefined();
  });
});

describe('the data of views (ADR 0111)', () => {
  const RISKS = {
    name: 'risks',
    catalogued: true,
    hasErrors: false,
    type: {
      name: 'risk',
      label: 'Risk',
      fields: [
        { name: 'title', label: 'Risk', type: { kind: 'text' }, required: true },
        {
          name: 'status',
          label: 'Status',
          type: { kind: 'choice', values: ['open', 'mitigated'] },
          required: true,
        },
        {
          name: 'owners',
          label: 'Owners',
          type: { kind: 'list', of: { kind: 'text' } },
          required: false,
        },
      ],
    },
    records: [
      {
        key: 'Flood',
        values: { title: 'Flood', status: 'open', owners: ['Ann', 'Bo'] },
        source: { path: 'documents/risks.k.md', nodeId: 'rk7c2m9x4a' },
      },
    ],
  };

  it('takes the sets of data from the host, checked in shape', () => {
    const message = { type: 'data-sets', sets: [RISKS] };
    expect(parseHostMessage(message)).toEqual(message);
    expect(parseHostMessage({ type: 'data-sets', sets: [{ ...RISKS, catalogued: 'yes' }] })).toBe(
      undefined,
    );
    const badValue = { ...RISKS, records: [{ values: { title: 3 } }] };
    expect(parseHostMessage({ type: 'data-sets', sets: [badValue] })).toBeUndefined();
    const badType = {
      ...RISKS,
      type: {
        ...RISKS.type,
        fields: [{ name: 'x', label: 'X', type: { kind: 'odd' }, required: true }],
      },
    };
    expect(parseHostMessage({ type: 'data-sets', sets: [badType] })).toBeUndefined();
    const ready = { type: 'project-ready', usedIds: [], dataSets: [RISKS] };
    expect(parseHostMessage(ready)).toEqual(ready);
    expect(parseHostMessage({ ...ready, dataSets: [badValue] })).toBeUndefined();
  });

  it('takes the record types of the project from the host, for forms (ADR 0113)', () => {
    const message = { type: 'record-types', types: [RISKS.type] };
    expect(parseHostMessage(message)).toEqual(message);
    expect(parseHostMessage({ type: 'record-types', types: [{ name: 'x' }] })).toBeUndefined();
    expect(parseHostMessage({ type: 'record-types' })).toBeUndefined();
  });

  it('takes the records in the sections of document types from the host (ADR 0118)', () => {
    const backlog = {
      documentType: 'backlog',
      recordType: 'backlog-item',
      level: 3,
      body: 'text',
      group: { level: 2, field: 'theme' },
      named: [],
      keys: ['1', '2'],
    };
    const message = { type: 'records', records: [backlog] };
    expect(parseHostMessage(message)).toEqual(message);
    expect(
      parseHostMessage({ type: 'records', records: [{ ...backlog, level: 7 }] }),
    ).toBeUndefined();
    expect(
      parseHostMessage({ type: 'records', records: [{ ...backlog, group: { level: 2 } }] }),
    ).toBeUndefined();
    expect(parseHostMessage({ type: 'records' })).toBeUndefined();
  });

  it('opens the data editor at a set, a record type or as it is (B-363)', () => {
    expect(parseWebviewMessage({ type: 'open-data-editor', set: 'risks' })).toEqual({
      type: 'open-data-editor',
      set: 'risks',
    });
    expect(parseWebviewMessage({ type: 'open-data-editor' })).toEqual({ type: 'open-data-editor' });
    expect(
      parseWebviewMessage({ type: 'open-data-editor', set: 'risks', recordType: 'risk' }),
    ).toBeUndefined();
  });

  it('creates a data set with a name, a level and a prefix of letters (ADR 0127)', () => {
    const create = { type: 'create-data-set', name: 'plans', level: 2, prefix: 'T-' };
    expect(parseWebviewMessage(create)).toEqual(create);
    expect(parseWebviewMessage({ ...create, name: 'Plans' })).toBeUndefined();
    expect(parseWebviewMessage({ ...create, level: 7 })).toBeUndefined();
    expect(parseWebviewMessage({ ...create, prefix: 'T-1' })).toBeUndefined();
  });

  it('keeps Show keys, and tells it in init (ADR 0145)', () => {
    expect(parseWebviewMessage({ type: 'show-keys', shown: true })).toEqual({
      type: 'show-keys',
      shown: true,
    });
    expect(parseWebviewMessage({ type: 'show-keys', shown: 'yes' })).toBeUndefined();
    const comments = { type: 'show-author-comments', shown: false };
    expect(parseWebviewMessage(comments)).toEqual(comments);
    expect(parseWebviewMessage({ type: 'show-author-comments' })).toBeUndefined();
    const init = {
      type: 'init',
      documentText: '',
      stylesheetText: '',
      defaults: {},
      usedIds: [],
      projectReady: true,
    };
    expect(parseHostMessage({ ...init, showKeys: true })).toEqual({ ...init, showKeys: true });
    expect(parseHostMessage({ ...init, showKeys: false })).toBeUndefined();
    const hidden = { ...init, hideAuthorComments: true };
    expect(parseHostMessage(hidden)).toEqual(hidden);
    expect(parseHostMessage({ ...init, hideAuthorComments: false })).toBeUndefined();
  });

  it('makes a table data of a type that exists, with the name of its set (ADR 0145)', () => {
    const use = { type: 'use-table-type', table: 'tb00000001', recordType: 'risk', set: 'risk-2' };
    expect(parseWebviewMessage(use)).toEqual(use);
    expect(parseWebviewMessage({ ...use, set: 'Risk 2' })).toBeUndefined();
    const joining = { type: use.type, table: use.table, recordType: use.recordType };
    expect(parseWebviewMessage(joining)).toEqual(joining);
    expect(parseWebviewMessage({ ...use, recordType: undefined })).toBeUndefined();
    expect(parseWebviewMessage({ ...use, table: 'not an id' })).toBeUndefined();
  });

  it('adds a column to a table of data at its place (ADR 0160)', () => {
    const add = { type: 'add-table-column', table: 'tb00000001', column: 2 };
    expect(parseWebviewMessage(add)).toEqual(add);
    expect(parseWebviewMessage({ type: add.type, table: add.table })).toEqual({
      type: add.type,
      table: add.table,
    });
    expect(parseWebviewMessage({ ...add, column: -1 })).toBeUndefined();
    expect(parseWebviewMessage({ ...add, column: 1.5 })).toBeUndefined();
    expect(parseWebviewMessage({ ...add, table: 'not an id' })).toBeUndefined();
  });

  it('adds a term to a list of terms kept elsewhere (ADR 0159)', () => {
    const add = { type: 'add-term', term: 'weir' };
    expect(parseWebviewMessage(add)).toEqual(add);
    expect(parseWebviewMessage({ ...add, key: 'tb00000001' })).toEqual({
      ...add,
      key: 'tb00000001',
    });
    expect(parseWebviewMessage({ ...add, key: 'not an id' })).toBeUndefined();
    expect(parseWebviewMessage({ ...add, term: ' ' })).toBeUndefined();
    expect(parseWebviewMessage({ ...add, term: 'two\nlines' })).toBeUndefined();
    // With the definition given in place (ADR 0163); an empty one is none.
    expect(parseWebviewMessage({ ...add, definition: ' A low dam. ' })).toEqual({
      ...add,
      definition: 'A low dam.',
    });
    expect(parseWebviewMessage({ ...add, definition: ' ' })).toEqual(add);
    expect(parseWebviewMessage({ ...add, definition: 'two\nlines' })).toBeUndefined();
  });

  it('asks for records in their other form, and checks the answer (ADR 0179)', () => {
    const request = { into: 'sections', id: 'tt00000001', title: 'name', body: 'measure' };
    for (const type of ['plan-record-form', 'change-record-form']) {
      expect(parseWebviewMessage({ type, request })).toEqual({ type, request });
      for (const wrong of [{ into: 'list' }, { id: 'x' }, { title: 3 }]) {
        expect(parseWebviewMessage({ type, request: { ...request, ...wrong } })).toBeUndefined();
      }
    }
    const plan = { ...request, records: 2, others: [{ path: 'a.k.md', count: 1 }] };
    const answer = { type: 'record-form-plan', plan };
    expect(parseHostMessage(answer)).toEqual(answer);
    for (const wrong of [{ others: [{}] }, { titles: ['name'] }, { records: '2' }, { added: 1 }]) {
      expect(parseHostMessage({ ...answer, plan: { ...plan, ...wrong } })).toBeUndefined();
    }
  });

  it('gives sections properties, with fields whose names and types it checks (ADR 0177)', () => {
    const make = {
      type: 'make-section-data',
      under: 'rr00000000',
      name: 'requirements',
      label: 'Requirements',
      fields: [
        {
          name: 'priority',
          label: 'Priority',
          type: { kind: 'choice', values: ['high', 'low'] },
          required: false,
        },
      ],
      prefix: 'REQ-',
      property: 'priority',
    };
    expect(parseWebviewMessage(make)).toEqual(make);
    for (const wrong of [
      { under: 'not an id' },
      { name: 'Requirements' },
      { label: '' },
      { fields: [{ name: 'priority' }] },
      { prefix: '1-' },
      { property: 'owner' },
    ]) {
      expect(parseWebviewMessage({ ...make, ...wrong })).toBeUndefined();
    }
    const use = { type: 'use-section-type', under: 'rr00000000', recordType: 'requirement' };
    expect(parseWebviewMessage(use)).toEqual(use);
    expect(parseWebviewMessage({ ...use, recordType: '' })).toBeUndefined();
  });

  it('keeps which sections are folded, by kind, and not a list that is no such list (B-481)', () => {
    const folded = { type: 'folded-sections', kinds: ['style'] };
    expect(parseWebviewMessage(folded)).toEqual(folded);
    expect(parseWebviewMessage({ ...folded, kinds: [1] })).toBeUndefined();
    expect(parseWebviewMessage({ ...folded, kinds: 'style' })).toBeUndefined();
    expect(parseWebviewMessage({ ...folded, kinds: Array(101).fill('a') })).toBeUndefined();
  });

  it('makes a table data with fields whose names and types it checks (ADR 0145)', () => {
    const make = {
      type: 'make-table-data',
      table: 'tb00000001',
      name: 'risks',
      label: 'Risks',
      fields: [
        { name: 'id', label: 'ID', type: { kind: 'text' }, required: true },
        {
          name: 'owner',
          label: 'Owner',
          type: { kind: 'reference', to: 'person' },
          required: false,
        },
      ],
      key: 'id',
    };
    expect(parseWebviewMessage(make)).toEqual(make);
    expect(parseWebviewMessage({ ...make, key: 'nothing' })).toBeUndefined();
    expect(parseWebviewMessage({ ...make, table: 'not an id' })).toBeUndefined();
    expect(
      parseWebviewMessage({
        ...make,
        fields: [{ name: 'Id', label: 'ID', type: { kind: 'text' }, required: true }],
      }),
    ).toBeUndefined();
    expect(
      parseWebviewMessage({
        ...make,
        fields: [{ name: 'id', label: 'ID', type: { kind: 'odd' }, required: true }],
      }),
    ).toBeUndefined();
  });

  it('takes a value changed in an unlocked view (ADR 0191)', () => {
    const change = {
      request: 1,
      set: 'risks',
      record: { key: 'R-1', place: 1, of: 3 },
      field: 'status',
      value: 'open',
      seen: '',
    };
    const message = { type: 'change-record-value', change };
    expect(parseWebviewMessage(message)).toEqual(message);
    const list = { ...message, change: { ...change, value: ['a'], seen: [], undo: true } };
    expect(parseWebviewMessage(list)).toEqual(list);
    for (const wrong of [
      { request: 0 },
      { set: '' },
      { record: { key: 'R-1', place: 0, of: 3 } },
      { value: 3 },
      { seen: undefined },
    ]) {
      expect(parseWebviewMessage({ ...message, change: { ...change, ...wrong } })).toBeUndefined();
    }
    const find = { type: 'find-data-places', set: 'risks', view: 'rk7c2m9x4a' };
    expect(parseWebviewMessage(find)).toEqual(find);
    expect(parseWebviewMessage({ ...find, view: 'data: risks' })).toBeUndefined();
  });

  it('takes what came of such a change, and where the data shows', () => {
    const changed = {
      type: 'record-value-changed',
      request: 1,
      result: { outcome: 'changed', path: 'a.yaml', own: false, saved: true, was: 'open' },
    };
    expect(parseHostMessage(changed)).toEqual(changed);
    const refused = { ...changed, result: { outcome: 'refused', message: 'No.', stale: true } };
    expect(parseHostMessage(refused)).toEqual(refused);
    expect(parseHostMessage({ ...changed, result: { outcome: 'changed' } })).toBeUndefined();
    const places = {
      type: 'data-places',
      set: 'risks',
      places: [{ kind: 'view', path: 'a.k.md', nodeId: 'rk7c2m9x4a', name: 'Open' }],
    };
    expect(parseHostMessage(places)).toEqual(places);
    expect(parseHostMessage({ ...places, places: [{ kind: 'other', path: 'a' }] })).toBeUndefined();
    expect(parseHostMessage({ type: 'toggle-view-lock' })).toEqual({ type: 'toggle-view-lock' });
    for (const type of ['add-author-comment', 'toggle-author-comments']) {
      expect(parseHostMessage({ type })).toEqual({ type });
    }
  });

  it('opens a record only inside the project', () => {
    const block = { type: 'open-record', path: 'documents/risks.k.md', nodeId: 'rk7c2m9x4a' };
    expect(parseWebviewMessage(block)).toEqual(block);
    const line = { type: 'open-record', path: 'data/risks.yaml', line: 12 };
    expect(parseWebviewMessage(line)).toEqual(line);
    expect(parseWebviewMessage({ ...line, path: '../secrets.yaml' })).toBeUndefined();
    expect(parseWebviewMessage({ ...line, path: '/etc/risks.yaml' })).toBeUndefined();
    expect(parseWebviewMessage({ ...line, path: 'data\\..\\..\\risks.yaml' })).toBeUndefined();
    expect(parseWebviewMessage({ ...line, path: 'C:/risks.yaml' })).toBeUndefined();
    expect(parseWebviewMessage({ ...line, line: 0 })).toBeUndefined();
    expect(parseWebviewMessage({ ...block, nodeId: 'not an id' })).toBeUndefined();
  });
});
