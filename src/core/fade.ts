/** How long a notice takes to fade. The stylesheets of the pills and the item feed say the same. */
export const FADE_MS = 700;

/** Settings can give somebody longer to read what comes up by itself. This is how many times as long. */
export const linger = (node: Element): number =>
  Number(getComputedStyle(node).getPropertyValue('--linger')) || 1;

/** Whether things on screen may move, and not only fade. */
export const mayMove = (node: Element): boolean =>
  !!node.closest("[data-motion='full']") &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How long a dialog takes to go from view. src/ui/motion.css has nothing that takes longer. */
const GOING_MS = 220;

/**
 * Shuts a dialog. From then on it is in nobody's way, but it may still be going from view, so what
 * is on it is only tidied away after that. Call what comes back to tidy it away now, such as
 * before it opens again.
 */
export function shut(dialog: HTMLDialogElement, tidy: () => void, going = GOING_MS): () => void {
  const moves = mayMove(dialog);
  dialog.close();
  let timer = 0;
  let left = true;
  const finish = () => {
    if (!left) return;
    left = false;
    window.clearTimeout(timer);
    tidy();
  };
  if (moves) timer = window.setTimeout(finish, going);
  else finish();
  return finish;
}

/**
 * Lets a dialog grow or shrink to what is put on it, from whatever size it has at that moment. Call
 * what comes back before a change. What is on `page` has its lines where they belong from the
 * start, and is uncovered.
 */
export function follows(dialog: HTMLDialogElement, page?: HTMLElement): () => void {
  let going: Animation[] = [];
  let was: readonly string[] | null = null;
  const size = () => [dialog.offsetWidth, dialog.offsetHeight].map((v) => `${String(v)}px`);
  const grow = () => {
    const [width = '', height = ''] = was ?? [];
    was = null;
    for (const one of going) one.cancel();
    going = [];
    if (!dialog.open) return;
    const [wide = '', high = ''] = size();
    if (wide === width && high === height) return;
    const lines = `${String(page?.offsetWidth ?? 0)}px`;
    const way = { duration: 260, easing: 'cubic-bezier(0.645, 0.045, 0.355, 1)' };
    const clip = 'clip';
    going = [
      dialog.animate({ width: [width, wide], height: [height, high], overflow: [clip, clip] }, way),
    ];
    if (page && !page.hidden) going.push(page.animate({ minWidth: [lines, lines] }, way));
  };
  return () => {
    if (was || !dialog.open || !mayMove(dialog)) return;
    was = size();
    // Everything that is changed now, in however many steps, is one change.
    queueMicrotask(grow);
  };
}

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
