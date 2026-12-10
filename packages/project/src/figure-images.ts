import {
  FIGURE_STYLE,
  MIN_FIGURE_PIXELS_PER_INCH,
  MIN_FIGURE_SCALE,
  PAGE_TEMPLATE_FIELD,
  applyDefaults,
  figureCaptionHeightPt,
  figureLayout,
  numberCaptions,
  numberTargets,
  figureSrcPath,
  isDiagram,
  readImageInfo,
  resolveFigurePath,
  resolvePageTemplate,
  resolveParagraphStyle,
  withBuiltInStyles,
  type Document,
  type ImageAsset,
  type ProjectSettings,
  type Stylesheet,
} from '@stanza/core';
import type { ProjectDiagnostic } from './diagnostics.js';
import type { ProjectStorage } from './storage.js';

/** What a figure image check needs of a loaded document. */
interface FigureDocument {
  readonly path: string;
  readonly document: Document;
}

/**
 * Reads the images of the figures of the documents (ADR 0102), by their path in the project, and
 * checks them: the file must be in the project and be a PNG or JPEG, and it gets a warning when
 * the page would have to shrink it to less than half its width, or when it has too few pixels for
 * its printed width. A file that is missing or of another kind is read once and reported for each
 * figure that shows it. A `src` that is not a relative path is left to the document check.
 */
export async function loadFigureImages(
  storage: ProjectStorage,
  documents: readonly FigureDocument[],
  declared: Stylesheet,
  settings: ProjectSettings,
  diagnostics: ProjectDiagnostic[],
): Promise<ReadonlyMap<string, ImageAsset>> {
  const stylesheet = withBuiltInStyles(declared);
  const images = new Map<string, ImageAsset>();
  const failed = new Map<string, 'not-found' | 'unsupported'>();
  for (const { path: file, document } of documents) {
    const meta = applyDefaults(settings, document.meta);
    const selected = meta.fields[PAGE_TEMPLATE_FIELD];
    const template = resolvePageTemplate(
      stylesheet,
      typeof selected === 'string' && selected !== '' ? selected : undefined,
    );
    const numbers = numberCaptions(document, stylesheet);
    for (const [index, block] of document.blocks.entries()) {
      if (block.type !== 'figure' || isDiagram(block) || figureSrcPath(block.src) === undefined) {
        continue;
      }
      const at = {
        file,
        path: `blocks[${String(index)}]`,
        ...(block.id !== undefined ? { nodeId: block.id } : {}),
      };
      const path = resolveFigurePath(file, block.src);
      if (path === undefined) {
        diagnostics.push({
          ...at,
          severity: 'error',
          code: 'figure-outside-project',
          message: `The image "${block.src}" is outside the project; copy it into the project, for example into assets/.`,
        });
        continue;
      }
      if (!images.has(path) && !failed.has(path)) {
        let bytes: Uint8Array | undefined;
        try {
          bytes = await storage.readBytes(path);
        } catch {
          failed.set(path, 'not-found');
        }
        if (bytes !== undefined) {
          const info = readImageInfo(bytes);
          if (info === undefined) failed.set(path, 'unsupported');
          else images.set(path, { ...info, bytes });
        }
      }
      const problem = failed.get(path);
      if (problem !== undefined) {
        diagnostics.push({
          ...at,
          severity: 'error',
          code: problem === 'not-found' ? 'image-not-found' : 'image-unsupported',
          message:
            problem === 'not-found'
              ? `The image "${block.src}" was not found in the project.`
              : `The image "${block.src}" is not a PNG or JPEG file.`,
        });
        continue;
      }
      const image = images.get(path);
      // A template that is not there is reported by the document check.
      if (image === undefined || template === undefined) continue;
      const layout = figureLayout(
        block,
        image,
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
          message: `The image "${block.src}" is so tall that it is made ${String(Math.round(layout.scale * 100))}% of its width to fit on a page with its caption; crop it, or make it half width.`,
        });
      }
      if (layout.pixelsPerInch < MIN_FIGURE_PIXELS_PER_INCH) {
        diagnostics.push({
          ...at,
          severity: 'warning',
          code: 'figure-low-resolution',
          message: `The image "${block.src}" has ${String(Math.floor(layout.pixelsPerInch))} pixels per inch at its printed width, less than ${String(MIN_FIGURE_PIXELS_PER_INCH)}, so it looks blurred in print; use one of at least ${String(Math.ceil((layout.widthPt / 72) * MIN_FIGURE_PIXELS_PER_INCH))} pixels wide.`,
        });
      }
    }
  }
  return images;
}
