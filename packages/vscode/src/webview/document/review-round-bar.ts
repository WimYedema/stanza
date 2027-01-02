import type {
  ReviewAction,
  ReviewPlaceView,
  ReviewRoundView,
  WebviewMessage,
} from '../../shared/protocol.js';

/**
 * The review buttons at the top of the Review tab (ADRs 0088, 0105, 0211): Send for review, with a
 * menu for the folder and the other ways; Get comments, from the file in the review folder; and
 * where the round stands, so that it is clear which of the two is due. Under them is what to do
 * next, for an author who has not done a review before: what a review folder is, then that the
 * file is to be shared.
 */

export interface ReviewRoundBar {
  /** The group, to put at the top of the Review tab. */
  readonly element: HTMLElement;
  /** Shows where the round stands, as the host found it. */
  show(status: ReviewRoundView, place: ReviewPlaceView): void;
  /** Whether comments of this document came in before: then the next step is known. */
  setReviewed(reviewed: boolean): void;
  /** A push or pull is over: the buttons can be used again. */
  done(): void;
}

const plural = (n: number, noun: string): string => `${String(n)} ${noun}${n === 1 ? '' : 's'}`;

/** The text of the status, its tooltip, and which button is due. */
export function describeRound(
  status: ReviewRoundView,
  place: ReviewPlaceView,
): { readonly text: string; readonly title: string; readonly due?: 'push' | 'pull' } {
  const where = place.folder === undefined ? '' : ` in ${place.folder}`;
  if (place.missing === true) {
    return { text: 'No review folder', title: `${place.folder ?? 'The folder'} is not there.` };
  }
  switch (status.kind) {
    case 'not-pushed':
      return {
        text: 'Not sent',
        title:
          place.folder === undefined
            ? 'This project has no review folder on this computer yet.'
            : `There is no file of this document${where} yet.`,
        due: 'push',
      };
    case 'current':
      return { text: 'Sent, no changes', title: `The file${where} holds the document as it is.` };
    case 'changed':
      return {
        text: 'Changed since sent',
        title: `The document changed since the file${where} was sent. Send it again to update the file.`,
        due: 'push',
      };
    case 'unpulled':
      return {
        text:
          status.comments === 0
            ? '● Saved by a reviewer'
            : `● ${plural(status.comments, 'new comment')}`,
        title: `A reviewer saved the file${where} on ${status.savedAt} UTC. Get comments brings in what is new.`,
        due: 'pull',
      };
    case 'not-this-document':
      return { text: 'Review file is not this document', title: status.message };
  }
}

function button(text: string, title: string): HTMLButtonElement {
  const made = document.createElement('button');
  made.type = 'button';
  made.textContent = text;
  made.title = title;
  return made;
}

export function createReviewRoundBar(send: (message: WebviewMessage) => void): ReviewRoundBar {
  const group = document.createElement('div');
  group.className = 'review-round';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Review');

  const push = button('Send for review', 'Make the Word file and put it in the review folder');
  const more = button('▾', 'More on sending and the review folder');
  more.setAttribute('aria-haspopup', 'menu');
  more.setAttribute('aria-expanded', 'false');
  const pull = button('Get comments', '');
  const status = document.createElement('span');
  status.className = 'review-round-status';
  status.setAttribute('role', 'status');

  const menu = document.createElement('div');
  menu.className = 'review-round-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  const item = (text: string, action: () => void): HTMLButtonElement => {
    const entry = button(text, '');
    entry.setAttribute('role', 'menuitem');
    entry.addEventListener('click', () => {
      closeMenu();
      action();
    });
    return entry;
  };
  let busy = false;
  const setBusy = (label: string | undefined): void => {
    busy = label !== undefined;
    for (const control of [push, more, pull]) control.disabled = busy;
    if (label !== undefined) status.textContent = label;
  };
  const pushAs = (mode: 'remembered' | 'choose' | 'new'): void => {
    setBusy('Sending…');
    send({ type: 'review-push', mode });
  };
  const ask = (action: ReviewAction): void => {
    send({ type: 'review-action', action });
  };
  const linkItem = item('', () => {
    ask('add-link');
  });
  menu.append(
    item('Send as a new file', () => {
      pushAs('new');
    }),
    item('Send to another folder…', () => {
      pushAs('choose');
    }),
    item('Open review folder', () => {
      send({ type: 'open-review-folder' });
    }),
    item('Change review folder…', () => {
      ask('change-folder');
    }),
    linkItem,
  );

  function closeMenu(): void {
    menu.hidden = true;
    more.setAttribute('aria-expanded', 'false');
  }
  push.addEventListener('click', () => {
    pushAs('remembered');
  });
  more.addEventListener('click', (event) => {
    event.stopPropagation();
    const open = menu.hidden;
    menu.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    if (open) menu.querySelector('button')?.focus();
  });
  pull.addEventListener('click', () => {
    setBusy('Getting comments…');
    send({ type: 'review-pull' });
  });
  document.addEventListener('click', (event) => {
    if (!menu.hidden && event.target instanceof Node && !menu.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      closeMenu();
      more.focus();
    }
  });

  const pushGroup = document.createElement('span');
  pushGroup.className = 'review-round-push';
  pushGroup.append(push, more, menu);
  group.append(pushGroup, pull, status);
  const notes = document.createElement('div');
  notes.className = 'review-notes';
  const element = document.createElement('div');
  element.append(group, notes);
  // Until the host says where the round stands, nothing is known.
  element.hidden = true;

  let last: { status: ReviewRoundView; place: ReviewPlaceView } | undefined;
  let reviewed = false;

  const text = (...parts: (string | HTMLElement)[]): HTMLElement => {
    const made = document.createElement('p');
    made.append(...parts);
    return made;
  };
  const action = (label: string, title: string, run: () => void, link = false): HTMLElement => {
    const made = button(label, title);
    if (link) made.className = 'review-link';
    made.addEventListener('click', run);
    return made;
  };
  const box = (title: string, body: string, ...actions: HTMLElement[]): HTMLElement => {
    const made = document.createElement('section');
    made.className = 'review-next';
    const heading = document.createElement('h2');
    heading.textContent = title;
    const row = document.createElement('div');
    row.className = 'review-next-actions';
    row.append(...actions);
    made.append(heading, text(body), row);
    return made;
  };
  const openLink = (label: string): HTMLElement =>
    action(
      label,
      last?.place.link ?? '',
      () => {
        ask('open-link');
      },
      label !== 'Open in SharePoint',
    );

  /** That the browser cannot comment on a protected file, and the way out (B-523). */
  const desktopOnly = (place: ReviewPlaceView): HTMLElement[] =>
    place.protected === true
      ? [
          text(
            'Reviewers need Word on their computer: this project protects its Word files, and the browser cannot comment on those. ',
            action(
              'Allow comments in the browser…',
              'Says first what it changes',
              () => {
                ask('allow-browser');
              },
              true,
            ),
          ),
        ]
      : [];

  /** What to do next, where that is not plain from the buttons. */
  function nextStep({ status: at, place }: NonNullable<typeof last>): HTMLElement[] {
    const help = action(
      'How to get a SharePoint folder on this computer',
      'Opens the guide in the browser',
      () => {
        ask('help');
      },
      true,
    );
    if (place.missing === true) {
      return [
        box(
          'The review folder is not there',
          `${place.folder ?? ''} is not on this computer any more. It may have been moved, or OneDrive no longer syncs it.`,
          action('Choose review folder…', '', () => {
            ask('change-folder');
          }),
        ),
      ];
    }
    if (place.folder === undefined) {
      const comes = text(
        place.protected === true
          ? 'Reviewers comment in Word. Their comments come back here, beside your text.'
          : 'Reviewers comment in Word, on their computer or in the browser. Their comments come back here, beside your text.',
      );
      return place.link === undefined
        ? [
            comes,
            ...desktopOnly(place),
            text(
              'Stanza puts the Word file in a review folder, the same one for every document of this project. Choose a folder that OneDrive syncs with SharePoint, or any other folder you share.',
            ),
            text(help),
          ]
        : [
            comes,
            ...desktopOnly(place),
            text(
              'This project is reviewed in ',
              openLink('a SharePoint folder'),
              '. Stanza asks once where that folder is on this computer.',
            ),
            text(help),
          ];
    }
    if (reviewed || (at.kind !== 'current' && at.kind !== 'changed')) return [];
    const show = action('Show file', 'Shows the Word file in its folder', () => {
      send({ type: 'open-review-folder' });
    });
    return [
      box(
        'Next: share the file',
        `${place.file ?? 'The file'} is in the review folder. Share it from SharePoint with the people who review it. When one of them saves a comment, you see it here.`,
        show,
        place.link === undefined
          ? action(
              'Add SharePoint link…',
              'With the link of the folder you can open it from here, and colleagues find the same folder',
              () => {
                ask('add-link');
              },
            )
          : openLink('Open in SharePoint'),
      ),
      ...desktopOnly(place),
    ];
  }
  const render = (): void => {
    if (last === undefined) return;
    const described = describeRound(last.status, last.place);
    status.textContent = described.text;
    status.title = described.title;
    status.classList.toggle('due', described.due !== undefined);
    push.classList.toggle('due', described.due === 'push');
    pull.classList.toggle('due', described.due === 'pull');
    // The first time, the button asks for the folder; that a dialog comes is said by the ellipsis.
    const { place } = last;
    push.textContent = place.folder === undefined ? 'Send for review…' : 'Send for review';
    push.disabled = busy || place.missing === true;
    pull.disabled = busy || place.folder === undefined || last.status.kind === 'not-pushed';
    pull.title =
      place.folder === undefined
        ? 'Send the document for review first'
        : `Get the comments from the file in ${place.folder}`;
    linkItem.textContent =
      place.link === undefined ? 'Add SharePoint link…' : 'Change SharePoint link…';
    // Drawn again only when it says something else, so that the focus stays on a button in it.
    const key = JSON.stringify([last, reviewed]);
    if (key !== drawn) notes.replaceChildren(...nextStep(last));
    drawn = key;
  };
  let drawn = '';

  return {
    element,
    show(next, place) {
      last = { status: next, place };
      element.hidden = false;
      if (!busy) render();
    },
    setReviewed(next) {
      reviewed = next;
      if (!busy) render();
    },
    done() {
      setBusy(undefined);
      render();
    },
  };
}
