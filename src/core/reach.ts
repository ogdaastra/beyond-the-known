/** Something a little to the side is further off than something straight ahead. */
const ASIDE = 2.6;

export type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** How far it is from one box to another in a direction, or null when it does not lie that way. */
export function reach(from: Box, to: Box, [x, y]: readonly [number, number]): number | null {
  const middle = (box: Box) => [(box.left + box.right) / 2, (box.top + box.bottom) / 2] as const;
  const [[fx, fy], [tx, ty]] = [middle(from), middle(to)];
  const on = (tx - fx) * x + (ty - fy) * y;
  const gap = x
    ? x > 0
      ? to.left - from.right
      : from.left - to.right
    : y > 0
      ? to.top - from.bottom
      : from.top - to.bottom;
  // Neighbours may overlap by a hair, on a sheet that is seen at an angle.
  const size = x ? from.right - from.left : from.bottom - from.top;
  if (on <= 1 || gap < -size / 2) return null;
  const [low, high, a, b] = x
    ? [from.top, from.bottom, to.top, to.bottom]
    : [from.left, from.right, to.left, to.right];
  const aside = Math.max(0, a - high, low - b);
  const off = x ? Math.abs(ty - fy) : Math.abs(tx - fx);
  return Math.max(0, gap) + aside * ASIDE + off * 0.12;
}

/**
 * Measure what is on a menu as it lies flat. One that stands in the world is tilted in the window,
 * and most of all while the arm still brings it up: what is right of something there may be under it
 * or past the edge. Up, down, left and right are those of the sheet, however it is seen.
 */
export function lying<T>({ style }: HTMLElement, measure: () => T): T {
  const { transform } = style;
  if (!transform) return measure();
  style.transform = 'none';
  try {
    return measure();
  } finally {
    style.transform = transform;
  }
}
