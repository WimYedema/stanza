import { describe, expect, it } from 'vitest';
import { SentValues } from './sent-values.js';

describe('SentValues', () => {
  it('says a value changed the first time and when it differs, not when it is the same', () => {
    const sent = new SentValues();
    expect(sent.changed('ids', ['a'])).toBe(true);
    expect(sent.changed('ids', ['a'])).toBe(false);
    expect(sent.changed('ids', ['a', 'b'])).toBe(true);
    expect(sent.changed('other', ['a', 'b'])).toBe(true);
  });

  it('tells undefined from every value', () => {
    const sent = new SentValues();
    sent.remember('fields', undefined);
    expect(sent.changed('fields', undefined)).toBe(false);
    expect(sent.changed('fields', 'undefined')).toBe(true);
    expect(sent.changed('fields', null)).toBe(true);
  });

  it('sends again whatever the value after it forgets', () => {
    const sent = new SentValues();
    sent.remember('images', {});
    expect(sent.changed('images', {})).toBe(false);
    sent.forget('images');
    expect(sent.changed('images', {})).toBe(true);
  });
});
