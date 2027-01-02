import { readFileSync } from 'node:fs';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BUILD_DATE } from './build.js';
import { loadProject } from './load.js';
import { memoryStorage } from './memory-storage.testing.js';
import { documentsInReview, getAllComments, type ReviewFile } from './review-folder.js';
import { pushReview, reviewFileName } from './review-push.js';

const ONE = 'documents/one.k.md';
const TWO = 'documents/two.k.md';
const text = (title: string, id: string): string =>
  `---\nkeimeno-format: 1\ntitle: "${title}"\n---\n\n<!-- keimeno: #${id} -->\n# ${title}\n\nSome text.\n`;

const project = (extra: Record<string, string> = {}): Record<string, string> => ({
  'keimeno.yaml': "keimeno-format: 1\ntitle: 'P'\nstylesheet: 'styles/default.yaml'\n",
  'styles/default.yaml': readFileSync(
    new URL('../../../docs/styles/default.yaml', import.meta.url),
    'utf8',
  ),
  [ONE]: text('First', 'k7m2q9x4zb'),
  [TWO]: text('Second', 'p3n8w2r5tq'),
  ...extra,
});

/** The file of a document as it is sent. */
async function sent(files: Record<string, string>, document: string): Promise<Uint8Array> {
  const storage = memoryStorage(files);
  const result = await pushReview(storage, await loadProject(storage), document, undefined, {
    timestamp: DEFAULT_BUILD_DATE,
  });
  if (!result.ok) throw new Error(result.message);
  return result.bytes;
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const W15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
const W16CID = 'http://schemas.microsoft.com/office/word/2016/wordml/cid';

/** The file as Word leaves it: saved at a time, with these comments on no text. */
function saved(bytes: Uint8Array, at: string, comments: readonly string[]): Uint8Array {
  const files = unzipSync(bytes);
  files['docProps/core.xml'] = strToU8(
    strFromU8(files['docProps/core.xml'] ?? new Uint8Array()).replace(
      /(<dcterms:modified\b[^>]*>)[^<]*/,
      (_match, open: string) => `${open}${at}`,
    ),
  );
  const para = (i: number): string => `0000000${String(i + 1)}`;
  files['word/comments.xml'] = strToU8(
    `<w:comments xmlns:w="${W}" xmlns:w14="${W14}">${comments
      .map(
        (comment, i) =>
          `<w:comment w:id="${String(i)}" w:author="Ada"><w:p w14:paraId="${para(i)}"><w:r><w:t>${comment}</w:t></w:r></w:p></w:comment>`,
      )
      .join('')}</w:comments>`,
  );
  files['word/commentsExtended.xml'] = strToU8(
    `<w15:commentsEx xmlns:w15="${W15}">${comments.map((_c, i) => `<w15:commentEx w15:paraId="${para(i)}" w15:done="0"/>`).join('')}</w15:commentsEx>`,
  );
  files['word/commentsIds.xml'] = strToU8(
    `<w16cid:commentsIds xmlns:w16cid="${W16CID}">${comments.map((_c, i) => `<w16cid:commentId w16cid:paraId="${para(i)}" w16cid:durableId="1A2B3C0${String(i)}"/>`).join('')}</w16cid:commentsIds>`,
  );
  return zipSync(files);
}

const file = (name: string, bytes: Uint8Array | undefined): ReviewFile => ({
  key: name,
  name,
  bytes,
});

describe('the documents in review (ADR 0211)', () => {
  const look = async (files: Record<string, string>, folder: readonly ReviewFile[]) => {
    const storage = memoryStorage(files);
    const content = await documentsInReview(await loadProject(storage), folder, (path) =>
      storage.readText(path),
    );
    return { storage, content };
  };
  let counter = 0;
  const get = async (files: Record<string, string>, folder: readonly ReviewFile[]) => {
    const { storage, content } = await look(files, folder);
    const results = await getAllComments(storage, content, ({ name }) => ({
      fileName: name,
      randomBytes: () => Uint8Array.from({ length: 10 }, (_v, i) => (counter++ * 7 + i * 13) % 256),
    }));
    return { files: { ...files, ...Object.fromEntries(storage.texts) }, results };
  };

  it('are found by the stamps of the files, whatever their names', async () => {
    const files = project();
    const one = await sent(files, ONE);
    const { content } = await look({ ...files, [ONE]: `${text('First', 'k7m2q9x4zb')}\nMore.\n` }, [
      file('renamed.docx', await sent(files, TWO)),
      file('one.docx', one),
      file('broken.docx', new Uint8Array([1, 2, 3])),
      file('locked.docx', undefined),
      file(
        'stranger.docx',
        zipSync({
          'word/document.xml': strToU8(`<w:document xmlns:w="${W}"><w:body/></w:document>`),
        }),
      ),
    ]);
    expect(content.documents.map((d) => [d.title, d.file.name, d.status.kind])).toEqual([
      ['First', 'one.docx', 'changed'],
      ['Second', 'renamed.docx', 'current'],
    ]);
    expect(content.unreadable.map((u) => u.file.name)).toEqual(['broken.docx', 'locked.docx']);
    expect(content.foreign).toBe(1);
  });

  it('give their comments at once, count only the new ones, and write nothing the second time', async () => {
    const files = project();
    const one = await sent(files, ONE);
    const folder = [
      file('one.docx', saved(one, '2027-01-02T10:00:00Z', ['Why?', 'When?'])),
      file('two.docx', await sent(files, TWO)),
    ];
    const first = await get(files, folder);
    expect(first.results.map((r) => r.got)).toMatchObject([
      { kind: 'got', comments: 2, changes: 0 },
      { kind: 'nothing-new' },
    ]);
    const second = await get(first.files, folder);
    expect(second.results.map((r) => r.got.kind)).toEqual(['nothing-new', 'nothing-new']);
    expect(second.files).toEqual(first.files);

    const later = [file('one.docx', saved(one, '2027-01-02T11:00:00Z', ['Why?', 'When?', 'Who?']))];
    const { content } = await look(first.files, later);
    expect(content.documents[0]?.status).toMatchObject({ kind: 'unpulled', comments: 1 });
    expect((await get(first.files, later)).results[0]?.got).toMatchObject({ comments: 1 });
  });

  it('keep the files of one document apart, such as one sent as a new file', async () => {
    const files = project();
    const one = await sent(files, ONE);
    const dated = file('one-2027-01-01.docx', saved(one, '2027-01-02T09:00:00Z', ['Early']));
    const current = file('one.docx', saved(one, '2027-01-02T10:00:00Z', ['Late']));
    const first = await get(files, [current]);
    const { content } = await look(first.files, [dated, current]);
    expect(content.documents.map((d) => [d.file.name, d.status.kind])).toEqual([
      ['one-2027-01-01.docx', 'unpulled'],
      ['one.docx', 'current'],
    ]);
  });

  it('with one name get the name of their folder in front, for the one sent last', async () => {
    const A = 'documents/a/intro.k.md';
    const B = 'documents/b/intro.k.md';
    const files = project({
      [A]: text('Intro A', 'aaaa2q9x4z'),
      [B]: text('Intro B', 'bbbb2q9x4z'),
    });
    const loaded = await loadProject(memoryStorage(files));
    const folder = new Map<string, Uint8Array>();
    const nameOf = (path: string) =>
      reviewFileName(loaded, path, (name) => Promise.resolve(folder.get(name)));
    expect(await nameOf(ONE)).toBe('one.docx');
    expect(await nameOf(B)).toBe('intro.docx');
    folder.set('intro.docx', await sent(files, B));
    expect(await nameOf(B)).toBe('intro.docx');
    expect(await nameOf(A)).toBe('a-intro.docx');
    folder.set('a-intro.docx', await sent(files, A));
    folder.delete('intro.docx');
    expect(await nameOf(A)).toBe('a-intro.docx');
  });
});
