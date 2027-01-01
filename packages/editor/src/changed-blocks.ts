import type { Transaction } from '@tiptap/pm/state';

/**
 * The top-level blocks that the steps of a transaction changed, by their start in the new document:
 * what a plugin redraws when it keeps the rest as it was, so that an edit in a long document costs
 * about as much as one in a short one (item 242).
 */
export function changedBlocks(tr: Transaction): number[] {
  const { doc } = tr;
  const ranges: [number, number][] = [];
  tr.mapping.maps.forEach((map, index) => {
    const after = tr.mapping.slice(index + 1);
    map.forEach((_oldStart, _oldEnd, newStart, newEnd) => {
      ranges.push([after.map(newStart, -1), after.map(newEnd, 1)]);
    });
  });
  const found: number[] = [];
  if (ranges.length === 0) return found;
  doc.forEach((node, pos) => {
    const end = pos + node.nodeSize;
    if (ranges.some(([from, to]) => from <= end && to >= pos)) found.push(pos);
  });
  return found;
}
