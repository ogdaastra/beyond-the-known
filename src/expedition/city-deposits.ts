import type { BufferGeometry } from 'three';
import {
  Carver,
  blend,
  curve,
  dice,
  facing,
  shade,
  smooth,
  tipped,
  TAU,
  TURN,
  type Paint,
  type Triple,
} from './carve';
import type { DepositModel } from './deposit-models';
import { bare, sparCluster, sprinkle } from './early-finds';
import { rosette } from './material-models';

const { cos, sin, PI } = Math;

/** Blocks that have split off the foot of a cliff along flat, dark faces. */
function ballastSplit(): BufferGeometry {
  const c = new Carver();
  const roll = dice(83);
  const seam = shade(0xe8d5bf, 0.1);
  const stone =
    (tall: number): Paint =>
    ({ up, y, rise }) => {
      const face = blend(
        shade(0x2c283d, 0.1),
        shade(0x6a6280, 0.14),
        0.3 + (0.4 * y) / tall + rise,
      );
      return blend(face, shade(0xa79dba, 0.12), 0.8 * smooth(up, 0.3, 1));
    };
  for (let i = 0; i < 7; i++) {
    const [a, r] = [(i / 6) * TAU, i ? 0.42 : 0];
    const tall = i ? roll(0.36, 0.7) : 0.88;
    const half = 0.23 * roll(0.88, 1.08);
    const start = roll(0, TAU);
    const sides = Array.from({ length: 6 }, (_, k) => ({
      round: start + ((k + roll(-0.18, 0.18)) / 6) * TAU,
      d: half * roll(0.78, 1),
    }));
    // Where it has parted there is a thin pale seam.
    const cuts = [0, tall * roll(0.3, 0.42), tall * roll(0.62, 0.75), tall];
    c.group(
      { at: [cos(a) * r, -0.04, sin(a) * r], turn: tipped(roll(0, TAU), roll(0, 0.13)) },
      () => {
        for (let k = 0; k < 3; k++) {
          const [low = 0, high = 1] = [cuts[k], cuts[k + 1]];
          const [slip, shift] = [roll(0.96, 1.03), roll(-0.012, 0.012)];
          const planes = (d: number, h: number, top: number) => [
            facing(0, -PI / 2, 0),
            facing(roll(0, TAU), PI / 2 - (top ? roll(0.1, 0.32) : 0), h),
            ...sides.map((side) => facing(side.round, 0.02, side.d * d)),
          ];
          c.hewn(planes(slip, high - low - 0.014, k === 2 ? 1 : 0), 0.014, stone(tall), { at: [shift, low, shift] }); // prettier-ignore
          if (k < 2) c.hewn(planes(0.95, 0.02, 0), 0.003, seam, { at: [0, high - 0.017, 0] });
        }
      },
    );
  }
  c.rock(stone(0.3), { at: [0.52, 0.04, 0.4], size: [0.19, 0.14, 0.16], seed: 4, edge: 30 });
  sprinkle(c, [stone(0.2), seam], 14, 8, { size: 0.05, from: 0.5, to: 0.82 });
  return c.build(0.2);
}

/** Cast-off wing skin, blown into the lee of a stone and wound round it. */
function silkSnag(): BufferGeometry {
  const c = new Carver();
  const roll = dice(89);
  const stone = bare(0x423c55, 0x938aa3, 0x8c8590);
  c.rock(stone, { at: [0, 0.12, 0], size: [0.37, 0.27, 0.31], seed: 5, detail: 4 });
  c.rock(stone, { at: [0.36, 0.05, -0.14], size: [0.22, 0.16, 0.19], seed: 6 });
  for (let i = 0; i < 13; i++) {
    const a = i * TURN + roll(-0.3, 0.3);
    const [x, z] = [cos(a), sin(a)];
    const [out, up, bend] = [roll(0.42, 0.78), roll(0.1, 0.5), roll(-0.2, 0.2)];
    const at = (far: number, y: number, aside: number): Triple => [
      x * far - z * aside,
      y,
      z * far + x * aside, // prettier-ignore
    ];
    const tip = shade(i % 3 ? 0xf8f0ff : 0xffdcc2, 0.5);
    c.leaf(
      ({ u, v, rise }) => {
        // A net of veins, as in the wing of a fly.
        const long = smooth(Math.abs(sin(v * 5.5)), 0.24, 0.04);
        const cross = smooth(Math.abs(sin(u * 24 + v * 4)), 0.2, 0.05);
        const skin = blend(shade(0xb29fd4, 0.44), tip, 0.25 + 0.7 * u + 0.3 * rise);
        return blend(skin, shade(0x7a6a9c, 0.4), 0.5 * Math.max(long, 0.6 * cross));
      },
      curve([at(0.05, 0.34, 0), at(0.24, 0.38 + up * 0.3, bend * 0.3), at(0.24 + out * 0.45, 0.26 + up, bend), at(0.24 + out, 0.08 + up * 0.9, bend * 1.6)], 16), // prettier-ignore
      {
        side: [-z, 0.35 * sin(i * 2), x],
        width: (t) => 0.27 * sin(PI * (0.08 + 0.92 * t) ** 0.8) ** 0.7 + 0.004,
        cup: 0.3,
        ripple: [2.4, 0.42],
        phase: i * 1.3,
        across: 10,
      },
    );
  }
  return c.build(0.16);
}

/** A stout cup under a lid that lifts at night. */
function lanternCup(): BufferGeometry {
  const c = new Carver();
  const cup = (x: number, z: number, s: number, lean: number) =>
    c.group({ at: [x, 0, z], turn: [lean, s * 9, lean * 0.6], scale: s }, () => {
      c.turned(
        ({ u, rise }) => {
          const bark = blend(shade(0xc79a80, 0.3), shade(0x4f3f3c, 0.1), smooth(u, 0.42, 1));
          const lip = blend(shade(0xffd9b0, 0.42), bark, smooth(u, 0.1, 0.24));
          return blend(
            lip,
            shade(0x7c5148, 0.24),
            0.6 * smooth(rise, 0.6, 1) * smooth(u, 0.12, 0.2),
          );
        },
        [[0.68, 0.17], [0.715, 0.195], [0.71, 0.222], [0.66, 0.218], [0.56, 0.17], [0.46, 0.1], [0.36, 0.062], [0.18, 0.066], [0.05, 0.1], [-0.05, 0.17]], // prettier-ignore
        44,
        { steps: 26, lobes: 9, depth: 0.035, uneven: 0.12 },
      );
      // What it holds has a skin on it, and a light under the skin.
      c.turned(({ u }) => blend(shade(0xffffff, 0.7), shade(0xffdf9c, 0.55), u), [[0.705, 0.001], [0.7, 0.08], [0.685, 0.15], [0.66, 0.19]], 26, { steps: 8 }); // prettier-ignore
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        const [px, pz] = [cos(a), sin(a)];
        c.leaf(
          ({ u, v }) => blend(blend(shade(0x7a5a78, 0.34), shade(0xe6c2d6, 0.45), u), shade(0x6a4a68, 0.34), 0.4 * (1 - smooth(Math.abs(v), 0, 0.16))), // prettier-ignore
          curve([[px * 0.14, 0.58, pz * 0.14], [px * 0.27, 0.68, pz * 0.27], [px * 0.38, 0.84, pz * 0.38], [px * 0.4, 0.96, pz * 0.4]], 10), // prettier-ignore
          { side: [-pz, 0, px], width: (t) => 0.19 * sin(PI * (0.14 + 0.86 * t)) ** 0.7 + 0.004, cup: 0.45, ripple: [1.4, 0.12], phase: i, across: 6 }, // prettier-ignore
        );
      }
    });
  cup(0, 0, 1, 0.05);
  cup(0.36, 0.16, 0.7, -0.12);
  cup(-0.26, 0.28, 0.56, 0.16);
  rosette(c, [shade(0x47463a, 0.25), shade(0xa9aa84, 0.4)], 12, 6, { far: 0.46, high: 0.2, wide: 0.17 }); // prettier-ignore
  return c.build(0.24);
}

export const cityModels: Readonly<Record<string, DepositModel>> = {
  ballast_split: { geometry: ballastSplit, material: 'stone', chips: 0x8d83a0, aim: 0.44 },
  silk_snag: {
    geometry: silkSnag,
    material: 'plant',
    chips: 0xf3e6ff,
    aim: 0.4,
    sway: 0.09,
    glow: 0.1,
  },
  lantern_cup: {
    geometry: lanternCup,
    material: 'plant',
    chips: 0xffdca8,
    aim: 0.56,
    sway: 0.03,
    glow: 0.3,
  },
  veil_quartz: {
    geometry: () =>
      sparCluster({
        base: [0x2c283c, 0x776e8a, 0x857c88],
        foot: 0xa87c6a,
        body: 0xe6c0a4,
        tip: 0xfff4e2,
        count: 10,
        tall: 0.92,
        seed: 17,
      }),
    material: 'crystal',
    chips: 0xffe6cf,
    aim: 0.46,
    glow: 0.42,
  },
};
