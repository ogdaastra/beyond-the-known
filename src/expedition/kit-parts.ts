import type { InputAction, Vec3 } from '../contracts';
import { mayMove } from '../core';
import { el } from './el';

/** What the field kit lends a page that somebody else draws. */
export interface PageHost {
  readonly eye: Vec3;
  readonly yaw: number;
  redraw(): void;
  /** The name of the key or button for something, for a sentence. */
  press(action: InputAction): string;
  say(text: string, cue?: string): void;
  /** Close the kit first. The action runs once the game is going again. */
  leave(action: () => void): void;
}
export interface KitPage {
  nodes(host: PageHost): Node[];
  /** Once a frame while it is open, for a page with something on it that changes by itself. */
  tick?(): void;
}

/** `key` is how the keyboard finds its place again after the page is drawn anew. */
export function button(text: string, run: () => void, key?: string): HTMLButtonElement {
  const control = el('button', '', text);
  control.type = 'button';
  control.onclick = run;
  if (key) control.dataset['key'] = key;
  return control;
}

/**
 * What was chosen has a head and a foot that stay where they are, and only what is said about it
 * between them scrolls. The pages only say what there is, in order.
 */
export function settle(page: HTMLElement): void {
  const panel = page.matches('.kit-detail') ? page : page.querySelector('.kit-detail');
  if (!panel) return;
  const parts = [...panel.children];
  const head = parts.findIndex((part) => part.classList.contains('kit-title'));
  const foot = parts.findIndex((part) => part.classList.contains('kit-actions'));
  const words = parts.slice(head + 1, foot < 0 ? undefined : foot);
  panel.replaceChildren(
    ...parts.slice(0, head + 1),
    el('div', 'kit-words', ...words),
    ...(foot < 0 ? [] : [el('div', 'kit-foot', ...parts.slice(foot))]),
  );
  // Something else was chosen: its picture comes up out of the sheet, and what is said about it.
  const name = panel.querySelector('h3')?.textContent ?? '';
  const other = page.dataset['about'] !== name;
  page.dataset['about'] = name;
  if (!other || !mayMove(page)) return;
  const way = { duration: 220, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)' };
  // Fading the picture as well would press it flat for as long as that takes.
  panel
    .querySelector('.kit-title > :first-child')
    ?.animate({ translate: ['0 0.5em', '0 0'], scale: ['0.88', '1'] }, way);
  panel.querySelector('.kit-words')?.animate({ opacity: [0, 1], translate: ['0 0.4em', '0'] }, way);
}
