/**
 * Drawn content (ADR 0115): what the editor draws and is not typed in the document, such as a
 * table of contents, a view, the text of a computed reference and the labels of a form. It has one
 * look, a grey wash, which goes when it is clicked, so that it shows as it is printed. Where it
 * comes from is said on hover and in the inspector, never on the page.
 */

export const DRAWN_CLASS = 'stanza-drawn';
/** The wash: unlike the selection, the mark of a changed block and the marks of the checks. */
export const DRAWN_WASH = '#eef0f3';
