import type { Vector3 } from 'three';
import type { ItemAmount } from '../contracts';
import type { Inventory } from './inventory';

/** Something in the world that the arms of a machine can take, whole or a piece at a time. */
export interface Prize {
  readonly key: string;
  readonly name: string;
  /** The claw takes it as it lies, with nothing to cut. */
  readonly loose: boolean;
  /** Pieces that are still in it. 0 for something that comes away in one. */
  readonly left: number;
  /** Seconds that somebody with the right tool would need for one piece of it, by hand. */
  readonly seconds: number;
  /** No tool that anybody can carry gets through it. */
  readonly great: boolean;
  /** Why it cannot be had now, or null. */
  readonly shut: string | null;
  /** The colour of whatever comes loose, and the shape when that is a great block. */
  readonly tint: number;
  readonly model: string;
  readonly yields: readonly ItemAmount[];
  /** Metres that it reaches out from the point given by `at`. */
  readonly size: number;
  /** Where the tool belongs with this share of the piece cut, seen from where the work is done. */
  at(share: number, from: Vector3, into: Vector3): Vector3;
  /**
   * A piece has come away. What it is worth is left to whoever took it, and `hold` is only told of
   * plans that were read with it. False when somebody else was first.
   */
  take(hold: Inventory): boolean;
}

/** The one of these points that somebody looks at: nearest to the line of the look, within reach. */
export function lookedAt<T>(
  eye: Vector3,
  look: Vector3,
  metres: number,
  things: Iterable<{ readonly at: Vector3; readonly size: number; readonly thing: T }>,
): { readonly thing: T; readonly far: number; readonly off: number } | null {
  let best: { thing: T; far: number; off: number } | null = null;
  for (const { at, size, thing } of things) {
    const [x, y, z] = [at.x - eye.x, at.y - eye.y, at.z - eye.z];
    const far = Math.hypot(x, y, z);
    if (far - size > metres) continue;
    const along = x * look.x + y * look.y + z * look.z;
    if (along <= 0) continue;
    // Something big is looked at wherever the look goes through it.
    const off = Math.max(0, Math.sqrt(Math.max(0, far * far - along * along)) - size) / far;
    if (off > 0.16 || (best && off > best.off - 1e-6 && (off > best.off + 1e-6 || far >= best.far)))
      continue;
    best = { thing, far, off };
  }
  return best;
}
