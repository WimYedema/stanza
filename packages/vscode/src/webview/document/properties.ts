/**
 * What the references of the document that show a property can show (ADR 0178): the values of the
 * document's own metadata, the titles of the project's headings and captions, and the fields of its
 * records, as the page last heard them from the host.
 */
import {
  PAGE_TEMPLATE_FIELD,
  applyDefaults,
  defaultLabel,
  parseRowTarget,
  propertyTexts,
  viewDataFromPlain,
  type DocumentMeta,
  type OtherDocumentHeadings,
  type PlainDataSet,
  type ProjectDefaults,
  type PropertyName,
  type PropertyTarget,
  type PropertyText,
  type ValueFormats,
} from '@stanza/core';

/** The headings of another document, with the captions of its figures and tables. */
export type OtherDocument = OtherDocumentHeadings & {
  readonly captions?: readonly { readonly id: string; readonly text: string }[];
};

/** What the page knows that a reference can show. */
export interface PropertiesKnown {
  readonly meta: DocumentMeta;
  readonly defaults: ProjectDefaults;
  /** The label of each field that the project declares for documents, by its name. */
  readonly fields: ReadonlyMap<string, string>;
  readonly others: readonly OtherDocument[];
  readonly sets: readonly PlainDataSet[];
  readonly formats?: ValueFormats;
}

/** A property to choose, by the label that the author knows it by. */
export interface PropertyChoice {
  readonly property: PropertyName;
  readonly label: string;
}

export interface DocumentProperties {
  readonly read: (of: PropertyTarget) => PropertyText;
  /** The properties of this document that have a value, with it. */
  readonly own: readonly (PropertyChoice & { readonly text: string })[];
  /** What a reference to this target can show besides its text and its number. */
  choices(target: string): readonly PropertyChoice[];
}

const TITLE: PropertyChoice = { property: 'title', label: 'Title' };

export function documentProperties(known: PropertiesKnown): DocumentProperties {
  const { sets, fields } = known;
  const meta = applyDefaults({ defaults: known.defaults }, known.meta);
  const titles = new Map<string, string>(
    known.others.flatMap(({ headings, captions = [] }) =>
      [...headings, ...captions].map(({ id, text }) => [id, text] as const),
    ),
  );
  const read = propertyTexts({
    meta,
    metaFields: [...fields.keys()],
    titles,
    sets,
    ...(known.formats !== undefined ? { formats: known.formats } : {}),
    reference: viewDataFromPlain(sets).reference,
  });
  const candidates: PropertyChoice[] = [
    TITLE,
    { property: 'authors', label: 'Authors' },
    { property: 'classification', label: 'Classification' },
    ...Object.keys(meta.fields)
      .filter((name) => name !== PAGE_TEMPLATE_FIELD)
      .map((name): PropertyChoice => ({
        property: `field:${name}`,
        label: fields.get(name) ?? defaultLabel(name),
      })),
  ];
  return {
    read,
    own: candidates.flatMap((choice) => {
      const found = read({ property: choice.property });
      return found.kind === 'text' ? [{ ...choice, text: found.text }] : [];
    }),
    choices(target) {
      const row = parseRowTarget(target);
      const type = sets.find((set) =>
        set.records.some(({ source }) =>
          row === undefined
            ? source?.nodeId === target && source.row === undefined
            : source?.nodeId === row.table && source.row === row.key,
        ),
      )?.type;
      const shown = (type?.fields ?? []).filter(
        (field) => field.type.kind !== 'rich-text' && field.name !== 'title',
      );
      const titled = row === undefined || type?.fields.some((field) => field.name === 'title');
      return [
        ...(titled === true ? [TITLE] : []),
        ...shown.map(({ name, label }): PropertyChoice => ({ property: `field:${name}`, label })),
      ];
    },
  };
}
