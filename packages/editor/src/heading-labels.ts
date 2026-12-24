import type { Node as EditorNode } from '@tiptap/pm/model';
import {
  RECORD_HEADING_STYLE,
  numberHeadings,
  type Block,
  type HeadingLevel,
  type Stylesheet,
} from '@stanza/core';
import { styleOf } from './block-styles.js';
import { recordHeadingPositions } from './record-sections.js';
import type { RecordHeadings } from './records-source.js';

/**
 * The numbers of the headings of the editor, by top-level index, as `numberHeadings` gives them
 * for the document (ADR 0011): what is drawn before a heading and what a reference to it shows.
 */

/** The headings of the top level as blocks of the model, which is all that the numbering reads. */
function headingBlocks(doc: EditorNode, records?: RecordHeadings): Block[] {
  const blocks: Block[] = [];
  const recordHeadings = recordHeadingPositions(doc, records);
  doc.forEach((node, pos) => {
    if (node.type.name !== 'heading') {
      blocks.push({ type: 'paragraph', content: [] });
      return;
    }
    // A record heading has the style `record-heading`, which is never numbered (ADR 0126).
    const style = styleOf(node) ?? (recordHeadings.has(pos) ? RECORD_HEADING_STYLE : undefined);
    blocks.push({
      type: 'heading',
      level: Number(node.attrs['level']) as HeadingLevel,
      content: [],
      ...(style !== undefined ? { style } : {}),
    });
  });
  return blocks;
}

/** The number of each top-level node of the editor that is a numbered heading, such as `2.3`. */
export function editorHeadingLabels(
  doc: EditorNode,
  stylesheet: Stylesheet,
  records?: RecordHeadings,
): readonly (string | undefined)[] {
  return numberHeadings({ meta: { fields: {} }, blocks: headingBlocks(doc, records) }, stylesheet)
    .labels;
}
