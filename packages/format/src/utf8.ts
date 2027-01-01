/**
 * The text of UTF-8 bytes, or undefined when they are not UTF-8: a stray or missing continuation
 * byte, an overlong form, a surrogate, or a code point past U+10FFFF. `TextDecoder` is not
 * available everywhere `format` runs, as `TextEncoder` is not for `core`.
 */
export function decodeUtf8(bytes: Uint8Array): string | undefined {
  const parts: string[] = [];
  let codes: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    const first = bytes[i] ?? 0;
    let point: number;
    let extra: number;
    let least: number;
    if (first < 0x80) {
      point = first;
      extra = 0;
      least = 0;
    } else if (first >= 0xc2 && first < 0xe0) {
      point = first & 0x1f;
      extra = 1;
      least = 0x80;
    } else if (first >= 0xe0 && first < 0xf0) {
      point = first & 0x0f;
      extra = 2;
      least = 0x800;
    } else if (first >= 0xf0 && first < 0xf5) {
      point = first & 0x07;
      extra = 3;
      least = 0x10000;
    } else return undefined;
    for (let k = 1; k <= extra; k += 1) {
      const next = bytes[i + k];
      if (next === undefined || (next & 0xc0) !== 0x80) return undefined;
      point = (point << 6) | (next & 0x3f);
    }
    if (point < least || point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff)) return undefined;
    codes.push(point);
    if (codes.length >= 8192) {
      parts.push(String.fromCodePoint(...codes));
      codes = [];
    }
    i += extra + 1;
  }
  parts.push(String.fromCodePoint(...codes));
  return parts.join('');
}
