import type {
  DataHostMessage,
  DataWebviewMessage,
  SectionEffectView,
} from '../../shared/data-protocol.js';
import type {
  ProjectChange,
  ProjectSettingId,
  ProjectView,
} from '../../shared/project-settings.js';
import {
  draftOf,
  isComplete,
  outcome,
  projectInspector,
  type ProjectInspectorActions,
} from './project-inspector.js';
import {
  projectView,
  settingText,
  showNote,
  type ProjectActions,
  type ProjectRow,
  type TypedSetting,
} from './project-view.js';

/**
 * The view Project while it is open (ADR 0215): what is typed and not written yet, the row that is
 * selected, and the change of it that waits to be kept. A text is written when its field is left,
 * and a choice at once.
 */

export interface ProjectPage {
  /** Draws the view and its inspector; the focus stays on the control it was on. */
  readonly draw: (project: ProjectView) => void;
  /** The project is another one now: a change that waits is worked out again. */
  readonly changed: (project: ProjectView) => void;
  /** Puts the focus on the field of a setting once the view is drawn. */
  readonly focus: (setting: ProjectSettingId | undefined) => void;
  /** Writes the text of the field the cursor is in, before a save. */
  readonly commit: () => void;
  readonly effect: (message: Extract<DataHostMessage, { type: 'project-effect' }>) => void;
  readonly refused: (message: Extract<DataHostMessage, { type: 'setting-refused' }>) => void;
  /** What waits to be kept, in words. */
  readonly waiting: () => string | undefined;
}

/** How long the page waits after a key before it asks what the change does. */
const SETTLE = 250;

const LINES: ReadonlySet<ProjectSettingId> = new Set(['authors']);

/** The text as it is written: without space around it, and for the authors without empty lines. */
function cleaned(setting: ProjectSettingId, text: string): string {
  if (!LINES.has(setting)) return text.trim();
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');
}

function settingChange(setting: ProjectSettingId, text: string): ProjectChange {
  if (text === '') return { kind: 'setting', setting };
  return { kind: 'setting', setting, value: LINES.has(setting) ? text.split('\n') : text };
}

export function createProjectPage(
  centre: HTMLElement,
  side: HTMLElement,
  send: (message: DataWebviewMessage) => void,
  showInspector: () => void,
): ProjectPage {
  let project: ProjectView | undefined;
  const typed = new Map<ProjectSettingId, TypedSetting>();
  let selected: ProjectRow | undefined;
  let pending: ProjectChange | undefined;
  let effect: SectionEffectView | undefined;
  let request = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wanted: ProjectSettingId | undefined;
  /** Drawing takes the field away, which is not leaving it. */
  let drawing = false;

  /** Asks the host what the change does; an answer to an older request is ignored. */
  function preview(wait = 0): void {
    effect = undefined;
    request += 1;
    clearTimeout(timer);
    const change = pending;
    if (change === undefined) return;
    if (change.kind !== 'setting' && change.draft !== undefined && !isComplete(change.draft)) {
      return;
    }
    const asked = request;
    const ask = (): void => {
      send({ type: 'preview-project', request: asked, change });
    };
    if (wait === 0) ask();
    else timer = setTimeout(ask, wait);
  }

  function drop(): void {
    pending = undefined;
    preview();
  }

  const showOutcome = (): void => {
    side.querySelector('.outcome')?.replaceChildren(...outcome(pending, effect, inspectorActions));
  };

  const focusOn = (within: HTMLElement, name: string): HTMLElement | null => {
    const found = within.querySelector<HTMLElement>(`[data-control="${CSS.escape(name)}"]`);
    found?.focus();
    return found;
  };

  /** Draws into `root`, and puts the focus and the cursor back where they were in it. */
  function redraw(root: HTMLElement, node: HTMLElement): void {
    const active = document.activeElement;
    const held = active instanceof HTMLElement && root.contains(active) ? active : undefined;
    const name = held?.dataset['control'];
    const isText = (each: unknown): each is HTMLInputElement | HTMLTextAreaElement =>
      each instanceof HTMLTextAreaElement ||
      (each instanceof HTMLInputElement && each.type === 'text');
    const caret = isText(held) ? [held.selectionStart, held.selectionEnd] : undefined;
    drawing = true;
    root.replaceChildren(node);
    drawing = false;
    const found = name === undefined ? null : focusOn(root, name);
    if (caret !== undefined && isText(found)) {
      found.setSelectionRange(caret[0] ?? null, caret[1] ?? null);
    }
  }

  function drawSide(): void {
    if (project === undefined) return;
    redraw(side, projectInspector(project, selected, pending, effect, inspectorActions));
  }

  function draw(): void {
    if (project === undefined) return;
    const stylesheet = pending?.kind === 'setting' ? String(pending.value) : undefined;
    redraw(centre, projectView(project, typed, selected, stylesheet, actions));
    drawSide();
    if (wanted === undefined) return;
    const found = focusOn(centre, wanted);
    wanted = undefined;
    // jsdom has no scrolling.
    (found as { scrollIntoView?: (options: object) => void } | null)?.scrollIntoView?.({
      block: 'center',
    });
  }

  const inspectorActions: ProjectInspectorActions = {
    change: (draft) => {
      if (selected === undefined || project === undefined) return;
      const { kind, name } = selected;
      const before = JSON.stringify(draftOf(project, selected));
      if (draft === null) {
        pending = name === undefined ? undefined : { kind, name };
        preview();
        drawSide();
        side.querySelector<HTMLElement>('.actions button')?.focus();
        return;
      }
      const named = name === undefined ? {} : { name };
      pending =
        JSON.stringify(draft) === before
          ? undefined
          : 'address' in draft
            ? { kind: 'link', ...named, draft }
            : { kind: 'property', ...named, draft };
      preview(SETTLE);
      showOutcome();
    },
    keep: () => {
      if (pending === undefined) return;
      const change = pending;
      send({ type: 'change-project', change });
      // What was changed stays selected, under its new name; what was removed is gone.
      if (change.kind !== 'setting') {
        selected =
          change.draft === undefined ? undefined : { kind: change.kind, name: change.draft.name };
      }
      drop();
      draw();
    },
    cancel: () => {
      if (selected?.name === undefined) selected = undefined;
      drop();
      draw();
    },
    open: (source) => {
      send({ type: 'open-source', source });
    },
    back: () => {
      if (selected?.name !== undefined) focusOn(centre, `${selected.kind}:${selected.name}`);
    },
  };

  const write = (setting: ProjectSettingId): void => {
    const given = typed.get(setting);
    if (project === undefined || given === undefined) return;
    const text = cleaned(setting, given.text);
    const now = settingText(project, setting);
    if (text === now) typed.delete(setting);
    else {
      // It stays until the project has it, or until it is refused.
      typed.set(setting, { text, base: now, sent: true });
      send({ type: 'change-project', change: settingChange(setting, text) });
    }
    showNote(centre, setting, typed.get(setting), now);
  };

  const actions: ProjectActions = {
    type: (setting, text) => {
      if (project === undefined) return;
      typed.set(setting, { text, base: settingText(project, setting) });
      showNote(centre, setting, typed.get(setting), settingText(project, setting));
    },
    leave: (setting) => {
      // A text that was sent or refused is not tried again until it is another.
      const given = typed.get(setting);
      if (!drawing && given?.refused === undefined && given?.sent !== true) write(setting);
    },
    choose: (setting, value) => {
      if (project === undefined) return;
      if (setting !== 'stylesheet') {
        send({ type: 'change-project', change: settingChange(setting, value) });
        return;
      }
      selected = undefined;
      pending = value === project.stylesheet ? undefined : settingChange(setting, value);
      preview();
      if (pending !== undefined) showInspector();
      draw();
    },
    select: (row) => {
      if (row.name === undefined || row.kind !== selected?.kind || row.name !== selected.name) {
        drop();
      }
      selected = row;
      showInspector();
      draw();
      side.querySelector<HTMLElement>('input')?.focus();
    },
    editStyles: () => {
      send({ type: 'edit-styles' });
    },
    openAsText: () => {
      send({ type: 'open-as-text' });
    },
  };

  return {
    draw: (next) => {
      project = next;
      draw();
    },
    changed: (next) => {
      for (const [setting, { text }] of typed) {
        if (cleaned(setting, text) === settingText(next, setting)) typed.delete(setting);
      }
      project = next;
      const gone =
        pending?.kind === 'setting'
          ? pending.value === next.stylesheet
          : selected !== undefined && draftOf(next, selected) === undefined;
      if (gone) pending = undefined;
      // The project changed under the draft, so what it does is worked out again.
      if (gone || pending !== undefined) preview();
    },
    focus: (setting) => {
      wanted = setting;
    },
    commit: () => {
      const setting = (document.activeElement as HTMLElement | null)?.dataset['control'];
      for (const each of [...typed.keys()]) if (each === setting) actions.leave(each);
    },
    effect: (message) => {
      if (message.request !== request || pending === undefined) return;
      effect = message.effect;
      showOutcome();
    },
    refused: ({ setting, message }) => {
      if (project === undefined) return;
      const now = settingText(project, setting);
      const given = typed.get(setting);
      typed.set(setting, { text: given?.text ?? now, base: now, refused: message });
      showNote(centre, setting, typed.get(setting), now);
    },
    waiting: () => {
      if (pending === undefined) return undefined;
      if (pending.kind === 'setting') return 'The choice of the stylesheet';
      return pending.kind === 'link' ? 'The link shortcut' : 'The property';
    },
  };
}
