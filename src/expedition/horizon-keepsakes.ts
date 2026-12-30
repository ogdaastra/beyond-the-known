import type { Object3D } from 'three';
import type { Placing } from './forge';
import { Slipway, evenly, round, tints, type Triple } from './horizon-hull';
import { GLOW, LAMP, type Lamp } from './horizon-rooms';
import { uneven } from '../core/uneven';

/**
 * How everything looks that can be put in her rooms. A piece is made round its own origin, in
 * metres: it stands on it, or hangs from it on a wall, and +Z is its front.
 */
type Pair = readonly [number, number];
const { ivory, pale, accent, slate, deep, seal, steel, cloth, cream, brass } = tints;
/** The woods and the leather of her rooms. */
const [oak, walnut, leather] = [0xa8825a, 0x6b4a33, 0x9a5233];
const [rust, ochre, linen, moss, copper] = [0x9e4632, 0xd9a24a, 0xe3d6b6, 0x4f7f4a, 0xb8734a];
const TAU = Math.PI * 2;
const LYING: Placing = { turn: [Math.PI / 2, 0, 0] };
const sideways = (side: number): Placing => ({ turn: [0, 0, (-side * Math.PI) / 2] });

const mixed = (a: number, b: number, t: number) => a + (b - a) * t;
const signed = (value: number, power: number) => Math.sign(value) * Math.abs(value) ** power;
/** The same number for the same place, from 0 to 1. */
const speck = (a: number, b: number) => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Puts a joint where it belongs now. One that `hangs` is turned to where down is afterwards. */
export type Move = (bone: Object3D, time: number, hours: number) => 'hangs' | undefined;
interface Limb {
  readonly at: Triple;
  readonly work: Slipway;
  readonly move: Move;
}

/**
 * A ship is made for eyes that are some way off, and has fewer sides to a small round thing. These
 * are picked up and looked at, so they are turned large and then made small.
 */
class Lathe extends Slipway {
  override turned(
    tint: number | readonly number[],
    outline: readonly number[],
    most = 16,
    placing: Placing = {},
  ): this {
    return this.within(placing, () => {
      const large = outline.map((value) => value * 32);
      super.turned(tint, large, most, { scale: 1 / 32 });
    });
  }
}

export class Workbench {
  readonly solid = new Lathe();
  readonly glass = new Lathe();
  readonly shadow = new Slipway();
  readonly shine = new Lathe();
  /** Light that needs nothing from her, and is there when all of her lamps are out. */
  readonly fire = new Lathe();
  readonly limbs: Limb[] = [];
  /** Lamps of its own, for the light on itself. */
  readonly own: Lamp[] = [];
  /** Half its width and half its depth on the floor. */
  foot: Pair = [0.2, 0.2];
  /** Where it cannot be walked through, if that is only a part of it: the middle, and half its size. */
  lump: readonly [x: number, z: number, w: number, d: number] | null = null;

  limb(at: Triple, move: Move, make: (f: Slipway) => void): void {
    const work = new Lathe();
    make(work);
    this.limbs.push({ at, work, move });
  }
  /** The same frame for what is solid and for the glass in it. */
  within(placing: Placing, work: () => void): void {
    this.solid.within(placing, () => {
      this.glass.within(placing, work);
    });
  }
  /** Room for its feet, and the shadow that it stands in. */
  stands(w: number, d = w, dark = 0xb4b4b4): void {
    this.foot = [w, d];
    fade(this.shadow, [0, 0.55, 0.85, 1.25], [dark, dark, 0x6e6e6e, 0], {
      at: [0, 0.0145, 0],
      scale: [w, 1, d],
    });
  }
  /** What hangs a little off a wall has its shadow under it. */
  hangs(w: number, h: number, drop = 0.025): void {
    fade(
      this.shadow,
      [0, 0.86, 1.02, 1.2],
      [0xa0a0a0, 0xa0a0a0, 0x707070, 0],
      { at: [0, -drop, 0.004], turn: [Math.PI / 2, 0, 0], scale: [w, 1, h] },
      0.24,
    );
  }
}

/** A flat disc in rings, each with its tone, that melts into the next. `square` makes it a sheet. */
function fade(
  f: Slipway,
  radii: readonly number[],
  tones: readonly number[],
  placing: Placing,
  square = 1,
): void {
  const at = (r: number, step: number): Triple => {
    const a = (step / 28) * TAU;
    return [signed(Math.cos(a), square) * r, 0, signed(Math.sin(a), square) * r];
  };
  f.within(placing, () => {
    for (let ring = 0; ring + 1 < radii.length; ring++)
      for (let i = 0; i < 28; i++) {
        const [r, s] = [radii[ring] ?? 0, radii[ring + 1] ?? 0];
        const [a = 0, b = 0] = [tones[ring], tones[ring + 1]];
        f.quad(at(r, i), at(r, i + 1), at(s, i + 1), at(s, i), [a, a, b, b]);
      }
  });
}
/** Something soft: 2 is a ball, and 6 nearly a box. */
function pillow(
  f: Slipway,
  tint: number | ((u: number, v: number) => number),
  [w, h, d]: Triple,
  placing: Placing,
  square = 4,
  fine = 20,
): void {
  const p = 2 / square;
  f.within(placing, () => {
    f.sheet(tint, fine, Math.round(fine * 0.6), (u, v) => {
      const [a, b] = [-u * TAU, (v - 0.5) * Math.PI];
      const across = Math.max(0, Math.cos(b)) ** p;
      return [
        (signed(Math.cos(a), p) * across * w) / 2,
        (signed(Math.sin(b), p) * h) / 2,
        (signed(Math.sin(a), p) * across * d) / 2,
      ];
    });
  });
}
/** A leaf that grows out along X, lighter down its middle, with an underside of its own. */
function leaf(
  f: Slipway,
  tint: number,
  [long, wide]: Pair,
  [lift, droop]: Pair,
  placing: Placing,
  rib = 0x9cc07a,
): void {
  const at = (u: number, v: number): Triple => {
    const half = wide * Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94) ** 0.75);
    return [
      long * v * (1 - 0.18 * v * v),
      lift * v - droop * v * v * v + Math.abs(u - 0.5) * half * 0.55,
      (u - 0.5) * half,
    ];
  };
  f.within(placing, () => {
    f.sheet((u) => (Math.abs(u - 0.5) < 0.2 ? rib : tint), 6, 7, at);
    f.sheet(0x6f8f62, 2, 5, (u, v) => {
      const [x, y, z] = at(1 - u, v);
      return [x, y - 0.002, z];
    });
  });
}
/** Four mouldings round a sheet of card, and whatever is drawn on that. */
function framed(
  w: Workbench,
  [x, y]: Pair,
  [wide, high]: Pair,
  picture: (f: Slipway) => void,
  wood: number = walnut,
): void {
  const { solid: f, glass } = w;
  f.within({ at: [x, y, 0] }, () => {
    const [a, b] = [wide / 2 + 0.016, high / 2 + 0.016];
    for (const side of [1, -1]) {
      f.block(wood, [2 * a + 0.034, 0.034, 0.034], { at: [0, side * b, 0.017] }, 0.009);
      f.block(wood, [0.034, 2 * b, 0.034], { at: [side * a, 0, 0.017] }, 0.009);
      f.block(brass, [wide + 0.004, 0.005, 0.005], { at: [0, side * (high / 2 - 0.001), 0.024] });
      f.block(brass, [0.005, high, 0.005], { at: [side * (wide / 2 - 0.001), 0, 0.024] });
    }
    f.box(0xf1ead6, [wide, high, 0.01], { at: [0, 0, 0.006] });
    picture(f);
  });
  glass.quad(
    [x - wide / 2, y - high / 2, 0.022],
    [x + wide / 2, y - high / 2, 0.022],
    [x + wide / 2, y + high / 2, 0.022],
    [x - wide / 2, y + high / 2, 0.022],
    [0xffffff],
  );
}
/** A ball. */
const ball = (f: Slipway, tint: number, r: number, at: Triple, fine = 12) => {
  pillow(f, tint, [r * 2, r * 2, r * 2], { at }, 2, fine);
};
const sway =
  (phase: number, far: number, pace = 0.8): Move =>
  (bone, time) => {
    bone.rotation.x = far * Math.sin(time * pace + phase) + far * 0.4 * Math.sin(time * 2.1 * pace);
    bone.rotation.z = far * 0.8 * Math.sin(time * pace * 0.83 + phase * 1.7);
    return undefined;
  };

// ----------------------------------------------------------------------------- On the floor

function plant(w: Workbench): void {
  w.stands(0.27);
  const { solid: f } = w;
  const [glaze, dark] = [0x2f6f78, 0x24575f];
  f.turned(
    [dark, glaze, glaze, linen, glaze, glaze, linen, dark, 0x4a3526],
    [
      ...[0.115, 0, 0.15, 0.05, 0.18, 0.16, 0.184, 0.2, 0.184, 0.214, 0.172, 0.28],
      ...[0.185, 0.3, 0.182, 0.325, 0.158, 0.325, 0, 0.3],
    ],
    24,
  );
  f.turned([walnut, walnut], [0.2, 0.001, 0.2, 0.016, 0.1, 0.016], 24);
  for (let i = 0; i < 9; i++)
    ball(
      f,
      i % 2 ? 0x8b8374 : 0xb5ab98,
      0.012 + 0.008 * speck(i, 1),
      [0.12 * Math.cos(i * 2.4), 0.306, 0.12 * Math.sin(i * 2.4)],
      6,
    );
  // Three stems, and each of them moves a little by itself.
  for (const [i, [x, z, tall]] of (
    [
      [0.03, 0.02, 0.98],
      [-0.06, 0.03, 0.72],
      [0.04, -0.06, 0.5],
    ] as const
  ).entries())
    w.limb([x, 0.3, z], sway(i * 2, 0.014), (g) => {
      const lean: Triple = [x * 1.6, tall, z * 1.6];
      g.pipe(0x6d7f4a, [0, 0, 0, x * 0.3, tall * 0.5, z * 0.3 + 0.02, ...lean], 0.011, 6, 0.2);
      const leaves = 4 + Math.round(tall * 5);
      for (let k = 0; k < leaves; k++) {
        const t = 1 - (k / leaves) * 0.72;
        const size = 0.7 + 0.5 * Math.sin(Math.PI * (1 - t) * 1.25 + 0.4);
        leaf(
          g,
          [0x356b3d, 0x41794a, 0x2f6140][k % 3] ?? moss,
          [0.36 * size, 0.2 * size],
          [0.13 + 0.1 * t, 0.17 + 0.1 * (1 - t)],
          { at: [lean[0] * t, tall * t, lean[2] * t], turn: [0, i + k * 2.4, 0.42 * t] },
        );
      }
      leaf(g, 0x7fae5c, [0.2, 0.035], [0.17, 0.02], { at: lean, turn: [0, i, 0.9] });
    });
}

function readingLamp(w: Workbench): void {
  w.stands(0.2);
  const { solid: f } = w;
  f.turned(
    [seal, slate, brass, slate, brass],
    [0.165, 0, 0.165, 0.018, 0.14, 0.034, 0.045, 0.045, 0.03, 0.075, 0.016, 0.1],
    28,
  );
  f.pipe(brass, [0, 0.08, 0, 0, 1.36, 0, 0, 1.56, 0.06, 0, 1.52, 0.24], 0.0105, 8, 0.16);
  f.turned(brass, [0.022, 0.72, 0.026, 0.74, 0.022, 0.76], 12);
  ball(f, brass, 0.02, [0, 1.36, 0]);
  f.within({ at: [0, 1.31, 0.26], turn: [0.16, 0, 0] }, () => {
    // Pleated cloth. The light comes through it.
    const shade = (u: number, v: number, inside = 0): Triple => {
      const a = -Math.round(u * 48) * (TAU / 48);
      const r = mixed(0.185, 0.095, v) + (Math.round(u * 48) % 2 ? 0.006 : 0) - inside;
      return [Math.cos(a) * r, mixed(-0.02, 0.2, v), Math.sin(a) * r];
    };
    f.sheet(
      (u) => (Math.round(u * 48) % 2 ? 0xd8a562 : 0xe6b873),
      48,
      3,
      (u, v) => shade(u, v),
    );
    f.sheet(0xf6dca6, 24, 2, (u, v) => shade(1 - u, v, 0.004));
    w.shine.within({ at: [0, 1.31, 0.26], turn: [0.16, 0, 0] }, () => {
      w.shine.sheet(
        (_u, v) => [0x6b3f16, 0x9a6428, 0x8a5520, 0x5c340f][Math.floor(v * 4)] ?? 0,
        48,
        4,
        (u, v) => shade(u, v, -0.002),
      );
    });
    for (const [y, r] of [
      [-0.02, 0.189],
      [0.2, 0.099],
    ] as const)
      f.hoop(rust, r, 0.005, 40, { at: [0, y, 0], ...LYING });
    ball(f, LAMP, 0.036, [0, 0.07, 0]);
    f.rod(brass, [0, 0.1, 0], [0, 0.215, 0], 0.012);
  });
  w.limb(
    [0.07, 1.33, 0.27],
    () => 'hangs',
    (g) => {
      g.rod(brass, [0, 0, 0], [0, -0.17, 0], 0.002, 4);
      ball(g, accent, 0.012, [0, -0.18, 0], 8);
    },
  );
  w.own.push({ at: [0, 1.24, 0.26], power: 0.75 });
  fade(w.shine, [0, 0.3, 0.7, 1.15], [0x7a5630, 0x67481f, 0x2e1f0d, 0], { at: [0, 0.02, 0.24] });
}

function armchair(w: Workbench): void {
  w.stands(0.42, 0.42);
  // Its back leans out further than its legs do.
  w.foot = [0.46, 0.54];
  const { solid: f } = w;
  const [wool, seam] = [0x3f6b66, 0x2c4e4b];
  for (const x of [-0.3, 0.3])
    for (const z of [-0.3, 0.3])
      f.rod(walnut, [x * 0.94, 0.17, z * 0.94], [x, 0, z * 1.06], 0.022, 10, 0.013);
  f.block(walnut, [0.72, 0.06, 0.68], { at: [0, 0.18, 0] }, 0.02);
  pillow(f, wool, [0.76, 0.18, 0.72], { at: [0, 0.27, 0] }, 7, 28);
  pillow(f, 0x4a7a74, [0.56, 0.17, 0.6], { at: [0, 0.39, 0.06] }, 6, 28);
  f.sweep(
    seam,
    evenly(0, 1, 32)
      .slice(0, -1)
      .map((t) => ({
        at: [
          signed(Math.cos(t * TAU), 0.33) * 0.283,
          0.39,
          0.06 - signed(Math.sin(t * TAU), 0.33) * 0.303,
        ],
        up: [0, 1, 0],
      })),
    round(0.006, 5),
    true,
  );
  // The back leans, with buttons in it, and has a wing on either side to sleep against.
  f.within({ at: [0, 0.32, -0.29], turn: [-0.2, 0, 0] }, () => {
    pillow(f, wool, [0.72, 0.8, 0.17], { at: [0, 0.32, 0] }, 5, 28);
    pillow(f, 0x4a7a74, [0.54, 0.62, 0.12], { at: [0, 0.34, 0.075] }, 4.5, 24);
    for (const [x, y] of [
      [-0.13, 0.46],
      [0.13, 0.46],
      [0, 0.32],
      [-0.13, 0.18],
      [0.13, 0.18],
    ] as const)
      f.stud(brass, 0.013, { at: [x, y, 0.131], ...LYING });
    for (const side of [1, -1])
      pillow(f, wool, [0.12, 0.52, 0.3], { at: [side * 0.33, 0.42, 0.12], turn: [0.1, 0, 0] }, 4);
  });
  for (const side of [1, -1]) {
    pillow(f, wool, [0.15, 0.3, 0.7], { at: [side * 0.34, 0.4, 0.02] }, 6, 24);
    pillow(f, wool, [0.17, 0.14, 0.72], { at: [side * 0.345, 0.55, 0.02] }, 3, 24);
    f.turned([seam, brass], [0.055, 0, 0.05, 0.008, 0, 0.012], 18, {
      at: [side * 0.345, 0.55, 0.37],
      ...LYING,
    });
  }
  pillow(
    f,
    (u) => (Math.floor(u * 20) % 5 === 1 ? rust : ochre),
    [0.36, 0.32, 0.12],
    { at: [-0.1, 0.62, -0.13], turn: [-0.32, 0.1, 0.24] },
    3.4,
  );
  // A blanket over one arm, most of it on the outside.
  const fold = (u: number, v: number, off = 0.011): Triple => {
    const along = mixed(-0.185, 0.42, v);
    const [over, round] = [Math.abs(along), 0.125];
    const a = Math.min(1, over / round) * (Math.PI / 2);
    const hang = Math.max(0, over - round);
    const loose = 0.009 * Math.min(1, hang * 9) * (1 + Math.sin(u * 13 + 1));
    return [
      0.345 + Math.sign(along) * (Math.sin(a) ** 0.67 * (0.082 + off) + loose),
      0.55 + Math.max(0, Math.cos(a)) ** 0.67 * (0.068 + off) - hang,
      mixed(-0.21, 0.17, u) + 0.05 * v + 0.006 * Math.sin(v * 9),
    ];
  };
  const woven = (_u: number, v: number) =>
    Math.floor(v * 16) % 6 === 1 ? accent : Math.floor(v * 16) % 6 === 4 ? 0x7a3327 : linen;
  f.sheet(woven, 14, 26, (u, v) => fold(1 - u, v));
  f.sheet(woven, 14, 26, (u, v) => fold(u, v, 0.007));
}

function rug(w: Workbench): void {
  w.foot = [0.55, 0.55];
  const { solid: f } = w;
  const [rings, turns] = [22, 72];
  fade(w.shadow, [0.7, 0.8, 0.86], [0, 0x505050, 0], { at: [0, 0.0145, 0] });
  f.sheet(
    (u, v) => {
      const [ring, step] = [Math.floor(v * rings), Math.floor(u * turns)];
      const petal = Math.abs(((step + 6) % 12) - 5.5);
      if (ring < 2) return ochre;
      if (ring < 9) return petal < (9 - ring) * 0.75 ? (ring < 5 ? linen : rust) : 0x2f4b58;
      if (ring === 9 || ring === 12) return linen;
      if (ring < 12) return (step + ring) % 4 < 2 ? ochre : rust;
      if (ring < 18) return petal - 0.5 < 18 - ring ? 0x2f4b58 : petal < 6 ? linen : rust;
      if (ring === 18 || ring === 21) return linen;
      return (step + (ring % 2) * 2) % 4 < 2 ? rust : 0x7a3327;
    },
    turns,
    rings,
    (u, v) => {
      const a = Math.round(u * turns) * (TAU / turns);
      const r = 0.05 + v * 0.7;
      return [Math.cos(a) * r, 0.017, Math.sin(a) * r];
    },
  );
  f.turned(ochre, [0.051, 0.017, 0, 0.0172], 16);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (r: number, side: number): Triple => [c * r - s * side, 0.015, s * r + c * side];
    f.quad(at(0.75, -0.007), at(0.75, 0.007), at(0.8, 0.009), at(0.8, -0.002), [linen]);
  }
  const [px, pz] = [0.3, -0.24];
  fade(w.shadow, [0, 0.2, 0.26, 0.36], [0xb4b4b4, 0xb4b4b4, 0x707070, 0], { at: [px, 0.02, pz] });
  w.lump = [px, pz, 0.22, 0.22];
  f.within({ at: [px, 0.018, pz] }, () => {
    const gores = 12;
    f.sheet(
      (u) => (Math.floor(u * gores) % 2 ? leather : 0xb06a42),
      48,
      14,
      (u, v) => {
        const [a, b] = [-u * TAU, (v - 0.5) * Math.PI];
        const puff = 1 - 0.045 * Math.abs(Math.cos((u * gores * TAU) / 2)) ** 6;
        const across = Math.max(0, Math.cos(b)) ** 0.55 * 0.25 * puff;
        return [
          Math.cos(a) * across,
          0.165 + signed(Math.sin(b), 0.62) * 0.165,
          Math.sin(a) * across,
        ];
      },
    );
    f.turned([brass, leather], [0.04, 0.325, 0.034, 0.337, 0, 0.34], 16);
    f.within({ at: [0.05, 0.333, 0.03], turn: [0.03, 0.5, 0] }, () => {
      f.block(0x2f4d5b, [0.15, 0.026, 0.21], { at: [0, 0.016, 0] }, 0.004);
      f.block(0xefe6cf, [0.142, 0.018, 0.202], { at: [0.006, 0.016, 0] }, 0.002);
      f.box(accent, [0.012, 0.002, 0.24], { at: [0.03, 0.03, 0.02] });
    });
  });
}

function telescope(w: Workbench): void {
  w.stands(0.4, 0.4, 0x606060);
  const { solid: f } = w;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 6;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    f.beam(oak, [c * 0.055, 0.98, s * 0.055], [c * 0.3, 0.42, s * 0.3], 0.036, 0.024, [c, 0, s]);
    f.beam(walnut, [c * 0.21, 0.6, s * 0.21], [c * 0.42, 0.03, s * 0.42], 0.024, 0.017, [c, 0, s]);
    for (const [r, y] of [
      [0.215, 0.61],
      [0.295, 0.43],
    ] as const)
      f.within({ at: [c * r, y, s * r], turn: [0, -a, 0] }, () =>
        f.block(brass, [0.035, 0.03, 0.046], { at: [0, 0, 0] }, 0.009),
      );
    f.turned([brass, seal], [0.004, 0, 0.012, 0.03, 0.01, 0.05], 8, {
      at: [c * 0.425, 0, s * 0.425],
    });
    f.rod(brass, [0, 0.5, 0], [c * 0.255, 0.52, s * 0.255], 0.005, 6);
  }
  f.turned([walnut, brass], [0, 0.49, 0.12, 0.49, 0.12, 0.505, 0, 0.507], 20);
  f.turned(
    [brass, slate, brass, brass],
    [0.05, 0.93, 0.078, 0.95, 0.078, 1, 0.045, 1.02, 0.03, 1.1],
    20,
  );
  w.within({ at: [0, 1.16, 0], turn: [-0.62, 0.5, 0] }, () => {
    for (const side of [1, -1])
      f.block(brass, [0.013, 0.13, 0.05], { at: [side * 0.072, -0.03, 0] }, 0.006);
    f.turned(
      [brass, brass, ivory, ivory, brass, accent, brass, ivory, brass, brass, seal],
      [
        ...[0.026, -0.4, 0.036, -0.385, 0.036, -0.31, 0.05, -0.3, 0.052, -0.06, 0.057, -0.05],
        ...[0.057, 0.05, 0.056, 0.07, 0.056, 0.37, 0.066, 0.38, 0.066, 0.46, 0.05, 0.445],
      ],
      28,
      LYING,
    );
    w.glass.turned(0xbfe4ff, [0.055, 0.4, 0.03, 0.418, 0, 0.424], 24, LYING);
    f.turned(
      [seal, brass, brass, seal],
      [0.016, -0.51, 0.02, -0.5, 0.019, -0.4, 0, -0.4],
      16,
      LYING,
    );
    f.turned(
      [brass, ivory, brass],
      [0.01, -0.3, 0.014, -0.29, 0.014, -0.1, 0.018, -0.09, 0.018, -0.05],
      12,
      {
        at: [0, 0.075, 0],
        ...LYING,
      },
    );
    for (const z of [-0.26, -0.13]) f.rod(brass, [0, 0.045, z], [0, 0.068, z], 0.005, 6);
    for (const side of [1, -1])
      f.turned([brass, slate], [0.02, 0, 0.022, 0.018, 0, 0.02], 14, {
        at: [side * 0.034, 0, -0.35],
        turn: [0, 0, (-side * Math.PI) / 2],
      });
  });
}

function aquarium(w: Workbench): void {
  w.stands(0.42, 0.24);
  const { solid: f, glass } = w;
  const [wide, high, deepness, foot] = [0.74, 0.42, 0.36, 0.56];
  f.block(seal, [wide - 0.06, 0.05, deepness - 0.05], { at: [0, 0.025, 0] }, 0.01);
  f.block(oak, [wide, foot - 0.09, deepness], { at: [0, (foot + 0.01) / 2, 0] }, 0.018);
  f.block(walnut, [wide + 0.03, 0.035, deepness + 0.03], { at: [0, foot - 0.02, 0] }, 0.012);
  // It may stand in the middle of a room, so it has doors in front and behind.
  for (const turn of [0, Math.PI])
    f.within({ turn: [0, turn, 0] }, () => {
      for (const side of [1, -1]) {
        f.block(0xb8925f, [wide / 2 - 0.04, 0.37, 0.018], {
          at: [side * (wide / 4 - 0.005), 0.29, deepness / 2 + 0.004],
        });
        f.block(oak, [wide / 2 - 0.12, 0.28, 0.01], {
          at: [side * (wide / 4 - 0.005), 0.29, deepness / 2 + 0.014],
        });
        f.turned(brass, [0.006, 0, 0.012, 0.014, 0, 0.02], 10, {
          at: [side * 0.035, 0.3, deepness / 2 + 0.012],
          ...LYING,
        });
      }
    });
  const [x, z] = [wide / 2 - 0.02, deepness / 2 - 0.02];
  const top = foot + high;
  for (const a of [1, -1])
    for (const b of [1, -1]) f.beam(brass, [a * x, foot, b * z], [a * x, top, b * z], 0.014);
  f.block(walnut, [wide + 0.01, 0.055, deepness + 0.01], { at: [0, top + 0.02, 0] }, 0.016);
  f.block(LAMP, [wide * 0.7, 0.012, 0.06], { at: [0, top - 0.012, 0.03] });
  // Water has no colour of its own in so small a tank. Whichever side is the far one is painted,
  // darker towards the bottom, and is not there for anybody who looks in from behind it.
  for (const turn of [0, 1, 2, 3]) {
    const [half, out] = turn % 2 ? [z, x] : [x, z];
    f.within({ turn: [0, (turn * Math.PI) / 2, 0] }, () =>
      f.sheet(
        (_u, v) => [0x123c48, 0x17505a, 0x1d6570, 0x277a84][Math.floor(v * 4)] ?? deep,
        6,
        4,
        (u, v) => [mixed(-half, half, u), mixed(foot, top, v), 0.004 - out],
      ),
    );
  }
  const bed = (px: number, pz: number) =>
    foot + 0.035 + 0.018 * Math.sin(px * 13 + 1) + 0.014 * Math.sin(pz * 21 + px * 7) - pz * 0.09;
  f.sheet(
    (u, v) => (speck(Math.floor(u * 22), Math.floor(v * 12)) > 0.5 ? 0xdcc592 : 0xcdb27c),
    22,
    12,
    (u, v) => {
      const [px, pz] = [mixed(-x, x, 1 - u), mixed(-z, z, 1 - v)];
      return [px, bed(px, pz), pz];
    },
  );
  for (const [ax, az, bx, bz] of [
    [-x, z, x, z],
    [x, z, x, -z],
    [x, -z, -x, -z],
    [-x, -z, -x, z],
  ] as const)
    f.quad(
      [ax, foot, az],
      [bx, foot, bz],
      [bx, bed(bx, bz), bz],
      [ax, bed(ax, az), az],
      [0xb99c68],
    );
  for (const [px, pz, r, tint] of [
    [-0.2, -0.05, 0.075, 0x6d7478],
    [-0.12, 0, 0.05, 0x848b8c],
    [-0.27, 0.03, 0.04, 0x596064],
    [0.2, -0.07, 0.055, 0x7a7f7e],
  ] as const)
    pillow(
      f,
      tint,
      [r * 2.2, r * 2, r * 1.8],
      { at: [px, bed(px, pz) + r * 0.4, pz], turn: [0, px * 9, 0.2] },
      2.5,
      12,
    );
  // A coral like a little tree, and an arch to swim through.
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const tall = 0.09 + 0.05 * speck(i, 3);
    const from: Triple = [0.21, bed(0.21, -0.07) + 0.06, -0.07];
    const to: Triple = [
      from[0] + Math.cos(a) * 0.06,
      from[1] + tall,
      from[2] + Math.sin(a) * 0.045,
    ];
    f.rod(i % 3 ? 0xd9694f : 0xe58a66, from, to, 0.008, 6, 0.005);
    ball(f, 0xf3b48f, 0.008, to, 6);
  }
  f.pipe(
    0x8b6f57,
    [
      0.0,
      bed(0, 0),
      -0.02,
      0.01,
      foot + 0.17,
      -0.03,
      0.12,
      foot + 0.17,
      -0.04,
      0.13,
      bed(0.13, 0),
      -0.04,
    ],
    0.016,
    8,
    0.07,
  );
  // Weed that is never quite still.
  for (const [i, [px, pz, tall]] of (
    [
      [-0.3, -0.1, 0.32],
      [-0.06, -0.12, 0.26],
      [0.31, -0.02, 0.3],
    ] as const
  ).entries())
    w.limb([px, bed(px, pz) - 0.005, pz], sway(i * 1.9, 0.075, 0.9), (g) => {
      for (let k = 0; k < 6; k++) {
        const [a, h] = [k * 1.05, tall * (0.6 + 0.4 * speck(k, i))];
        const at = (u: number, v: number): Triple => [
          Math.cos(a) * (0.01 + 0.05 * v) +
            0.012 * Math.sin(v * 7 + k) +
            (u - 0.5) * 0.016 * (1 - v * 0.8),
          h * v,
          Math.sin(a) * (0.01 + 0.03 * v),
        ];
        const tone = k % 2 ? 0x5f9a4c : 0x86b84f;
        g.sheet(tone, 1, 7, at);
        g.sheet(tone, 1, 7, (u, v) => at(1 - u, v));
      }
    });
  const kinds = [
    [0xf08a3a, pale],
    [0x4fc0d8, 0xf2d24a],
    [0xf08a3a, pale],
    [0xe25f6a, 0xf6e6c0],
    [0x4fc0d8, 0xf2d24a],
    [0xf2d24a, 0x33454f],
  ] as const;
  for (const [i, [body, band]] of kinds.entries()) {
    const [pace, far] = [0.3 + 0.08 * (i % 3), x - 0.1 - 0.02 * i];
    const height = foot + 0.15 + 0.038 * i;
    w.limb(
      [0, height, 0.01],
      (bone, time) => {
        // Round and round, never twice quite the same, with the nose where it is going.
        const t = (time * pace + i * 1.7) * (i % 2 ? -1 : 1);
        const at = (when: number): Pair => [
          Math.cos(when) * far * (0.82 + 0.18 * Math.sin(when * 0.37 + i)),
          Math.sin(when) * (z - 0.065),
        ];
        const [[ax, az], [bx, bz]] = [at(t), at(t + (i % 2 ? -0.05 : 0.05))];
        bone.position.set(ax, 0.02 * uneven(time * 0.9 + i * 2), az);
        bone.rotation.y = Math.atan2(-(bz - az), bx - ax) + 0.22 * Math.sin(time * 9 + i);
        return undefined;
      },
      (g) => {
        const long = 0.034 + 0.005 * (i % 3);
        g.sheet(
          (u) => (u > 0.3 && u < 0.45 ? band : body),
          10,
          8,
          (u, v) => {
            const [t, a] = [mixed(1, -1, u), v * TAU];
            const thick =
              Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.2)) * (t < 0 ? 1 + t * 0.55 : 1);
            return [
              t * long,
              Math.cos(a) * thick * long * 0.52,
              -Math.sin(a) * thick * long * 0.28,
            ];
          },
        );
        for (const face of [1, -1])
          g.sheet(band, 2, 2, (u, v) => {
            const s = (u - 0.5) * face;
            return [
              -long * (0.8 + 0.75 * v - 0.3 * v * (1 - Math.abs(s) * 2)),
              s * long * (0.3 + 1.1 * v),
              0.0005 * face,
            ];
          });
        for (const side of [1, -1])
          ball(g, seal, 0.0035, [long * 0.66, long * 0.1, side * long * 0.2], 6);
      },
    );
  }
  for (let i = 0; i < 4; i++)
    w.limb(
      [-0.2, foot + 0.1, -0.03],
      (bone, time) => {
        const up = (time * 0.16 + i * 0.29) % 1;
        bone.position.set(0.012 * Math.sin(time * 5 + i * 2), up * (high - 0.12), 0);
        bone.scale.setScalar(up > 0.98 ? 0.01 : 0.6 + 0.5 * up);
        return undefined;
      },
      (g) => {
        ball(g, 0xcdeff2, 0.0075, [0, 0, 0], 8);
      },
    );
  const pane = (a: Triple, b: Triple, tone: number) =>
    glass.quad(a, [b[0], a[1], b[2]], b, [a[0], b[1], a[2]], [tone]);
  pane([-x, foot, z], [x, top, z], 0x6fd8d0);
  pane([x, foot, z], [x, top, -z], 0x6fd8d0);
  pane([-x, foot, -z], [-x, top, z], 0x6fd8d0);
  // The water has a light of its own, and some of it falls on the floor.
  w.shine.quad(
    [-x, foot, z - 0.01],
    [x, foot, z - 0.01],
    [x, top, z - 0.01],
    [-x, top, z - 0.01],
    [0x0c2a2c, 0x0c2a2c, 0x1b4a4a, 0x1b4a4a],
  );
  w.own.push(
    { at: [-0.18, top - 0.04, 0.03], power: 0.6 },
    { at: [0.18, top - 0.04, 0.03], power: 0.6 },
  );
  fade(w.shine, [0, 0.3, 0.6, 0.95], [0x1f5250, 0x183f3e, 0x0a1d1d, 0], {
    at: [0, 0.02, 0.5],
    scale: [1, 1, 0.7],
  });
}

function helmet(w: Workbench): void {
  w.stands(0.23);
  const { solid: f, glass } = w;
  f.turned(
    [walnut, oak, walnut, oak, walnut, walnut, oak, oak],
    [
      ...[0.2, 0, 0.2, 0.03, 0.09, 0.06, 0.05, 0.12, 0.07, 0.3, 0.045, 0.5],
      ...[0.17, 0.56, 0.17, 0.59, 0, 0.592],
    ],
    28,
  );
  w.within({ at: [0, 0.592, 0] }, () => {
    // The breastplate, the ring it is screwed to, and the bonnet over it.
    f.sheet(
      (_u, v) => (v < 0.12 ? brass : copper),
      32,
      8,
      (u, v) => {
        const a = -u * TAU;
        const [r, y] = [mixed(0.225, 0.118, v ** 1.6), 0.13 * v ** 0.75];
        return [Math.cos(a) * r * 1.02, y, Math.sin(a) * r * (0.72 + 0.28 * v)];
      },
    );
    f.turned(
      [brass, brass, slate, brass],
      [0.125, 0.125, 0.135, 0.13, 0.135, 0.155, 0.13, 0.16, 0.12, 0.17],
      28,
    );
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      f.within({ at: [Math.cos(a) * 0.196, 0.022, Math.sin(a) * 0.148] }, () =>
        f.stud(brass, 0.011, { turn: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] }),
      );
    }
    pillow(f, copper, [0.29, 0.3, 0.29], { at: [0, 0.295, 0] }, 2.25, 32);
    f.turned([brass, copper], [0.07, 0.425, 0.05, 0.445, 0, 0.452], 20);
    const window = (turn: Triple, r: number, bars: number) => {
      w.within({ at: [0, 0.3, 0], turn }, () => {
        w.within({ at: [0, 0, 0.128] }, () => {
          f.turned(
            [brass, brass, brass, seal],
            [r + 0.02, -0.02, r + 0.018, 0.018, r + 0.006, 0.026, r, 0.012, 0, 0.012],
            24,
            LYING,
          );
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU;
            f.stud(brass, 0.006, {
              at: [Math.cos(a) * (r + 0.012), Math.sin(a) * (r + 0.012), 0.02],
              ...LYING,
            });
          }
          for (let i = 0; i < bars; i++) {
            const at = ((i + 1) / (bars + 1) - 0.5) * 2 * r;
            const reach = Math.sqrt(r * r - at * at) + 0.004;
            f.pipe(
              brass,
              [at, -reach, 0.02, at, -reach * 0.7, 0.042, at, reach * 0.7, 0.042, at, reach, 0.02],
              0.004,
              6,
              0.02,
            );
          }
          glass.turned(0xd8f0ff, [r, 0.016, 0, 0.024], 20, LYING);
        });
      });
    };
    window([0, 0, 0], 0.062, 0);
    window([0, 1.45, 0], 0.045, 3);
    window([0, -1.45, 0], 0.045, 3);
    window([-0.95, 0, 0], 0.04, 2);
    // Where the air came in, with a length of hose that was never thrown away.
    f.pipe(brass, [0.05, 0.36, -0.12, 0.08, 0.38, -0.19, 0.12, 0.3, -0.21], 0.018, 10, 0.03);
    f.pipe(
      rust,
      [0.12, 0.3, -0.21, 0.15, 0.12, -0.23, 0.2, -0.2, -0.2, 0.17, -0.5, -0.12],
      0.014,
      8,
      0.1,
    );
  });
  for (let i = 0; i < 3; i++)
    f.hoop(rust, 0.125 + 0.01 * (i % 2), 0.014, 26, {
      at: [0.01 * i, 0.075 + i * 0.026, 0],
      ...LYING,
    });
}

// ------------------------------------------------------------------------------- On a table

function garden(w: Workbench): void {
  w.stands(0.15);
  const { solid: f } = w;
  f.turned(
    [0x8a4a30, 0xb8683f, 0xc98055, 0xb8683f, 0x4a3526],
    [0.09, 0, 0.135, 0.02, 0.152, 0.06, 0.152, 0.072, 0.138, 0.072, 0, 0.066],
    26,
  );
  pillow(f, 0x6f9950, [0.17, 0.06, 0.12], { at: [-0.05, 0.064, -0.05] }, 2, 14);
  pillow(f, 0x5a8644, [0.1, 0.045, 0.1], { at: [0.085, 0.064, 0.03] }, 2, 12);
  const rosette = ([x, z]: Pair, size: number, tone: number, tip: number) => {
    for (let i = 0; i < 26; i++) {
      const [a, t] = [i * 2.4, i / 26];
      const up = mixed(0.25, 1.35, t);
      f.within({ at: [x, 0.07 + 0.012 * t, z], turn: [0, a, 0] }, () =>
        f.within({ turn: [0, 0, up] }, () => {
          pillow(
            f,
            (_u, v) => (v > 0.2 && i % 2 ? tip : tone),
            [size * (1 - t * 0.55), size * 0.18, size * 0.42 * (1 - t * 0.4)],
            { at: [size * (0.5 - 0.22 * t), 0, 0] },
            2.6,
            8,
          );
        }),
      );
    }
  };
  rosette([-0.035, 0.03], 0.07, 0x7fa58c, 0xa9c8ae);
  rosette([0.07, -0.05], 0.052, 0xa9647a, 0xd09aa6);
  // One like a cushion of needles, with a flower on it.
  pillow(f, 0x55803f, [0.06, 0.075, 0.06], { at: [0.045, 0.1, 0.062] }, 2.2, 14);
  for (let i = 0; i < 40; i++) {
    const [a, b] = [i * 2.4, Math.asin(mixed(-0.2, 0.98, i / 40))];
    const out: Triple = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
    const from: Triple = [0.045 + out[0] * 0.029, 0.1 + out[1] * 0.036, 0.062 + out[2] * 0.029];
    f.rod(
      0xe9dfb8,
      from,
      [from[0] + out[0] * 0.013, from[1] + out[1] * 0.013, from[2] + out[2] * 0.013],
      0.0012,
      3,
      0.0004,
    );
  }
  for (let i = 0; i < 6; i++)
    f.within({ at: [0.045, 0.136, 0.062], turn: [0, i * 1.05, 0.6] }, () => {
      pillow(f, 0xf2a05a, [0.018, 0.004, 0.009], { at: [0.01, 0, 0] }, 2, 6);
    });
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4;
    ball(
      f,
      [0xb5ab98, 0x8b8374, 0xd8d0ba][i % 3] ?? cream,
      0.006 + 0.005 * speck(i, 9),
      [Math.cos(a) * 0.115, 0.071, Math.sin(a) * 0.115],
      6,
    );
  }
}

function shells(w: Workbench): void {
  w.stands(0.14);
  const { solid: f, glass } = w;
  f.turned(
    [walnut, brass, walnut, felted],
    [0.135, 0, 0.14, 0.018, 0.13, 0.026, 0.122, 0.032, 0, 0.033],
    32,
  );
  glass.turned(
    0xd6f2f6,
    [0.112, 0.033, 0.114, 0.16, 0.1, 0.21, 0.065, 0.25, 0.02, 0.266, 0, 0.267],
    32,
  );
  f.turned(brass, [0.008, 0.266, 0.014, 0.278, 0.01, 0.29, 0, 0.292], 12);
  // A coiled shell, each turn of it as much smaller than the last.
  f.within({ at: [-0.012, 0.1, 0.005], turn: [0.1, -0.5, 0.35] }, () => {
    const steps = 104;
    f.sheet(
      (u, v) => (Math.floor(u * 32) % 4 === 1 ? 0xb4653f : v < 0.5 ? 0xf3e4c6 : 0xe9cfa4),
      steps,
      16,
      (u, v) => {
        const s = 1 - u;
        const a = s * TAU * 2.6;
        const r = 0.058 * Math.exp(-0.62 * s * 2.6);
        const b = v * TAU;
        const thick = r * 0.52 * (1 + 0.05 * Math.sin(a * 9));
        const out = r + Math.cos(b) * thick;
        return [Math.cos(a) * out, Math.sin(a) * out, -Math.sin(b) * thick * 0.85];
      },
    );
  });
  // A fan that stands against it, and a twig of coral.
  f.within({ at: [0.05, 0.034, 0.035], turn: [-0.35, 0.5, 0] }, () => {
    for (const face of [1, -1])
      f.sheet(
        (u) => (Math.floor(u * 22) % 2 ? 0xe08a72 : 0xf2bfa4),
        22,
        7,
        (u, v) => {
          const a = (u - 0.5) * 2.1 * face;
          const r = 0.012 + v * 0.062;
          const wave = (Math.round(u * 22) % 2 ? 0.003 : 0) * v;
          return [
            Math.sin(a) * r,
            Math.cos(a) * r,
            0.016 * Math.sin(v * 2.6) + wave + (face > 0 ? 0 : -0.002),
          ];
        },
      );
    f.block(0xe08a72, [0.03, 0.012, 0.008], { at: [0, 0.008, 0] }, 0.003);
  });
  const twig = (at: Triple, a: number, tilt: number, long: number, left: number) => {
    const to: Triple = [
      at[0] + Math.sin(tilt) * Math.cos(a) * long,
      at[1] + Math.cos(tilt) * long,
      at[2] + Math.sin(tilt) * Math.sin(a) * long,
    ];
    f.rod(0xf0e6d2, at, to, 0.0022 + left * 0.0012, 6, 0.0018 + left * 0.0009);
    if (left)
      for (const k of [0, 2.2, 4.3]) twig(to, a + k, tilt * 0.5 + 0.35, long * 0.72, left - 1);
  };
  twig([-0.055, 0.033, -0.035], 2.5, 0.12, 0.055, 2);
  for (const [x, z, r] of [
    [0.02, 0.075, 0.012],
    [-0.06, 0.05, 0.009],
    [0.075, -0.02, 0.008],
  ] as const)
    ball(f, 0xe9e2f0, r, [x, 0.033 + r * 0.9, z], 10);
}
const felted = 0x2f4d5b;

function manta(w: Workbench): void {
  w.stands(0.16, 0.13);
  const { solid: f, glass } = w;
  f.block(walnut, [0.2, 0.022, 0.12], { at: [0, 0.012, 0] }, 0.008);
  f.block(brass, [0.09, 0.003, 0.028], { at: [0, 0.0235, 0.036] });
  f.letters('MANTA', walnut, 0.012, { at: [0, 0.0256, 0.036], turn: [-Math.PI / 2, 0, 0] });
  for (const side of [1, -1])
    f.rod(brass, [side * 0.03, 0.02, 0], [side * 0.012, 0.115, -0.01], 0.0035, 6);
  // She flies up and to the left, as they do when nobody is in a hurry.
  w.within({ at: [0, 0.145, 0], turn: [-0.2, 0.55, 0.16] }, () => {
    const hull = (u: number, v: number): Triple => {
      const [t, a] = [mixed(-1, 1, v), -u * TAU];
      const thick = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.4)) * (t < 0 ? 1 + 0.35 * t : 1);
      return [Math.cos(a) * thick * 0.052, Math.sin(a) * thick * 0.03, t * 0.12];
    };
    f.sheet(
      (u, v) => (u < 0.5 && u > 0 && v > 0.1 ? (v > 0.42 && v < 0.47 ? accent : slate) : ivory),
      24,
      18,
      (u, v) => hull(u, v),
    );
    for (const side of [1, -1]) {
      const wing = (u: number, v: number, up: number): Triple => {
        const chord = mixed(0.14, 0.035, v ** 0.8);
        const back = mixed(0.035, -0.075, v ** 1.35);
        const thick =
          0.011 * (1 - v * 0.8) * Math.sin(Math.PI * Math.min(1, u * 0.94 + 0.04)) ** 0.6;
        return [
          side * (0.035 + v * 0.13),
          0.004 + 0.034 * v * v + up * thick,
          back + (0.5 - u) * chord,
        ];
      };
      const tone = (u: number, v: number) =>
        v > 0.78 && v < 0.88 ? accent : u > 0.8 ? slate : ivory;
      const first = side > 0;
      f.sheet(
        (u, v) => tone(first ? u : 1 - u, v),
        8,
        10,
        (u, v) => wing(first ? u : 1 - u, v, 1),
      );
      f.sheet(
        (u) => (u < 0.2 || u > 0.8 ? deep : slate),
        8,
        10,
        (u, v) => wing(first ? 1 - u : u, v, -1),
      );
      f.within({ at: [side * 0.05, 0.002, -0.09] }, () => {
        f.hoop(slate, 0.018, 0.005, 18);
        f.hoop(accent, 0.0215, 0.0016, 18, { at: [0, 0, 0.005] });
        f.turned(brass, [0.006, -0.006, 0.004, 0.006, 0, 0.01], 8, LYING);
        for (let i = 0; i < 5; i++)
          f.box(steel, [0.004, 0.026, 0.001], { turn: [0, 0.6, (i / 5) * Math.PI] });
      });
      ball(f, LAMP, 0.0045, [side * 0.026, -0.006, 0.106], 8);
    }
    // The canopy, and the seat that shows through it.
    pillow(f, leather, [0.03, 0.02, 0.03], { at: [0, 0.022, 0.03] }, 3, 8);
    pillow(glass, 0xaee6f2, [0.068, 0.052, 0.12], { at: [0, 0.018, 0.045] }, 2, 18);
    f.hoop(slate, 0.036, 0.0025, 24, {
      at: [0, 0.018, 0.045],
      turn: [Math.PI / 2, 0, 0],
      scale: [0.92, 1.62, 1],
    });
    f.sheet(accent, 4, 4, (u, v) => [
      0.0008,
      0.018 + v * 0.035,
      mixed(-0.105, -0.055, u) - v * 0.025 * (1 - u * 0.2),
    ]);
    f.sheet(accent, 4, 4, (u, v) => [
      -0.0008,
      0.018 + v * 0.035,
      mixed(-0.055, -0.105, u) - v * 0.025 * (0.8 + u * 0.2),
    ]);
  });
}

function lantern(w: Workbench): void {
  w.stands(0.1);
  const { solid: f, glass } = w;
  const red = 0xb23a26;
  f.turned(
    [red, red, brass, red, brass, brass],
    [0.075, 0, 0.082, 0.012, 0.082, 0.045, 0.07, 0.055, 0.045, 0.065, 0.04, 0.078, 0.052, 0.082],
    28,
  );
  f.turned(brass, [0.008, 0.05, 0.012, 0.06, 0.004, 0.066], 10, { at: [0.062, 0, 0.03] });
  glass.turned(0xffe2b0, [0.046, 0.082, 0.062, 0.115, 0.06, 0.16, 0.042, 0.2], 28);
  f.turned(
    [brass, red, red, brass, red],
    [0.046, 0.198, 0.05, 0.205, 0.036, 0.232, 0.03, 0.236, 0.034, 0.252, 0, 0.262],
    24,
  );
  for (const side of [1, -1]) {
    f.pipe(
      red,
      [side * 0.078, 0.03, 0, side * 0.086, 0.12, 0, side * 0.074, 0.21, 0, side * 0.034, 0.243, 0],
      0.0055,
      8,
      0.04,
    );
    f.rod(brass, [side * 0.066, 0.12, 0.0], [side * 0.086, 0.12, 0], 0.003, 6);
  }
  for (const y of [0.112, 0.155]) f.hoop(brass, 0.066, 0.0022, 30, { at: [0, y, 0], ...LYING });
  // The bail, let down a little to the back.
  f.sweep(
    steel,
    evenly(0, Math.PI, 18).map((a) => ({
      at: [Math.cos(a) * 0.08, 0.196 + Math.sin(a) * 0.105, Math.sin(a) * -0.052],
      up: [0, 0, 1],
    })),
    round(0.0028, 6),
  );
  for (const side of [1, -1])
    f.stud(brass, 0.007, { at: [side * 0.076, 0.196, 0], ...sideways(side) });
  f.rod(brass, [0, 0.076, 0], [0, 0.092, 0], 0.012, 10);
  w.limb(
    [0, 0.092, 0],
    (bone, time) => {
      const jump =
        0.5 * Math.sin(time * 11) + 0.3 * Math.sin(time * 17.3 + 1) + 0.2 * Math.sin(time * 29);
      bone.scale.set(1 - 0.05 * jump, 1 + 0.12 * jump, 1 - 0.05 * jump);
      bone.rotation.z = 0.05 * Math.sin(time * 3.1);
      return undefined;
    },
    (g) => {
      g.turned(LAMP, [0.004, 0, 0.013, 0.014, 0.011, 0.03, 0.004, 0.052, 0, 0.062], 12);
    },
  );
  w.fire.turned(
    [0x7a3f10, 0xa85c1c, 0x6e380c],
    [0.02, 0.085, 0.034, 0.11, 0.028, 0.15, 0, 0.19],
    18,
  );
  w.own.push({ at: [0, 0.13, 0], power: 0.5 });
  fade(w.fire, [0.05, 0.12, 0.26, 0.42], [0xb87434, 0x8a5524, 0x36200c, 0], { at: [0, 0.004, 0] });
}

function books(w: Workbench): void {
  w.stands(0.15, 0.17);
  const { solid: f } = w;
  const covers = [0x8c3b2e, felted, 0xc9a227, 0x4d6b50, 0x5a4a63] as const;
  let y = 0.001;
  for (const [i, cover] of covers.entries()) {
    const [bw, bh, bd] = [0.17 - 0.012 * i, 0.022 + 0.014 * speck(i, 2), 0.235 - 0.017 * i];
    f.within(
      {
        at: [0.01 * Math.sin(i * 3), y, 0.008 * Math.cos(i * 2)],
        turn: [0, (speck(i, 5) - 0.5) * 0.75, 0],
      },
      () => {
        for (const up of [0.0018, bh - 0.0018])
          f.block(cover, [bw, 0.0036, bd], { at: [0, up, 0] }, 0.001);
        f.block(cover, [0.005, bh, bd], { at: [-bw / 2 + 0.002, bh / 2, 0] }, 0.002);
        f.box(0xefe6cf, [bw - 0.01, bh - 0.007, bd - 0.012], { at: [-0.002, bh / 2, 0] });
        for (const z of [-0.36, -0.28, 0.28, 0.36])
          f.box(brass, [0.0012, bh * 0.94, 0.004], { at: [-bw / 2 - 0.0008, bh / 2, z * bd] });
        if (i % 2)
          f.box(accent, [0.05, 0.0012, 0.009], {
            at: [bw / 2 + 0.012, bh * 0.4, 0.03],
            turn: [0, 0.1, -0.35],
          });
      },
    );
    y += bh + 0.0006;
  }
  // The one being read lies open on top of them, with a pair of glasses in it.
  w.within({ at: [0, y, 0.005], turn: [0, 0.5, 0] }, () => {
    f.block(rust, [0.24, 0.004, 0.165], { at: [0, 0.003, 0] }, 0.001);
    for (const side of [1, -1]) {
      f.sheet(0xf4ecd6, 8, 1, (u, v) => {
        const t = side > 0 ? u : 1 - u;
        return [
          side * t * 0.112,
          0.006 + 0.02 * Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.7 * (1 - t * 0.55),
          mixed(0.077, -0.077, v),
        ];
      });
      for (let line = 0; line < 9; line++) {
        const z = mixed(-0.062, 0.062, line / 8);
        const end = line % 4 === 3 ? 0.07 : 0.096;
        f.sheet(0x6f675a, 5, 1, (u, v) => {
          const t = mixed(0.022, end, side > 0 ? u : 1 - u) / 0.112;
          return [
            side * t * 0.112,
            0.0068 + 0.02 * Math.sin(Math.min(1, t * 1.05) * Math.PI) ** 0.7 * (1 - t * 0.55),
            z + 0.0022 * (0.5 - v),
          ];
        });
      }
    }
    for (const side of [1, -1]) {
      f.hoop(brass, 0.017, 0.0014, 20, { at: [0.05 + side * 0.021, 0.028, 0.02], ...LYING });
      f.rod(
        brass,
        [0.05 + side * 0.038, 0.028, 0.02],
        [0.05 + side * 0.03, 0.026, -0.055],
        0.0011,
        5,
      );
      w.glass.turned(0xffffff, [0.016, 0, 0, 0.001], 16, {
        at: [0.05 + side * 0.021, 0.028, 0.02],
      });
    }
    f.rod(brass, [0.046, 0.029, 0.018], [0.054, 0.029, 0.018], 0.0014, 5);
  });
}

function chess(w: Workbench): void {
  w.stands(0.2);
  const { solid: f } = w;
  const [light, dark] = [0xe6d3a8, 0x5f4030];
  f.block(walnut, [0.36, 0.022, 0.36], { at: [0, 0.011, 0] }, 0.007);
  const cell = 0.0395;
  f.sheet(
    (u, v) => ((Math.floor(u * 8) + Math.floor(v * 8)) % 2 ? light : dark),
    8,
    8,
    (u, v) => [(u - 0.5) * 8 * cell, 0.0225, (0.5 - v) * 8 * cell],
  );
  for (const side of [1, -1]) {
    f.box(brass, [0.322, 0.0015, 0.0025], { at: [0, 0.0225, side * 0.1605] });
    f.box(brass, [0.0025, 0.0015, 0.322], { at: [side * 0.1605, 0.0225, 0] });
  }
  /** What each piece looks like above its foot: a radius and a height, over and over. */
  const heads: Readonly<Record<string, readonly number[]>> = {
    p: [0.005, 0.02, 0.007, 0.022, 0.0035, 0.025, 0.0075, 0.031, 0.006, 0.037, 0, 0.039],
    r: [0.008, 0.024, 0.01, 0.03, 0.01, 0.041, 0.007, 0.041, 0.007, 0.036, 0, 0.036],
    n: [0.007, 0.022, 0.009, 0.025, 0.006, 0.028],
    b: [
      0.005, 0.03, 0.008, 0.032, 0.004, 0.036, 0.0085, 0.044, 0.003, 0.054, 0.003, 0.057, 0, 0.059,
    ],
    q: [
      0.0055, 0.038, 0.009, 0.041, 0.005, 0.045, 0.011, 0.06, 0.006, 0.06, 0.004, 0.066, 0, 0.068,
    ],
    k: [0.006, 0.042, 0.01, 0.045, 0.0055, 0.049, 0.0105, 0.064, 0.007, 0.068, 0, 0.07],
  };
  const put = (kind: string, column: number, row: number, tone: number, turn = 0) => {
    f.within(
      { at: [(column - 3.5) * cell, 0.0226, (3.5 - row) * cell], turn: [0, turn, 0] },
      () => {
        f.turned(
          tone,
          [0.0135, 0, 0.0145, 0.004, 0.011, 0.008, 0.0055, 0.013, ...(heads[kind] ?? [])],
          14,
        );
        if (kind === 'n') {
          f.within({ at: [0, 0.028, 0] }, () => {
            f.block(
              tone,
              [0.009, 0.02, 0.012],
              { at: [0, 0.009, -0.001], turn: [-0.2, 0, 0] },
              0.003,
            );
            f.block(
              tone,
              [0.0085, 0.009, 0.019],
              { at: [0, 0.019, 0.005], turn: [0.35, 0, 0] },
              0.003,
            );
            f.cone(tone, 0.003, 0.008, 4, { at: [0, 0.027, -0.004] });
          });
        } else if (kind === 'k') {
          f.box(tone, [0.0032, 0.013, 0.0032], { at: [0, 0.075, 0] });
          f.box(tone, [0.0095, 0.0032, 0.0032], { at: [0, 0.076, 0] });
        }
      },
    );
  };
  const [white, black] = [0xefe2c4, 0x33221c];
  // A game that somebody means to come back to. It is White's move.
  for (const [kind, column, row] of [
    ['k', 6, 0],
    ['r', 5, 0],
    ['r', 0, 0],
    ['q', 3, 1],
    ['b', 2, 3],
    ['n', 5, 2],
    ['p', 0, 1],
    ['p', 1, 1],
    ['p', 4, 3],
    ['p', 5, 1],
    ['p', 6, 1],
    ['p', 7, 2],
  ] as const)
    put(kind, column, row, white, 0.4 * column);
  for (const [kind, column, row] of [
    ['k', 6, 7],
    ['r', 5, 7],
    ['r', 3, 7],
    ['q', 4, 6],
    ['n', 2, 5],
    ['b', 6, 3],
    ['p', 0, 5],
    ['p', 1, 6],
    ['p', 4, 4],
    ['p', 5, 6],
    ['p', 6, 6],
    ['p', 7, 6],
  ] as const)
    put(kind, column, row, black, Math.PI + 0.3 * column);
  f.within({ at: [0.2, 0.002, 0.08], turn: [0, 0, 0] }, () => {
    f.within({ at: [0, 0.0135, 0], turn: [Math.PI / 2, 0, 0.5] }, () =>
      f.turned(
        white,
        [
          0.0135, -0.02, 0.0145, -0.016, 0.011, -0.012, 0.0055, -0.007, 0.0055, 0.002, 0.0075,
          0.009, 0, 0.018,
        ],
        12,
      ),
    );
  });
}

function orrery(w: Workbench): void {
  w.stands(0.17);
  const { solid: f } = w;
  f.turned(
    [walnut, walnut, brass, walnut, brass, brass],
    [0.1, 0, 0.105, 0.016, 0.092, 0.026, 0.06, 0.03, 0.03, 0.045, 0.014, 0.06, 0.009, 0.075],
    28,
  );
  f.rod(brass, [0, 0.07, 0], [0, 0.2, 0], 0.005, 10);
  ball(f, LAMP, 0.027, [0, 0.215, 0], 20);
  f.hoop(brass, 0.036, 0.0022, 26, { at: [0, 0.215, 0], turn: [Math.PI / 2, 0.3, 0] });
  fade(w.shine, [0, 0.05, 0.11, 0.2], [0x7a5628, 0x5a3d18, 0x201408, 0], { at: [0, 0.0045, 0] });
  // A hoop with the days marked round it.
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    f.within({ at: [Math.cos(a) * 0.088, 0.0275, Math.sin(a) * 0.088], turn: [0, -a, 0] }, () =>
      f.box(i % 4 ? brass : accent, [i % 4 ? 0.005 : 0.009, 0.0015, 0.0015]),
    );
  }
  w.own.push({ at: [0, 0.215, 0], power: 0.35 });
  const worlds: readonly (readonly [
    out: number,
    size: number,
    high: number,
    year: number,
    tint: number,
    band: number,
  ])[] = [
    [0.062, 0.0075, 0.1, 9, 0xb0a08a, 0x8f8068],
    [0.092, 0.012, 0.118, 17, 0xd8a05a, 0xe9c890],
    [0.13, 0.0145, 0.136, 31, 0x3f7c8a, 0xd8d0ba],
    [0.168, 0.02, 0.154, 58, 0xc97b5a, 0xf0d9b0],
  ];
  for (const [i, [out, size, high, year, tint, band]] of worlds.entries())
    w.limb(
      [0, high, 0],
      (bone, time) => {
        bone.rotation.y = i * 2.1 + (time / year) * TAU;
        return undefined;
      },
      (g) => {
        g.turned(brass, [0.011, -0.006, 0.0125, 0, 0.011, 0.006], 18);
        g.rod(brass, [0, 0, 0], [out, 0, 0], 0.0022, 6);
        const up = 0.215 - high;
        g.pipe(brass, [out - 0.004, 0, 0, out, 0, 0, out, up - size * 0.8, 0], 0.0022, 6, 0.012);
        g.within({ at: [out, up, 0], turn: [0, 0, 0.35] }, () => {
          g.sheet(
            (u, v) => (Math.sin(v * 19 + 2 * Math.sin(u * TAU * 2)) > 0.35 ? band : tint),
            18,
            11,
            (u, v) => {
              const [a, b] = [-u * TAU, (v - 0.5) * Math.PI];
              return [
                Math.cos(a) * Math.cos(b) * size,
                Math.sin(b) * size,
                Math.sin(a) * Math.cos(b) * size,
              ];
            },
          );
          if (i === 3) {
            // The large one has its ring.
            g.sheet(
              (_u, v) => (v < 0.5 ? 0xe9d6ae : 0xb89466),
              32,
              2,
              (u, v) => [
                Math.cos(u * TAU) * size * (1.35 + 0.5 * v),
                0,
                Math.sin(u * TAU) * size * (1.35 + 0.5 * v),
              ],
            );
            g.sheet(
              (_u, v) => (v < 0.5 ? 0xe9d6ae : 0xb89466),
              32,
              2,
              (u, v) => [
                Math.cos(-u * TAU) * size * (1.35 + 0.5 * v),
                -0.0004,
                Math.sin(-u * TAU) * size * (1.35 + 0.5 * v),
              ],
            );
          }
        });
        if (i === 2) {
          g.rod(brass, [out, up - size * 0.8, 0], [out + 0.024, up - size * 0.3, 0.004], 0.0012, 5);
          ball(g, 0xe6e0d0, 0.0045, [out + 0.025, up, 0.005], 10);
        }
      },
    );
}

function globe(w: Workbench): void {
  w.stands(0.13);
  const { solid: f } = w;
  f.turned(
    [walnut, walnut, brass, walnut, brass],
    [0.095, 0, 0.1, 0.014, 0.07, 0.024, 0.022, 0.034, 0.016, 0.06, 0.02, 0.066],
    26,
  );
  f.within({ at: [0, 0.205, 0], turn: [0, 0.5, 0] }, () => {
    f.sweep(
      brass,
      evenly(-0.62 * Math.PI, 0.5 * Math.PI + 0.12, 32).map((a) => ({
        at: [Math.cos(a) * 0.137, Math.sin(a) * 0.137, 0],
        up: [Math.cos(a), Math.sin(a), 0],
      })),
      [
        [0.007, -0.003],
        [0.007, 0.003],
        [-0.007, 0.003],
        [-0.007, -0.003],
      ],
    );
  });
  w.limb(
    [0, 0.205, 0],
    (bone, time) => {
      // The last push it was given is still in it.
      bone.rotation.set(0, 0.5, -0.35);
      bone.rotateY(time * 0.05);
      return undefined;
    },
    (g) => {
      const land = (a: number, b: number) =>
        Math.sin(a * 2 + 1.3 * Math.sin(b * 3)) +
        Math.sin(b * 4 + a) +
        0.5 * Math.sin(a * 5 - b * 6);
      g.sheet(
        (u, v) => {
          const [a, b] = [u * TAU, (v - 0.5) * Math.PI];
          if (Math.abs(b) > 1.28) return 0xe9e4d2;
          const h = land(a, b);
          if (h > 1.25) return 0x8d7a4c;
          if (h > 0.75) return 0xc2a566;
          if (h > 0.6) return 0xe6d6a4;
          return Math.floor(u * 48) % 6 === 0 || Math.floor(v * 28) % 7 === 0
            ? 0x5a96a0
            : h > 0
              ? 0x4b8794
              : 0x3a7180;
        },
        48,
        28,
        (u, v) => {
          const [a, b] = [-u * TAU, (v - 0.5) * Math.PI];
          return [
            Math.cos(a) * Math.cos(b) * 0.12,
            Math.sin(b) * 0.12,
            Math.sin(a) * Math.cos(b) * 0.12,
          ];
        },
      );
      g.rod(brass, [0, -0.142, 0], [0, 0.142, 0], 0.004, 8);
      for (const side of [1, -1]) ball(g, brass, 0.008, [0, side * 0.146, 0], 10);
    },
  );
}

// ------------------------------------------------------------------------------- On a wall

/** Land and water that belong to no place in particular, for a chart. */
const coast = (x: number, y: number) =>
  Math.sin(x * 5.2 + 1.1) * 0.5 +
  Math.sin(y * 6.1 - x * 2.3) * 0.55 +
  Math.sin(x * 11 + y * 9) * 0.22 +
  (x - 0.55) * 1.1;

function chart(w: Workbench): void {
  w.hangs(0.43, 0.32);
  framed(w, [0, 0.03], [0.78, 0.54], (f) => {
    const [a, b, z] = [0.34, 0.225, 0.0115];
    f.sheet(
      (u, v) => {
        const h = coast(u, v);
        if (h > 0.95) return 0xc9ab73;
        if (h > 0.55) return 0xddc592;
        if (h > 0.46) return 0x8a7046;
        if (h > 0.25) return 0xb9d8ce;
        if (h > -0.1) return 0x93c0bd;
        return h > -0.5 ? 0x74a7ab : 0x5b9099;
      },
      68,
      45,
      (u, v) => [mixed(-a, a, u), mixed(-b, b, v), z],
    );
    // Lines of bearing from a rose in the open water.
    const [rx, ry] = [-0.17, -0.09];
    for (let i = 0; i < 16; i++) {
      const [c, s] = [Math.cos((i / 16) * TAU), Math.sin((i / 16) * TAU)];
      const far = Math.min(
        c ? (Math.sign(c) * a - rx) / c : 9,
        s ? (Math.sign(s) * b - ry) / s : 9,
      );
      f.beam(
        0x9c6a4a,
        [rx + c * 0.03, ry + s * 0.03, z + 0.0008],
        [rx + c * far, ry + s * far, z + 0.0008],
        0.0011,
        0.0004,
        [0, 0, 1],
      );
      const long = i % 4 === 0 ? 0.052 : i % 2 ? 0.02 : 0.034;
      for (const side of [1, -1]) {
        const root: Triple = [
          rx - s * 0.007 * side + c * 0.008,
          ry + c * 0.007 * side + s * 0.008,
          z + 0.0014,
        ];
        const [p, q]: [Triple, Triple] = [
          [rx, ry, z + 0.0014],
          [rx + c * long, ry + s * long, z + 0.0014],
        ];
        if (side > 0) f.quad(p, q, root, root, [rust]);
        else f.quad(p, root, q, q, [linen]);
      }
    }
    for (const side of [1, -1]) {
      for (const inset of [0, 0.012]) {
        f.box(walnut, [2 * a + 0.03 - inset, 0.0022, 0.001], {
          at: [0, side * (b + 0.013 - inset / 2), z + 0.0004],
        });
        f.box(walnut, [0.0022, 2 * b + 0.028 - inset, 0.001], {
          at: [side * (a + 0.014 - inset / 2), 0, z + 0.0004],
        });
      }
    }
    f.box(0xf1ead6, [0.17, 0.05, 0.001], { at: [0.2, -0.185, z + 0.0012] });
    f.letters('BASIN', walnut, 0.022, { at: [0.2, -0.185, z + 0.002] });
    f.pipe(
      rust,
      [
        -0.3,
        0.17,
        z + 0.001,
        -0.2,
        0.08,
        z + 0.001,
        -0.22,
        -0.02,
        z + 0.001,
        -0.06,
        -0.12,
        z + 0.001,
        0.02,
        -0.2,
        z + 0.001,
      ],
      0.0016,
      4,
      0.05,
    );
  });
}

function clock(w: Workbench): void {
  w.hangs(0.17, 0.36);
  const { solid: f, glass } = w;
  // A tall case with a door of glass, a round face above and the pendulum below it.
  f.block(walnut, [0.3, 0.6, 0.02], { at: [0, 0, 0.012] }, 0.004);
  for (const side of [1, -1])
    f.block(oak, [0.032, 0.6, 0.1], { at: [side * 0.144, 0, 0.055] }, 0.009);
  f.block(oak, [0.34, 0.032, 0.115], { at: [0, -0.31, 0.058] }, 0.01);
  f.block(walnut, [0.26, 0.03, 0.09], { at: [0, -0.337, 0.048] }, 0.01);
  f.block(oak, [0.35, 0.03, 0.12], { at: [0, 0.305, 0.06] }, 0.01);
  f.sheet(oak, 16, 1, (u, v) => {
    const a = mixed(Math.PI - 0.42, 0.42, u);
    return [Math.cos(a) * 0.185, 0.245 + Math.sin(a) * 0.185, v ? 0.012 : 0.112];
  });
  f.sheet(walnut, 16, 1, (u, v) => {
    const a = mixed(Math.PI - 0.42, 0.42, u);
    return [Math.cos(a) * 0.185, v ? 0.245 + Math.sin(a) * 0.185 : 0.318, 0.112];
  });
  ball(f, brass, 0.016, [0, 0.448, 0.06], 12);
  const [fy, fz] = [0.16, 0.055];
  f.turned([brass, brass, 0xf4ecd6], [0.128, 0, 0.126, 0.014, 0.112, 0.01, 0, 0.01], 36, {
    at: [0, fy, fz],
    ...LYING,
  });
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const [long, thick] =
      i % 15 === 0 ? [0.02, 0.006] : i % 5 === 0 ? [0.016, 0.0035] : [0.006, 0.0014];
    f.within(
      { at: [Math.sin(a) * 0.098, fy + Math.cos(a) * 0.098, fz + 0.0112], turn: [0, 0, -a] },
      () => f.box(seal, [thick, long, 0.0008]),
    );
  }
  const hand = (g: Slipway, long: number, thick: number, z: number, tint: number) => {
    g.beam(tint, [0, -long * 0.18, z], [0, long, z], thick, 0.0016, [0, 0, 1]);
    g.turned(tint, [thick * 1.3, z - 0.001, 0, z + 0.002], 12, LYING);
  };
  const face: Triple = [0, fy, fz + 0.013];
  for (const [period, long, thick, z, tint] of [
    [43200, 0.056, 0.0075, 0, seal],
    [3600, 0.086, 0.005, 0.003, seal],
    [60, 0.092, 0.0018, 0.006, accent],
  ] as const)
    w.limb(
      face,
      (bone, _time, hours) => {
        // It was ten past ten when somebody hung it up. The thin one goes on in steps.
        const now = 36600 + (period === 60 ? Math.floor(hours) : hours);
        bone.rotation.z = (-(now % period) / period) * TAU;
        return undefined;
      },
      (g) => {
        hand(g, long, thick, z, tint);
      },
    );
  w.limb(
    [0, 0.02, 0.042],
    (bone, time) => {
      bone.rotation.z = 0.11 * Math.sin(time * Math.PI);
      return 'hangs';
    },
    (g) => {
      g.rod(oak, [0, 0.02, 0], [0, -0.2, 0], 0.0045, 6);
      g.turned([brass, brass, brass], [0.042, -0.004, 0.044, 0, 0.03, 0.007, 0, 0.01], 28, {
        at: [0, -0.22, 0],
        ...LYING,
      });
      g.turned(brass, [0, -0.008, 0.03, -0.006, 0.042, -0.004], 28, {
        at: [0, -0.22, 0],
        ...LYING,
      });
    },
  );
  glass.quad(
    [-0.128, -0.294, 0.1],
    [0.128, -0.294, 0.1],
    [0.128, 0.29, 0.1],
    [-0.128, 0.29, 0.1],
    [0xffffff],
  );
  f.block(brass, [0.256, 0.005, 0.006], { at: [0, 0.035, 0.1] });
  f.turned(brass, [0.004, 0, 0.009, 0.01, 0, 0.014], 10, { at: [0.144, -0.06, 0.106], ...LYING });
}

function flags(w: Workbench): void {
  const { solid: f } = w;
  const [half, sag] = [0.68, 0.17];
  const line = (t: number): Triple => [
    mixed(-half, half, t),
    0.22 - sag * (1 - (2 * t - 1) ** 2),
    0.035,
  ];
  for (const t of [0, 1]) {
    const [x, y] = line(t);
    f.turned([brass, brass], [0.018, 0, 0.014, 0.008, 0, 0.01], 14, {
      at: [x, y + 0.004, 0.002],
      ...LYING,
    });
    f.pipe(brass, [x, y + 0.004, 0.006, x, y + 0.004, 0.035, x, y + 0.02, 0.042], 0.004, 6, 0.01);
  }
  f.pipe(0xcbb78c, evenly(0, 1, 18).flatMap(line), 0.0035, 6, 0.02);
  for (const t of [0, 1]) {
    const [x, y] = line(t);
    f.pipe(
      0xcbb78c,
      [
        x,
        y,
        0.035,
        x + (t ? 0.012 : -0.012),
        y - 0.06,
        0.03,
        x + (t ? 0.005 : -0.005),
        y - 0.13,
        0.028,
      ],
      0.003,
      5,
      0.03,
    );
  }
  const looks: readonly ((u: number, v: number) => number)[] = [
    (u, v) => (Math.abs(u - 0.5) < 0.17 || Math.abs(v - 0.5) < 0.17 ? pale : rust),
    (u) => (u < 0.5 ? ochre : 0x2f5f86),
    (u, v) => (Math.hypot(u - 0.5, v - 0.5) < 0.27 ? pale : 0x2f5f86),
    (u, v) => ((Math.floor(u * 2) + Math.floor(v * 2)) % 2 ? pale : accent),
    (_u, v) => (v < 0.34 || v > 0.67 ? 0x3f7b62 : pale),
    (u, v) => (Math.abs(u - v) < 0.15 || Math.abs(u + v - 1) < 0.15 ? rust : pale),
    (u, v) => (u > 0.28 && u < 0.72 && v > 0.28 && v < 0.72 ? 0x2f5f86 : ochre),
  ];
  for (const [i, look] of looks.entries()) {
    const at = line((i + 0.5) / looks.length + (i === 3 ? 0 : 0.002 * (i - 3)));
    const [wide, tall] = [0.135, 0.15];
    w.limb(
      at,
      (bone, time) => {
        bone.rotation.x = 0.05 * Math.sin(time * 1.1 + i * 1.3) + 0.02 * Math.sin(time * 2.7 + i);
        bone.rotation.z = 0.02 * uneven(time * 0.9 + i * 0.7);
        return 'hangs';
      },
      (g) => {
        const drape = (u: number, v: number, back = 0): Triple => [
          (u - 0.5) * wide,
          -0.004 - (1 - v) * tall,
          0.011 * Math.sin(u * 7 + i) * (1 - v) + 0.012 * (1 - v) - back,
        ];
        g.sheet(look, 9, 9, (u, v) => drape(u, v));
        g.sheet(
          (u, v) => look(1 - u, v),
          9,
          9,
          (u, v) => drape(1 - u, v, 0.0012),
        );
        g.rod(linen, [-wide / 2, -0.003, 0], [wide / 2, -0.003, 0], 0.0032, 5);
      },
    );
  }
  fade(
    w.shadow,
    [0, 0.6, 1],
    [0x3a3a3a, 0x303030, 0],
    { at: [0, 0, 0.004], turn: [Math.PI / 2, 0, 0], scale: [0.74, 1, 0.17] },
    0.4,
  );
}

function weaving(w: Workbench): void {
  w.hangs(0.34, 0.42);
  const { solid: f } = w;
  const top = 0.36;
  for (const side of [1, -1]) {
    f.turned(brass, [0.016, 0, 0.012, 0.008, 0, 0.01], 14, {
      at: [side * 0.24, top + 0.08, 0.002],
      ...LYING,
    });
    f.pipe(0xcbb78c, [side * 0.24, top + 0.08, 0.012, side * 0.3, top + 0.01, 0.026], 0.0035, 5);
  }
  f.pipe(
    0xcbb78c,
    [-0.24, top + 0.08, 0.012, 0, top + 0.055, 0.014, 0.24, top + 0.08, 0.012],
    0.0035,
    5,
    0.1,
  );
  f.rod(walnut, [-0.36, top, 0.026], [0.36, top, 0.026], 0.013, 12);
  for (const side of [1, -1]) ball(f, brass, 0.018, [side * 0.365, top, 0.026], 12);
  const [wide, tall, columns, rows] = [0.6, 0.62, 44, 46] as const;
  w.limb(
    [0, top, 0.034],
    (bone, time) => {
      bone.rotation.x = 0.012 * uneven(time * 0.7);
      return 'hangs';
    },
    (g) => {
      // The sun going down into a swell, in eight colours of wool.
      const tone = (u: number, v: number) => {
        const [x, y] = [Math.floor(u * columns), Math.floor(v * rows)];
        if (x < 1 || x > columns - 2 || y < 1 || y > rows - 2) return 0x7a3327;
        if (y === 2 || y === rows - 3) return (x >> 1) % 2 ? ochre : 0x2f4b58;
        const [px, py] = [(x + 0.5) / columns - 0.5, (y + 0.5) / rows];
        const away = Math.hypot(px * 1.0, py - 0.47);
        const sea = 0.44;
        if (py > sea) {
          if (away < 0.17) return 0xf0b35a;
          if (away < 0.2) return linen;
          const ray = Math.floor((Math.atan2(py - 0.44, px) / Math.PI) * 13);
          if (away < 0.36) return ray % 2 ? 0xd9764a : 0xe39a5c;
          return ray % 2 ? 0xb4523a : 0xc9653f;
        }
        const wave = Math.floor((sea - py) * 26 + 1.5 * Math.sin(px * 19 + py * 8));
        const glint = Math.abs(px) < 0.05 + 0.1 * (sea - py) && wave % 2 === 0;
        return glint
          ? 0xe9b06a
          : ([0x2f6670, 0x3d8086, 0x24505f, 0x5a9a98][((wave % 4) + 4) % 4] ?? cloth);
      };
      const hung = (u: number, v: number, back = 0): Triple => [
        (u - 0.5) * wide,
        -(1 - v) * tall,
        0.006 * Math.sin(u * 9) * (1 - v) - back,
      ];
      g.sheet(tone, columns, rows, (u, v) => hung(u, v));
      g.sheet(0x7a4a3a, 8, 8, (u, v) => hung(1 - u, v, 0.004));
      for (let i = 0; i < 23; i++) {
        const x = (i / 22 - 0.5) * (wide - 0.02);
        const long = 0.065 + 0.012 * speck(i, 4);
        g.rod(
          [linen, ochre, rust][i % 3] ?? linen,
          [x, -tall, 0.002],
          [x + 0.004 * Math.sin(i * 2), -tall - long, 0.002],
          0.0035,
          5,
          0.006,
        );
        ball(g, 0x7a3327, 0.0055, [x, -tall - 0.012, 0.002], 6);
      }
    },
  );
}

function jars(w: Workbench): void {
  w.hangs(0.41, 0.1, 0.2);
  const { solid: f, glass } = w;
  const y = -0.12;
  f.block(walnut, [0.8, 0.024, 0.15], { at: [0, y, 0.078] }, 0.008);
  f.block(walnut, [0.8, 0.05, 0.016], { at: [0, y - 0.03, 0.01] }, 0.006);
  for (const side of [1, -1])
    f.pipe(
      brass,
      [side * 0.3, y - 0.012, 0.13, side * 0.3, y - 0.05, 0.075, side * 0.3, y - 0.12, 0.012],
      0.007,
      8,
      0.05,
    );
  f.rod(brass, [-0.385, y + 0.045, 0.142], [0.385, y + 0.045, 0.142], 0.0045, 8);
  for (const x of [-0.385, 0, 0.385])
    f.rod(brass, [x, y + 0.012, 0.142], [x, y + 0.045, 0.142], 0.0045, 8);
  const stood: readonly (readonly [
    x: number,
    r: number,
    tall: number,
    inside: number,
    lid: number,
  ])[] = [
    [-0.33, 0.044, 0.15, 0xd9a24a, walnut],
    [-0.225, 0.036, 0.11, 0x8c3b2e, brass],
    [-0.13, 0.048, 0.19, GLOW, brass],
    [-0.02, 0.038, 0.125, 0xe9e2f0, walnut],
    [0.075, 0.034, 0.1, 0x4d7a52, brass],
    [0.17, 0.045, 0.165, 0x5a4a7a, walnut],
  ];
  for (const [i, [x, r, tall, inside, lid]] of stood.entries())
    w.within({ at: [x, y + 0.012, 0.074] }, () => {
      const level = tall * (inside === GLOW ? 0.34 : 0.5 + 0.22 * speck(i, 8));
      if (i % 2 && inside !== GLOW)
        for (let k = 0; k < 26; k++) {
          const [a, d] = [k * 2.4, r * 0.82 * Math.sqrt(((k % 9) + 0.5) / 9)];
          ball(
            f,
            k % 3 ? inside : pale,
            r * 0.2,
            [Math.cos(a) * d, r * 0.2 + level * (k / 30), Math.sin(a) * d],
            6,
          );
        }
      else
        f.turned(
          [inside, inside, inside],
          [0, 0.004, r * 0.9, 0.004, r * 0.92, level, 0, level + 0.004],
          18,
        );
      f.turned(
        [lid, lid, lid],
        [r * 0.8, tall * 0.86, r * 0.9, tall * 0.87, r * 0.88, tall, 0, tall + 0.004],
        18,
      );
      f.quad(
        [-r * 0.62, tall * 0.3, r * 0.82],
        [r * 0.62, tall * 0.3, r * 0.82],
        [r * 0.62, tall * 0.52, r * 0.82],
        [-r * 0.62, tall * 0.52, r * 0.82],
        [0xf1ead6],
      );
      glass.turned(
        0xcfeee8,
        [r * 0.96, 0, r, 0.006, r, tall * 0.72, r * 0.84, tall * 0.82, r * 0.84, tall * 0.87],
        22,
      );
    });
  // A pot at the end of the row, with something in it that has found the edge.
  f.turned(
    [0xb8683f, 0xc98055, 0x4a3526],
    [0.034, y + 0.012, 0.05, y + 0.08, 0.054, y + 0.09, 0, y + 0.082],
    18,
    { at: [0.3, 0, 0.074] },
  );
  for (let i = 0; i < 5; i++) {
    const [x, long] = [0.27 + 0.019 * i, 0.17 + 0.1 * speck(i, 6)];
    w.limb(
      [x, y + 0.085, 0.1],
      (bone, time) => {
        bone.rotation.z = 0.03 * uneven(time * 0.8 + i);
        return 'hangs';
      },
      (g) => {
        g.pipe(
          0x6d8f4e,
          [
            0,
            0,
            0,
            0.004 * i - 0.008,
            0.012,
            0.055,
            0.01 * (i - 2),
            -long * 0.5,
            0.066,
            0.014 * (i - 2),
            -long,
            0.06,
          ],
          0.002,
          4,
          0.04,
        );
        for (let k = 1; k < 8; k++) {
          const t = k / 8;
          for (const side of [1, -1])
            leaf(
              g,
              k % 2 ? 0x5f9250 : 0x7fae5c,
              [0.034 * (1.1 - t * 0.5), 0.026],
              [0.006, 0.014],
              {
                at: [0.013 * (i - 2) * t, 0.01 - long * t, 0.064],
                turn: [0.5, side * (0.5 + 0.2 * k) + (side > 0 ? 0 : Math.PI), 0],
              },
              0xc4d99a,
            );
        }
      },
    );
  }
  for (let i = 0; i < 6; i++)
    leaf(
      f,
      0x6fa05a,
      [0.055, 0.04],
      [0.03, 0.02],
      { at: [0.3, y + 0.085, 0.074], turn: [0, i * 1.05, 0.5] },
      0xc4d99a,
    );
}

function pressed(w: Workbench): void {
  w.hangs(0.39, 0.22);
  const drawings: readonly ((f: Slipway) => void)[] = [
    (f) => {
      for (let i = -4; i <= 4; i++) {
        const lean = i * 0.17;
        const tall = 0.27 - 0.018 * i * i * 0.5;
        f.sheet(i % 2 ? 0x6f8b4a : 0x55763f, 2, 9, (u, v) => [
          Math.sin(lean * v * 1.5) * tall +
            (u - 0.5) * 0.017 * Math.sin(Math.PI * (0.12 + v * 0.86)),
          -0.135 + v * tall * Math.cos(lean * 0.8),
          0.0125,
        ]);
      }
    },
    (f) => {
      f.pipe(0x8c4a3a, [0, -0.13, 0.013, 0.008, 0, 0.013, -0.006, 0.12, 0.013], 0.0022, 5, 0.06);
      for (let i = 0; i < 11; i++) {
        const [y, side] = [-0.09 + i * 0.019, i % 2 ? 1 : -1];
        const long = 0.06 * (1.15 - i * 0.06);
        for (let k = 0; k < 4; k++)
          f.beam(
            k % 2 ? 0xb0573c : 0x9e4632,
            [side * long * k * 0.2, y + k * 0.006, 0.0128],
            [side * long * (0.4 + k * 0.2), y + 0.022 + (k - 1) * 0.014, 0.0128],
            0.0052,
            0.0008,
            [0, 0, 1],
          );
      }
    },
    (f) => {
      for (let i = 0; i < 5; i++) {
        const [a, r] = [i * 1.26 + 0.3, 0.052];
        f.sheet(i % 2 ? 0x3f7b78 : 0x568f86, 3, 6, (u, v) => {
          const half = 0.034 * Math.sin(Math.PI * Math.min(1, 0.05 + v * 0.95) ** 0.7);
          const [x, y] = [r * 1.9 * v, (u - 0.5) * 2 * half];
          return [
            Math.cos(a) * x + Math.sin(a) * y,
            Math.sin(a) * x - Math.cos(a) * y + 0.015,
            0.0125 + 0.0004 * i,
          ];
        });
      }
      f.turned(ochre, [0.012, 0, 0, 0.003], 14, { at: [0, 0.015, 0.0145], ...LYING });
    },
  ];
  for (const [i, picture] of drawings.entries())
    framed(w, [(i - 1) * 0.265, i === 1 ? 0.03 : 0], [0.2, 0.32], picture, i === 1 ? oak : walnut);
}

function lifeRing(w: Workbench): void {
  w.hangs(0.3, 0.3);
  const { solid: f } = w;
  const [r, thick, z] = [0.235, 0.062, 0.062];
  const word = 'HORIZON';
  f.sheet(
    (u) => (Math.abs(((u * 4 + 0.5) % 1) - 0.5) < 0.17 ? accent : pale),
    72,
    14,
    (u, v) => {
      const [a, b] = [u * TAU, v * TAU];
      const out = r + Math.cos(b) * thick;
      return [Math.cos(a) * out, Math.sin(a) * out, z + Math.sin(b) * thick * 0.82];
    },
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    for (const side of [1, -1]) {
      const at = a + side * 0.27;
      f.within({ at: [Math.cos(at) * r, Math.sin(at) * r, z], turn: [0, 0, at] }, () => {
        f.hoop(0x9c8a62, thick + 0.002, 0.0035, 18, {
          turn: [Math.PI / 2, 0, 0],
          scale: [1, 0.82, 1],
        });
      });
    }
  }
  // The line round it, slack between where it is made fast.
  f.sweep(
    0xcbb78c,
    evenly(0, 1, 64)
      .slice(0, -1)
      .map((t) => {
        const a = t * TAU + Math.PI / 4;
        const out = r + thick + 0.004 + 0.016 * (1 - Math.abs(Math.cos(2 * a)));
        return { at: [Math.cos(-a) * out, Math.sin(-a) * out, z], up: [0, 0, 1] };
      }),
    round(0.005, 6),
    true,
  );
  for (let i = 0; i < word.length; i++) {
    const a = Math.PI / 2 - (i - (word.length - 1) / 2) * 0.155;
    const at: Triple = [Math.cos(a) * r, Math.sin(a) * r, z + thick * 0.825];
    f.within({ at, turn: [0, 0, a - Math.PI / 2] }, () =>
      f.letters(word.charAt(i), 0x26363f, 0.04, { at: [0.006, 0, 0] }, 0.2),
    );
  }
  f.turned([brass, brass], [0.016, 0, 0.012, 0.01, 0, 0.012], 14, {
    at: [0, 0.33, 0.004],
    ...LYING,
  });
  f.pipe(0xcbb78c, [-0.05, 0.29, z - 0.01, 0, 0.342, 0.018, 0.05, 0.29, z - 0.01], 0.004, 5, 0.02);
}

const models: Readonly<Record<string, (w: Workbench) => void>> = {
  ...{ plant, armchair, rug, telescope, aquarium, helmet, garden, shells, manta, lantern, books },
  ...{ chess, orrery, globe, chart, clock, flags, weaving, jars, pressed },
  reading_lamp: readingLamp,
  life_ring: lifeRing,
};

/** One piece, freshly made, or null where nobody knows how. */
export function making(key: string): Workbench | null {
  const make = models[key];
  if (!make) return null;
  const bench = new Workbench();
  make(bench);
  return bench;
}
