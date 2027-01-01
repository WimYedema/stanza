import type { StanzaEditor } from '@stanza/editor';

/** The space left between the bar at the top and the block that is scrolled to, in pixels. */
const GAP_PX = 12;

/**
 * Puts the cursor at the start of a top-level block and scrolls the page so that the block is
 * just under the bar that sticks to the top, where the cursor alone would leave it behind the bar.
 * With a row, it is the row of the table's body there, in its first cell (ADR 0121); a row that is
 * not there gives the block. The editor gets the focus, so the cursor shows where it went (B-388).
 */
export function revealBlock(
  editor: Pick<StanzaEditor, 'setPosition' | 'blockElement'> &
    Partial<Pick<StanzaEditor, 'revealRow' | 'focus'>>,
  block: number,
  bar: HTMLElement,
  page: Pick<Window, 'scrollY' | 'scrollTo'> = window,
  row?: number,
): void {
  const rowElement = row === undefined ? undefined : editor.revealRow?.(block, row);
  if (rowElement === undefined) editor.setPosition({ block, offset: 0 });
  editor.focus?.();
  const target = rowElement ?? editor.blockElement(block);
  if (target === undefined) return;
  const top =
    target.getBoundingClientRect().top + page.scrollY - bar.getBoundingClientRect().height - GAP_PX;
  page.scrollTo({ top: Math.max(0, top) });
}
