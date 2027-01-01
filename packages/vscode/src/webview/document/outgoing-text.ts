/**
 * The text of the document on its way to the host: sent after a pause in typing, so that a pause is
 * one step of the history and not one for each letter. Working the text out of the editor takes
 * long in a long document, so it is done when typing pauses, not between keys, or at once when the
 * text is read or sent (item 242).
 */

/** How long typing pauses before the text of the edits is worked out. */
export const SETTLE_DELAY_MS = 100;

/**
 * How long typing pauses, after the text is worked out, before it is sent: with the delay before,
 * 300 ms from the last key, as before the text was worked out later.
 */
export const CHANGE_DELAY_MS = 200;

/** What the editor holds, as text, and the send of it that waits for the pause to end. */
export class OutgoingText {
  /** Actions are being measured; from then on no change goes to the host (ADR 0101). */
  measuring = false;
  private current = '';
  /** The text that the host has: what was sent to it last, or what came from it. */
  private known = '';
  private waiting: ReturnType<typeof setTimeout> | undefined;
  /** The work that turns the latest edit into text, not done yet, and the timer that does it. */
  private pending: (() => void) | undefined;
  private settling: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly send: (text: string) => void) {}

  /** What the editor holds, as text, with the latest edit in it. */
  get text(): string {
    this.settle();
    return this.current;
  }

  /** An edit that the host does not have yet, with the text it was made in; undefined without one. */
  get unsent(): { readonly base: string; readonly text: string } | undefined {
    this.settle();
    if (this.waiting === undefined) return undefined;
    return { base: this.known, text: this.current };
  }

  /** The text the editor was given from outside: newer than an edit whose text waits. */
  set text(value: string) {
    this.pending = undefined;
    clearTimeout(this.settling);
    this.settling = undefined;
    this.current = value;
    this.known = value;
  }

  /**
   * Takes an edit whose text is worked out later, by `work`, which calls `change`; a newer edit
   * takes the place of one that waits.
   */
  later(work: () => void): void {
    this.pending = work;
    clearTimeout(this.settling);
    this.settling = setTimeout(() => {
      this.settle();
    }, SETTLE_DELAY_MS);
  }

  /** Does the work of an edit that waits, now. */
  settle(): void {
    const work = this.pending;
    this.pending = undefined;
    clearTimeout(this.settling);
    this.settling = undefined;
    work?.();
  }

  /** Takes the text of a change and sends it after the pause; says whether it was a new text. */
  change(text: string): boolean {
    if (text === this.current) return false;
    this.current = text;
    clearTimeout(this.waiting);
    this.waiting = setTimeout(() => {
      this.flush();
    }, CHANGE_DELAY_MS);
    return true;
  }

  /** Sends what waits at once. Measured actions are never sent, so the document stays as it is. */
  flush(): void {
    this.settle();
    if (this.waiting === undefined) return;
    this.cancel();
    if (this.measuring) return;
    this.known = this.current;
    this.send(this.current);
  }

  /** Drops what waits, as when a newer text came from the host. */
  cancel(): void {
    this.pending = undefined;
    clearTimeout(this.settling);
    this.settling = undefined;
    clearTimeout(this.waiting);
    this.waiting = undefined;
  }
}
