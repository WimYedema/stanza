import { describe, expect, it } from 'vitest';
import { parseDataSelection, parseDataWebviewMessage } from './data-protocol.js';
import { parseProjectChange } from './project-settings.js';

describe('the messages of the view Project (ADR 0215)', () => {
  const property = { name: 'unit', label: 'Unit', type: 'string', required: true };

  it('takes each change of a project', () => {
    for (const change of [
      { kind: 'setting', setting: 'title', value: 'T' },
      { kind: 'setting', setting: 'authors', value: ['Ann'] },
      { kind: 'setting', setting: 'classification' },
      { kind: 'property', draft: property },
      { kind: 'property', name: 'department', draft: property },
      { kind: 'link', name: 'jira' },
      { kind: 'link', draft: { name: 'jira', address: 'https://example.com/{id}' } },
    ]) {
      expect(parseProjectChange(change)).toEqual(change);
      expect(parseDataWebviewMessage({ type: 'change-project', change })).toEqual({
        type: 'change-project',
        change,
      });
      expect(parseDataWebviewMessage({ type: 'preview-project', change })).toBeUndefined();
      expect(parseDataWebviewMessage({ type: 'preview-project', request: 2, change })).toEqual({
        type: 'preview-project',
        request: 2,
        change,
      });
    }
  });

  it('refuses what is no change', () => {
    for (const change of [
      undefined,
      { kind: 'setting', setting: 'terms', value: 'x' },
      { kind: 'setting', setting: 'title', value: '' },
      { kind: 'setting', setting: 'title', value: ['T'] },
      { kind: 'setting', setting: 'authors', value: 'Ann' },
      { kind: 'setting', setting: 'authors', value: [] },
      { kind: 'property' },
      { kind: 'property', draft: { ...property, type: 'date' } },
      { kind: 'link', draft: { name: '', address: 'x' } },
      { kind: 'other', name: 'x' },
    ]) {
      expect(parseProjectChange(change)).toBeUndefined();
    }
  });

  it('opens at a setting that it knows', () => {
    expect(parseDataSelection({ view: 'project', setting: 'authors' })).toEqual({
      view: 'project',
      setting: 'authors',
    });
    expect(parseDataSelection({ view: 'project', setting: 'x' })).toEqual({ view: 'project' });
  });
});
