/** Metres of an arm. From there on a sound is as it is anywhere, and nearer than that it is close. */
export const REACH = 1;

/**
 * What a head does to a sound because it is close to it, beyond what it does to the same sound from a
 * metre away. Decibels at an ear, by how far off the sound is and by the angle between it and that ear, for
 * what is low and for what is high. It is worked out for a ball of 8.75 cm (Duda and Martens, 1998).
 */
const FAR = [0.12, 0.18, 0.25, 0.35, 0.5, 0.7, 1] as const;
const LOW = [
  [13.8, 6.7, 0.5, -3.2, -5.3, -6.4, -6.7],
  [6.8, 4.7, 1.1, -1.5, -3.2, -4.1, -4.4],
  [4.1, 3.1, 1, -0.8, -2.1, -2.8, -3],
  [2.4, 1.9, 0.8, -0.4, -1.2, -1.7, -1.9],
  [1.3, 1, 0.5, -0.2, -0.7, -0.9, -1],
  [0.5, 0.4, 0.2, -0.1, -0.3, -0.4, -0.5],
  [0, 0, 0, 0, 0, 0, 0],
] as const;
const HIGH = [
  [10.4, 3.8, -3.3, -7.9, -9.6, -9.8, -9.8],
  [4.9, 2.9, -1, -4.3, -5.8, -6, -6],
  [2.9, 2, -0.3, -2.6, -3.8, -4, -4],
  [1.7, 1.2, 0, -1.5, -2.3, -2.5, -2.5],
  [0.9, 0.7, 0, -0.8, -1.2, -1.3, -1.3],
  [0.4, 0.3, 0, -0.3, -0.5, -0.6, -0.6],
  [0, 0, 0, 0, 0, 0, 0],
] as const;
/** Hertz between the two. */
export const PARTS = 1500;
/** A ball has no ears, no neck and no hair, so a little more than that is what sounds right. */
const MORE = 1.5;
/** No ear gets more than this, or something small in the hand would be the loudest thing in the world. */
const MOST = 8;
/** Right in front of a face both ears lie in the shade, but nothing that close is ever quiet. */
const LIFT = 4;
/** Warmth that anything has when it is as close as lips to an ear, and hertz under which it is. */
const WARM = 3;
export const WARMTH = 190;
/** How much of the room is left round something that close. */
const DRY = 0.3;

const { acos, max, min, PI } = Math;

/** Decibels at one ear for what is low, and for what is high. */
export interface Close {
  readonly low: number;
  readonly high: number;
}

/** From 0 at arm's length to 1 at the ear, with no corner at either end. */
export function nearness(far: number): number {
  const t = max(0, min(1, (REACH - far) / (REACH - 0.15)));
  return t * t * (3 - 2 * t);
}

/** `toward` is the cosine between the way to the sound and the way to this ear. */
export function closeness(far: number, toward: number): Close {
  if (far >= REACH) return { low: 0, high: 0 };
  const at = max(FAR[0], far);
  let row = 0;
  while (row < FAR.length - 2 && at > (FAR[row + 1] ?? 1)) row++;
  const [from, to] = [FAR[row] ?? 0, FAR[row + 1] ?? 1];
  const down = (at - from) / (to - from);
  const angle = (acos(max(-1, min(1, toward))) / PI) * 6;
  const column = min(5, Math.floor(angle));
  const along = angle - column;
  const lift = LIFT * nearness(far);
  const read = (table: typeof LOW | typeof HIGH) => {
    const cell = (r: number, c: number) => table[r]?.[c] ?? 0;
    const line = (r: number) => cell(r, column) * (1 - along) + cell(r, column + 1) * along;
    return min(MOST, lift + MORE * (line(row) * (1 - down) + line(row + 1) * down));
  };
  return { low: read(LOW), high: read(HIGH) };
}

/** Decibels of warmth, in both ears. */
export const warmth = (far: number): number => WARM * nearness(far);

/** What is left of the echo of something so far off. Further away than an arm that is all of it. */
export const dryness = (far: number): number => 1 - (1 - DRY) * nearness(far);
