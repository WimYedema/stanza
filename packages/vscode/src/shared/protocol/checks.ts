/**
 * The checks of plain values that the parsers of the document editor's messages share.
 */

/** A style or mark name is short, whatever it is. */
export const MAX_NAME_LENGTH = 200;

/** The ID of a block (ADR 0024), as `isNodeId` of core checks it. */
export const NODE_ID = /^[0-9a-hjkmnp-tv-z]{10}$/;
export const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isStringList = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

export const isString = (value: unknown): value is string => typeof value === 'string';
export const isStrings = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every(isString);
export const isPositive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;
