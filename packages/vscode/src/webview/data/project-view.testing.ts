/** A project with something in each part of its view (ADR 0215), and an empty one, for the tests. */
import type { ProjectView } from '../../shared/project-settings.js';

export const EMPTY_PROJECT: ProjectView = {
  stylesheet: 'styles/house.yaml',
  stylesheets: ['styles/house.yaml'],
  authors: [],
  pageTemplates: [],
  commentsOnly: false,
  properties: [],
  declares: false,
  links: [],
  documents: 0,
  checks: 0,
  ordered: false,
};

export const PROJECT: ProjectView = {
  ...EMPTY_PROJECT,
  title: 'Cooling in hall 2',
  stylesheets: ['styles/house.yaml', 'styles/plain.yaml'],
  authors: ['Project Office'],
  classification: 'Internal',
  pageTemplates: ['cover', 'body'],
  properties: [
    { name: 'department', label: 'Department', type: 'string', required: false, documents: 6 },
    { name: 'keywords', label: 'Keywords', type: 'list', required: false, documents: 4 },
  ],
  declares: true,
  links: [{ name: 'jira', address: 'https://example.com/browse/{id}' }],
  documents: 18,
  checks: 4,
  ordered: true,
};
