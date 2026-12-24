/**
 * A button that opens a menu (item 271): Contents, Insert and More in the top bar. The entries are
 * made when the menu opens, so that what they offer is checked against the selection then and not
 * on every move of the cursor. An entry that cannot be used here stays in the menu, with its
 * reason, as the buttons of the bar do.
 *
 * Keys as for a menu of VS Code: Enter, Space or Down on the button opens it on the first entry, Up
 * and Down move, Home and End go to the ends, Escape closes it and gives the focus back to the
 * button, and Tab closes it.
 */

export interface MenuEntry {
  readonly label: string;
  readonly run: () => void;
  /** Why the entry cannot be used here; it is then shown, and does nothing. */
  readonly disabled?: string;
  /** For an entry that toggles: whether it is on. */
  readonly checked?: boolean;
  /** The key, shown at the right. */
  readonly key?: string;
  /** A longer text for the tooltip. */
  readonly title?: string;
}

export interface MenuSection {
  /** A heading over the entries, when the menu has more than one kind of entry. */
  readonly label?: string;
  readonly entries: readonly MenuEntry[];
}

export interface MenuButton {
  readonly button: HTMLButtonElement;
  /** The menu, while it is open. */
  readonly menu: HTMLElement;
  /** Opens the menu, at another button than its own when `at` is given, which it then belongs to. */
  open(focusFirst?: boolean, at?: HTMLElement): void;
  close(refocus?: boolean): void;
  isOpen(): boolean;
}

/** A click in a menu must not take the selection away from the editor. */
const keepSelection = (element: HTMLElement): void => {
  element.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
};

export function createMenuButton(
  text: string,
  label: string,
  sections: () => readonly MenuSection[],
): MenuButton {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  keepSelection(button);

  const menu = document.createElement('div');
  menu.className = 'bar-menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  menu.hidden = true;

  /** The button that the menu is open at. */
  let anchor: HTMLElement = button;

  const items = (): HTMLButtonElement[] => [
    ...menu.querySelectorAll<HTMLButtonElement>('button[role^="menuitem"]'),
  ];

  function entryButton(entry: MenuEntry): HTMLButtonElement {
    const item = document.createElement('button');
    item.type = 'button';
    item.tabIndex = -1;
    item.setAttribute('role', entry.checked === undefined ? 'menuitem' : 'menuitemcheckbox');
    if (entry.checked !== undefined) item.setAttribute('aria-checked', String(entry.checked));
    const name = document.createElement('span');
    name.className = 'menu-label';
    name.textContent = entry.label;
    item.append(name);
    if (entry.key !== undefined) {
      const key = document.createElement('span');
      key.className = 'menu-key';
      key.textContent = entry.key;
      item.append(key);
    }
    const title = entry.title ?? entry.label;
    if (entry.disabled !== undefined) {
      // Disabled entries stay reachable by the arrows, so that their reason can be read.
      item.setAttribute('aria-disabled', 'true');
      item.title = `${title}: ${entry.disabled}`;
    } else item.title = title;
    keepSelection(item);
    item.addEventListener('click', () => {
      if (entry.disabled !== undefined) return;
      close(true);
      entry.run();
    });
    return item;
  }

  function place(): void {
    const box = anchor.getBoundingClientRect();
    menu.style.top = `${String(Math.round(box.bottom + 2))}px`;
    const width = menu.offsetWidth;
    const left = Math.max(4, Math.min(box.left, window.innerWidth - width - 4));
    menu.style.left = `${String(Math.round(left))}px`;
  }

  function open(focusFirst = true, at: HTMLElement = button): void {
    close();
    anchor = at;
    const shown = sections().filter((section) => section.entries.length > 0);
    menu.replaceChildren();
    shown.forEach((section, index) => {
      if (index > 0) {
        const line = document.createElement('div');
        line.className = 'menu-separator';
        line.setAttribute('role', 'separator');
        menu.append(line);
      }
      if (section.label !== undefined && shown.length > 1) {
        const heading = document.createElement('div');
        heading.className = 'menu-heading';
        heading.setAttribute('role', 'presentation');
        heading.textContent = section.label;
        menu.append(heading);
      }
      for (const entry of section.entries) menu.append(entryButton(entry));
    });
    if (menu.parentElement === null) document.body.append(menu);
    menu.hidden = false;
    anchor.setAttribute('aria-expanded', 'true');
    place();
    if (focusFirst) items()[0]?.focus();
  }

  function close(refocus = false): void {
    if (menu.hidden) return;
    menu.hidden = true;
    anchor.setAttribute('aria-expanded', 'false');
    if (refocus) anchor.focus();
  }

  button.addEventListener('click', () => {
    if (menu.hidden) open();
    else close();
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' && menu.hidden) {
      event.preventDefault();
      open();
    }
  });
  menu.addEventListener('keydown', (event) => {
    const list = items();
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const target =
      event.key === 'ArrowDown'
        ? list[(at + 1) % list.length]
        : event.key === 'ArrowUp'
          ? list[(at - 1 + list.length) % list.length]
          : event.key === 'Home'
            ? list[0]
            : event.key === 'End'
              ? list.at(-1)
              : undefined;
    if (target !== undefined) {
      event.preventDefault();
      target.focus();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'Tab') {
      close();
    }
  });
  document.addEventListener('mousedown', (event) => {
    const target = event.target as Node | null;
    if (!menu.hidden && !menu.contains(target) && !anchor.contains(target)) close();
  });
  window.addEventListener('resize', () => {
    close();
  });

  return { button, menu, open, close, isOpen: () => !menu.hidden };
}
