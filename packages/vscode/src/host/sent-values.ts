/** What an editor last sent its webview, to send a value again only when it changed (B-277). */

/**
 * What an editor last sent its webview, by name, so that a value is sent again only when it
 * changed. Values are compared by their JSON.
 */
export class SentValues {
  private readonly keys = new Map<string, string>();

  /** Remembers a value as sent, and says whether it differs from the one sent before. */
  changed(name: string, value: unknown): boolean {
    const key = keyOf(value);
    if (this.keys.get(name) === key) return false;
    this.keys.set(name, key);
    return true;
  }

  /** Remembers a value as sent, as when it went with another message. */
  remember(name: string, value: unknown): void {
    this.keys.set(name, keyOf(value));
  }

  /** Forgets what was sent, so that the next value is sent whatever it is. */
  forget(name: string): void {
    this.keys.delete(name);
  }
}

/** `undefined` has no JSON; its key is one that no JSON text can be. */
const keyOf = (value: unknown): string =>
  value === undefined ? 'undefined' : JSON.stringify(value);
