import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHANGE_DELAY_MS, OutgoingText, SETTLE_DELAY_MS } from './outgoing-text.js';

let sent: string[];
let outgoing: OutgoingText;
let worked: number;
/** What the editor holds, as the work of an edit reads it. */
let holds: string;

/** An edit: its text is worked out later, as the webview does (item 242). */
const edit = (text: string): void => {
  holds = text;
  outgoing.later(() => {
    worked += 1;
    outgoing.change(holds);
  });
};

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  worked = 0;
  outgoing = new OutgoingText((text) => sent.push(text));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('OutgoingText (item 242)', () => {
  it('works the text out once typing pauses, not for each key, and sends it 300 ms after', () => {
    edit('a');
    edit('ab');
    vi.advanceTimersByTime(SETTLE_DELAY_MS - 1);
    edit('abc');
    expect(worked).toBe(0);
    vi.advanceTimersByTime(SETTLE_DELAY_MS);
    expect(worked).toBe(1);
    expect(sent).toEqual([]);
    vi.advanceTimersByTime(CHANGE_DELAY_MS);
    expect(sent).toEqual(['abc']);
    expect(SETTLE_DELAY_MS + CHANGE_DELAY_MS).toBe(300);
  });

  it('works the text out at once when it is read or sent', () => {
    edit('a');
    expect(outgoing.text).toBe('a');
    edit('ab');
    outgoing.flush();
    expect(sent).toEqual(['ab']);
    expect(worked).toBe(2);
  });

  it('tells what the host does not have yet, and the text that it has (B-509)', () => {
    outgoing.text = 'a';
    expect(outgoing.unsent).toBeUndefined();
    edit('ab');
    expect(outgoing.unsent).toEqual({ base: 'a', text: 'ab' });
    outgoing.flush();
    expect(outgoing.unsent).toBeUndefined();
    edit('abc');
    expect(outgoing.unsent).toEqual({ base: 'ab', text: 'abc' });
  });

  it('drops an edit that waits when a newer text comes from outside', () => {
    edit('mine');
    outgoing.text = 'from the host';
    vi.advanceTimersByTime(1000);
    expect(worked).toBe(0);
    expect(sent).toEqual([]);
    expect(outgoing.text).toBe('from the host');
    edit('mine again');
    outgoing.cancel();
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([]);
  });
});
