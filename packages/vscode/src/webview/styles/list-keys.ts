/**
 * The keys of a list that opens under a button, such as the colors of a property or the values of a
 * text: the arrows, Home and End move, a letter goes to the next option that starts with it, and
 * Tab and Escape close the list.
 */
export function listKeys(
  event: KeyboardEvent,
  entries: readonly HTMLElement[],
  close: () => void,
): void {
  const at = entries.findIndex((entry) => entry === document.activeElement);
  const go = (index: number): void => {
    event.preventDefault();
    entries[(index + entries.length) % entries.length]?.focus();
  };
  if (event.key === 'ArrowDown') go(at + 1);
  else if (event.key === 'ArrowUp') go(at - 1);
  else if (event.key === 'Home') go(0);
  else if (event.key === 'End') go(entries.length - 1);
  else if (event.key === 'Tab') close();
  else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    close();
  } else if (/^[a-z0-9]$/i.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const letter = event.key.toLowerCase();
    const next = [...entries.slice(at + 1), ...entries.slice(0, at + 1)].find(
      (entry) =>
        entry.getAttribute('role') === 'option' &&
        entry.textContent.trim().toLowerCase().startsWith(letter),
    );
    if (next !== undefined) go(entries.indexOf(next));
  }
}
