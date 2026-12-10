/**
 * The text of the document on its way to the host: sent after a pause in typing, so that a pause is
 * one step of the history and not one for each letter.
 */

/** How long typing pauses before the text is sent. */
export const CHANGE_DELAY_MS = 300;

/** What the editor holds, as text, and the send of it that waits for the pause to end. */
export class OutgoingText {
  /** What the editor holds, as text. What was sent last is the same, unless a send is waiting. */
  text = '';
  /** Actions are being measured; from then on no change goes to the host (ADR 0101). */
  measuring = false;
  private waiting: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly send: (text: string) => void) {}

  /** Takes the text of a change and sends it after the pause; says whether it was a new text. */
  change(text: string): boolean {
    if (text === this.text) return false;
    this.text = text;
    clearTimeout(this.waiting);
    this.waiting = setTimeout(() => {
      this.flush();
    }, CHANGE_DELAY_MS);
    return true;
  }

  /** Sends what waits at once. Measured actions are never sent, so the document stays as it is. */
  flush(): void {
    if (this.waiting === undefined) return;
    this.cancel();
    if (this.measuring) return;
    this.send(this.text);
  }

  /** Drops what waits, as when a newer text came from the host. */
  cancel(): void {
    clearTimeout(this.waiting);
    this.waiting = undefined;
  }
}
