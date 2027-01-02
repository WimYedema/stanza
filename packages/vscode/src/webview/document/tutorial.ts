/**
 * The steps of the tutorial (ADR 0222): which document is a part of it, and which of its steps are
 * done, read from the document, the stylesheet and the review as they are now.
 */
import { inlineText, resolveParagraphStyle } from '@stanza/core';
import type { Block, CellBlock, Document, NodeId, StyleName, Stylesheet } from '@stanza/core';
import type { ReviewRoundView, ReviewThreadView } from '../../shared/protocol.js';

/** What the steps are judged by. */
export interface TutorialFacts {
  readonly document: Document;
  readonly stylesheet: Stylesheet;
  /** Whether the Word file of this document was opened, which no file tells. */
  readonly wordFile: boolean;
  readonly round?: ReviewRoundView;
  readonly threads: readonly ReviewThreadView[];
}

interface Step {
  /** The ID of the heading of the step. */
  readonly id: string;
  readonly title: string;
  readonly done: (facts: TutorialFacts, section: readonly Block[]) => boolean;
}

export interface TutorialStep {
  readonly id: string;
  readonly title: string;
  readonly done: boolean;
  /** Where its heading is among the blocks of the document; absent when it was deleted. */
  readonly block?: number;
}

/** The color of heading 1 as the tutorial comes; `tutorial-files.test.ts` holds them together. */
export const SHIPPED_HEADING_COLOR = '#1E2B50';
const TABLE = 'bnwwhztd8z';

const plain = (block: Block | CellBlock): string =>
  block.type === 'paragraph' || block.type === 'heading'
    ? block.content.map(inlineText).join('')
    : '';

function headingColor(stylesheet: Stylesheet): string | undefined {
  const color = resolveParagraphStyle(stylesheet, 'heading-1' as StyleName)?.text.color;
  if (color === undefined) return undefined;
  return (
    color.kind === 'hex' ? color.hex : stylesheet.tokens.colors.get(color.name)
  )?.toUpperCase();
}

const refersToTable = (block: Block): boolean =>
  block.type === 'paragraph' &&
  block.content.some((inline) =>
    inline.type === 'text'
      ? inline.marks.some((mark) => mark.type === 'link' && mark.href === `#${TABLE}`)
      : inline.target === (TABLE as NodeId),
  );

const rowsWithText = (document: Document): number => {
  const table = document.blocks.find((block) => block.type === 'table' && block.id === TABLE);
  if (table?.type !== 'table') return 0;
  return table.rows.filter((row) =>
    row.some((cell) => cell.blocks.some((block) => plain(block).trim() !== '')),
  ).length;
};

const PARTS: readonly (readonly Step[])[] = [
  [
    {
      id: 'yjkjfye2mq',
      title: 'Correct a word',
      done: (_, section) =>
        section
          .map(plain)
          .some(
            (text) => text.includes('this plan') && /\bwrite\b/i.test(text) && !/wirte/i.test(text),
          ),
    },
    {
      id: 'yv1f82r1e1',
      title: 'Add a row to a table',
      done: ({ document }) => rowsWithText(document) > 2,
    },
    {
      id: 'ed9s0jhstc',
      title: 'Refer to the table',
      done: (_, section) => section.some(refersToTable),
    },
    {
      id: '69dg9t8h6q',
      title: 'Make a line a heading',
      done: ({ document }) =>
        document.blocks.some(
          (block) => block.type === 'heading' && plain(block).trim() === 'Before the day',
        ),
    },
    {
      id: 'xadrdbc8r9',
      title: 'Change the look',
      done: ({ stylesheet }) => headingColor(stylesheet) !== SHIPPED_HEADING_COLOR,
    },
    { id: '5gmgcaysdn', title: 'Get the Word file', done: ({ wordFile }) => wordFile },
  ],
  [
    {
      id: '0qjrzm81rv',
      title: 'Send the document for review',
      done: ({ round, threads }) =>
        threads.length > 0 ||
        round?.kind === 'current' ||
        round?.kind === 'changed' ||
        round?.kind === 'unpulled',
    },
    {
      id: 's9hqfsj0s7',
      title: 'Write a comment in Word',
      done: ({ round, threads }) =>
        threads.length > 0 || (round?.kind === 'unpulled' && round.comments > 0),
    },
    {
      id: 'gbxj1yapwk',
      title: 'Bring the comment here',
      done: ({ threads }) => threads.length > 0,
    },
    {
      id: 'qxfm4k5eha',
      title: 'Answer the comment',
      done: ({ threads }) => threads.some((thread) => thread.status === 'resolved'),
    },
  ],
];

const headingsOf = (document: Document): ReadonlyMap<string, number> =>
  new Map(
    document.blocks.flatMap((block, index) =>
      block.type === 'heading' && block.id !== undefined ? [[block.id, index] as const] : [],
    ),
  );

/** The part of the tutorial that a document is, by the IDs of its headings; undefined for any other. */
export function tutorialPart(document: Document): number | undefined {
  const headings = headingsOf(document);
  const part = PARTS.findIndex((steps) => steps.some(({ id }) => headings.has(id)));
  return part < 0 ? undefined : part;
}

/** The blocks after a heading, up to the next one of its level or higher. */
function sectionAt(document: Document, heading: number): readonly Block[] {
  const start = document.blocks[heading];
  const level = start?.type === 'heading' ? start.level : 1;
  const rest = document.blocks.slice(heading + 1);
  const end = rest.findIndex((block) => block.type === 'heading' && block.level <= level);
  return end < 0 ? rest : rest.slice(0, end);
}

/** The steps of a part, in order, each with whether its result is there. */
export function tutorialSteps(part: number, facts: TutorialFacts): readonly TutorialStep[] {
  const headings = headingsOf(facts.document);
  return (PARTS[part] ?? []).map(({ id, title, done }) => {
    const block = headings.get(id);
    return {
      id,
      title,
      done: block !== undefined && done(facts, sectionAt(facts.document, block)),
      ...(block !== undefined ? { block } : {}),
    };
  });
}
