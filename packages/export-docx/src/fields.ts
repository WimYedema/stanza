import { ImportedXmlComponent, type ParagraphChild } from 'docx';

/**
 * Word fields that the library does not write: the hidden entry field of a caption, and the field
 * of a list of figures or tables over those entries (ADR 0103). They are written as runs of XML.
 */

/** The identifier of the entry fields of a kind of caption, as `\f` names it. */
export const LIST_IDENTIFIERS = { figure: 'F', table: 'T' } as const;

const escapeXml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Text in quotes in a field instruction: a quote or a backslash is escaped with a backslash. */
const quoted = (text: string): string => `"${text.replace(/[\\"]/g, '\\$&')}"`;

/** One run of XML, as the library would write it. */
function run(xml: string): ParagraphChild {
  const parsed = ImportedXmlComponent.fromXmlString(xml) as unknown as {
    readonly root: readonly ParagraphChild[];
  };
  const [first] = parsed.root;
  if (first === undefined) throw new Error('A field run could not be written.');
  return first;
}

const HIDDEN = '<w:rPr><w:vanish/></w:rPr>';

/**
 * A TC field: a hidden entry of a list, with the text of the entry, the identifier of its list and
 * level 1. It has no result, so nothing of it shows in the caption.
 */
export function entryField(text: string, identifier: string): ParagraphChild[] {
  const instruction = ` TC ${quoted(text)} \\f ${identifier} \\l 1 `;
  return [
    run(`<w:r>${HIDDEN}<w:fldChar w:fldCharType="begin"/></w:r>`),
    run(
      `<w:r>${HIDDEN}<w:instrText xml:space="preserve">${escapeXml(instruction)}</w:instrText></w:r>`,
    ),
    run(`<w:r>${HIDDEN}<w:fldChar w:fldCharType="end"/></w:r>`),
  ];
}

/**
 * The start of the field of a list over the entries of one identifier, marked for update, so that
 * Word asks once on open and fills in the page numbers; its result follows, then `listFieldEnd`.
 */
export function listFieldStart(identifier: string): ParagraphChild[] {
  const instruction = ` TOC \\h \\f ${identifier} `;
  return [
    run('<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'),
    run(`<w:r><w:instrText xml:space="preserve">${escapeXml(instruction)}</w:instrText></w:r>`),
    run('<w:r><w:fldChar w:fldCharType="separate"/></w:r>'),
  ];
}

export function listFieldEnd(): ParagraphChild[] {
  return [run('<w:r><w:fldChar w:fldCharType="end"/></w:r>')];
}
