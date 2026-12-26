import type { Smith } from './smith';

/** How each thing is made, by the name of its item, and its longest side in metres. */
export type Models = Readonly<
  Record<string, readonly [size: number, build: (s: Smith) => unknown]>
>;
