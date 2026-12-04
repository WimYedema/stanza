import type { DocumentType, SectionContent, SectionRule } from '@stanza/core';
import {
  asMap,
  checkKeys,
  describe,
  join,
  readBoolean,
  readNumber,
  readString,
  type Data,
  type Report,
} from './yaml-decode.js';

/**
 * Reading `document-types` in `stanza.yaml` (ADR 0109). What is written wrongly is reported here
 * and left out; what is written well but means nothing, such as a record type that does not
 * exist, is for `validateDocumentTypes` in `core`.
 */

const PLAIN_CONTENT: readonly string[] = ['text', 'table', 'code', 'figure'];

function readContentItem(value: unknown, path: string, report: Report): SectionContent | undefined {
  if (typeof value === 'string') {
    if (PLAIN_CONTENT.includes(value)) {
      return { kind: value as 'text' | 'table' | 'code' | 'figure' };
    }
    report(
      'invalid-value',
      `"${value}" is no kind of content; use text, table, code, figure, { table: <record type> } or { form: <record type> }.`,
      path,
    );
    return undefined;
  }
  const map = asMap(value, path, report);
  if (map === undefined) return undefined;
  const keys = Object.keys(map);
  const [key] = keys;
  const recordType = key === undefined ? undefined : map[key];
  if (keys.length !== 1 || (key !== 'table' && key !== 'form') || typeof recordType !== 'string') {
    report(
      'invalid-value',
      'Content by record type is written { table: <record type> } or { form: <record type> }.',
      path,
    );
    return undefined;
  }
  return key === 'table' ? { kind: 'typed-table', recordType } : { kind: 'form', recordType };
}

function readContent(
  value: unknown,
  path: string,
  report: Report,
): readonly SectionContent[] | undefined {
  const items = Array.isArray(value) ? (value as unknown[]) : [value];
  if (items.length === 0) {
    report('invalid-value', 'The content of a section cannot be an empty list.', path);
    return undefined;
  }
  const content: SectionContent[] = [];
  items.forEach((item, index) => {
    const at = Array.isArray(value) ? `${path}[${String(index)}]` : path;
    const read = readContentItem(item, at, report);
    if (read !== undefined) content.push(read);
  });
  return content.length === items.length ? content : undefined;
}

function readSection(value: unknown, path: string, report: Report): SectionRule | undefined {
  const map = asMap(value, path, report);
  if (map === undefined) return undefined;
  checkKeys(map, ['heading', 'level', 'required', 'content'], path, report);
  const heading = readString(map, 'heading', path, report);
  if (map['heading'] === undefined)
    report('missing-property', 'A section needs a "heading".', path);
  const level = readNumber(map, 'level', path, report);
  const required = readBoolean(map, 'required', path, report);
  const content =
    map['content'] === undefined
      ? undefined
      : readContent(map['content'], join(path, 'content'), report);
  if (heading === undefined || (map['content'] !== undefined && content === undefined)) {
    return undefined;
  }
  return {
    heading,
    level: level ?? 2,
    required: required ?? true,
    ...(content !== undefined ? { content } : {}),
  };
}

function readDocumentType(name: string, map: Data, path: string, report: Report): DocumentType {
  checkKeys(map, ['record', 'file-name', 'sections'], path, report);
  const record = readString(map, 'record', path, report);
  const fileName = readString(map, 'file-name', path, report);
  const sections: SectionRule[] = [];
  const raw = map['sections'];
  if (raw !== undefined) {
    const at = join(path, 'sections');
    if (Array.isArray(raw)) {
      (raw as unknown[]).forEach((item, index) => {
        const section = readSection(item, `${at}[${String(index)}]`, report);
        if (section !== undefined) sections.push(section);
      });
    } else {
      report('invalid-type', `Expected a list of sections, found ${describe(raw)}.`, at);
    }
  }
  return {
    name,
    ...(record !== undefined ? { record } : {}),
    ...(fileName !== undefined ? { fileName } : {}),
    sections,
  };
}

/** `document-types`: each type by its name, in the order of the file. */
export function readDocumentTypes(data: Data, report: Report): readonly DocumentType[] | undefined {
  const raw = data['document-types'];
  if (raw === undefined) return undefined;
  const map = asMap(raw, 'document-types', report);
  if (map === undefined) return undefined;
  const types: DocumentType[] = [];
  for (const [name, value] of Object.entries(map)) {
    const path = join('document-types', name);
    const declaration = asMap(value, path, report);
    if (declaration !== undefined) types.push(readDocumentType(name, declaration, path, report));
  }
  return types;
}
