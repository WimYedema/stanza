import {
  DIAGRAMS_DIRECTORY,
  diagramHash,
  diagramPicturePath,
  isDiagram,
  mermaidConfig,
  parseDiagramPictureName,
  readSvgSize,
  resolveDiagramTheme,
  withBuiltInStyles,
  type NodeId,
} from '@stanza/core';
import type { ProjectDiagnostic } from './diagnostics.js';
import { loadProject } from './load.js';
import type { ProjectStorage } from './storage.js';

/**
 * What draws a diagram: a browser with Mermaid in it (ADR 0104). The command line gives one; the
 * planning and the storing here do not need one.
 */
export interface DiagramDrawer {
  /** The SVG that Mermaid draws, or its error, such as a syntax error with its line. */
  readonly draw: (
    id: NodeId,
    source: string,
    config: Readonly<Record<string, unknown>>,
  ) => Promise<{ readonly svg: string } | { readonly error: string }>;
  /** The SVG as a PNG of three times its size in pixels each way, on a transparent background. */
  readonly png: (
    svg: string,
    size: { readonly widthPx: number; readonly heightPx: number },
  ) => Promise<Uint8Array>;
}

/** The stored picture of one diagram compared with what it should be. */
export interface PlannedDiagram {
  /** The document, relative to the project root. */
  readonly file: string;
  readonly id: NodeId;
  readonly source: string;
  /** The hash of what the picture is drawn from now. */
  readonly hash: string;
  readonly state: 'current' | 'out-of-date' | 'missing';
}

export interface DiagramPlan {
  /** Problems that keep the diagrams from being planned: the project file or the stylesheet. */
  readonly diagnostics: readonly ProjectDiagnostic[];
  readonly diagrams: readonly PlannedDiagram[];
  /**
   * Files in `assets/diagrams` that belong to no diagram, or to an older hash of a diagram whose
   * picture is current, in path order.
   */
  readonly unused: readonly string[];
  readonly config: Readonly<Record<string, unknown>>;
}

/** The pictures in `assets/diagrams` as a map from ID to hash to the files of that hash. */
async function storedPictures(
  storage: ProjectStorage,
): Promise<Map<string, Map<string, Set<string>>>> {
  let entries: readonly { readonly name: string; readonly directory: boolean }[] = [];
  try {
    entries = await storage.list(DIAGRAMS_DIRECTORY);
  } catch {
    // No folder yet: no pictures.
  }
  const pictures = new Map<string, Map<string, Set<string>>>();
  for (const entry of entries) {
    const parsed = entry.directory ? undefined : parseDiagramPictureName(entry.name);
    if (parsed === undefined) continue;
    const hashes = pictures.get(parsed.id) ?? new Map<string, Set<string>>();
    hashes.set(parsed.hash, (hashes.get(parsed.hash) ?? new Set()).add(parsed.kind));
    pictures.set(parsed.id, hashes);
  }
  return pictures;
}

/**
 * Compares the diagrams of a project with their stored pictures (ADR 0104): a picture is current
 * when both its SVG and its PNG are stored under the hash of the diagram now. It needs no browser,
 * so `--check` can run anywhere.
 */
export async function planDiagrams(storage: ProjectStorage): Promise<DiagramPlan> {
  const loaded = await loadProject(storage);
  if (loaded.settings === undefined || loaded.stylesheet === undefined) {
    return {
      diagnostics: loaded.diagnostics.filter((d) => d.severity === 'error'),
      diagrams: [],
      unused: [],
      config: {},
    };
  }
  const theme = resolveDiagramTheme(withBuiltInStyles(loaded.stylesheet));
  const stored = await storedPictures(storage);
  const diagrams: PlannedDiagram[] = [];
  const seen = new Set<string>();
  for (const { path, document } of loaded.documents) {
    for (const block of document.blocks) {
      // A diagram without an ID, or with one used before, is reported by `validate`.
      if (block.type !== 'figure' || !isDiagram(block) || block.id === undefined) continue;
      if (seen.has(block.id)) continue;
      seen.add(block.id);
      const hash = diagramHash(block.mermaid, theme);
      const hashes = stored.get(block.id);
      const complete = (kinds: Set<string> | undefined): boolean =>
        kinds?.has('svg') === true && kinds.has('png');
      const state = complete(hashes?.get(hash))
        ? 'current'
        : [...(hashes?.values() ?? [])].some(complete)
          ? 'out-of-date'
          : 'missing';
      diagrams.push({ file: path, id: block.id, source: block.mermaid, hash, state });
    }
  }
  const current = new Map(diagrams.map((d) => [d.id as string, d]));
  const unused: string[] = [];
  for (const [id, hashes] of stored) {
    const diagram = current.get(id);
    for (const [hash, kinds] of hashes) {
      // An older picture of a diagram that is not drawn yet stays: the build uses it until then.
      const keep = diagram !== undefined && (hash === diagram.hash || diagram.state !== 'current');
      if (keep) continue;
      for (const kind of kinds) unused.push(`${DIAGRAMS_DIRECTORY}/${id}-${hash}.${kind}`);
    }
  }
  unused.sort();
  return { diagnostics: [], diagrams, unused, config: mermaidConfig(theme) };
}

/** What happened to one diagram that was not current. */
export type DrawnDiagram =
  | { readonly diagram: PlannedDiagram; readonly ok: true; readonly written: readonly string[] }
  | { readonly diagram: PlannedDiagram; readonly ok: false; readonly error: string };

export interface DrawResult {
  readonly drawn: readonly DrawnDiagram[];
  /** The files removed: older pictures of the diagrams drawn, and pictures of no diagram. */
  readonly removed: readonly string[];
}

/**
 * Draws every diagram whose picture is missing or out of date, stores its SVG and PNG, and removes
 * the pictures that are no longer used (ADR 0104). A diagram that Mermaid cannot draw keeps its
 * older picture, so the build still has one.
 */
export async function drawDiagrams(
  storage: ProjectStorage,
  plan: DiagramPlan,
  drawer: DiagramDrawer,
  remove: (path: string) => Promise<void>,
): Promise<DrawResult> {
  const drawn: DrawnDiagram[] = [];
  const replaced = new Set<string>();
  for (const diagram of plan.diagrams) {
    if (diagram.state === 'current') continue;
    const result = await drawer.draw(diagram.id, diagram.source, plan.config);
    if ('error' in result) {
      drawn.push({ diagram, ok: false, error: result.error });
      continue;
    }
    const size = readSvgSize(result.svg);
    if (size === undefined) {
      drawn.push({ diagram, ok: false, error: 'Mermaid drew an SVG without a size.' });
      continue;
    }
    const png = await drawer.png(result.svg, size);
    const svgPath = diagramPicturePath(diagram.id, diagram.hash, 'svg');
    const pngPath = diagramPicturePath(diagram.id, diagram.hash, 'png');
    await storage.writeText(svgPath, result.svg);
    await storage.writeFile(pngPath, png);
    drawn.push({ diagram, ok: true, written: [svgPath, pngPath] });
    replaced.add(diagram.id);
  }
  // The older pictures of the diagrams just drawn, and the pictures of no diagram.
  const stored = await storedPictures(storage);
  const known = new Map(plan.diagrams.map((d) => [d.id as string, d]));
  const removed: string[] = [];
  for (const [id, hashes] of stored) {
    const diagram = known.get(id);
    for (const [hash, kinds] of hashes) {
      const old =
        diagram === undefined ||
        (hash !== diagram.hash && (replaced.has(id) || diagram.state === 'current'));
      if (!old) continue;
      for (const kind of kinds) {
        const path = `${DIAGRAMS_DIRECTORY}/${id}-${hash}.${kind}`;
        await remove(path);
        removed.push(path);
      }
    }
  }
  removed.sort();
  return { drawn, removed };
}

/** The pictures of one diagram, drawn somewhere else, such as in the editor (item 268). */
export interface DrawnPicture {
  readonly id: NodeId;
  /** The hash of the source and look it was drawn from (`diagramHash`). */
  readonly hash: string;
  readonly svg: string;
  readonly png: Uint8Array;
}

/**
 * Stores the SVG and PNG of one diagram and removes its older pictures (ADR 0104): the editor
 * draws, and this keeps `assets/diagrams` as `stanza diagrams` would leave it for that diagram.
 */
export async function storeDiagramPicture(
  storage: ProjectStorage,
  picture: DrawnPicture,
  remove: (path: string) => Promise<void>,
): Promise<{ readonly written: readonly string[]; readonly removed: readonly string[] }> {
  const svgPath = diagramPicturePath(picture.id, picture.hash, 'svg');
  const pngPath = diagramPicturePath(picture.id, picture.hash, 'png');
  await storage.writeText(svgPath, picture.svg);
  await storage.writeFile(pngPath, picture.png);
  const removed: string[] = [];
  const hashes = (await storedPictures(storage)).get(picture.id) ?? new Map<string, Set<string>>();
  for (const [hash, kinds] of hashes) {
    if (hash === picture.hash) continue;
    for (const kind of [...kinds].sort()) {
      const path = `${DIAGRAMS_DIRECTORY}/${picture.id}-${hash}.${kind}`;
      await remove(path);
      removed.push(path);
    }
  }
  removed.sort();
  return { written: [svgPath, pngPath], removed };
}
