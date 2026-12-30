import type { Grasp, Vec3 } from '../contracts';
import { facing } from '../core/grasps';
import { WHEEL, wheelAt } from './cabin-plug';
import { HOOP } from './chime-swing';
import { chargerAt } from './charger-model';
import { greensAt } from './habitat-furniture';
import { DOOR_HALF } from './habitat-shapes';

/** What a hand does with something at home, and where. That is in the frame of the piece itself. */
export type Hold = Omit<Grasp, 'at'> & {
  readonly to: Vec3;
  /** Out of it, towards whoever uses it, and up on it or along its bar. */
  readonly out: Vec3;
  readonly up?: Vec3;
};

const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const nearest = (list: readonly number[], x: number) =>
  list.reduce((best, one) => (Math.abs(one - x) < Math.abs(best - x) ? one : best));
const UP: Vec3 = [0, 1, 0];
const FRONT: Vec3 = [1, 0, 0];

/** Two fingers in the leaves nearest to where they look. */
const plucks = (beds: readonly Vec3[], spot: Vec3, eye: Vec3): Hold => {
  const way = (to: Vec3) => {
    const [x, y, z] = [to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]];
    const far = Math.hypot(x, y, z) || 1;
    return [x / far, y / far, z / far] as const;
  };
  const [lx, ly, lz] = way(spot);
  const off = (at: Vec3) => {
    const [x, y, z] = way([at[0], at[1] + 0.1, at[2]]);
    return Math.hypot(x - lx, y - ly, z - lz);
  };
  const [x, high, across] = beds.reduce((best, one) => (off(one) < off(best) ? one : best));
  return { way: 'pinch', to: [x + 0.06, high + 0.1, across], out: [0.8, 0.6, 0], pulls: 0.09 };
};

/** By the shape of the piece. `spot` is where they look at it, and `eye` where they stand. */
const holds: Readonly<Record<string, (spot: Vec3, eye: Vec3, busy: boolean) => Hold>> = {
  // By the handle of the door that they stand in front of.
  locker: ([, , z]) => ({
    ...{ way: 'grip', thick: 0.0115, holds: 0.55 },
    ...{ to: [0.24, 1.25, nearest([-0.52, 0, 0.52], z) + 0.15], out: FRONT },
  }),
  // The wheel that brings the microscope into focus, on the side that they come from.
  lab: (_spot, [, , z]) => {
    const side = z < 0 ? -1 : 1;
    const to: Vec3 = [-0.115, 1.04, side * 0.062];
    return { way: 'pinch', turns: 0.9, holds: 0.5, to, out: [0.55, 0.15, side * 0.8] };
  },
  // The kettle, by its handle.
  galley: () => ({
    ...{ way: 'grip', thick: 0.012, holds: 0.5 },
    ...{ to: [-0.05, 1.185, 0.52], out: [0.35, 0.94, 0], up: [0, 0, 1] },
  }),
  // The rim of the table, where they stand.
  holo: (_spot, [x, , z]) => {
    const far = Math.hypot(x, z) || 1;
    return { way: 'press', to: [(0.42 * x) / far, 0.755, (0.42 * z) / far], out: UP };
  },
  // A palm that smooths the sheet.
  chart: ([x, , z], eye) => ({
    ...{ way: 'lay', strokes: 0.1, holds: 0.55, out: UP },
    ...{ to: [clamp(x, -0.2, 0.2), 0.778, clamp(z, -0.4, 0.4)], up: [-eye[0], 0, -eye[2]] },
  }),
  // The knob on the pole, under the shade.
  lamp: (_spot, [x, , z]) => ({
    ...{ way: 'pinch', turns: 1.1, holds: 0.45 },
    ...{ to: [0, 1.25, 0], out: [x, 0, z] },
  }),
  // Not on it: a hand held out over the glow.
  hearth: (_spot, [x, , z]) => ({
    ...{ way: 'lay', holds: 1.3, to: [0.25 * Math.sign(x), 1.02, 0.1 * Math.sign(z)] },
    ...{ out: [0.3 * x, 1, 0.3 * z], up: [-x, 0, -z] },
  }),
  // Two fingers of food at the top of the tank, or a knock on its glass.
  tank: ([x, y, z], _eye, fed) =>
    fed
      ? { way: 'tap', to: [x, clamp(y, 0.8, 1.55), clamp(z, -0.6, 0.6)], out: FRONT }
      : { way: 'lay', to: [x, clamp(y, 0.8, 1.5), clamp(z, -0.6, 0.6)], out: FRONT, holds: 0.5 },
  // Is the soil dry?
  pot: (_spot, [x, , z]) => {
    const far = Math.hypot(x, z) || 1;
    const to: Vec3 = [(0.09 * x) / far, 0.31, (0.09 * z) / far];
    return { way: 'pinch', to, out: [(0.5 * x) / far, 1, (0.5 * z) / far], holds: 0.4 };
  },
  // A palm on whatever lies in it, or two hands' work that begins there.
  nest: (_spot, [x, , z]) => {
    const far = Math.hypot(x, z) || 1;
    const out: Vec3 = [(0.62 * x) / far, 0.78, (0.62 * z) / far];
    const to: Vec3 = [(0.082 * x) / far, 0.985, (0.082 * z) / far];
    return { way: 'lay', holds: 1.2, to, out, up: [-x, 0.5 * far, -z] };
  },
  planter: (spot, eye) =>
    plucks(
      [-0.5, -0.2, 0.2, 0.5].map((z): Vec3 => [0.05, 0.82, z]),
      spot,
      eye,
    ),
  garden: (spot, eye) =>
    plucks(
      greensAt.map(({ at: [x, y, z] }): Vec3 => [x, y, z]),
      spot,
      eye,
    ),
  bunk: ([, , z]) => ({
    ...{ way: 'lay', holds: 0.45, to: [0.1, 0.6, clamp(z, -0.6, 0.6)], out: UP, up: [-1, 0, 0] },
  }),
  // The wheel of the hatch, by its rim.
  dock: (_spot, [, , z]) => {
    const side = z < 0 ? -1 : 1;
    return { way: 'grip', holds: 0.5, to: [1.34, 0.62, side * 0.13], out: [-1, 0, 0] };
  },
  // The wheel over the drain, by its rim.
  plug: (_spot, [, , z]) => ({
    ...{ way: 'grip', turns: 0.9, holds: 0.6, thick: 0.016 },
    to: [
      wheelAt[0] + 0.012,
      wheelAt[1] + WHEEL * 0.8,
      wheelAt[2] + (z < wheelAt[2] ? -1 : 1) * WHEEL * 0.6,
    ],
    out: [1, 0.2, 0],
  }),
  // Along the pipes.
  chime: (_spot, [x, , z]) => {
    const [hx, hy, hz] = HOOP.at;
    const far = Math.hypot(x - hx, z - hz) || 1;
    const [dx, dz] = [(x - hx) / far, (z - hz) / far];
    return {
      ...{ way: 'lay', strokes: 0.16, holds: 0.5, out: [dx, 0, dz], up: [-dz, 0.15, dx] },
      to: [
        hx + dx * (HOOP.out + 0.02) + dz * 0.08,
        hy - 0.3,
        hz + dz * (HOOP.out + 0.02) - dx * 0.08,
      ],
    };
  },
  // The lit bar over the reels.
  tape: () => ({ way: 'press', to: [0.219, 0.485, 0], out: [0.9, 0.4, 0] }),
  // A battery by its cap.
  charger: ([, , z]) => ({
    ...{ way: 'pinch', holds: 0.35, pulls: 0.03, out: [0.85, 0.5, 0] },
    to: [0.1, chargerAt.up + 0.13, clamp(z, -0.13, 0.13)],
  }),
};

export const holdOf = (shape: string, spot: Vec3, eye: Vec3, fed: boolean): Hold | null =>
  holds[shape]?.(spot, eye, fed) ?? null;

/** The bar on a leaf of an airlock door at `x` that is `open` from 0 to 1, seen from `eye`. */
export function doorHold(x: number, open: number, eye: Vec3): Hold {
  const side = eye[2] < 0 ? -1 : 1;
  const face = eye[0] < x ? -1 : 1;
  const shown = 1 - 0.93 * open * open * (3 - 2 * open);
  return {
    ...{ way: 'grip', thick: 0.022, holds: 0.5, out: [face, 0, 0] },
    to: [x + face * 0.066, 1.02, side * (DOOR_HALF - BAR * shown)],
  };
}
/** From the frame that a leaf slides into to the bar on it. */
const BAR = DOOR_HALF - 0.18;

export const placeOf = ({ to, out, up }: Hold) => facing(to, out, up);
