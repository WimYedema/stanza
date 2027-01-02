import { describe, expect, it } from 'vitest';
import {
  editProjectData,
  editProjectDataSteps,
  type DataChange,
  type DataEdit,
  type DataPart,
} from './edit-project-data.js';
import { parseProject } from './project.js';

const PROJECT = `keimeno-format: 1
title: 'Register'
stylesheet: 'styles/house.yaml'

# The records (ADR 0108).
record-types:
  # A risk, numbered by Stanza.
  risk:
    key: number
    fields:
      number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key
      title: { label: 'Risk', type: text, required: true }
      # Who answers for it.
      owner: { type: reference, to: owner }
      status: { type: choice, values: [open, mitigated, closed], required: true }
  owner:
    key: name
    fields:
      name: { type: text, required: true }
      team: { type: text }

document-types:
  note:
    record: owner
    sections:
      - { heading: 'Context', content: text } # why
      - { heading: 'Decision' }

# Where the records are kept.
data:
  risks: { source: 'data/risks.yaml', type: risk, owned: true }
  owners: { source: 'data/owners.csv', type: owner } # from the HR tool

checks:
  missing-section: warning # for now
`;

function edit(source: string, part: DataPart, change: DataChange): string {
  const result = editProjectData(source, part, change);
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  expect(parseProject(result.text).diagnostics).toEqual([]);
  return result.text;
}

/** The text with one passage replaced, which must be there once. */
function replaced(source: string, from: string, to: string): string {
  expect(source.split(from)).toHaveLength(2);
  return source.replace(from, to);
}

const failure = (result: DataEdit): string => (result.ok ? 'ok' : result.code);

const RISK: DataPart = { part: 'record-type', recordType: 'risk' };
const OWNER: DataPart = { part: 'record-type', recordType: 'owner' };
const field = (recordType: string, name: string): DataPart => ({
  part: 'field',
  recordType,
  field: name,
});
const value = (name: string): DataPart => ({
  part: 'choice-value',
  recordType: 'risk',
  field: 'status',
  value: name,
});
const section = (index: number): DataPart => ({ part: 'section', documentType: 'note', index });

it('starts from a project without problems', () => {
  expect(parseProject(PROJECT).diagnostics).toEqual([]);
});

describe('record types', () => {
  it('adds a type at the end, as a block with its fields one per line', () => {
    const text = edit(
      PROJECT,
      { part: 'record-type', recordType: 'action' },
      {
        kind: 'add',
        value: { label: 'Action', fields: { title: { type: 'text' }, due: { type: 'date' } } },
      },
    );
    expect(text).toBe(
      replaced(
        PROJECT,
        '      team: { type: text }\n',
        '      team: { type: text }\n  action:\n    label: Action\n    fields:\n      title: { type: text }\n      due: { type: date }\n',
      ),
    );
  });

  it('adds a type before another, above the comment of that one', () => {
    const text = edit(
      PROJECT,
      { part: 'record-type', recordType: 'team' },
      { kind: 'add', value: { fields: { name: { type: 'text' } } }, at: 0 },
    );
    expect(text).toBe(
      replaced(
        PROJECT,
        'record-types:\n  # A risk',
        'record-types:\n  team:\n    fields:\n      name: { type: text }\n  # A risk',
      ),
    );
  });

  it('makes `record-types` when the project has none', () => {
    const source = 'keimeno-format: 1\nstylesheet: house.yaml # the look\n';
    expect(
      edit(
        source,
        { part: 'record-type', recordType: 'risk' },
        { kind: 'add', value: { fields: { title: { type: 'text' } } } },
      ),
    ).toBe(`${source}record-types:\n  risk:\n    fields:\n      title: { type: text }\n`);
  });

  it('changes the label and the key, and removes the key, keeping the lines around', () => {
    const labelled = edit(PROJECT, RISK, {
      kind: 'set-property',
      property: 'label',
      value: 'Risk',
    });
    expect(labelled).toBe(
      replaced(
        PROJECT,
        '      status: { type: choice, values: [open, mitigated, closed], required: true }\n',
        '      status: { type: choice, values: [open, mitigated, closed], required: true }\n    label: Risk\n',
      ),
    );
    expect(edit(PROJECT, OWNER, { kind: 'set-property', property: 'key', value: 'team' })).toBe(
      replaced(PROJECT, '    key: name\n', '    key: team\n'),
    );
    expect(edit(PROJECT, OWNER, { kind: 'set-property', property: 'key', value: undefined })).toBe(
      replaced(PROJECT, '    key: name\n', ''),
    );
  });

  it('moves a type with the comment above it', () => {
    expect(edit(PROJECT, OWNER, { kind: 'move', to: 0 })).toBe(
      replaced(
        PROJECT,
        `  # A risk, numbered by Stanza.
  risk:
    key: number
    fields:
      number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key
      title: { label: 'Risk', type: text, required: true }
      # Who answers for it.
      owner: { type: reference, to: owner }
      status: { type: choice, values: [open, mitigated, closed], required: true }
  owner:
    key: name
    fields:
      name: { type: text, required: true }
      team: { type: text }
`,
        `  owner:
    key: name
    fields:
      name: { type: text, required: true }
      team: { type: text }
  # A risk, numbered by Stanza.
  risk:
    key: number
    fields:
      number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key
      title: { label: 'Risk', type: text, required: true }
      # Who answers for it.
      owner: { type: reference, to: owner }
      status: { type: choice, values: [open, mitigated, closed], required: true }
`,
      ),
    );
  });

  it('renames a type that nothing uses, and refuses one that is used', () => {
    const source = edit(
      PROJECT,
      { part: 'record-type', recordType: 'action' },
      { kind: 'add', value: { fields: { title: { type: 'text' } } } },
    );
    expect(
      edit(source, { part: 'record-type', recordType: 'action' }, { kind: 'rename', name: 'task' }),
    ).toBe(source.replace('  action:\n', '  task:\n'));
    const used = editProjectData(PROJECT, OWNER, { kind: 'rename', name: 'person' });
    expect(failure(used)).toBe('invalid-result');
    expect(failure(editProjectData(PROJECT, OWNER, { kind: 'rename', name: 'risk' }))).toBe(
      'exists',
    );
  });

  it('removes a type that nothing uses, with its lines, and the comments above stay', () => {
    const source = replaced(
      PROJECT,
      '\ndocument-types:',
      '  # Not used.\n  spare:\n    fields:\n      a: { type: text } # one\n\ndocument-types:',
    );
    expect(edit(source, { part: 'record-type', recordType: 'spare' }, { kind: 'remove' })).toBe(
      replaced(source, '  spare:\n    fields:\n      a: { type: text } # one\n', ''),
    );
    expect(failure(editProjectData(PROJECT, OWNER, { kind: 'remove' }))).toBe('invalid-result');
  });
});

describe('fields', () => {
  it('adds a field at the end, or at a place, on one line', () => {
    expect(
      edit(PROJECT, field('owner', 'phone'), {
        kind: 'add',
        value: { label: 'Phone number', type: 'text' },
      }),
    ).toBe(
      replaced(
        PROJECT,
        '      team: { type: text }\n',
        "      team: { type: text }\n      phone: { label: 'Phone number', type: text }\n",
      ),
    );
    expect(
      edit(PROJECT, field('risk', 'cost'), { kind: 'add', value: { type: 'number' }, at: 2 }),
    ).toBe(
      replaced(
        PROJECT,
        '      # Who answers for it.\n',
        '      cost: { type: number }\n      # Who answers for it.\n',
      ),
    );
  });

  it('changes a field whole, or one of its properties, keeping the comment after it', () => {
    expect(
      edit(PROJECT, field('risk', 'number'), {
        kind: 'set',
        value: { type: 'text', required: true, sequence: 'R-0000' },
      }),
    ).toBe(
      replaced(
        PROJECT,
        "number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key",
        'number: { type: text, required: true, sequence: R-0000 } # the key',
      ),
    );
    expect(
      edit(PROJECT, field('owner', 'team'), {
        kind: 'set-property',
        property: 'required',
        value: true,
      }),
    ).toBe(replaced(PROJECT, 'team: { type: text }', 'team: { type: text, required: true }'));
    expect(
      edit(PROJECT, field('risk', 'number'), {
        kind: 'set-property',
        property: 'label',
        value: undefined,
      }),
    ).toBe(replaced(PROJECT, "{ label: 'No.', type: text,", '{ type: text,'));
    expect(
      edit(PROJECT, field('risk', 'title'), {
        kind: 'set-property',
        property: 'required',
        value: undefined,
      }),
    ).toBe(
      replaced(
        PROJECT,
        "title: { label: 'Risk', type: text, required: true }",
        "title: { label: 'Risk', type: text }",
      ),
    );
  });

  it('changes a field written as a block', () => {
    const source = replaced(
      PROJECT,
      '      team: { type: text }\n',
      '      team:\n        type: text # free text\n',
    );
    expect(
      edit(source, field('owner', 'team'), {
        kind: 'set-property',
        property: 'type',
        value: 'number',
      }),
    ).toBe(replaced(source, 'type: text # free text', 'type: number # free text'));
    expect(edit(source, field('owner', 'team'), { kind: 'set', value: { type: 'number' } })).toBe(
      replaced(source, 'team:\n        type: text # free text\n', 'team: { type: number }\n'),
    );
  });

  it('moves a field up and down with the comment above it', () => {
    expect(edit(PROJECT, field('risk', 'owner'), { kind: 'move', to: 0 })).toBe(
      replaced(
        PROJECT,
        `      number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key
      title: { label: 'Risk', type: text, required: true }
      # Who answers for it.
      owner: { type: reference, to: owner }
`,
        `      # Who answers for it.
      owner: { type: reference, to: owner }
      number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key
      title: { label: 'Risk', type: text, required: true }
`,
      ),
    );
    expect(edit(PROJECT, field('risk', 'number'), { kind: 'move', to: 1 })).toBe(
      replaced(
        PROJECT,
        `      number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key
      title: { label: 'Risk', type: text, required: true }
`,
        `      title: { label: 'Risk', type: text, required: true }
      number: { label: 'No.', type: text, required: true, sequence: 'R-000' } # the key
`,
      ),
    );
    expect(
      failure(editProjectData(PROJECT, field('risk', 'number'), { kind: 'move', to: 4 })),
    ).toBe('invalid-value');
  });

  it('moves a field in a mapping written on one line', () => {
    const source = replaced(
      PROJECT,
      '    fields:\n      name: { type: text, required: true }\n      team: { type: text }\n',
      '    fields: { name: { type: text, required: true }, team: { type: text } }\n',
    );
    expect(edit(source, field('owner', 'team'), { kind: 'move', to: 0 })).toBe(
      replaced(
        source,
        '{ name: { type: text, required: true }, team: { type: text } }',
        '{ team: { type: text }, name: { type: text, required: true } }',
      ),
    );
  });

  it('renames a field', () => {
    expect(edit(PROJECT, field('owner', 'team'), { kind: 'rename', name: 'department' })).toBe(
      replaced(PROJECT, '      team: { type: text }', '      department: { type: text }'),
    );
  });

  it('removes a field with the comment on its line, and the comments above stay', () => {
    expect(edit(PROJECT, field('owner', 'team'), { kind: 'remove' })).toBe(
      replaced(PROJECT, '      team: { type: text }\n', ''),
    );
    expect(edit(PROJECT, field('risk', 'title'), { kind: 'remove' })).toBe(
      replaced(PROJECT, "      title: { label: 'Risk', type: text, required: true }\n", ''),
    );
    expect(edit(PROJECT, field('risk', 'owner'), { kind: 'remove' })).toBe(
      replaced(PROJECT, '      owner: { type: reference, to: owner }\n', ''),
    );
  });

  it('refuses to remove the field that is the key of its type', () => {
    expect(failure(editProjectData(PROJECT, field('risk', 'number'), { kind: 'remove' }))).toBe(
      'invalid-result',
    );
  });

  it('refuses a field that is there already or not there, and a change that breaks the file', () => {
    expect(
      failure(
        editProjectData(PROJECT, field('owner', 'team'), { kind: 'add', value: { type: 'text' } }),
      ),
    ).toBe('exists');
    expect(failure(editProjectData(PROJECT, field('owner', 'phone'), { kind: 'remove' }))).toBe(
      'not-found',
    );
    expect(
      failure(
        editProjectData(PROJECT, field('owner', 'team'), {
          kind: 'set-property',
          property: 'type',
          value: 'colour',
        }),
      ),
    ).toBe('invalid-result');
    expect(
      failure(
        editProjectData(PROJECT, field('owner', 'team'), { kind: 'set', value: 'text\nmore' }),
      ),
    ).toBe('invalid-value');
  });
});

describe('values of a choice', () => {
  it('adds, moves, renames and removes a value in a list on one line', () => {
    expect(edit(PROJECT, value('accepted'), { kind: 'add' })).toBe(
      replaced(PROJECT, '[open, mitigated, closed]', '[open, mitigated, closed, accepted]'),
    );
    expect(edit(PROJECT, value('new'), { kind: 'add', at: 0 })).toBe(
      replaced(PROJECT, '[open, mitigated, closed]', '[new, open, mitigated, closed]'),
    );
    expect(edit(PROJECT, value('closed'), { kind: 'move', to: 0 })).toBe(
      replaced(PROJECT, '[open, mitigated, closed]', '[closed, open, mitigated]'),
    );
    expect(edit(PROJECT, value('mitigated'), { kind: 'rename', name: 'Mitigated in part' })).toBe(
      replaced(PROJECT, '[open, mitigated, closed]', "[open, 'Mitigated in part', closed]"),
    );
    expect(edit(PROJECT, value('mitigated'), { kind: 'remove' })).toBe(
      replaced(PROJECT, '[open, mitigated, closed]', '[open, closed]'),
    );
    expect(edit(PROJECT, value('closed'), { kind: 'remove' })).toBe(
      replaced(PROJECT, '[open, mitigated, closed]', '[open, mitigated]'),
    );
  });

  it('edits values written as a block list, with their comments', () => {
    const source = replaced(
      PROJECT,
      '      status: { type: choice, values: [open, mitigated, closed], required: true }\n',
      '      status:\n        type: choice\n        values:\n          - open # new\n          - mitigated\n          - closed\n',
    );
    expect(edit(source, value('closed'), { kind: 'move', to: 1 })).toBe(
      replaced(
        source,
        '          - mitigated\n          - closed\n',
        '          - closed\n          - mitigated\n',
      ),
    );
    expect(edit(source, value('accepted'), { kind: 'add' })).toBe(
      replaced(source, '          - closed\n', '          - closed\n          - accepted\n'),
    );
    expect(edit(source, value('open'), { kind: 'remove' })).toBe(
      replaced(source, '          - open # new\n', ''),
    );
  });

  it('edits the values of a list of choices', () => {
    const source = replaced(
      PROJECT,
      '      team: { type: text }\n',
      '      team: { type: text }\n      roles: { type: list, of: { type: choice, values: [lead, member] } }\n',
    );
    const part: DataPart = {
      part: 'choice-value',
      recordType: 'owner',
      field: 'roles',
      value: 'guest',
    };
    expect(edit(source, part, { kind: 'add' })).toBe(
      replaced(source, '[lead, member]', '[lead, member, guest]'),
    );
  });

  it('takes the cell style of a value along with its new name (ADR 0181)', () => {
    const styled = replaced(
      PROJECT,
      'values: [open, mitigated, closed]',
      'values: [open, mitigated, closed], styles: { open: alarm }',
    );
    expect(edit(styled, value('open'), { kind: 'rename', name: 'live' })).toBe(
      replaced(
        styled,
        'values: [open, mitigated, closed], styles: { open: alarm }',
        'values: [live, mitigated, closed], styles: { live: alarm }',
      ),
    );
  });

  it('refuses the last value, a value that is there, and a value set rather than renamed', () => {
    const one = replaced(PROJECT, '[open, mitigated, closed]', '[open]');
    expect(failure(editProjectData(one, value('open'), { kind: 'remove' }))).toBe('invalid-result');
    expect(failure(editProjectData(PROJECT, value('open'), { kind: 'add' }))).toBe('exists');
    expect(failure(editProjectData(PROJECT, value('gone'), { kind: 'remove' }))).toBe('not-found');
    expect(failure(editProjectData(PROJECT, value('open'), { kind: 'set', value: 'x' }))).toBe(
      'invalid-change',
    );
  });
});

describe('document types and sections', () => {
  it('adds a document type as a block with its sections one per line', () => {
    const text = edit(
      PROJECT,
      { part: 'document-type', documentType: 'minutes' },
      {
        kind: 'add',
        value: {
          'file-name': '{title}',
          sections: [{ heading: 'Present' }, { heading: 'Actions', content: [{ table: 'risk' }] }],
        },
      },
    );
    expect(text).toBe(
      replaced(
        PROJECT,
        "      - { heading: 'Decision' }\n",
        "      - { heading: 'Decision' }\n  minutes:\n    file-name: '{title}'\n    sections:\n      - { heading: Present }\n      - { heading: Actions, content: [{ table: risk }] }\n",
      ),
    );
  });

  it('changes and removes a property of a document type', () => {
    expect(
      edit(
        PROJECT,
        { part: 'document-type', documentType: 'note' },
        { kind: 'set-property', property: 'file-name', value: '{name}' },
      ),
    ).toBe(
      replaced(
        PROJECT,
        "      - { heading: 'Decision' }\n",
        "      - { heading: 'Decision' }\n    file-name: '{name}'\n",
      ),
    );
    expect(
      edit(
        PROJECT,
        { part: 'document-type', documentType: 'note' },
        { kind: 'set-property', property: 'record', value: undefined },
      ),
    ).toBe(replaced(PROJECT, '    record: owner\n', ''));
  });

  it('adds, changes, moves and removes a section', () => {
    expect(
      edit(PROJECT, section(1), { kind: 'add', value: { heading: 'Options', required: false } }),
    ).toBe(
      replaced(
        PROJECT,
        "      - { heading: 'Decision' }\n",
        "      - { heading: Options, required: false }\n      - { heading: 'Decision' }\n",
      ),
    );
    expect(edit(PROJECT, section(2), { kind: 'add', value: { heading: 'Consequences' } })).toBe(
      replaced(
        PROJECT,
        "      - { heading: 'Decision' }\n",
        "      - { heading: 'Decision' }\n      - { heading: Consequences }\n",
      ),
    );
    expect(edit(PROJECT, section(1), { kind: 'set-property', property: 'level', value: 3 })).toBe(
      replaced(PROJECT, "{ heading: 'Decision' }", "{ heading: 'Decision', level: 3 }"),
    );
    expect(edit(PROJECT, section(0), { kind: 'set', value: { heading: 'Why' } })).toBe(
      replaced(PROJECT, "{ heading: 'Context', content: text } # why", '{ heading: Why } # why'),
    );
    expect(edit(PROJECT, section(1), { kind: 'move', to: 0 })).toBe(
      replaced(
        PROJECT,
        "      - { heading: 'Context', content: text } # why\n      - { heading: 'Decision' }\n",
        "      - { heading: 'Decision' }\n      - { heading: 'Context', content: text } # why\n",
      ),
    );
    expect(edit(PROJECT, section(0), { kind: 'remove' })).toBe(
      replaced(PROJECT, "      - { heading: 'Context', content: text } # why\n", ''),
    );
    expect(
      failure(editProjectData(PROJECT, section(3), { kind: 'add', value: { heading: 'X' } })),
    ).toBe('invalid-value');
    expect(failure(editProjectData(PROJECT, section(0), { kind: 'rename', name: 'X' }))).toBe(
      'invalid-change',
    );
  });

  it('makes the list of sections for a type that has none, and empties it', () => {
    const source = replaced(
      PROJECT,
      "    sections:\n      - { heading: 'Context', content: text } # why\n      - { heading: 'Decision' }\n",
      '',
    );
    const added = edit(
      source,
      { part: 'section', documentType: 'note', index: 0 },
      { kind: 'add', value: { heading: 'Context' } },
    );
    expect(added).toBe(
      replaced(
        source,
        '    record: owner\n',
        '    record: owner\n    sections:\n      - { heading: Context }\n',
      ),
    );
    expect(
      edit(added, { part: 'section', documentType: 'note', index: 0 }, { kind: 'remove' }),
    ).toBe(replaced(added, '    sections:\n      - { heading: Context }\n', '    sections: []\n'));
  });
});

describe('the catalogue', () => {
  const OWNERS: DataPart = { part: 'data-set', set: 'owners' };

  it('adds a set on one line', () => {
    expect(
      edit(
        PROJECT,
        { part: 'data-set', set: 'notes' },
        { kind: 'add', value: { documents: 'note' } },
      ),
    ).toBe(
      replaced(
        PROJECT,
        '# from the HR tool\n',
        '# from the HR tool\n  notes: { documents: note }\n',
      ),
    );
  });

  it('changes, moves, renames and removes a set', () => {
    expect(
      edit(PROJECT, OWNERS, {
        kind: 'set-property',
        property: 'read',
        value: { delimiter: ';', decimal: ',' },
      }),
    ).toBe(
      replaced(
        PROJECT,
        'type: owner } # from',
        "type: owner, read: { delimiter: ';', decimal: ',' } } # from",
      ),
    );
    expect(edit(PROJECT, OWNERS, { kind: 'move', to: 0 })).toBe(
      replaced(
        PROJECT,
        "  risks: { source: 'data/risks.yaml', type: risk, owned: true }\n  owners: { source: 'data/owners.csv', type: owner } # from the HR tool\n",
        "  owners: { source: 'data/owners.csv', type: owner } # from the HR tool\n  risks: { source: 'data/risks.yaml', type: risk, owned: true }\n",
      ),
    );
    expect(edit(PROJECT, OWNERS, { kind: 'rename', name: 'people' })).toBe(
      replaced(PROJECT, '  owners: {', '  people: {'),
    );
    expect(edit(PROJECT, OWNERS, { kind: 'remove' })).toBe(
      replaced(
        PROJECT,
        "  owners: { source: 'data/owners.csv', type: owner } # from the HR tool\n",
        '',
      ),
    );
    expect(
      failure(
        editProjectData(PROJECT, OWNERS, {
          kind: 'set-property',
          property: 'type',
          value: 'nobody',
        }),
      ),
    ).toBe('invalid-result');
  });
});

describe('checks', () => {
  const CHECK: DataPart = { part: 'check', code: 'missing-section' };

  it('changes and removes a level, keeping the comment after it', () => {
    expect(edit(PROJECT, CHECK, { kind: 'set', value: 'error' })).toBe(
      replaced(PROJECT, 'missing-section: warning # for now', 'missing-section: error # for now'),
    );
    expect(edit(PROJECT, CHECK, { kind: 'remove' })).toBe(
      replaced(PROJECT, 'checks:\n  missing-section: warning # for now\n', 'checks: {}\n'),
    );
  });

  it('adds the first level to `checks: {}` as a block', () => {
    const source = replaced(
      PROJECT,
      'checks:\n  missing-section: warning # for now\n',
      'checks: {} # to come\n',
    );
    expect(edit(source, CHECK, { kind: 'add', value: 'warning' })).toBe(
      replaced(source, 'checks: {} # to come', 'checks:\n  missing-section: warning # to come'),
    );
  });

  it('adds a level, and makes `checks` when there is none', () => {
    const source = 'keimeno-format: 1\nstylesheet: house.yaml\n';
    const first = edit(source, CHECK, { kind: 'add', value: 'off' });
    expect(first).toBe(`${source}checks:\n  missing-section: 'off'\n`);
    expect(
      edit(PROJECT, { part: 'check', code: 'file-name-mismatch' }, { kind: 'add', value: 'error' }),
    ).toContain('missing-section: warning # for now\n  file-name-mismatch: error\n');
  });

  it('refuses a level that is none of the four, and a code that is no check', () => {
    expect(failure(editProjectData(PROJECT, CHECK, { kind: 'set', value: 'loud' }))).toBe(
      'invalid-result',
    );
    expect(
      failure(
        editProjectData(
          PROJECT,
          { part: 'check', code: 'no-such-code' },
          { kind: 'add', value: 'error' },
        ),
      ),
    ).toBe('invalid-result');
  });
});

describe('the file', () => {
  it('keeps the line ending of the file', () => {
    const crlf = PROJECT.replaceAll('\n', '\r\n');
    expect(edit(crlf, field('owner', 'team'), { kind: 'remove' })).toBe(
      replaced(PROJECT, '      team: { type: text }\n', '').replaceAll('\n', '\r\n'),
    );
  });

  it('refuses a text that is not YAML, and leaves the text alone for a change that changes nothing', () => {
    expect(failure(editProjectData('a: [', RISK, { kind: 'remove' }))).toBe('invalid-project');
    // Nor is a file of a newer Stanza written (ADR 0209).
    const newer = PROJECT.replace('keimeno-format: 1', 'keimeno-format: 2');
    expect(failure(editProjectData(newer, OWNER, { kind: 'move', to: 2 }))).toBe('invalid-project');
    expect(editProjectData(PROJECT, OWNER, { kind: 'move', to: 1 })).toEqual({
      ok: true,
      text: PROJECT,
    });
    expect(
      editProjectData(PROJECT, OWNER, {
        kind: 'set-property',
        property: 'label',
        value: undefined,
      }),
    ).toEqual({ ok: true, text: PROJECT });
  });

  it('keeps an error that was there already, and allows a change that fixes it', () => {
    const broken = replaced(PROJECT, 'missing-section: warning', 'missing-section: loud');
    expect(
      failure(
        editProjectData(broken, OWNER, { kind: 'set-property', property: 'label', value: 'Owner' }),
      ),
    ).toBe('ok');
    expect(
      editProjectData(
        broken,
        { part: 'check', code: 'missing-section' },
        { kind: 'set', value: 'warning' },
      ),
    ).toEqual({ ok: true, text: PROJECT });
  });
});

describe('steps', () => {
  it('makes steps that are invalid one by one together, and checks only the result', () => {
    const number = { part: 'field', recordType: 'risk', field: 'number' } as const;
    expect(failure(editProjectData(PROJECT, number, { kind: 'rename', name: 'code' }))).toBe(
      'invalid-result',
    );
    const edit = editProjectDataSteps(PROJECT, [
      { part: number, change: { kind: 'rename', name: 'code' } },
      {
        part: { part: 'record-type', recordType: 'risk' },
        change: { kind: 'set-property', property: 'key', value: 'code' },
      },
    ]);
    if (!edit.ok) throw new Error(edit.message);
    expect(edit.text).toContain("    key: code\n    fields:\n      code: { label: 'No.'");
    expect(edit.text).toContain('# the key');
  });

  it('refuses the whole when a step cannot be made', () => {
    const edit = editProjectDataSteps(PROJECT, [
      { part: OWNER, change: { kind: 'set-property', property: 'label', value: 'Owner' } },
      { part: { part: 'record-type', recordType: 'nothing' }, change: { kind: 'remove' } },
    ]);
    expect(failure(edit)).toBe('not-found');
    expect(editProjectDataSteps(PROJECT, [])).toEqual({ ok: true, text: PROJECT });
  });
});

describe('the set of terms (ADR 0158)', () => {
  const TERMS: DataPart = { part: 'terms' };

  it('is named at the end of the file, read back, and changed', () => {
    // A set that a table names is checked when it is read.
    const named = edit(PROJECT, TERMS, { kind: 'add', value: 'terms' });
    expect(named).toBe(`${PROJECT}terms: terms\n`);
    expect(parseProject(named).settings.terms).toBe('terms');
    expect(edit(named, TERMS, { kind: 'remove' })).toBe(PROJECT);
  });

  it('names a set with what a term needs', () => {
    const typed = editProjectData(
      'keimeno-format: 1\nstylesheet: house.yaml\nrecord-types:\n  t:\n    fields:\n      term: { type: text }\ndata:\n  words: { source: words.csv, type: t }\n',
      TERMS,
      { kind: 'add', value: 'words' },
    );
    expect(typed.ok ? '' : typed.code).toBe('invalid-result');
  });
});

describe('a property of every document (ADR 0206)', () => {
  const value = { type: 'string', label: 'Our client' };
  const add = (source: string, field: string): string =>
    edit(source, { part: 'metadata-field', field }, { kind: 'add', value });

  it('is added to a project without properties, and after those there are', () => {
    const first = add(PROJECT, 'client');
    expect(first.startsWith(PROJECT)).toBe(true);
    expect(parseProject(first).settings.fields?.get('client')?.label).toBe('Our client');
    const second = add(first, 'cost-center');
    expect(second.startsWith(first)).toBe(true);
    expect([...(parseProject(second).settings.fields?.keys() ?? [])]).toEqual([
      'client',
      'cost-center',
    ]);
  });

  it('is refused when it is there, or when the format uses the name', () => {
    const first = add(PROJECT, 'client');
    for (const [source, field, code] of [
      [first, 'client', 'exists'],
      [PROJECT, 'title', 'invalid-result'],
    ] as const) {
      const result = editProjectData(
        source,
        { part: 'metadata-field', field },
        { kind: 'add', value },
      );
      expect(result.ok ? '' : result.code).toBe(code);
    }
  });
});
