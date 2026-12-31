/**
 * Gives the focus back to where it was when the window or the tab of the page comes to the front
 * again (B-541). VS Code then focuses the frame of the page, and the browser takes the focus off
 * the element inside that had it, so that the cursor is gone and what is typed goes nowhere.
 */
export function keepFocus(window: Window): void {
  const { document } = window;
  let last: HTMLElement | undefined;
  document.addEventListener(
    'focusin',
    ({ target }) => {
      if (target instanceof HTMLElement && target !== document.body) last = target;
    },
    true,
  );
  // A press beside every control takes the focus away on purpose.
  document.addEventListener(
    'pointerdown',
    () => {
      last = undefined;
    },
    true,
  );
  window.addEventListener('focus', () => {
    // After the frame has settled, and after a press that brought the window to the front.
    setTimeout(() => {
      const { activeElement } = document;
      if (activeElement !== null && activeElement !== document.body) return;
      if (last?.isConnected === true) last.focus({ preventScroll: true });
    }, 0);
  });
}
