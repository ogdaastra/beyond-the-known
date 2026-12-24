/** How long a notice takes to fade. The stylesheets of the pills and the item feed say the same. */
export const FADE_MS = 700;

/** Whether things on screen may move, and not only fade. */
export const mayMove = (node: Element): boolean =>
  !!node.closest("[data-motion='full']") &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Takes a faded notice out of its stack. The others slide into its place. */
export function takeOut(notice: HTMLElement): void {
  const others = [...(notice.parentElement?.children ?? [])].filter((other) => other !== notice);
  const top = (other: Element) => other.getBoundingClientRect().top;
  const before = mayMove(notice) ? others.map(top) : [];
  notice.remove();
  before.forEach((was, i) => {
    const other = others[i];
    const moved = other ? was - top(other) : 0;
    if (moved)
      other?.animate(
        { transform: [`translateY(${String(moved)}px)`, 'translateY(0)'] },
        // On top of any slide that is still going on.
        { duration: 260, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', composite: 'add' },
      );
  });
}
