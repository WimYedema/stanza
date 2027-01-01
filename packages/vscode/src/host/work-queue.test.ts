import { describe, expect, it } from 'vitest';
import { WorkQueue } from './work-queue.js';

describe('WorkQueue', () => {
  it('runs work in order, one piece at a time, and goes on after a failure that it logs', async () => {
    const lines: string[] = [];
    const ran: string[] = [];
    const queue = new WorkQueue((line) => lines.push(line));
    let finish = (): void => undefined;
    queue.add(
      () =>
        new Promise<void>((done) => {
          ran.push('first started');
          finish = () => {
            ran.push('first done');
            done();
          };
        }),
    );
    queue.add(() => Promise.reject(new Error('broken')));
    const last = new Promise<void>((done) => {
      queue.add(() => {
        ran.push('third');
        done();
        return Promise.resolve();
      });
    });
    await Promise.resolve();
    expect(ran).toEqual(['first started']);
    finish();
    await last;
    expect(ran).toEqual(['first started', 'first done', 'third']);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('broken');
  });
});
