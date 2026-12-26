/** An element, its class and what goes in it. Anything falsy is left out. */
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

/** A nickname with the scientific name under it, the same wherever a living thing is told about. */
export const named = (nickname: string, species: string | undefined): (Node | string)[] =>
  species ? [nickname, el('em', 'species', species)] : [nickname];
