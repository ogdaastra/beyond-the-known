/**
 * How long a line is, over the ground or through space. `Math.hypot` guards against numbers that are
 * far too large or small to be metres, and takes ten times as long. Thousands are asked for in every
 * frame.
 */
export const flatLength = (x: number, z: number): number => Math.sqrt(x * x + z * z);
export const lengthOf = (x: number, y: number, z: number): number =>
  Math.sqrt(x * x + y * y + z * z);
