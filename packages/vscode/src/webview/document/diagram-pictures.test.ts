import { describe, expect, it, vi } from 'vitest';
import type { WebviewMessage } from '../../shared/protocol.js';
import type { DiagramDrawer, DiagramError, DrawnDiagram } from './diagram-drawer.js';
import { createDiagramPictures } from './diagram-pictures.js';

const DRAWN: DrawnDiagram = { svg: '<svg viewBox="0 0 10 10"></svg>', widthPx: 10, heightPx: 10 };

function setUp(answer: DrawnDiagram | DiagramError = DRAWN) {
  let config: Record<string, unknown> = { theme: 'base' };
  const draw = vi.fn<DiagramDrawer['draw']>(() => Promise.resolve(answer));
  const png = vi.fn<DiagramDrawer['png']>(() => Promise.resolve(new Uint8Array([137, 80, 78, 71])));
  const drawer: DiagramDrawer = { draw, png };
  const sent: WebviewMessage[] = [];
  const failed = vi.fn<(id: string, message: string) => void>();
  const drawn = vi.fn<(id: string, drawn: DrawnDiagram) => void>();
  const pictures = createDiagramPictures({
    drawer,
    config: () => config,
    send: (message) => sent.push(message),
    drawn,
    failed,
  });
  return {
    pictures,
    draw,
    sent,
    failed,
    drawn,
    look: (next: Record<string, unknown>) => {
      config = next;
    },
  };
}

/** Lets the drawing, which waits on promises, finish. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('the pictures of diagrams the editor draws (item 268)', () => {
  it('draws the SVG and PNG and sends them to the host with the look they were drawn with', async () => {
    const { pictures, sent, drawn } = setUp();
    pictures.store('p4c8w2m7ra', 'flowchart LR');
    await settle();
    expect(sent).toEqual([
      {
        type: 'diagram-drawn',
        id: 'p4c8w2m7ra',
        source: 'flowchart LR',
        config: '{"theme":"base"}',
        svg: DRAWN.svg,
        png: 'iVBORw==',
      },
    ]);
    expect(drawn).toHaveBeenCalledWith('p4c8w2m7ra', DRAWN);
  });

  it('draws a source once for a look, and again when the look changes', async () => {
    const { pictures, draw, look } = setUp();
    pictures.store('p4c8w2m7ra', 'flowchart LR');
    pictures.store('p4c8w2m7ra', 'flowchart LR');
    await settle();
    expect(draw).toHaveBeenCalledOnce();
    look({ theme: 'base', fontSize: 12 });
    pictures.store('p4c8w2m7ra', 'flowchart LR');
    await settle();
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it('says why a source cannot be drawn, sends nothing, and does not try it again', async () => {
    const { pictures, draw, sent, failed } = setUp({ error: 'Parse error on line 1', line: 1 });
    pictures.store('p4c8w2m7ra', 'flowchart');
    await settle();
    pictures.store('p4c8w2m7ra', 'flowchart');
    await settle();
    expect(sent).toEqual([]);
    expect(failed).toHaveBeenCalledOnce();
    expect(draw).toHaveBeenCalledOnce();
  });
});
