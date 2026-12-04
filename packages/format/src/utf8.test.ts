import { describe, expect, it } from 'vitest';
import { decodeUtf8 } from './utf8.js';

const encode = (text: string) => new TextEncoder().encode(text);

describe('decodeUtf8', () => {
  it('decodes one, two, three and four byte forms', () => {
    const text = 'a é € 𝄞 Ω';
    expect(decodeUtf8(encode(text))).toBe(text);
    expect(decodeUtf8(new Uint8Array())).toBe('');
  });

  it('decodes long text', () => {
    const text = 'ü'.repeat(20000);
    expect(decodeUtf8(encode(text))).toBe(text);
  });

  it.each([
    ['a stray continuation byte', [0x80]],
    ['a lead byte without its continuation', [0xc3]],
    ['a cut-off three byte form', [0xe2, 0x82]],
    ['an overlong form', [0xc0, 0xaf]],
    ['an overlong three byte form', [0xe0, 0x80, 0xaf]],
    ['a surrogate', [0xed, 0xa0, 0x80]],
    ['a code point past U+10FFFF', [0xf4, 0x90, 0x80, 0x80]],
    ['a byte that never starts a form', [0xff]],
  ])('refuses %s', (_label, bytes) => {
    expect(decodeUtf8(new Uint8Array(bytes))).toBeUndefined();
  });
});
