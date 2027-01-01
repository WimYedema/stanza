/**
 * The measurement of the document editor in its messages: the steps of its start and the timings of
 * its actions (ADR 0101).
 */
import { isRecord } from './checks.js';

/** The actions that the measurement of ADR 0101 times. */
export const MEASURED_ACTIONS = ['type', 'enter', 'style', 'strong'] as const;
export type MeasuredAction = (typeof MEASURED_ACTIONS)[number];
export type ActionTimings = Readonly<Record<MeasuredAction, readonly number[]>>;
export type ActionCounts = Readonly<Record<MeasuredAction, number>>;

/** A part of the start of the webview and how long it took, in milliseconds (ADR 0101). */
export interface StartupStep {
  readonly name: string;
  readonly ms: number;
}

const MAX_STARTUP_STEPS = 50;

export function parseSteps(value: unknown): readonly StartupStep[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_STARTUP_STEPS) return undefined;
  const steps: StartupStep[] = [];
  for (const item of value) {
    if (!isRecord(item)) return undefined;
    const { name, ms } = item;
    if (typeof name !== 'string' || name.length > 100) return undefined;
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return undefined;
    steps.push({ name, ms });
  }
  return steps;
}

export function parseActionCounts(value: unknown): ActionCounts | undefined {
  if (!isRecord(value)) return undefined;
  const counts: Partial<Record<MeasuredAction, number>> = {};
  for (const action of MEASURED_ACTIONS) {
    const count = value[action];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) return undefined;
    counts[action] = count;
  }
  return counts as ActionCounts;
}

export const MAX_MEASURE_RUNS = 1000;

export function parseActionTimings(value: unknown): ActionTimings | undefined {
  if (!isRecord(value)) return undefined;
  const timings: Partial<Record<MeasuredAction, readonly number[]>> = {};
  for (const action of MEASURED_ACTIONS) {
    const list = value[action];
    if (
      !Array.isArray(list) ||
      list.length > MAX_MEASURE_RUNS ||
      !list.every((item) => typeof item === 'number' && Number.isFinite(item) && item >= 0)
    )
      return undefined;
    timings[action] = list as number[];
  }
  return timings as ActionTimings;
}
