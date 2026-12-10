/** A queue that runs the work of an editor one piece at a time, in order. */
import { detailOf } from './errors.js';

/**
 * Work that runs one piece at a time, in the order it was added. A piece that fails is logged, and
 * the work after it goes on.
 */
export class WorkQueue {
  private tail: Promise<void> = Promise.resolve();

  constructor(private readonly log: (line: string) => void) {}

  add(work: () => Promise<void>): void {
    this.tail = this.tail.then(work).catch((error: unknown) => {
      this.log(detailOf(error));
    });
  }
}
