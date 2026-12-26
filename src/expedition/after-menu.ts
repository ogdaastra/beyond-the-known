import { MENU } from '../core';

/**
 * Runs `action` now, or once the open menu is closed. A menu opened over a pause that something
 * else began leaves the game paused when it closes, so whoever began it has to end it.
 */
export function afterMenu(root: HTMLElement, action: () => void): void {
  const menu = root.querySelector(MENU);
  if (!menu) action();
  else
    menu.addEventListener(
      'close',
      () => {
        afterMenu(root, action);
      },
      { once: true },
    );
}
