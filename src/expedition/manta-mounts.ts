import { Matrix4, Vector3 } from 'three';
import type { Vec3 } from '../contracts';

/**
 * Where things are fixed in the Manta's cabin. As in its model the nose is along +X and starboard
 * is +Z. On a mount +X is to the right for whoever looks at it, +Y up, and +Z towards them.
 */
export function mount(at: Vec3, normal: Vec3, up: Vec3 = [0, 1, 0]): Matrix4 {
  const z = new Vector3(...normal).normalize();
  const y = new Vector3(...up);
  y.addScaledVector(z, -y.dot(z)).normalize();
  return new Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(...at);
}

/** The shelves on both sides lean in a little. Their tops, `x` ahead, `in_` from the middle of one. */
const LEAN = 0.22;
export const SHELF = { y: 0.14, z: 0.62, thick: 0.08, wide: 0.2, fore: 0.84, aft: -0.16 } as const;
export function onShelf(side: -1 | 1, x: number, out = 0, over = 0): Matrix4 {
  const rise = SHELF.thick / 2 + over;
  const [sin, cos] = [Math.sin(LEAN), Math.cos(LEAN)];
  return mount(
    [x, SHELF.y + rise * cos + out * sin, side * (SHELF.z - rise * sin + out * cos)],
    [0, cos, -side * sin],
    [0, 0, side],
  );
}

/** Foot of the screen, and the way that it leans. */
export const KEYS = mount([0.627, 0.052, 0], [-0.814, 0.581, 0]);

/** The hood over the screen, and the switch on each of its lids, to the right of its middle and up. */
export const HOOD = mount([0.92, 0.337, 0], [0.2, 0.98, 0], [1, 0, 0]);
export const TOGGLES = { lamps: [-0.265, -0.082], canopy: [0.265, -0.082] } as const;
/** A strip before each of them, tipped up at the pilot so that it can be read. */
export const plateOf = ([x, y]: readonly [number, number]): Matrix4 =>
  HOOD.clone()
    .multiply(new Matrix4().makeTranslation(x, y - 0.037, 0.012))
    .multiply(new Matrix4().makeRotationX(1));
/** The keys at the foot of the screen: how far the first one is to the side, and all of them down. */
export const KEY = { first: -0.186, every: 0.062, y: -0.007, z: 0.012 } as const;
/** The ones that go down under a finger, by the action that they are for. */
export const PRESSED = { scan: 1, quiet: 6 } as const;

export interface Dial {
  readonly face: 'depth' | 'speed' | 'swell' | 'cell';
  readonly at: Matrix4;
  readonly radius: number;
}
const dial = (face: Dial['face'], side: -1 | 1, small: boolean): Dial => {
  const at: Vec3 = small ? [0.55, 0.24, side * 0.575] : [0.705, 0.288, side * 0.54];
  // They face the pilot.
  return {
    face,
    radius: small ? 0.036 : 0.06,
    at: mount(at, [0.16 - at[0], 0.62 - at[1], -at[2]]),
  };
};
/** What stands beside the screen: to port what the sea does, to starboard what the craft does. */
export const DIALS: readonly Dial[] = [
  dial('depth', -1, false),
  dial('speed', -1, true),
  dial('swell', 1, false),
  dial('cell', 1, true),
];

/** The middle of the compass in its bowl on the hood, and how large its card is. */
export const COMPASS = { at: [0.79, 0.389, 0] as Vec3, bowl: 0.039, card: 0.03, tall: 0.024 };
