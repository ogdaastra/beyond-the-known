import type { BufferGeometry } from 'three';
import {
  Carver,
  blend,
  dice,
  dim,
  lerp,
  lumps,
  shade,
  smooth,
  tipped,
  TAU,
  type Paint,
  type Placing,
  type Shade,
  type Spot,
  type Triple,
} from './carve';
import type { DepositModel } from './deposit-models';

/**
 * What one comes past on dry land, far from everything that was built: stones with a hollow in them,
 * and the shells of large animals from when all of this was sea bed. All of it stands in metres,
 * with the ground at 0.
 */
const { cos, sin, sqrt, exp, PI, max } = Math;

/** Rock of the land, in beds, with dust on top of it. */
const bedded =
  (seed: number): Paint =>
  ({ x, y, z, up, rise }) => {
    const wave = 0.1 * lumps(x * 0.9, seed, z * 0.9);
    const line = lumps(seed, (y + wave) * 7, 3) + 0.5 * lumps(seed, (y + wave) * 23, 6);
    const stone = blend(shade(0x4a3427), shade(0x9a7350), 0.5 + 0.8 * line);
    return blend(dim(stone, 0.86 + 0.2 * rise), shade(0xb59468), 0.6 * smooth(up, 0.55, 1));
  };
function pebbles(c: Carver, count: number, wide: number, seed: number): void {
  const roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const [a, r] = [roll(0, TAU), wide * sqrt(roll(0.5, 1))];
    const s = roll(0.05, 0.1) + 0.14 * roll() ** 4;
    c.rock(bedded(seed + i), {
      at: [cos(a) * r, s * 0.15, sin(a) * r * 0.8],
      size: [s * roll(1, 1.5), s * 0.7, s],
      turn: [roll(-0.3, 0.3), roll(0, TAU), roll(-0.3, 0.3)],
      ...{ seed: seed * 19 + i, detail: 2 },
    });
  }
}

const [rind, crust, milk, deep, tips] = [
  shade(0x5d4634, 0.1),
  shade(0x9c7f5e, 0.14),
  shade(0xe9dccb, 0.5),
  shade(0x7c3f63, 0.85),
  shade(0xe7b7cf, 1),
];
/** The skin of a round stone, pitted where the softer grains have gone. */
const pitted =
  (seed: number) =>
  ({ x, y, z, up }: Spot): Shade => {
    const pits = smooth(lumps(x * 9, y * 9 + seed, z * 9), 0.1, 0.4);
    return blend(blend(crust, rind, 0.3 + 0.7 * pits), shade(0xb59468), 0.4 * smooth(up, 0.6, 1));
  };
/**
 * Half of a round stone that was hollow. It lies open along +Y. The wall shows the coats that grew
 * inwards one after the other, and the last of them ends in points.
 */
function opened(c: Carver, half: number, seed: number, placing: Placing): void {
  const roll = dice(seed);
  c.group(placing, () => {
    const inside = 0.72;
    c.turned(
      (spot) => {
        if (spot.u > 0.56) return pitted(seed)(spot);
        const out = sqrt(spot.x ** 2 + spot.y ** 2 + spot.z ** 2) / half;
        const coat = 0.5 + 0.5 * sin(out * 70 + 2 * lumps(spot.x * 3, seed, spot.z * 3));
        const wall = blend(blend(milk, shade(0xb5774f, 0.4), coat), deep, smooth(out, 0.84, 0.7));
        return blend(wall, rind, smooth(out, 0.93, 1));
      },
      [
        [-inside * half, 0.004],
        [-inside * half * 0.86, inside * half * 0.5],
        [-inside * half * 0.4, inside * half * 0.92],
        [-0.03 * half, inside * half],
        [0.02 * half, half * 0.9],
        [-0.05 * half, half * 1.02],
        [-half * 0.55, half * 0.86],
        [-half * 0.88, half * 0.5],
        [-half, 0.004],
      ],
      34,
      { steps: 30, uneven: 0.13 },
    );
    const paint: Paint = ({ u }) => blend(deep, tips, smooth(u, 0.25, 1));
    for (let i = 0; i < 64; i++) {
      // They stand on the wall and all point into the middle.
      const [round, down] = [roll(0, TAU), Math.acos(1 - roll(0.02, 0.96))];
      const [level, low] = [sin(down), -cos(down)];
      const r = inside * half * 1.03;
      const long = half * roll(0.14, 0.36) * (1.1 - 0.5 * level);
      c.crystal(paint, {
        at: [cos(round) * level * r, low * r, sin(round) * level * r],
        turn: tipped(round + PI, down + roll(-0.2, 0.2), roll(0, TAU)),
        half: half * roll(0.04, 0.095),
        tall: long,
        ...{ seed: seed * 60 + i, point: roll(0.8, 1.1), flat: roll(0.75, 1) },
      });
    }
  });
}
function whole(c: Carver, half: number, seed: number, at: Triple): void {
  c.rock(pitted(seed), {
    ...{ at, size: [half, half * 0.9, half * 0.96], seed },
    ...{ cuts: 0, lump: 0.09, rough: 0.05, detail: half > 0.5 ? 4 : 3 },
  });
}
function splitStone(): BufferGeometry {
  const c = new Carver();
  opened(c, 0.92, 11, { at: [-0.62, 0.7, 0.1], turn: tipped(1.9, 0.95) });
  opened(c, 0.88, 11, { at: [1.05, 0.68, 0.5], turn: tipped(2.6, 0.42, 1.2) });
  whole(c, 0.42, 5, [0.5, 0.26, -1.05]);
  whole(c, 0.24, 8, [-1.65, 0.12, 0.95]);
  pebbles(c, 22, 2.1, 13);
  return c.build(0.22, 0.4);
}
function stoneClutch(): BufferGeometry {
  const c = new Carver();
  whole(c, 0.98, 21, [-0.75, 0.55, -0.35]);
  whole(c, 0.6, 23, [0.72, 0.36, -0.8]);
  opened(c, 0.66, 27, { at: [0.7, 0.52, 0.62], turn: tipped(1.35, 0.8) });
  whole(c, 0.36, 29, [-0.35, 0.2, 1.02]);
  whole(c, 0.2, 31, [1.6, 0.1, 0.05]);
  // What broke out of the open one.
  const roll = dice(33);
  for (let i = 0; i < 9; i++)
    c.crystal(({ u }) => blend(deep, tips, smooth(u, 0.2, 1)), {
      at: [roll(0.3, 1.2), 0.04, roll(1.25, 1.8)],
      turn: tipped(roll(0, TAU), roll(1.3, 1.6), roll(0, TAU)),
      ...{ half: roll(0.025, 0.05), tall: roll(0.12, 0.26), seed: 900 + i, point: 1 },
    });
  pebbles(c, 20, 2, 37);
  return c.build(0.22, 0.4);
}

const [pearl, worn, dark] = [shade(0xc8b08f, 0.34), shade(0x8f6c4c, 0.12), shade(0x3f2c22, 0.08)];
/**
 * A coiled shell on edge in the plane of x and y, with its middle at 0. Every turn is `more` times
 * as wide as the one before it. It begins `skip` turns in, where the outer part has broken off.
 */
function coiled(
  c: Carver,
  reach: number,
  turns: number,
  skip: number,
  seed: number,
  placing: Placing,
) {
  const more = 2.05;
  const steps = Math.round(turns * 64);
  const out = (t: number) => reach * exp(-Math.log(more) * (skip + t * turns));
  const line = Array.from({ length: steps + 1 }, (_, i): Triple => {
    const t = i / steps;
    const [a, r] = [-(skip + t * turns) * TAU, out(t) * 0.76];
    return [cos(a) * r, sin(a) * r, 0];
  });
  // The ribs keep their distance round the coil, so there are as many in every turn.
  const rib = (t: number) => 0.5 + 0.5 * cos(t * turns * 26 * TAU * 0.5);
  c.tube(
    ({ u, v, x, y, z }) => {
      // Where the shell is gone, the stone that filled it shows.
      const gone = smooth(lumps(x * 1.6 + seed, y * 1.6, z * 3), 0.12, 0.3);
      const shell = blend(worn, pearl, 0.25 + 0.75 * rib(u));
      const seam = smooth(sin((u * turns * 26 + 1.2 * sin(v * 2 * TAU)) * PI * 0.5), 0.9, 1);
      return blend(shell, blend(worn, dark, 0.35 + 0.6 * seam), 0.8 * gone);
    },
    line,
    (t) => out(t) * 0.33 * (1 + 0.075 * rib(t)) * (1 - 0.9 * max(0, (t - 0.96) / 0.04)),
    20,
    placing,
  );
  // The first turns were as small as a hand, and stone has closed the eye of it.
  const eye = out(1) * 1.25;
  c.group(placing, () =>
    c.rock(blend(worn, dark, 0.4), { size: [eye, eye, eye * 0.5], seed, cuts: 0, detail: 3 }),
  );
}
function standingCoil(): BufferGeometry {
  const c = new Carver();
  // The bed that it was in has worn down round it, and it is still half in the ground.
  coiled(c, 2.1, 3, 0, 41, { at: [0.1, 0.72, 0], turn: [-0.16, 0.12, -1.75] });
  c.rock(bedded(3), { at: [-1.5, 0.05, 0.12], size: [1.15, 0.62, 0.8], seed: 43, cuts: 12, detail: 4 }); // prettier-ignore
  c.rock(bedded(4), { at: [1.7, -0.02, -0.2], size: [0.95, 0.42, 0.72], seed: 47, cuts: 12, detail: 4 }); // prettier-ignore
  pebbles(c, 26, 2.5, 51);
  return c.build(0.3, 0.42);
}
function lyingCoil(): BufferGeometry {
  const c = new Carver();
  c.rock(bedded(6), { at: [0, 0.1, 0], size: [2.5, 0.4, 2.1], turn: [0.05, 0.4, 0.07], seed: 53, cuts: 15, edge: 24, detail: 4 }); // prettier-ignore
  coiled(c, 1.55, 3, 0.1, 57, { at: [-0.1, 0.46, 0.05], turn: [-PI / 2 + 0.06, 0, 0.9], scale: [1, 1, 0.75] }); // prettier-ignore
  coiled(c, 0.5, 2.4, 0, 59, { at: [1.42, 0.44, 0.75], turn: [-PI / 2, 0, 2.2], scale: [1, 1, 0.7] }); // prettier-ignore
  coiled(c, 0.34, 2.2, 0, 61, { at: [-1.45, 0.44, -0.75], turn: [-PI / 2, 0.1, 4], scale: [1, 1, 0.7] }); // prettier-ignore
  c.rock(bedded(7), { at: [2.6, 0.02, -0.95], size: [0.8, 0.24, 0.6], turn: [0.1, 1.2, -0.2], seed: 63, cuts: 12, detail: 3 }); // prettier-ignore
  pebbles(c, 18, lerp(2, 3, 0.5), 67);
  return c.build(0.26, 0.4);
}

const still = { aim: 0.6, glow: 0 } as const;
export const landModels: Readonly<Record<string, DepositModel>> = {
  way_split: {
    ...{ geometry: splitStone, looks: [splitStone, stoneClutch] },
    ...{ material: 'stone', chips: 0xa9708c, ...still },
  },
  way_coil: {
    ...{ geometry: standingCoil, looks: [standingCoil, lyingCoil] },
    ...{ material: 'stone', chips: 0xb99a74, ...still },
  },
};
