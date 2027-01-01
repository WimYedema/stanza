import {
  DIAGRAMS_DIRECTORY,
  FIGURE_STYLE,
  MIN_FIGURE_SCALE,
  PAGE_TEMPLATE_FIELD,
  applyDefaults,
  diagramHash,
  diagramLayout,
  diagramPicturePath,
  figureCaptionHeightPt,
  isDiagram,
  numberCaptions,
  numberTargets,
  parseDiagramPictureName,
  readImageInfo,
  readSvgSize,
  resolveDiagramTheme,
  resolvePageTemplate,
  resolveParagraphStyle,
  withBuiltInStyles,
  type DiagramPicture,
  type Document,
  type NodeId,
  type ProjectSettings,
  type Stylesheet,
} from '@stanza/core';
import type { ProjectDiagnostic } from './diagnostics.js';
import type { ProjectStorage } from './storage.js';

/** What the picture check needs of a loaded document. */
interface DiagramDocument {
  readonly path: string;
  readonly document: Document;
}

const REDRAW =
  'Open the document in the editor, or run "stanza diagrams", to draw it and store it in assets/diagrams.';

/**
 * The hashes of the pictures stored in `assets/diagrams`, by diagram ID: those that have both an
 * SVG and a PNG.
 */
async function storedHashes(storage: ProjectStorage): Promise<Map<string, Set<string>>> {
  let entries: readonly { readonly name: string; readonly directory: boolean }[] = [];
  try {
    entries = await storage.list(DIAGRAMS_DIRECTORY);
  } catch {
    // No folder yet: no pictures.
  }
  const kinds = new Map<string, Set<string>>();
  for (const entry of entries) {
    const parsed = entry.directory ? undefined : parseDiagramPictureName(entry.name);
    if (parsed === undefined) continue;
    const key = `${parsed.id}-${parsed.hash}`;
    kinds.set(key, (kinds.get(key) ?? new Set()).add(parsed.kind));
  }
  const hashes = new Map<string, Set<string>>();
  for (const [key, found] of kinds) {
    if (!found.has('svg') || !found.has('png')) continue;
    const [id = '', hash = ''] = key.split('-');
    hashes.set(id, (hashes.get(id) ?? new Set()).add(hash));
  }
  return hashes;
}

/**
 * Finds and reads the stored picture of each diagram of the documents (ADR 0104). The picture is
 * current when its name holds the hash of the diagram's source, the Mermaid version and the theme
 * of the stylesheet. Without a current picture an older one of the same ID is used, with the
 * warning `diagram-out-of-date`; without any it is the error `diagram-missing`. The build never
 * draws, so it only uses what is stored here.
 */
export async function loadDiagramPictures(
  storage: ProjectStorage,
  documents: readonly DiagramDocument[],
  declared: Stylesheet,
  settings: ProjectSettings,
  diagnostics: ProjectDiagnostic[],
): Promise<ReadonlyMap<NodeId, DiagramPicture>> {
  const pictures = new Map<NodeId, DiagramPicture>();
  const hasDiagram = documents.some(({ document }) =>
    document.blocks.some((block) => block.type === 'figure' && isDiagram(block)),
  );
  if (!hasDiagram) return pictures;

  const stylesheet = withBuiltInStyles(declared);
  const theme = resolveDiagramTheme(stylesheet);
  const stored = await storedHashes(storage);
  for (const { path: file, document } of documents) {
    const meta = applyDefaults(settings, document.meta);
    const selected = meta.fields[PAGE_TEMPLATE_FIELD];
    const template = resolvePageTemplate(
      stylesheet,
      typeof selected === 'string' && selected !== '' ? selected : undefined,
    );
    const numbers = numberCaptions(document, stylesheet);
    for (const [index, block] of document.blocks.entries()) {
      // A diagram without an ID is reported by the document check.
      if (block.type !== 'figure' || !isDiagram(block) || block.id === undefined) continue;
      const { id } = block;
      const at = { file, path: `blocks[${String(index)}]`, nodeId: id };
      const hash = diagramHash(block.mermaid, theme);
      const hashes = stored.get(id) ?? new Set<string>();
      // An older picture, when there is no current one: the last in name order, so it repeats.
      const used = hashes.has(hash) ? hash : [...hashes].sort().at(-1);
      if (used === undefined) {
        diagnostics.push({
          ...at,
          severity: 'error',
          code: 'diagram-missing',
          message: `The diagram has no stored picture. ${REDRAW}`,
        });
        continue;
      }
      if (used !== hash) {
        diagnostics.push({
          ...at,
          severity: 'warning',
          code: 'diagram-out-of-date',
          message: `The stored picture of the diagram is out of date, so the build uses the old one. ${REDRAW}`,
        });
      }
      const picture = await readPicture(storage, id, used);
      if (typeof picture === 'string') {
        diagnostics.push({
          ...at,
          severity: 'error',
          code: 'diagram-picture-invalid',
          message: `${picture} ${REDRAW}`,
        });
        continue;
      }
      pictures.set(id, picture);
      if (template === undefined) continue;
      const layout = diagramLayout(
        block,
        picture,
        template,
        resolveParagraphStyle(stylesheet, block.style ?? FIGURE_STYLE),
        figureCaptionHeightPt(
          numbers.byIndex[index] === undefined ? undefined : block.caption,
          numbers.byIndex[index]?.prefix ?? '',
          template,
          stylesheet,
          numberTargets(document, stylesheet),
        ),
      );
      if (layout.scale < MIN_FIGURE_SCALE) {
        diagnostics.push({
          ...at,
          severity: 'warning',
          code: 'figure-too-tall',
          message: `The diagram is so tall that it is made ${String(Math.round(layout.scale * 100))}% of its size to fit on a page with its caption; split it, or lay it out from left to right.`,
        });
      }
    }
  }
  return pictures;
}

/** Reads the SVG and the PNG of a stored picture, or says what is wrong with them. */
async function readPicture(
  storage: ProjectStorage,
  id: NodeId,
  hash: string,
): Promise<DiagramPicture | string> {
  const svgPath = diagramPicturePath(id, hash, 'svg');
  const pngPath = diagramPicturePath(id, hash, 'png');
  let svg: Uint8Array;
  let pngBytes: Uint8Array;
  try {
    svg = await storage.readBytes(svgPath);
    pngBytes = await storage.readBytes(pngPath);
  } catch {
    return `The picture "${svgPath}" or "${pngPath}" could not be read.`;
  }
  const size = readSvgSize(new TextDecoder().decode(svg));
  if (size === undefined) return `"${svgPath}" is not an SVG picture with a size.`;
  const info = readImageInfo(pngBytes);
  if (info?.format !== 'png') return `"${pngPath}" is not a PNG picture.`;
  return { svg, ...size, png: { ...info, bytes: pngBytes } };
}
