/** Longest stretch of work, in milliseconds, after which the browser gets a turn. */
const STRETCH = 50;
let since = 0;

/**
 * Lets the browser take a turn between two long steps of loading, if the last one was long ago. Until
 * then nothing that waits for the end of a step happens, such as asking the driver for the shaders of
 * what has been built, and the driver has nothing to do.
 */
export async function giveTurn(): Promise<void> {
  if (performance.now() - since < STRETCH) return;
  await new Promise((resolve) => setTimeout(resolve, 0));
  since = performance.now();
}
