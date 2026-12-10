/**
 * The records and data of the project as the document webview last heard them from the host: the
 * sets of data for the views (ADR 0111), the record types for forms (ADR 0113), and the records in
 * sections of the document's type (ADR 0118).
 */
import type { RecordType, Stylesheet } from '@stanza/core';
import type { EditorRecords } from '@stanza/editor';
import type { DataSetView, RecordsView } from '../../shared/protocol.js';
import { editorRecords } from './records.js';
import { viewDrawer } from './views.js';

export class ProjectRecords {
  /** The project's sets of data, as the host last sent them; undefined until the project is read. */
  dataSets: readonly DataSetView[] | undefined;
  /** The record types of the project. */
  recordTypes: readonly RecordType[] = [];
  /** The document types with records in their sections. */
  private views: readonly RecordsView[] = [];
  /** The type of this document. */
  private documentType: string | undefined;

  /** The stylesheet that the views are drawn with: the editor's, when there is one. */
  constructor(private readonly stylesheet: () => Stylesheet | undefined) {}

  /** Takes the document types with records in their sections. */
  setViews(views: readonly RecordsView[]): void {
    this.views = views;
  }

  /** Takes the type of the document, and says whether it changed, so the records are drawn again. */
  setDocumentType(type: string | undefined): boolean {
    if (type === this.documentType) return false;
    this.documentType = type;
    return true;
  }

  /** The records in sections of this document, for the editor, if its type has them. */
  current(): EditorRecords | undefined {
    return editorRecords(this.views, this.recordTypes, this.documentType);
  }

  /** What draws the views of the document, once the sets of data are known. */
  drawViews(): ReturnType<typeof viewDrawer> | undefined {
    return this.dataSets === undefined ? undefined : viewDrawer(this.dataSets, this.stylesheet);
  }
}
