/** The timing of the webview's first start (ADR 0101): its parts, and when it was painted. */
import type { StartupStep, WebviewMessage } from '../../shared/protocol.js';

export type PaintStage = 'visible' | 'editable';

/**
 * Times the parts of the first start, until the read-only document is painted, and tells the host
 * once per stage when it was painted. Later starts, after a change from outside, are not timed.
 */
export class StartupTiming {
  /** The stages whose paint was reported to the host. */
  private readonly painted = new Set<PaintStage>();
  /** The parts of the first start, until the read-only document is painted. */
  private readonly steps: StartupStep[] = [];
  /** When the script of the webview had run, from the start of the webview. */
  private scriptReady = 0;
  private stepAt = 0;

  constructor(private readonly send: (message: WebviewMessage) => void) {}

  /** The script of the webview has run; the wait for the document counts from here. */
  scriptRan(): void {
    this.scriptReady = performance.now();
    this.stepAt = this.scriptReady;
  }

  /**
   * A start begins. Only the start that paints is reported: the parts of starts that were refused
   * before it go, and the wait for this document counts from the script being ready.
   */
  restart(): void {
    if (this.painted.has('visible')) return;
    this.steps.length = 0;
    this.stepAt = this.scriptReady;
  }

  /** Ends a part of the first start. */
  step(name: string): void {
    if (this.painted.has('visible')) return;
    const now = performance.now();
    this.steps.push({ name, ms: now - this.stepAt });
    this.stepAt = now;
  }

  /** Tells the host, once per stage, two frames after the content was put in the page. */
  paint(stage: PaintStage): void {
    if (this.painted.has(stage)) return;
    this.painted.add(stage);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (stage === 'visible') {
          const now = performance.now();
          this.steps.push({ name: 'layout and paint', ms: now - this.stepAt });
          this.send({
            type: 'painted',
            stage,
            at: performance.timeOrigin + now,
            steps: [...this.scriptSteps(), ...this.steps],
          });
        } else {
          this.send({ type: 'painted', stage, at: performance.timeOrigin + performance.now() });
        }
      });
    });
  }

  /**
   * The time until the script had run, from the start of the webview: until the last script file had
   * arrived, and then running them, when the browser says when its files arrived.
   */
  private scriptSteps(): StartupStep[] {
    const fetched = Math.max(
      0,
      ...performance
        .getEntriesByType('resource')
        .filter((entry) => entry.name.endsWith('.js'))
        .map((entry) => (entry as PerformanceResourceTiming).responseEnd),
    );
    return fetched > 0 && fetched <= this.scriptReady
      ? [
          { name: 'page and script files', ms: fetched },
          { name: 'running the script', ms: this.scriptReady - fetched },
        ]
      : [{ name: 'script', ms: this.scriptReady }];
  }
}
