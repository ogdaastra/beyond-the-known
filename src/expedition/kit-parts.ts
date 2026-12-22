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
