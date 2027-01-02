/**
 * Every diagnostic code, with its kind and its default level (ADR 0110). A problem of reading
 * means Stanza cannot read a file or build it as written: its level is fixed, and it is never
 * accepted by a baseline or suppressed. A check is about the content, the metadata, the data,
 * references or styles, and a project can change its level, accept it or suppress it.
 *
 * The default level is the level the code has today. A code that some places raise as an error
 * and others as a warning keeps the severity it is raised with until a project sets a level. A code
 * that is not listed is a problem of reading.
 */

export type CodeKind = 'reading' | 'check';

export interface CodeEntry {
  readonly kind: CodeKind;
  readonly level: 'error' | 'warning' | 'info';
}

const reading = (level: 'error' | 'warning' | 'info' = 'error'): CodeEntry => ({
  kind: 'reading',
  level,
});
const check = (level: 'error' | 'warning' | 'info' = 'error'): CodeEntry => ({
  kind: 'check',
  level,
});

const CODES = {
  // Files and the text of documents.
  'file-unreadable': reading(),
  'invalid-yaml': reading(),
  'front-matter-invalid': reading(),
  'front-matter-invalid-key': reading(),
  'front-matter-invalid-yaml': reading(),
  'front-matter-missing': reading(),
  'format-version-missing': reading(),
  'format-version-unsupported': reading(),
  'newer-format': reading(),
  'format-version-figure': reading('warning'),
  'format-version-comments': reading('warning'),
  'format-version-records': reading('warning'),
  'legacy-format': reading(),
  'unknown-property': reading(),
  'invalid-type': reading(),
  'invalid-value': reading(),
  'invalid-name': reading(),
  'missing-property': reading(),
  'not-canonical': reading(),
  'annotation-invalid-id': reading(),
  'annotation-invalid-style': reading(),
  'annotation-invalid-widths': reading(),
  'annotation-invalid-align': reading(),
  'annotation-invalid-fill': reading(),
  'annotation-invalid-size': reading(),
  'annotation-invalid-decorative': reading(),
  'annotation-invalid-type': reading(),
  'annotation-invalid-set': reading(),
  'annotation-invalid-field': reading(),
  'annotation-invalid-suppress': reading(),
  'annotation-duplicate': reading('warning'),
  'annotation-unknown-key': reading('warning'),
  'annotation-unexpected-token': reading('warning'),
  'annotation-unused': reading('warning'),
  'annotation-not-figure': reading('warning'),
  'alt-not-diagram': reading('warning'),
  'widths-not-table': reading('warning'),
  'widths-mismatch': reading('warning'),
  'align-not-table': reading('warning'),
  'fill-not-table': reading('warning'),
  'marked-rows-not-table': reading('warning'),
  'note-content': reading('warning'),
  'align-mismatch': reading('warning'),
  'fill-mismatch': reading('warning'),
  'type-not-table': reading('warning'),
  // set="…" on a table without type="…" (ADR 0151).
  'set-without-type': reading('warning'),
  // records="…" on a block that is no heading, or where it cannot be (ADR 0176).
  'records-not-heading': reading('warning'),
  'records-not-allowed': reading(),
  'unsupported-block': reading(),
  'unsupported-inline': reading('warning'),
  'blockquote-unsupported': reading('warning'),
  'caption-id-unsupported': reading('warning'),
  'computed-value-unsupported': reading('warning'),
  'fence-info-ignored': reading('warning'),
  'hard-break-unsupported': reading('warning'),
  'heading-in-list': reading('warning'),
  'html-unsupported': reading('warning'),
  'image-title-unsupported': reading('warning'),
  'inline-html-unsupported': reading('warning'),
  'nested-script': reading('warning'),
  'link-title-unsupported': reading('warning'),
  'list-start-unsupported': reading('warning'),
  'break-in-cell': reading('warning'),
  'invalid-table-body': reading(),
  'keimeno-block-kind-missing': reading(),
  'unknown-keimeno-kind': reading(),
  'table-cell-block': reading(),
  'table-no-columns': reading(),
  'table-ragged-row': reading(),
  'editor-invalid-content': reading(),
  'duplicate-id': reading(),
  'id-generation-failed': reading(),
  'ids-not-assigned': reading(),
  'references-not-fixed': reading(),
  'invalid-selection': reading(),

  // The project file.
  'invalid-path': reading(),
  'duplicate-document': reading(),
  'missing-document': reading(),
  'reserved-field-name': reading(),
  'invalid-review-protection': reading(),
  'invalid-review-folder': reading(),
  'invalid-link-scheme': reading(),
  'unknown-page-template': reading(),
  'invalid-record-type': reading(),
  'duplicate-record-type': reading(),
  'invalid-data-set': reading(),
  'invalid-source': reading(),
  'invalid-check': reading(),
  'invalid-document-type': reading(),
  'invalid-terms': reading(),
  'invalid-baseline': reading(),

  // The stylesheet, as far as a build needs it.
  'unknown-token': reading(),
  'unknown-base-style': reading(),
  'unknown-cell-style': reading(),
  'unknown-break-paragraph-style': reading(),
  'break-text-and-rule': reading(),
  'unknown-cover-area': reading(),
  'unknown-cover-style': reading(),
  'unknown-slot-style': reading(),
  'unknown-slot-token': reading(),
  'style-cycle': reading(),
  'missing-reserved-style': reading(),
  'duplicate-label': reading(),
  'invalid-label': reading(),
  'cover-areas-shape': reading(),
  'cover-share-with-auto': reading(),
  'cover-token-not-allowed': reading(),
  'cover-too-tall': reading(),
  'cover-too-wide': reading(),
  'header-row-share': reading(),
  'invalid-toc-options': reading(),
  'invalid-scope-class': reading(),

  // Files a build needs, and the build itself.
  'image-not-found': reading(),
  'image-unsupported': reading(),
  'figure-invalid-path': reading(),
  'figure-outside-project': reading(),
  'figure-unsupported': reading(),
  'diagram-missing': reading(),
  'diagram-not-drawn': reading(),
  'diagram-picture-invalid': reading(),
  'docx-list-too-deep': reading(),
  'docx-unsupported-block': reading(),
  'style-id-collision': reading(),
  'style-name-collision': reading(),
  'invalid-output-directory': reading(),
  'output-not-written': reading(),
  'migrate-target-exists': reading(),
  'data-file-unreadable': reading(),
  'data-file-shape': reading(),
  'data-file-too-large': reading(),
  'data-file-not-canonical': reading(),

  // The checks themselves (ADR 0110): never accepted or suppressed, so they cannot hide.
  'suppression-without-reason': reading('warning'),
  'unused-suppression': reading('warning'),
  'stale-baseline': reading('info'),

  // Checks of content.
  'unknown-style': check(),
  'mark-not-allowed': check(),
  'missing-id': check('warning'),
  'heading-level-skipped': check('warning'),
  'break-repeated': check('warning'),
  'break-at-edge': check('warning'),
  'numbering-not-applicable': check('warning'),
  'caption-not-top-level': check(),
  'caption-without-block': check(),
  'figure-not-top-level': check(),
  'figure-alt-missing': check(),
  'figure-decorative-alt': check('warning'),
  'figure-low-resolution': check('warning'),
  'figure-too-tall': check('warning'),
  'diagram-config': check(),
  'diagram-out-of-date': check('warning'),
  'table-widths-mismatch': check(),
  'table-align-mismatch': check(),
  'table-fill-mismatch': check(),
  'marked-rows-of-data': check('warning'),
  'toc-empty': check('warning'),
  'toc-not-top-level': check(),
  'missing-toc-style': check(),
  'cover-text-too-long': check('warning'),
  'image-aspect': check('warning'),
  'image-too-tall': check('warning'),
  'image-too-wide': check('warning'),

  // Checks of references and links.
  'broken-reference': check(),
  'property-reference-unknown': check(),
  'property-reference-empty': check('warning'),
  'property-reference-place': check(),
  'invalid-reference-path': check(),
  'stale-reference-path': check('warning'),
  'missing-linked-document': check(),
  'reference-to-unbuilt-document': check('warning'),
  'number-reference-mark': check(),
  'number-reference-no-number': check(),
  'number-reference-other-document': check(),
  'typed-reference-no-target': check('warning'),
  'unknown-link-scheme': check(),
  'missing-link-id': check(),
  'invalid-link-id': check(),

  // Checks of the project and its metadata.
  'missing-field': check(),
  'field-type-mismatch': check(),
  'undeclared-field': check('warning'),
  'no-documents': check('warning'),
  'unlisted-document': check('warning'),
  'unknown-reviewed-document': check('warning'),

  // Checks of styles.
  'raw-color': check(),
  'raw-font': check(),
  'image-line-spacing': check('warning'),
  'header-property-overridden': check('warning'),
  'figure-exact-line-height': check(),

  // Checks of how a stylesheet looks (ADR 0130).
  'paragraphs-not-separated': check('warning'),
  'heading-like-body': check('warning'),
  'headings-alike': check('warning'),
  'variant-invisible': check('warning'),
  'header-row-like-rows': check('warning'),
  'list-levels-alike': check('warning'),
  'code-not-monospace': check('warning'),
  // The first font of a token is not one that comes with Word (B-339).
  'font-not-with-word': check('warning'),
  'heading-space-reversed': check('warning'),
  'heading-not-kept': check('warning'),
  'page-break-before-style': check('warning'),
  // A page template with neither a title block nor a cover (ADR 0144).
  'no-title-matter': check('warning'),

  // Checks of data (ADRs 0108, 0112).
  'unknown-record-type': check(),
  'unknown-field': check('warning'),
  'value-not-allowed': check(),
  // A number with more decimals than its field has (ADR 0188).
  'too-many-decimals': check('warning'),
  'missing-key': check(),
  'duplicate-key': check(),
  'unknown-reference': check(),
  'reference-by-place': check('warning'),
  'header-mismatch': check('warning'),
  // An entry of the catalogue for a typed table, which its annotation could name (ADR 0151).
  'set-in-catalogue': check('info'),
  'no-revisions': check('info'),
  'form-not-two-columns': check(),
  'form-row-unknown': check(),
  'form-row-missing': check(),
  'form-row-order': check('warning'),
  'form-label': check('warning'),
  'form-and-type': check(),
  'nested-value': check(),

  // Checks of document types (ADR 0109).
  'unknown-document-type': check(),
  'missing-section': check(),
  'section-out-of-order': check('warning'),
  'section-content': check(),
  'file-name-mismatch': check('warning'),

  // Checks of views (ADR 0111).
  'invalid-view': check(),
  'unknown-set': check(),
  'unknown-view-field': check(),
  'filter-field-type': check(),
  'group-field-type': check(),
  'key-value-records': check(),
  'view-of-invalid-set': check('warning'),
} satisfies Record<string, CodeEntry>;

export const DIAGNOSTIC_CODES: ReadonlyMap<string, CodeEntry> = new Map(Object.entries(CODES));

/** The kind of a code; one that is not listed is a problem of reading. */
export function codeKind(code: string): CodeKind {
  return DIAGNOSTIC_CODES.get(code)?.kind ?? 'reading';
}

export function isCheck(code: string): boolean {
  return codeKind(code) === 'check';
}

/** The codes a project can set a level for, sorted. */
export function checkCodes(): readonly string[] {
  return [...DIAGNOSTIC_CODES]
    .filter(([, entry]) => entry.kind === 'check')
    .map(([code]) => code)
    .sort();
}
