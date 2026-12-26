/**
 * How long it takes to stroke an animal, in seconds. The hand and the animal both keep to this, so
 * that it leans into a palm which is really there.
 */
export const PETTING = {
  /** The palm is on it for the first time. */
  touch: 0.62,
  /** From one stroke to the next, and how much of that the palm lies on it. */
  every: 1.06,
  lies: 0.72,
  strokes: 3,
  /** The hand is back where it came from. */
  over: 4.05,
} as const;

/** How firmly the palm lies on it after so many seconds, and how far along its back, both 0 to 1. */
export function stroking(time: number): { readonly press: number; readonly along: number } {
  const { touch, every, lies, strokes } = PETTING;
  const since = time - touch;
  const n = Math.min(strokes - 1, Math.max(0, Math.floor(since / every)));
  const at = (since - n * every) / lies;
  // Before the first one it waits over the brow, and on the way to the next it goes back there.
  if (at < 0) return { press: 0, along: 0 };
  if (at <= 1) return { press: Math.sin(Math.PI * Math.min(1, 0.12 + 0.82 * at)), along: at };
  const free = Math.min(1, ((at - 1) * lies) / (every - lies));
  return { press: 0, along: n < strokes - 1 ? 1 - free * free * (3 - 2 * free) : 1 };
}
