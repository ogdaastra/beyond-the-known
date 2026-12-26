import type { Vec3 } from '../contracts';
import { lumpOf } from './horizon-decor';
import {
  doors,
  fixtures,
  place,
  pool,
  sail,
  seams,
  solids,
  spots,
  type FixtureName,
} from './horizon-plan';
import type { DoorName } from './horizon-view';
import type { Fixture } from './moving-room';

/** The stage that brings each thing aboard. Before it there is nothing there to use. */
const from: Readonly<Record<FixtureName, number>> = {
  ...{ wheel: 1, hatch: 1, overboard: 1 },
  ...{ helm: 2, course: 2, board: 2, ladder: 2, hold: 2, bunk: 2 },
  ...{ anchor: 3, dive: 3, craft: 3, drive: 3, pumps: 3, house: 3, bay: 3, stop: 3, cradle: 3 },
  ...{ chart: 4, galley: 4, music: 4, desk: 4, laboratory: 4, bench: 4, maker: 4 },
};
export const aboardFrom = (name: string): number =>
  (from as Readonly<Record<string, number>>)[name] ?? 1;

const at = ([x, y, z]: Vec3, half: Vec3, name: string): Fixture => ({
  ...{ at: place([x, y, z]), name },
  half: [half[2], half[1], half[0]],
});

/** Over the side rail of the pool, where an arm reaches the lockers of whatever is held there. */
const locker = at([-12.6, 0, pool.half + 0.16], [0.5, 0.45, 0.05], 'locker');
/** Each seam, proud of the lining, so that a look meets it before the wall. */
const cracks = seams.map(({ at: [x, y, z] }, i) =>
  at([x, y, z - Math.sign(z) * 0.06], [0.42, 0.42, 0.08], `seam_${String(i)}`),
);
/** What stands in each place that somebody can fill: something to walk round, or a bare patch. */
const stands = {
  floor: { full: [0.32, 0.45, 0.32], bare: [0.4, 0.03, 0.4] },
  top: { full: [0.26, 0.2, 0.26], bare: [0.3, 0.05, 0.3] },
  wall: { full: [0.45, 0.35, 0.06], bare: [0.45, 0.35, 0.03] },
} as const;

/** Everything in her that stops a body or answers to a look, with what somebody has put up. */
export const furnished = (decor: readonly (string | null)[]): readonly Fixture[] => [
  ...solids,
  ...fixtures,
  locker,
  ...cracks,
  ...spots.map(({ at: [x, y, z], turn, stand }, i): Fixture => {
    const [long, tall, wide] = stands[stand][decor[i] ? 'full' : 'bare'];
    // What stands on the floor is walked round, and is not always quite where the place is.
    const lump = lumpOf(i, decor[i] ?? '');
    if (lump) {
      const [along, across] = lump.half;
      return at([lump.at[0], y + tall, lump.at[2]], [along, tall, across], `spot_${String(i)}`);
    }
    // A picture on the bulkhead lies across her, and not along her.
    const across = Math.abs(Math.sin(turn)) > 0.7 && stand === 'wall';
    const up = stand === 'wall' ? y : y + tall;
    const half: Vec3 = across ? [wide, tall, long] : [long, tall, wide];
    return at([x, up, z], half, `spot_${String(i)}`);
  }),
];

/** Doors that open for whoever comes near: the middle of each on her floor. */
export const doorways: readonly { readonly name: DoorName; readonly at: Vec3 }[] = [
  ...(
    [
      ['saloon', 9.35],
      ['passage', 3.25],
      ['bay', -7.55],
      ['engines', -14.75],
    ] as const
  ).map(([name, x]) => ({ name, at: place([x, 0, 0]) })),
  ...(['workshop', 'stores', 'quarters', 'laboratory'] as const).map((name) => {
    const side = name === 'stores' || name === 'laboratory' ? 1 : -1;
    return { name, at: place([(doors[name][0] + doors[name][1]) / 2, 0, 0.91 * side]) };
  }),
];
/** The door of the sail, on deck. */
export const SAIL_DOOR = place([sail.aft, 0, 0]);
