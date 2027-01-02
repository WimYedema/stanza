export {
  AGENT_INSTRUCTIONS,
  AGENT_INSTRUCTIONS_FILE,
  addAgentInstructions,
  type AddAgentInstructionsResult,
} from './agent-instructions.js';
export {
  adoptMarkdownDocument,
  type AdoptMarkdownOptions,
  type AdoptMarkdownResult,
} from './adopt-markdown.js';
export {
  DEFAULT_BUILD_DATE,
  buildProject,
  outputPath,
  type BuildOptions,
  type BuildResult,
} from './build.js';
export {
  documentBytes,
  exportDocument,
  type DocumentBytes,
  type ExportDocumentResult,
} from './export-document.js';
export {
  newPushFileName,
  pushFileName,
  openThreads,
  pushReview,
  removedCommentsNote,
  reviewFileName,
  reviewRoundStatus,
  type ExistingFile,
  type ReviewRoundStatus,
  type PushOptions,
  type PushResult,
} from './review-push.js';
export {
  documentsInReview,
  getAllComments,
  isReviewFileName,
  titleOf,
  type DocumentInReview,
  type GotComments,
  type ReviewFile,
  type ReviewFolderContent,
} from './review-folder.js';
export type { SourceRevisions } from './revisions.js';
export {
  readBuildInformation,
  withBuildValues,
  type BuildInformation,
  type ReadBuildInformation,
} from './build-values.js';
export { VERSION_TAG_ARGS, parseVersionTags } from './version-tags.js';
export {
  formatDocuments,
  formatProject,
  type FormatOptions,
  type FormatResult,
  type FormatStatus,
} from './format.js';
export { hasErrors, type ProjectDiagnostic } from './diagnostics.js';
export {
  useTokensInStylesheet,
  type FixStylesheetOptions,
  type FixStylesheetResult,
} from './fix-stylesheet.js';
export {
  describeImport,
  importWordDocument,
  type ImportWordOptions,
  type ImportWordResult,
} from './import-word.js';
export { DEFAULT_STYLESHEET } from './default-stylesheet.js';
export { addDocument, type NewDocumentOptions, type NewDocumentResult } from './new-document.js';
export {
  createProject,
  createProjectAround,
  slugOf,
  type CreateProjectOptions,
  type NewProjectOptions,
  type NewProjectResult,
  type ProjectAroundResult,
} from './new-project.js';
export { DOCUMENT_SUFFIX, PROJECT_FILE } from './files.js';
export {
  LEGACY_PROJECT_FILES,
  isProjectText,
  applyMigration,
  currentDocumentPath,
  planMigration,
  type MigrationPlan,
  type MigrationStep,
} from './migrate.js';
export { initializeDocumentList } from './document-list.js';
export {
  loadProject,
  loadProjectConfiguration,
  type ProjectConfiguration,
  type LoadedDocument,
  type LoadedProject,
} from './load.js';
export {
  applyProjectChecks,
  checkOptions,
  readBaseline,
  updateBaseline,
  type ProjectChecks,
} from './checks.js';
export {
  loadData,
  sectionPaths,
  type LoadedDataSet,
  type SetProblem,
  type SetSource,
} from './data.js';
export { checkRowReferences, referredRows, tableRows, type TableRows } from './row-references.js';
export {
  checkDocumentViews,
  checkWrittenViews,
  drawDocumentViews,
  plainDataSets,
  viewData,
  writeDocumentViews,
  type ViewData,
} from './views.js';
export { layoutRemovalBlocker, layoutUses, pathList, type LayoutUses } from './page-layouts.js';
export { styleUsage, type StyleUse, type StyleUsage, type UseKind } from './style-usage.js';
export {
  SAMPLE_LENGTH,
  styleSamples,
  useText,
  type CharacterSample,
  type StyleSamples,
} from './style-samples.js';
export { stagedStorage, type StagedStorage } from './staged-storage.js';
export type { DirectoryEntry, ProjectStorage } from './storage.js';
export type { ReviewComment } from '@stanza/import-docx';
export {
  inspectReview,
  inspectReviewFile,
  type BlockLocation,
  type ReviewFileResult,
  type PlacedComment,
  type ReviewInspection,
} from './review.js';
export {
  REVIEWS_DIR,
  pullReview,
  quoteText,
  type PullReviewOptions,
  type PullReviewResult,
} from './review-pull.js';
export {
  positionOf,
  quoteOf,
  latestThreads,
  placeSentence,
  reviewThreads,
  threadPlaceEdit,
  threadStatusEdit,
  type LineChange,
  type NewThreadPlace,
  type ReviewThread,
  type ThreadComment,
  type ThreadPosition,
  type ThreadQuote,
} from './review-threads.js';
export {
  FIGURE_ASSETS_FOLDER,
  figureSrc,
  placeFigureImage,
  type PickedImage,
  type PlacedImage,
} from './figure-place.js';
export { MAX_PROJECT_IMAGE_BYTES, MAX_PROJECT_IMAGES, projectImages } from './project-images.js';
export {
  coverTemplateName,
  describeCoverImport,
  importCover,
  type ImportCoverOptions,
  type ImportCoverResult,
} from './import-cover.js';
export {
  drawDiagrams,
  storeDiagramPicture,
  planDiagrams,
  type DiagramDrawer,
  type DiagramPlan,
  type DrawResult,
  type DrawnDiagram,
  type DrawnPicture,
  type PlannedDiagram,
} from './draw-diagrams.js';
export {
  TYPES_FOLDER,
  parseProjectWithTypes,
  readTypeFiles,
  typeFilePath,
  type ProjectWithTypes,
  type TypeFiles,
} from './type-files.js';
export { documentHints, projectHints, type ProjectHint } from './document-hints.js';
export {
  TERMS_HEADERS,
  newTermsDocument,
  termsDocumentPath,
  withTerm,
  type TermAdded,
} from './terms-document.js';
export { areasOf, type TypedArea } from './record-areas.js';
export { recordTypeUses, type RecordTypeUse } from './type-uses.js';
export {
  addRecord,
  changeRecord,
  moveRecord,
  type ChangedFile,
  type NewRecord,
  type RecordAnswer,
  type RecordChange,
  type RecordMove,
  type RecordName,
  type RecordValues,
} from './change-record.js';
export {
  recordChangeCount,
  removeRecord,
  type OwnedFile,
  type RecordEdit,
  type ShownRecord,
} from './record-edit.js';
export {
  planRecordForm,
  type RecordFormChange,
  type RecordFormRefused,
  type RecordFormRequest,
} from './record-form.js';
export { cellStyleUses, type CellStyleUse } from './cell-style-uses.js';
