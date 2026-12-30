import type { BufferGeometry } from 'three';
import type { DiscoveryId, EntityId } from './ids';
import type { Vec3 } from './math';

/**
 * A gentle animal that is large enough to carry somebody. It knows nothing about them. Its body at
 * rest has its nose at the largest z and its back up, in metres.
 */
export interface Mount {
  /** Its kind, as the content calls it. There may be several of a kind. */
  readonly kind: EntityId;
  /** What a scan of it tells, if anything. */
  readonly find: DiscoveryId | null;
  /** Metres from the explorer to the nearest part of it, or Infinity while nobody can get on. */
  readonly far: number;
  /** The skin at rest. The `limb` of a point is more than 0 on anything that moves by itself. */
  skin(): BufferGeometry;
  /** Where there is something to hold on to: from z, back to z, and so far to either side. */
  readonly back: {
    readonly fore: number;
    readonly aft: number;
    readonly wide: number;
  };
  /** How the names of its sounds begin. Whoever holds on to it feels them. */
  readonly voices: readonly string[];
  /** Where air comes out of its body, at rest. Whoever holds on to it can breathe that. */
  readonly air?: readonly Vec3[];
  /**
   * It goes where they want it to, and has moved by the time that this returns. `look` is where their
   * eyes point, and the others are how far they lean, from -1 to 1.
   */
  rein?(eye: Vec3, look: Vec3, ahead: number, left: number, dt: number): void;
  /** Something out there goes for whoever it has on its back, and gets nowhere. */
  readonly ward?: (from: Vec3) => void;
  /** Radians through its stroke. */
  readonly beat: number;
  /** Where a point of the body at rest is now, in the world. */
  place(x: number, y: number, z: number, out: [number, number, number]): void;
  /**
   * Its body is solid. For something round that is `room` metres thick to every side of `at`, and has
   * got into it, this fills in the shortest way out, in metres. False for anybody who is clear of it.
   */
  fends?(at: Vec3, room: number, out: [number, number, number]): boolean;
}
