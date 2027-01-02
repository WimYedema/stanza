// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { StyleName } from '@stanza/core';
import type { CommandResult, EditorCommand } from '@stanza/editor';
import type { WebviewMessage } from '../../shared/protocol.js';
import { createNotices } from './notices.js';

const command: EditorCommand = { type: 'toggle-mark', mark: 'strong' };
const refusal: CommandResult = {
  ok: false,
  reason: 'mark-not-allowed',
  message: 'The style "plain" does not allow strong.',
  fix: { kind: 'declare-variant', style: 'plain' as StyleName, mark: 'strong' },
};
const refusalWithoutFix: CommandResult = {
  ok: false,
  reason: 'not-applicable',
  message: 'Put the cursor in a block of text.',
};

function setup(answer: CommandResult | undefined = { ok: true }) {
  const root = document.createElement('div');
  const sent: WebviewMessage[] = [];
  const run = vi.fn<(command: EditorCommand) => CommandResult | undefined>(() => answer);
  const notices = createNotices(
    root,
    (message) => sent.push(message),
    (given) => run(given),
  );
  const button = () => root.querySelector('button');
  return { root, sent, run, notices, button };
}

describe('the notices', () => {
  it('show a refusal, and offer the fix as a button that sends nothing until it is clicked', () => {
    const { root, sent, notices, button } = setup();
    notices.answered(command, refusal);
    expect(root.textContent).toContain(
      'mark-not-allowed: The style "plain" does not allow strong.',
    );
    expect(button()?.textContent).toBe('Allow strong in plain');
    expect(sent).toEqual([]);

    button()?.click();
    expect(sent).toEqual([{ type: 'declare-variant', style: 'plain', mark: 'strong' }]);
    expect(root.textContent).toContain('Declaring strong in the style plain');
  });

  it('offer nothing for a refusal that no variant would remove', () => {
    const { root, notices, button } = setup();
    notices.answered(command, refusalWithoutFix);
    expect(root.textContent).toBe('not-applicable: Put the cursor in a block of text.');
    expect(button()).toBeNull();
  });

  it('offer a button beside what they say at the cursor (ADR 0185)', () => {
    const root = document.createElement('div');
    const note = document.createElement('div');
    const act = vi.fn();
    const notices = createNotices(
      root,
      () => undefined,
      () => undefined,
      { root: note, at: () => undefined, styleLabel: (style) => style, focusText: () => undefined },
    );
    notices.offer('This table follows its data.', 'Show Sort', 'Show the sort', act);
    expect(note.getAttribute('aria-label')).toBe('Note');
    expect(note.textContent).toContain('This table follows its data.');
    note.querySelector('button')?.click();
    expect(act).toHaveBeenCalledOnce();
    expect(note.hidden).toBe(true);
  });

  it('clear the line when a command is done', () => {
    const { root, notices } = setup();
    notices.answered(command, refusal);
    notices.answered(command, { ok: true });
    expect(root.textContent).toBe('');
  });

  it('try the refused command again, once, when the variant is declared', () => {
    const { root, run, notices, button } = setup({ ok: true });
    notices.answered(command, refusal);
    button()?.click();
    notices.declared(true, '');
    expect(run).toHaveBeenCalledExactlyOnceWith(command);
    expect(root.textContent).toBe('');
    notices.declared(true, '');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('show a second refusal with its own button, and do not try a third time on their own', () => {
    const { root, run, notices, button } = setup(refusal);
    notices.answered(command, refusal);
    button()?.click();
    notices.declared(true, '');
    expect(run).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain('does not allow strong');
    expect(button()).not.toBeNull();
  });

  it('ask for the styles of a table of contents, and run its command when they are there (B-525)', () => {
    const { sent, run, notices } = setup();
    const deeper: EditorCommand = { type: 'set-contents-depth', depth: 4 };
    notices.addContentsStyles(4, deeper);
    expect(sent).toEqual([{ type: 'add-contents-styles', depth: 4 }]);
    expect(run).not.toHaveBeenCalled();
    notices.declared(true, '');
    expect(run).toHaveBeenCalledExactlyOnceWith(deeper);
  });

  it('say why when the variant could not be declared, and do not try again', () => {
    const { root, run, notices, button } = setup();
    notices.answered(command, refusal);
    button()?.click();
    notices.declared(false, 'The stylesheet has no paragraph style "plain".');
    expect(root.textContent).toBe('The stylesheet has no paragraph style "plain".');
    expect(run).not.toHaveBeenCalled();
  });

  it('do not run anything for an answer to a request that this page did not make', () => {
    const { run, notices } = setup();
    notices.declared(true, '');
    expect(run).not.toHaveBeenCalled();
  });
});

describe('the note at the selection (item 256)', () => {
  function withNote(answer: CommandResult | undefined = { ok: true }) {
    const line = document.createElement('div');
    const root = document.createElement('div');
    document.body.replaceChildren(line, root);
    const sent: WebviewMessage[] = [];
    const run = vi.fn<(command: EditorCommand) => CommandResult | undefined>(() => answer);
    const focusText = vi.fn();
    const notices = createNotices(
      line,
      (message) => sent.push(message),
      (given) => run(given),
      {
        root,
        at: () => ({ top: 100, bottom: 118, left: 200 }),
        styleLabel: (style) => (style === 'plain' ? 'Plain text' : style),
        focusText,
      },
    );
    const named = (text: string) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent === text);
    /** Lets the key or click that refused the mark end, as the note waits for the next one. */
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
    return { line, root, sent, run, notices, named, focusText, settle };
  }

  it('says at the selection that the mark is not offered, in place of the line', () => {
    const { line, root, notices, named } = withNote();
    notices.answered(command, refusal);
    expect(root.hidden).toBe(false);
    expect(root.getAttribute('role')).toBe('alert');
    expect(root.querySelector('p')?.textContent).toBe(
      'Strong is not offered in Plain text, so nothing was changed.',
    );
    expect(root.style.top).toBe('124px');
    expect(root.style.left).toBe('188px');
    expect(named('Declare variant')).toBeDefined();
    expect(named('Dismiss')).toBeDefined();
    expect(line.textContent).toBe('');
  });

  it('says that a mark is left off on purpose, and offers Edit style at its cell (ADR 0107)', () => {
    const { root, sent, notices, named } = withNote();
    notices.answered(command, {
      ok: false,
      reason: 'mark-not-allowed',
      message: 'The style "note" does not allow strong.',
      leftOff: { style: 'note' as StyleName, mark: 'strong', from: 'plain' as StyleName },
    });
    expect(root.querySelector('p')?.textContent).toBe(
      'Strong is left off in Plain text on purpose, so nothing was changed.',
    );
    expect(named('Declare variant')).toBeUndefined();
    named('Edit style')?.click();
    expect(root.hidden).toBe(true);
    expect(sent).toEqual([
      { type: 'edit-styles', style: { kind: 'paragraph-style', name: 'note' }, mark: 'strong' },
    ]);
  });

  it('says that bold is only for the start in a style with lead-ins (ADR 0189)', () => {
    const { root, notices, named } = withNote();
    notices.answered(command, { ...refusal, startOnly: true });
    expect(root.querySelector('p')?.textContent).toBe(
      'Strong is only for the start of a block in Plain text, as its lead-in, so nothing was changed.',
    );
    expect(named('Declare variant')).toBeDefined();
  });

  it('declares the variant and tries the command again when it is declared', () => {
    const { root, sent, run, notices, named, focusText } = withNote();
    notices.answered(command, refusal);
    named('Declare variant')?.click();
    expect(root.hidden).toBe(true);
    expect(focusText).toHaveBeenCalled();
    expect(sent).toEqual([{ type: 'declare-variant', style: 'plain', mark: 'strong' }]);
    notices.declared(true, '');
    expect(run).toHaveBeenCalledExactlyOnceWith(command);
  });

  it('goes on Dismiss, on the next key, or on a click elsewhere, but not on its own key', async () => {
    const { root, sent, notices, named, settle } = withNote();
    notices.answered(command, refusal);
    // The key that refused the mark is still going on.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true }));
    expect(root.hidden).toBe(false);
    named('Dismiss')?.click();
    expect(root.hidden).toBe(true);

    notices.answered(command, refusal);
    await settle();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }));
    expect(root.hidden).toBe(true);

    notices.answered(command, refusal);
    await settle();
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(root.hidden).toBe(true);
    expect(sent).toEqual([]);
  });

  it('takes the focus on Tab, and closes on Escape', async () => {
    const { root, notices, named, settle, focusText } = withNote();
    notices.answered(command, refusal);
    await settle();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement).toBe(named('Declare variant'));
    named('Declare variant')?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(root.hidden).toBe(true);
    expect(focusText).toHaveBeenCalled();
  });

  it('keeps other refusals on the line', () => {
    const { line, root, notices } = withNote();
    notices.answered(command, refusalWithoutFix);
    expect(root.hidden).toBe(true);
    expect(line.textContent).toBe('not-applicable: Put the cursor in a block of text.');
  });
});
