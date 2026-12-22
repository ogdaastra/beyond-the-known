import type { Vec3 } from '../contracts';

/** What the field kit lends a page that somebody else draws. */
export interface PageHost {
  readonly eye: Vec3;
  readonly yaw: number;
  redraw(): void;
  say(text: string, cue?: string): void;
  /** Close the kit first. The action runs once the game is going again. */
  leave(action: () => void): void;
}
export interface KitPage {
  nodes(host: PageHost): Node[];
}

/** Small pieces that every page of the field kit is made of. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) if (child) node.append(child);
  return node;
}

/** `key` is how the keyboard finds its place again after the page is drawn anew. */
export function button(text: string, run: () => void, key?: string): HTMLButtonElement {
  const control = el('button', '', text);
  control.type = 'button';
  control.onclick = run;
  if (key) control.dataset['key'] = key;
  return control;
}
