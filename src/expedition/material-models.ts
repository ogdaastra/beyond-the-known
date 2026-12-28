import type { BufferGeometry } from 'three';
import { CLAM } from '../contracts';
import {
  Carver,
  blend,
  curve,
  dice,
  dim,
  facing,
  lerp,
  lumps,
  shade,
  smooth,
  tipped,
  TAU,
  TURN,
  type Paint,
  type Shade,
  type Triple,
} from './carve';
import type { DepositModel } from './deposit-models';
import { bare, block, cells, shard, sparCluster, sprinkle } from './early-finds';
import { emberSkin, emberVent } from './ember-vent';
import { openingShape } from './opening';

const { cos, max, min, PI, sin, sqrt } = Math;

/** The size of a part that is folded away at 0. It never goes altogether, or its points would. */
const folded = (out: number) => min(1, max(4e-3, out));

/** The same model with nothing gone, then with one piece gone, and so on. */
export const pieces = (count: number, build: (gone: number) => BufferGeometry) =>
  Array.from({ length: count }, (_, gone) => () => build(gone));

/** Leaves in a ring round a foot. Each is given how far out it goes, how high, and how wide it is. */
export function rosette(
  c: Carver,
  [foot, tip]: readonly [Shade, Shade],
  count: number,
  seed: number,
  { far, high, wide, near = 0.02, rows = 9 }: RosetteLook,
): void {
  const roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const a = i * TURN + roll(-0.2, 0.2);
    const [x, z] = [cos(a), sin(a)];
    const [out, up] = [far * roll(0.75, 1.2), high * roll(0.7, 1.25)];
    c.leaf(
      ({ u, v }) => dim(blend(foot, tip, u), 1.08 - 0.26 * (1 - smooth(Math.abs(v), 0, 0.2))),
      curve([[x * near, -0.01, z * near], [x * out * 0.42, up, z * out * 0.42], [x * out, up * 0.55, z * out]], rows), // prettier-ignore
      {
        side: [-z, 0, x],
        width: (t) => wide * sin(PI * (0.12 + 0.88 * t)) ** 0.75 + 0.003,
        cup: 0.38,
        ripple: [2, 0.1],
        phase: i,
      },
    );
  }
}
interface RosetteLook {
  far: number;
  high: number;
  wide: number;
  near?: number;
  rows?: number;
}

// ------------------------------------------------------------------------------------ Land

/** A drying pan of red clay, cracked into plates that curl at the edges. */
function clayPan(): BufferGeometry {
  const c = new Carver();
  const roll = dice(3);
  const [wet, red, dry, pale] = [0x6a2a1b, 0x9d4129, 0xc9674a, 0xeba582].map((t) => shade(t));
  if (!wet || !red || !dry || !pale) throw new Error('No clay');
  c.bed(({ rise, u }) => blend(wet, red, 0.3 + 0.6 * rise + 0.3 * u), 1, 0.075, 2, {
    rough: 0.02,
    rings: 10,
    sides: 44,
  });
  for (const { x, z, reach } of cells(20, 0.2, 0.012, 6)) {
    const out = Math.hypot(x, z);
    const tone = roll(-0.2, 0.3);
    c.plate(
      ({ u, rise, up }) =>
        blend(
          wet,
          blend(blend(red, dry, 0.75 + tone + rise), pale, smooth(u, 0.45, 1) * 0.6),
          smooth(up, 0.1, 0.7),
        ),
      reach,
      {
        at: [x, 0.072 + 0.02 * (1 - out), z],
        turn: tipped(Math.atan2(z, x), roll(-0.07, 0.03)),
        curl: roll(0.9, 2.1),
        thick: 0.045,
      },
    );
  }
  // Lumps have worked loose, still dark with water.
  const clod: Paint = ({ up, rise }) => blend(wet, dry, 0.35 + 0.4 * up + 0.7 * rise);
  c.rock(clod, { at: [0.5, 0.17, 0.34], size: [0.19, 0.12, 0.16], seed: 4, edge: 9 });
  c.rock(clod, { at: [-0.58, 0.13, 0.2], size: [0.13, 0.09, 0.12], seed: 5, edge: 9 });
  sprinkle(c, [clod, dry], 12, 8, { size: 0.035, from: 0.5, to: 0.95, rise: () => 0.07 });
  return c.build(0.08, 0.24);
}

/** Blocks of close-grained lava, set like courses in a wall and coming off from the top. */
function basaltOutcrop(gone: number): BufferGeometry {
  const c = new Carver();
  const roll = dice(12);
  const [dark, iron, worn, lichen] = [0x2b3036, 0x474e57, 0x818b92, 0xb3a052].map((t) => shade(t));
  if (!dark || !iron || !worn || !lichen) throw new Error('No basalt');
  const face =
    (tone: number): Paint =>
    ({ up, x, y, z }) => {
      const patch = lumps(x * 4 + tone * 20, y * 4, z * 4);
      const wall = blend(blend(dark, iron, 0.55 + tone + patch), worn, 0.75 * smooth(up, 0.3, 1));
      return blend(wall, lichen, 0.7 * smooth(patch + 0.12 * up, 0.24, 0.3));
    };
  const courses = [
    { y: -0.06, h: 0.44, half: 0.62 },
    { y: 0.36, h: 0.38, half: 0.5 },
    { y: 0.73, h: 0.35, half: 0.36 },
  ];
  courses.forEach(({ y, h, half }, course) => {
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + course * 0.7 + 0.3;
      const r = i ? half * 0.72 : 0;
      const wide = (0.42 + 0.12 * roll()) * (1.2 - course * 0.1);
      const [deep, high, turn, tilt] = [wide * roll(0.8, 1), h * roll(0.92, 1.1), roll(-0.2, 0.2), roll(-0.05, 0.05)]; // prettier-ignore
      if (course >= 3 - gone) continue;
      block(c, face(roll(-0.2, 0.2)), [wide, high, deep], course * 9 + i, {
        at: [cos(a) * r, y, sin(a) * r * 0.86],
        turn: [tilt, a * 0.5 + turn, tilt],
      });
    }
  });
  // A new break is paler than weathered rock, and leaves its crumbs behind.
  const fresh: Paint = ({ up, rise }) =>
    blend(shade(0x6d7780), shade(0xb4bdc2), 0.4 * up + 0.3 + rise);
  if (gone) {
    const y = [0, 0.7, 0.34][gone] ?? 0.34;
    for (let i = 0; i < 7; i++)
      c.slab(fresh, [0.3 - 0.02 * i, 0.05, 0.22], 40 + i, {
        at: [cos(i * 1.1) * 0.25, y, sin(i * 1.1) * 0.22],
        turn: [0.16 * sin(i * 3), i, 0.16 * cos(i * 2)],
      });
  }
  sprinkle(c, [face(0.1), fresh], 9 + gone * 7, 5, { size: 0.07, from: 0.62, to: 0.98 });
  return c.build(0.3);
}

/** A vein across a rock face, cut out from one end to the other. +Y is out of the rock. */
function seam(
  gone: number,
  host: Paint,
  vein: (c: Carver, x: number, z: number, i: number) => void,
  groove: number,
): BufferGeometry {
  const c = new Carver();
  const roll = dice(16);
  const SPAN = 0.92;
  const line = (x: number) => 0.12 * sin(x * 3.1 + 0.4) + 0.05 * sin(x * 8.3);
  // Two broken lips of rock stand proud of the face, with the vein between them.
  for (const side of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const x = lerp(-SPAN, SPAN, (i + 0.5 * roll()) / 5.4) * 0.95;
      const end = 1 - 0.55 * Math.abs(x / SPAN) ** 3;
      c.rock(host, {
        at: [x, -0.02, line(x) + side * (0.25 + roll(0, 0.05))],
        size: [0.31 * end, 0.2 * end * roll(0.8, 1.15), 0.2 * end],
        turn: [0, roll(-0.4, 0.4), 0],
        seed: 20 + i + side * 7,
        detail: 3,
        rough: 0.05,
      });
    }
  const STEPS = 15;
  const cut: Triple[] = [];
  for (let i = 0; i < STEPS; i++) {
    const t = i / (STEPS - 1);
    const x = lerp(-SPAN, SPAN, t) * 0.92;
    if (t * 3 >= gone || (gone === 0 && i === 0)) vein(c, x, line(x), i);
    else cut.push([x, 0.02, line(x)]);
  }
  // Where it has been cut there is a clean slot, scorched along both sides.
  if (cut.length > 1)
    c.leaf(({ v }) => blend(dim(shade(groove), 0.45), shade(groove), Math.abs(v)), curve(cut, 24), {
      side: [0, 0, 1],
      width: () => 0.17,
      cup: 0.7,
      across: 6,
    });
  return c.build(0);
}

const tinSeam = (gone: number) =>
  seam(
    gone,
    bare(0x4c4f50, 0x9a9e9c, 0x85857a, 0.3),
    (c, x, z, i) => {
      const own = dice(i + 60);
      // Lumps of metal with bright faces, and small clear crystals between them.
      const metal: Paint = ({ up, rise }) =>
        blend(shade(0x465057, 0.5), shade(0xdfe9ee, 0.6), 0.32 + 0.4 * up + 1.2 * rise);
      shard(c, metal, [0.115, 0.085, 0.095], i + 70, {
        at: [x, 0.1 + 0.03 * sin(i * 2.1), z],
        turn: [own(0, 3), own(0, 3), 0],
        scale: own(0.85, 1.2),
      });
      shard(c, metal, [0.06, 0.05, 0.055], i + 90, {
        at: [x + own(-0.04, 0.04), 0.13, z + own(-0.08, 0.08)],
        turn: [own(0, 3), own(0, 3), 0],
      });
      if (i % 3 === 1)
        c.crystal(shade(0xf4fafc, 1), {
          at: [x + 0.03, 0.15, z + 0.03],
          turn: tipped(i, 0.4),
          half: 0.026,
          tall: 0.12,
          seed: i,
          sides: 4,
        });
    },
    0x2a2523,
  );

const lilacSeam = (gone: number) =>
  seam(
    gone,
    bare(0x3f3d5c, 0x8a86b0, 0x77738f, 0.3),
    (c, x, z, i) => {
      const own = dice(i + 30);
      const tall = own(0.24, 0.46);
      const paint: Paint = ({ u }) =>
        blend(shade(0x6a3fb8, 0.75), shade(0xf2e2ff, 1), smooth(u, 0.05, 0.95));
      for (let k = 0; k < 5; k++)
        c.crystal(paint, {
          at: [x + (k ? own(-0.06, 0.06) : 0), 0.01, z + (k ? own(-0.09, 0.09) : 0)],
          turn: tipped(own(0, TAU), k ? own(0.2, 0.8) : own(0, 0.4)),
          half: (k ? 0.022 : 0.046) * own(0.8, 1.25),
          tall: k ? tall * own(0.35, 0.7) : tall,
          seed: i * 9 + k,
        });
    },
    0x241f33,
  );

function cloudMoss(): BufferGeometry {
  const c = new Carver();
  const roll = dice(19);
  const [deep, green, pale] = [shade(0x2a4722, 0.05), shade(0x648e45, 0.1), shade(0xb9d48c, 0.14)];
  const cushions = [
    [0, 0, 0.34],
    [0.42, 0.12, 0.24],
    [-0.36, 0.2, 0.26],
    [0.1, -0.4, 0.25],
    [-0.3, -0.24, 0.2],
    [0.36, -0.3, 0.16],
    [0.16, 0.44, 0.2],
  ] as const;
  for (const [i, [x, z, s]] of cushions.entries()) {
    const tall = s * 0.74;
    c.rock(
      ({ up, rise }) =>
        blend(blend(deep, green, smooth(up, -0.3, 0.5)), pale, smooth(up * 0.5 + rise, 0.3, 0.9)),
      { at: [x, s * 0.36, z], size: [s * 1.1, tall, s * 1.1], seed: i + 2, cuts: 0, lump: 0.12, rough: 0.055, detail: 3 }, // prettier-ignore
    );
    // It is made of stars no bigger than a fingertip. They break its outline everywhere.
    for (let k = 0; k < 70 * (s / 0.25); k++) {
      const [a, y] = [k * TURN, 1 - (k + 0.5) / (52 * (s / 0.25))];
      if (y < -0.1) break;
      const level = sqrt(max(0, 1 - y * y));
      const [nx, nz] = [cos(a) * level, sin(a) * level];
      const base: Triple = [x + nx * s * 1.06, s * 0.36 + y * tall * 0.97, z + nz * s * 1.06];
      const [far, spin] = [roll(0.035, 0.06), roll(0, TAU)];
      c.leaf(({ u }) => blend(green, pale, u), [
        base,
        [base[0] + nx * far * 0.6 + cos(spin) * 0.01, base[1] + max(0.2, y) * far * 0.6, base[2] + nz * far * 0.6], // prettier-ignore
        [base[0] + nx * far + cos(spin) * 0.03, base[1] + max(0.2, y) * far, base[2] + nz * far + sin(spin) * 0.03], // prettier-ignore
      ], { side: [cos(spin), 0.2, sin(spin)], width: (t) => 0.034 * (1 - t) + 0.002, cup: 0.4, across: 2 }); // prettier-ignore
    }
    // Hair-thin stalks, each with one bead of water at its end.
    for (let k = 0; k < 6; k++) {
      const [a, r] = [k * 1.05 + i, s * roll(0.2, 0.75)];
      const foot: Triple = [x + cos(a) * r, s * 0.36 + tall * sqrt(1 - (r / (s * 1.1)) ** 2) - 0.02, z + sin(a) * r]; // prettier-ignore
      const [high, lean] = [roll(0.09, 0.17), roll(0.01, 0.06)];
      const top: Triple = [foot[0] + cos(a) * lean, foot[1] + high, foot[2] + sin(a) * lean];
      c.tube(shade(0xa98f5a, 0.2), curve([foot, [foot[0], foot[1] + high * 0.6, foot[2]], top], 5), () => 0.0035, 4); // prettier-ignore
      c.rock(shade(0xeafaff, 1), { at: top, size: 0.013, seed: k, cuts: 0, rough: 0, detail: 1 });
    }
  }
  return c.build(0.16);
}

/** Folded like an umbrella by day. After dark the petals lie back from a cup of oil. */
function nightCup(open: number): BufferGeometry {
  const c = new Carver();
  const flower = (x: number, z: number, h: number, s: number, lean: number, seed: number) => {
    const roll = dice(seed);
    const top = x + lean * h;
    c.tube(
      ({ u }) => blend(shade(0x23272f, 0.2), shade(0x6a5480, 0.36), u),
      curve([[x * 0.4, -0.02, z * 0.4], [x * 0.9, h * 0.35, z * 0.92], [lerp(x, top, 0.6), h * 0.75, z], [top, h, z]], 12), // prettier-ignore
      (t) => s * (0.027 - 0.012 * t + 0.014 * smooth(t, 0.86, 1)),
      8,
    );
    c.group(
      { at: [top, h, z], turn: tipped(lean > 0 ? 0 : PI, Math.abs(lean) * 0.5, seed), scale: s },
      () => {
        for (let i = 0; i < 8; i++) {
          // The four outer petals lie in the gaps between the inner ones.
          const outer = i % 2;
          const a = (i / 8) * TAU + 0.35 * (1 - open) + roll(-0.06, 0.06);
          const [ox, oz] = [cos(a), sin(a)];
          const long = (outer ? 0.4 : 0.35) * roll(0.93, 1.07);
          const line: Triple[] = [];
          let [r, y] = [0.014 + 0.004 * outer, -0.012];
          const steps = 11;
          for (let n = 0; n <= steps; n++) {
            line.push([ox * r, y, oz * r]);
            const t = n / steps;
            // How far this part of it leans over: bellied and drawn in while shut, and lying back after.
            const shut = lerp(0.42, -0.24, smooth(t, 0, 0.75)) + 0.2 * smooth(t, 0.8, 1);
            const wide = lerp(0.5, outer ? 1.75 : 1.4, smooth(t, 0, 0.85));
            const way = lerp(shut, wide, open);
            r = max(0.004, r + (sin(way) * long) / steps);
            y += (cos(way) * long) / steps;
          }
          c.leaf(
            ({ u, v }) => {
              const vein = 0.5 + 0.5 * cos(v * 13);
              const skin = blend(shade(0x3a2550, 0.34), shade(outer ? 0xb06ec4 : 0xd596dc, 0.44), smooth(u, 0.05, 0.9)); // prettier-ignore
              const rim = blend(
                skin,
                shade(0xf4cdf0, 0.46),
                0.7 * smooth(Math.abs(v), 0.72, 1) * u,
              );
              return dim(rim, 0.84 + 0.16 * vein);
            },
            line,
            {
              side: [-oz, 0, ox],
              width: (t) =>
                lerp(0.11, 0.175, open) * sin(PI * (0.1 + 0.9 * t) ** 0.9) ** 0.65 + 0.003,
              cup: lerp(0.62, 0.3, open),
              ripple: [1.5, 0.1 * open],
              across: 6,
            },
          );
        }
        // The cup is folded away with the petals, and comes up between them.
        const out = folded(open / 0.5);
        const wide = 0.085 * folded(open);
        c.turned(
          ({ u }) => blend(shade(0xffe9b8, 0.55), shade(0xd97e2c, 0.5), smooth(u, 0.35, 0.9)),
          [[0.052, 0], [0.05, 0.6], [0.05, 0.82], [0.075, 0.95], [0.085, 1], [0.075, 1.04], [0.04, 0.98], [0, 0.6], [-0.03, 0.2]].map(([y = 0, half = 0]) => [y * out + 0.01, half * wide] as const), // prettier-ignore
          20,
        );
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU;
          const r = 0.05 * folded(open);
          const tip: Triple = [cos(a) * r * 1.5, 0.03 + 0.14 * out, sin(a) * r * 1.5];
          c.tube(shade(0xffd98a, 0.5), curve([[cos(a) * r * 0.5, 0.02, sin(a) * r * 0.5], [cos(a) * r, 0.02 + 0.09 * out, sin(a) * r], tip], 5), () => 0.0035 * out + 1e-3, 5); // prettier-ignore
          c.rock(shade(0xfff4cf, 0.6), { at: tip, size: 0.012 * out + 1e-3, seed: i, cuts: 0, rough: 0, detail: 1 }); // prettier-ignore
        }
      },
    );
  };
  flower(0, 0, 0.62, 1.15, 0.1, 1);
  flower(0.24, 0.18, 0.42, 0.92, 0.26, 2);
  flower(-0.24, 0.11, 0.48, 1, -0.24, 3);
  flower(0.05, -0.28, 0.34, 0.8, 0.12, 4);
  rosette(c, [shade(0x1a2329, 0.25), shade(0x5c7270, 0.38)], 11, 5, { far: 0.36, high: 0.15, wide: 0.12 }); // prettier-ignore
  return c.build(0.24);
}

/** Wrung into a spindle in dry weather. Rain unwinds it into a funnel that fills to the brim. */
function rainFunnel(open: number): BufferGeometry {
  const c = new Carver();
  const funnel = (x: number, z: number, h: number, s: number, lean: number) => {
    const wide = lerp(0.05, 0.27, open) * s;
    const deep = lerp(0.46, 0.3, open) * s;
    const top = x + lean * h;
    c.tube(
      ({ u }) => blend(shade(0x24483c, 0.28), shade(0x6aa888, 0.4), u),
      curve([[x * 0.35, -0.02, z * 0.35], [x * 0.88, h * 0.35, z * 0.9], [lerp(x, top, 0.6), h * 0.75, z], [top, h + 0.01, z]], 12), // prettier-ignore
      (t) => s * (0.042 - 0.018 * t),
      9,
    );
    const ribs = 5;
    c.group({ at: [top, h, z] }, () => {
      // Its ribs hold it up when it is open, and make the twist when it is shut.
      c.turned(
        ({ u, rise }) => {
          const skin = blend(shade(0x3a8a72, 0.36), shade(0xc6f7dd, 0.46), smooth(1 - u, 0.1, 1));
          const lip = blend(skin, shade(0xffd2ee, 0.46), smooth(u, 0.08, 0));
          return blend(
            lip,
            shade(0xa8558f, 0.4),
            0.9 * smooth(rise, 0.72, 0.97) * smooth(u, 0.02, 0.1),
          );
        },
        [[0.93, 1.12], [0.985, 1.1], [1, 1.02], [0.965, 0.95], [0.86, 0.87], [0.68, 0.72], [0.46, 0.52], [0.24, 0.32], [0.08, 0.17], [-0.02, 0.1]].map(([y = 0, r = 0]) => [y * deep, lerp(r * (0.35 + 0.9 * sin(PI * min(1, 1.12 - y))), r, open) * wide] as const), // prettier-ignore
        45,
        { steps: 20, lobes: ribs, depth: lerp(0.2, 0.016, open), twist: 2.6 * (1 - open) },
      );
      // It fills once it is half open.
      const full = folded(2 * open - 1);
      const brim = deep * lerp(0.55, 0.88, full);
      const half = wide * lerp(0.6, 0.88, full) * full;
      c.turned(
        ({ u }) => blend(shade(0xfff3cc, 0.85), shade(0xe8bf74, 0.7), u),
        [
          [brim, 1e-3],
          [brim, half * 0.6],
          [brim + 0.002, half * 0.95],
          [brim - 0.012 * full, half],
        ],
        24,
      );
    });
  };
  funnel(0, 0, 0.7, 1.15, 0.05);
  funnel(0.28, 0.13, 0.46, 0.9, 0.2);
  funnel(-0.24, 0.18, 0.38, 0.78, -0.24);
  funnel(-0.05, -0.3, 0.54, 0.84, -0.06);
  rosette(c, [shade(0x1d3a30, 0.3), shade(0x86c793, 0.42)], 10, 7, { far: 0.4, high: 0.17, wide: 0.12 }); // prettier-ignore
  return c.build(0.24);
}

/** Sand that one strike of lightning turned to glass, all the way down its branches. */
function stormTube(): BufferGeometry {
  const c = new Carver();
  const roll = dice(23);
  const grow = (at: Triple, angle: number, lean: number, radius: number, steps: number) => {
    const line: Triple[] = [at];
    let [x, y, z] = at;
    let [turn, tilt] = [angle, lean];
    const seed = roll(0, 50);
    for (let i = 0; i < steps; i++) {
      const length = roll(0.14, 0.21);
      x += sin(tilt) * cos(turn) * length;
      y += cos(tilt) * length;
      z += sin(tilt) * sin(turn) * length;
      line.push([x, y, z]);
      if ((i === 1 || i === 3) && steps - i > 2)
        grow([x, y, z], turn + 2.1 + i, 0.85, radius * 0.62, steps - i - 1);
      turn += roll(-1, 1);
      tilt = lean + roll(-0.42, 0.42);
    }
    // Sand is still stuck to the outside of it, and the glass is bare at the ends.
    c.tube(
      ({ u, x: px, y: py, z: pz, rise }) => {
        const crust = smooth(lumps(px * 14, py * 14, pz * 14) + 0.3 - 0.75 * u, -0.05, 0.25);
        return dim(blend(blend(shade(0x7fb5ab, 0.8), shade(0xe9fff9, 1), u), shade(0x94907a, 0.08), crust), 1 + 0.12 * rise); // prettier-ignore
      },
      curve(line, steps * 6),
      (t) => radius * (1 - 0.72 * t) * (1 + 0.34 * lumps(t * steps * 2.6, seed, 0) + 0.3 * lumps(t * steps * 6, 0, seed)), // prettier-ignore
      10,
      { lobes: 3, depth: 0.13, twist: 5 },
    );
  };
  grow([0, -0.02, 0], 0.4, 0.14, 0.1, 6);
  grow([0.32, -0.02, 0.16], 1.9, 0.3, 0.065, 4);
  // The ground round it is burnt, with drops of glass thrown out.
  c.bed(
    ({ u, rise, x, z }) => blend(shade(0x231d19), shade(0x7a6b56), smooth(u + 0.8 * rise + lumps(x * 5, 0, z * 5), 0.35, 1.1)), // prettier-ignore
    0.66,
    0.045,
    6,
    { rough: 0.03, rings: 11, sides: 40 }, // prettier-ignore
  );
  sprinkle(c, [shade(0xe8f8f2, 1), shade(0x9fcfc4, 0.9)], 16, 9, { size: 0.03, from: 0.16, to: 0.6, rise: () => 0.03 }); // prettier-ignore
  return c.build(0.12);
}

// ------------------------------------------------------------------------------------- Sea

/** A woven vase of glass threads. Everything between the threads is water. */
function glassSponge(): BufferGeometry {
  const c = new Carver();
  const vase = (x: number, z: number, h: number, s: number, lean: number) => {
    const wide = (t: number) => s * (0.05 + 0.18 * sin(PI * min(1, 0.1 + t * 0.8)) ** 0.8 + 0.03 * smooth(t, 0.9, 1)); // prettier-ignore
    const on = (t: number, a: number, out = 1): Triple => [
      x + lean * h * t * t + cos(a) * wide(t) * out,
      h * t,
      z + sin(a) * wide(t) * out,
    ];
    const thread: Paint = ({ y }) => blend(shade(0x7fb8c0, 0.7), shade(0xf0ffff, 0.95), y / h);
    for (let k = 0; k < 11; k++)
      for (const hand of [-1, 1])
        c.tube(thread, Array.from({ length: 19 }, (_, i) => on(i / 18, (k / 11) * TAU + hand * (i / 18) * 2.1)), () => 0.0055 * s, 3); // prettier-ignore
    for (let i = 0; i <= 11; i++) {
      const t = i / 11;
      const rim = i === 11 ? 2.2 : 1;
      c.tube(thread, Array.from({ length: 25 }, (_, k) => on(t, (k / 24) * TAU)), () => 0.0062 * s * rim, 4); // prettier-ignore
    }
    // Fine floss at its foot, where it holds on.
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU;
      const far = wide(0) * (1.5 + 0.8 * sin(k * 5));
      c.tube(thread, curve([on(0.06, a), [x + cos(a) * far, 0.05, z + sin(a) * far], [x + cos(a) * far * 1.4, -0.02, z + sin(a) * far * 1.4]], 5), () => 0.003, 3); // prettier-ignore
    }
  };
  vase(0, 0, 1.05, 1.1, 0.06);
  vase(0.36, 0.18, 0.68, 0.84, 0.16);
  vase(-0.3, 0.24, 0.52, 0.72, -0.18);
  const stone = bare(0x46524e, 0x8c9e98, 0x9a9d8c);
  c.rock(stone, { at: [0.02, -0.03, 0.08], size: [0.44, 0.1, 0.33], seed: 6 });
  return c.build(0.16);
}

/** Two ribbed shells on a hinge, with a dark pearl on the soft floor between them. */
function gapeClam(open: number): BufferGeometry {
  const c = new Carver();
  const [RIBS, WIDE, ROWS] = [6, 48, 9];
  const [old, grey, pale, nacre] = [
    shade(0x544c5e, 0.16),
    shade(0x9a8ea4, 0.24),
    shade(0xd9c6d2, 0.3),
    shade(0xf6d3cd, 0.55),
  ];
  const valve = (angle: number, up: 1 | -1) => {
    const [s, co] = [sin(angle), cos(angle)];
    // Out over the back of it, round the lip, and home again along the inside.
    const path = [
      ...Array.from({ length: ROWS + 1 }, (_, i) => [i / ROWS, 0] as const),
      ...Array.from({ length: ROWS + 1 }, (_, i) => [1 - i / ROWS, 1] as const),
    ];
    let first = -1;
    for (const [v, inner] of path)
      for (let i = 0; i <= WIDE; i++) {
        const across = (i / WIDE - 0.5) * 2;
        const rib = cos(across * RIBS * PI);
        const reach =
          v * CLAM.hinge.reach * (1 - 0.3 * across * across) * (1 + 0.055 * rib * v) -
          0.012 * inner;
        const side = sin(across * 1.25) * (0.62 - 0.02 * inner) * (0.22 + 0.78 * v ** 0.8);
        // A ridge of the one lies in a furrow of the other, so that they close all along the lip.
        const dome = CLAM.dome(v) * (1 - 0.5 * across * across);
        const y = up * (dome - 0.028 * inner * (1 - 0.5 * v)) + 0.036 * rib * smooth(v, 0.1, 0.9);
        const at = c.point(
          side,
          CLAM.hinge.y + y * co + reach * s,
          CLAM.hinge.z + reach * co - y * s,
          inner ? 2 - v : v,
          i / WIDE,
          rib,
        );
        if (first < 0) first = at;
      }
    c.weave(first, path.length, WIDE + 1);
    c.finish(({ u, rise, v }) => {
      if (u > 1)
        return blend(nacre, shade(0xb793c4, 0.6), smooth(u, 1.5, 2) * 0.7 + 0.2 * sin(v * 20));
      const year = 0.5 + 0.5 * sin(u * 34 + sin(u * 61 + v * 5));
      const back = blend(
        blend(old, grey, 0.2 + 0.6 * year + 0.25 * rise),
        pale,
        0.7 * smooth(u, 0.7, 1),
      );
      return dim(back, 0.86 + 0.14 * rise);
    });
  };
  valve(-0.03, -1);
  valve(CLAM.angle(open), 1);
  // The animal itself lies in it, drawn in while it is shut and spread to its frill in the light.
  const out = folded(open * 2);
  const [ROUND, WAYS] = [84, 11];
  let first = -1;
  for (let k = 0; k < WAYS; k++)
    for (let i = 0; i <= ROUND; i++) {
      const [t, a] = [k / (WAYS - 1), (i / ROUND) * TAU];
      const wave = sin(a * 13 + 1.6 * sin(a * 3)) * t ** 3;
      const wide = t * lerp(0.72, 1 + 0.035 * wave, out);
      const at = c.point(
        cos(a) * 0.55 * wide * (1 - 0.12 * sin(a)),
        0.1 + 0.075 * (1 - t) ** 0.7 + (0.115 * t ** 4 + 0.034 * wave) * out,
        -0.05 + sin(a) * 0.35 * wide,
        t,
        i / ROUND,
        wave,
      );
      if (first < 0) first = at;
    }
  c.weave(first, WAYS, ROUND + 1);
  c.finish(({ u, v, rise }) => {
    const skin = blend(shade(0x1c3d55, 0.42), shade(0x3f9db4, 0.46), smooth(u, 0.2, 0.9));
    const spot = smooth(sin(u * 41 + 3 * sin(v * 60)) * sin(v * 113 + 2 * u), 0.35, 0.8);
    const marked = blend(skin, shade(0x9df0ea, 0.5), 0.75 * spot * smooth(u, 0.35, 0.7));
    return blend(marked, shade(0xd8fff2, 0.5), 0.7 * smooth(u, 0.93, 1) + 0.12 * rise);
  });
  c.rock(({ up }) => blend(shade(0x2b2438, 0.8), shade(0xc3b1e0, 0.9), smooth(up, 0.1, 1)), {
    at: [0.02, 0.23, -0.1],
    size: 0.088 * out,
    seed: 3,
    cuts: 0,
    lump: 0.02,
    rough: 0,
  });
  c.rock(bare(0x4a4f4c, 0x8b948e, 0x9b9a86), { at: [0, -0.14, -0.1], size: [0.52, 0.1, 0.4], seed: 11 }); // prettier-ignore
  return c.build(0.14);
}

/** Rings of stone, one inside the next, standing on their edges as if set down there. */
function ringStone(): BufferGeometry {
  const c = new Carver();
  const ring = (at: Triple, radius: number, yaw: number, lean: number, seed: number) => {
    const BLOCKS = 12;
    const roll = dice(seed);
    c.group({ at: [at[0], at[1] + radius * 0.92, at[2]], turn: [lean, yaw, 0] }, () => {
      for (let i = 0; i < BLOCKS; i++) {
        const [from, to] = [((i + 0.012) / BLOCKS) * TAU, ((i + 0.988) / BLOCKS) * TAU];
        const [tone, off] = [roll(-0.25, 0.25), roll(0.985, 1.015)];
        // Each is cut to the curve, with its edges rubbed round.
        c.tube(
          ({ rise, u, x, y, z }) => {
            const worn = 0.55 + tone + lumps(x * 9, y * 9, z * 9 + seed) + 0.25 * rise;
            const edge = 1 - 0.3 * (1 - smooth(min(u, 1 - u), 0, 0.09));
            return dim(blend(shade(0x5e5a51), shade(0xb9ae95), worn), edge);
          },
          Array.from({ length: 9 }, (_, n): Triple => {
            const a = lerp(from, to, n / 8);
            return [cos(a) * radius * off, sin(a) * radius * off, 0];
          }),
          (t) => radius * 0.135 * (1 - 0.13 * (1 - smooth(min(t, 1 - t), 0, 0.13))),
          16,
          { square: 7 },
        );
      }
      // A bright grain runs round the middle of each, unbroken.
      for (const side of [-1, 1])
        c.tube(
          shade(0xffdf8a, 0.5),
          Array.from({ length: 49 }, (_, n): Triple => {
            const a = (n / 48) * TAU;
            return [cos(a) * radius, sin(a) * radius, side * radius * 0.134];
          }),
          () => radius * 0.024,
          6,
        );
    });
  };
  ring([0, 0, 0], 0.46, 0.3, 0.06, 1);
  ring([0.02, 0.17, 0.02], 0.27, 0.3, 0.06, 2);
  ring([0.62, 0, 0.3], 0.2, 1.4, -0.2, 3);
  c.rock(bare(0x44433e, 0x86837a, 0x9a937c), { at: [0.1, -0.04, 0.05], size: [0.55, 0.13, 0.34], seed: 9 }); // prettier-ignore
  sprinkle(c, [bare(0x55544f, 0x9a9484, 0x9a937c)], 10, 4, { size: 0.05, from: 0.4, to: 0.7 });
  return c.build(0.2);
}

/** A squared length of metal with one clean end, and rock grown up round the other. */
function oldOffcut(): BufferGeometry {
  const c = new Carver();
  const metal: Paint = ({ x, y, z, up }) => {
    const age = lumps(x * 7, y * 5, z * 7) + 0.4 * lumps(x * 19, y * 15, z * 19);
    const skin = blend(shade(0x3c545a, 0.3), shade(0x9fbcbf, 0.42), 0.4 + 0.35 * up + 0.5 * age);
    return blend(skin, shade(0x53685a, 0.08), 0.8 * smooth(age - 0.5 * y, 0.14, 0.4));
  };
  const line = shade(0xf0dfa4, 0.5);
  const turn: Triple = [0.12, 0.5, -0.36];
  c.group({ at: [-0.08, 0, 0], turn }, () => {
    const cut = [
      facing(0, -PI / 2, 0.1),
      facing(0, PI / 2, 0.92),
      ...[0, 1, 2, 3].map((k) => facing((k * PI) / 2, 0, 0.1)),
    ];
    c.hewn(cut, 0.008, ({ up, ...spot }) =>
      up > 0.9 ? shade(0xd4e6e7, 0.62) : metal({ up, ...spot }),
    );
    // One line is let into every length of it, in a lighter metal.
    for (const side of [-1, 1])
      c.tube(line, [[0, 0.02, side * 0.099], [0, 0.88, side * 0.099]], () => 0.009, 6); // prettier-ignore
  });
  block(c, metal, [0.62, 0.12, 0.2], 3, { at: [-0.34, 0.09, 0.24], turn: [0, 0.8, 0.1], skew: 0.01, chips: 0 }); // prettier-ignore
  const stone = bare(0x3f443e, 0x8a9183, 0x9a9880);
  for (let i = 0; i < 9; i++) {
    const [a, r] = [i * TURN, 0.13 * sqrt(i)];
    c.rock(stone, {
      at: [cos(a) * r * 1.1, 0.02, sin(a) * r],
      size: [0.19 - 0.008 * i, 0.15 - 0.006 * i, 0.17 - 0.007 * i],
      seed: 30 + i,
      detail: i < 4 ? 3 : 2,
    });
  }
  return c.build(0.22);
}

// ------------------------------------------------------------------------------ High ground

/** Even sheets on edge, like the pages of a book left open. */
function indigoSlate(gone: number): BufferGeometry {
  const c = new Carver();
  const roll = dice(29);
  const SHEETS = 17;
  const leaf =
    (tone: number, fresh: boolean): Paint =>
    ({ up, u, x, y, z }) => {
      const grain = lumps(x * 5, y * 9 + tone * 9, z * 5) + 0.6 * lumps(x * 30, y * 3, z * 3);
      const face = blend(shade(0x2a2b68, 0.16), shade(0x5a5dba, 0.24), 0.3 + tone + grain);
      return blend(face, shade(fresh ? 0xc0beff : 0x9a9de6, 0.3), smooth(up, 0.2, 0.9) + (fresh ? 0.4 * u : 0)); // prettier-ignore
    };
  for (let i = 0; i < SHEETS; i++) {
    const t = i / (SHEETS - 1);
    const tall = 0.6 + 0.42 * sin(t * PI) + roll(-0.05, 0.1);
    const [wide, thick, yaw, off, stub] = [roll(0.6, 0.82), roll(0.024, 0.05), roll(-0.06, 0.06), roll(-0.04, 0.04), roll(0.1, 0.17)]; // prettier-ignore
    const lean = (t - 0.5) * 0.9;
    // They come off from one side, and a stub of each stays in the ground.
    const taken = t * 3 < gone;
    c.group({ at: [(t - 0.5) * 0.92, -0.04, off], turn: [0, yaw, -lean] }, () => {
      const high = taken ? stub : tall;
      const own = dice(i + 7);
      c.hewn(
        [
          { n: [0, -1, 0], d: 0 },
          { n: [1, 0, 0], d: thick / 2 },
          { n: [-1, 0, 0], d: thick / 2 },
          ...[
            [own(0.02, 0.16), wide / 2],
            [PI - own(0.02, 0.16), wide / 2],
            [PI / 2 + own(-0.2, 0.2), high * 0.97],
            [own(0.7, 0.95), high * own(0.8, 0.88)],
            [PI - own(0.7, 0.95), high * own(0.8, 0.88)],
          ].map(([a = 0, d = 1]) => ({ n: [0, sin(a), cos(a)] as Triple, d })),
        ],
        0.006,
        leaf(roll(-0.15, 0.2), taken),
      );
    });
  }
  for (let i = 0; i < 5 + gone * 4; i++)
    c.slab(leaf(0.1, i % 3 === 0), [roll(0.12, 0.26), 0.02, roll(0.1, 0.18)], 50 + i, {
      at: [cos(i * TURN) * 0.64, 0.015, sin(i * TURN) * 0.52],
      turn: [0.12 * sin(i), i, 0.1],
      corners: 6,
    });
  c.bed(({ rise }) => dim(shade(0x4a4a72), 0.9 + rise), 0.72, 0.02, 3, { rough: 0.03 });
  return c.build(0.26);
}

function paperLichen(): BufferGeometry {
  const c = new Carver();
  const roll = dice(37);
  for (let i = 0; i < 24; i++) {
    const [a, r] = [i * TURN, 0.04 + 0.085 * sqrt(i)];
    const [x, z] = [cos(a), sin(a)];
    const [far, up] = [roll(0.2, 0.34), roll(0.16, 0.34) * (1.25 - 1.1 * r)];
    const pale = i % 4 === 1 ? 0xc6d1a8 : 0xece9cc;
    c.leaf(
      ({ u, v, rise }) => {
        const skin = blend(
          shade(i % 3 ? 0x7c8a64 : 0x6e7d72, 0.2),
          shade(pale, 0.4),
          smooth(u, 0, 0.75),
        );
        return dim(
          blend(skin, shade(0x8a5c78, 0.34), 0.5 * smooth(u + 0.12 * Math.abs(v), 0.96, 1.08)),
          1 + 0.3 * rise,
        );
      },
      curve([[x * r, -0.02, z * r], [x * (r + far * 0.35), up * 0.62, z * (r + far * 0.35)], [x * (r + far * 0.75), up, z * (r + far * 0.75)], [x * (r + far), up * 0.92, z * (r + far)]], 9), // prettier-ignore
      {
        side: [-z, 0, x],
        width: (t) =>
          0.42 * smooth(t, -0.1, 0.7) * sqrt(max(0, 1 - max(0, (t - 0.55) / 0.46) ** 2.4)) + 0.01,
        cup: 0.3,
        ripple: [1.3, 0.2],
        phase: i * 2,
        across: 10,
      },
    );
  }
  // Small dark cups of spores at the edges.
  for (let i = 0; i < 13; i++) {
    const [a, r] = [i * 1.9, roll(0.2, 0.42)];
    const at: Triple = [cos(a) * r, 0.2 + roll(-0.02, 0.08), sin(a) * r];
    c.turned(
      ({ u }) => blend(shade(0x4c2d49, 0.2), shade(0xd29ac4, 0.35), smooth(u, 0.35, 0.5)),
      [[0.004, 0.001], [0.006, 0.014], [0.014, 0.021], [0.017, 0.026], [0.008, 0.025], [-0.03, 0.01], [-0.12, 0.007]], // prettier-ignore
      10,
      { at, turn: tipped(a, 0.4) },
    );
  }
  return c.build(0.14);
}

// ------------------------------------------------------------------------------ Deep water

/** Iron laid down in round skins under great weight. Broken lumps shine like a knife. */
function trenchIron(gone: number): BufferGeometry {
  const c = new Carver();
  const kidneys = [
    [0, 0.2, 0, 0.4],
    [0.42, 0.14, 0.16, 0.3],
    [-0.38, 0.16, 0.12, 0.31],
    [0.08, 0.14, -0.4, 0.29],
    [-0.12, 0.54, -0.02, 0.31],
    [0.24, 0.5, 0.02, 0.25],
    [-0.02, 0.82, 0.04, 0.22],
  ] as const;
  const skin: Paint = ({ rise, up }) =>
    blend(blend(shade(0x24130f, 0.3), shade(0x6e3527, 0.4), smooth(rise, -0.5, 0.4)), shade(0xb87058, 0.42), 0.5 * smooth(up + rise, 0.6, 1.5)); // prettier-ignore
  // Inside it is all needles, that run out from the middle of the lump.
  const broken: Paint = ({ x, y, z }) => {
    const ray = lumps(x * 40, y * 40, z * 9);
    return blend(shade(0x6f7f88, 0.5), shade(0xe2ebef, 0.72), 0.5 + ray);
  };
  const left = [7, 5, 3][gone] ?? 3;
  for (const [i, [x, y, z, s]] of kidneys.entries()) {
    if (i >= left) continue;
    c.rock(skin, { at: [x, y, z], size: [s * 1.04, s * 0.88, s], turn: [0, i * 2, 0], seed: i + 4, cuts: 0, lump: 0.14, rough: 0.05, detail: 3 }); // prettier-ignore
    shard(c, broken, [s * 0.36, s * 0.16, s * 0.32], i + 60, {
      at: [x + s * 0.46, y + s * 0.6, z + s * 0.42],
      turn: tipped(0.7, 0.85, i),
    });
  }
  if (gone)
    for (let i = 0; i < 6; i++)
      shard(c, broken, [0.17, 0.06, 0.14], 80 + i, {
        at: [cos(i * 1.2) * 0.2, ([0, 0.7, 0.36][gone] ?? 0.36) - 0.02 * i, sin(i * 1.2) * 0.2],
        turn: tipped(i * 1.2, 0.35, i),
      });
  sprinkle(c, [skin, broken], 8 + gone * 5, 7, { size: 0.06, from: 0.55, to: 0.85 });
  return c.build(0.3);
}

/** White ice that belongs at the bottom of the sea, venting threads of gas. */
function fireIce(): BufferGeometry {
  const c = new Carver();
  const roll = dice(43);
  const ice: Paint = ({ u, up }) =>
    blend(blend(shade(0x5f9fd6, 0.8), shade(0xd8efff, 0.9), smooth(u, 0, 0.6)), shade(0xffffff, 0.7), 0.6 * smooth(up, 0.2, 1)); // prettier-ignore
  for (let i = 0; i < 17; i++) {
    const [a, r] = [i * TURN, 0.13 * sqrt(i)];
    const s = (i < 11 ? 0.26 - 0.012 * i : 0.1) * roll(0.85, 1.15);
    shard(c, ice, [s, s * 0.8, s * 0.86], i + 5, {
      at: [cos(a) * r, s * 0.45 + (i < 3 ? 0.2 : 0), sin(a) * r],
      turn: [roll(-0.5, 0.5), roll(0, 3), roll(-0.5, 0.5)],
    });
  }
  for (let i = 0; i < 10; i++) {
    const s = roll(0.012, 0.032);
    c.rock(shade(0xe6f8ff, 1), { at: [0.1 * sin(i * 2.3), 0.5 + i * 0.085, 0.1 * cos(i * 1.6)], size: [s * 1.15, s * 0.85, s], seed: i, cuts: 0, rough: 0, detail: 2 }); // prettier-ignore
  }
  // Where it meets the mud it has gone the blue of a gas flame.
  c.bed(({ u, rise }) => blend(shade(0x1f56b4, 0.5), shade(0x8ccbff, 0.6), 0.8 * u + rise), 0.72, 0.05, 5, { rough: 0.04, rings: 10, sides: 40 }); // prettier-ignore
  return c.build(0.04);
}

function abyssFloss(): BufferGeometry {
  const c = new Carver();
  const roll = dice(47);
  for (let i = 0; i < 64; i++) {
    const [a, r] = [i * TURN, 0.024 * sqrt(i)];
    const tall = roll(0.75, 1.8);
    const [lean, bend] = [roll(0.14, 0.5) * tall * 0.7, roll(-0.16, 0.16)];
    const [x, z] = [cos(a), sin(a)];
    const at = (out: number, y: number, aside: number): Triple => [
      x * (r + out) - z * aside,
      y,
      z * (r + out) + x * aside, // prettier-ignore
    ];
    const tip = shade(i % 5 === 2 ? 0xffd9e6 : 0xf4fbff, 0.6);
    c.tube(
      ({ u }) => blend(shade(0x4f5e6c, 0.4), tip, smooth(u, 0, 0.7)),
      curve([at(0, -0.02, 0), at(lean * 0.12, tall * 0.35, bend * 0.4), at(lean * 0.45, tall * 0.72, bend), at(lean, tall, bend * 0.4)], 13), // prettier-ignore
      (t) => 0.0075 * (1 - t) ** 0.6 + 0.0011,
      3,
    );
    if (i % 3 === 0) c.rock(tip, { at: at(lean, tall, bend * 0.4), size: 0.012, seed: i, cuts: 0, rough: 0, detail: 1 }); // prettier-ignore
  }
  c.rock(bare(0x2e363f, 0x75848f, 0x7a7f80), { at: [0, -0.01, 0], size: [0.27, 0.1, 0.25], seed: 8 }); // prettier-ignore
  return c.build(0.34);
}

/** A length of cord with the bells still on it, snagged on a stone. */
function shedBells(): BufferGeometry {
  const c = new Carver();
  c.rock(bare(0x343e46, 0x7e8c93, 0x8b9088), { at: [-0.12, 0.05, 0.05], size: [0.36, 0.17, 0.27], seed: 23, cuts: 7, detail: 3 }); // prettier-ignore
  c.rock(bare(0x343e46, 0x7e8c93, 0x8b9088), { at: [0.34, 0, -0.2], size: [0.11, 0.06, 0.09], seed: 5, cuts: 4 }); // prettier-ignore
  // Over the stone and down into the silt, first one way and then the other.
  const way = (t: number): Triple => [
    -0.62 + 1.3 * t,
    0.018 + 0.235 * Math.exp(-(((t - 0.38) / 0.2) ** 2)),
    0.24 * sin(t * 5.4 + 0.6),
  ];
  const cord = Array.from({ length: 53 }, (_, i): Triple => {
    const t = i / 52;
    const [x, y, z] = way(t);
    // Both ends are in the silt.
    return [x, y - 0.05 * (1 - smooth(min(t, 1 - t), 0, 0.05)), z + 0.012 * sin(t * 41)];
  });
  c.tube(
    ({ u, v }) => dim(shade(0xcfc7a8, 0.16), 0.84 + 0.2 * sin((v + u * 46) * TAU * 2)),
    cord,
    () => 0.0115,
    7,
  );
  for (const [t, tip, lean, size] of [
    [0.06, 1.1, 0.5, 0.9],
    [0.24, 0.75, -0.9, 1.1],
    [0.41, 0.5, 0.7, 1.25],
    [0.6, 0.9, -0.4, 1],
    [0.78, 1.25, 0.9, 1.15],
    [0.95, 0.95, -0.8, 0.85],
  ] as const) {
    const [x, y, z] = way(t);
    // Each lies on its side, and its light shows at the mouth.
    c.group(
      {
        at: [x, y + 0.05 * size, z + 0.05 * Math.sign(lean)],
        turn: [tip, t * 9, lean],
        scale: size,
      },
      () => {
        bell(c, t * 40);
      },
    );
  }
  return c.build(0.3);
}

/** One bell, with its crown above and the hairs under its lip. Its light shows at the mouth. */
export function bell(c: Carver, seed: number, sides = 20): void {
  const roll = dice(seed + 3);
  const [crown, lip, inside] = [shade(0x7fa3b8, 0.75), shade(0xf6d5e2, 0.7), shade(0xffe2ac, 0.3)];
  // Down the outside, round the lip and up the inside again.
  c.turned(
    ({ u, rise }) =>
      dim(
        u < 0.58
          ? blend(crown, lip, smooth(u, 0.08, 0.5))
          : blend(lip, inside, smooth(u, 0.58, 0.8)),
        1 + 0.07 * rise,
      ),
    [[0.056, 0], [0.05, 0.026], [0.024, 0.044], [-0.012, 0.05], [-0.043, 0.066], [-0.056, 0.083], [-0.056, 0.076], [-0.036, 0.055], [0, 0.041], [0.026, 0.028], [0.034, 0]], // prettier-ignore
    sides,
    { steps: 26, lobes: 5, depth: 0.055 },
  );
  c.rock(shade(0xffecc0, 0.5), { at: [0, -0.026, 0], size: [0.03, 0.036, 0.03], seed, cuts: 0, rough: 0, detail: 2 }); // prettier-ignore
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + roll(-0.2, 0.2);
    const [x, z, long] = [cos(a), sin(a), roll(0.06, 0.12)];
    c.tube(
      ({ u }) => blend(lip, shade(0xffffff, 0.4), u),
      curve([[x * 0.076, -0.052, z * 0.076], [x * 0.09, -0.052 - long * 0.5, z * 0.09], [x * roll(0.07, 0.1), -0.052 - long, z * roll(0.07, 0.1)]], 6), // prettier-ignore
      (u) => 0.0028 * (1 - u) + 0.0006,
      3,
    );
  }
}

export const materialModels: Readonly<Record<string, DepositModel>> = {
  clay_pan: { geometry: clayPan, material: 'grain', chips: 0xc26446, aim: 0.14, by: 'stomp' },
  basalt_outcrop: {
    geometry: () => basaltOutcrop(0),
    looks: pieces(3, basaltOutcrop),
    material: 'stone',
    chips: 0x8d979c,
    aim: 0.62,
  },
  tin_seam: {
    geometry: () => tinSeam(0),
    looks: pieces(3, tinSeam),
    seam: true,
    material: 'stone',
    chips: 0xe9f1f4,
    aim: 0.2,
    light: 0.12,
  },
  lilac_seam: {
    geometry: () => lilacSeam(0),
    looks: pieces(3, lilacSeam),
    seam: true,
    material: 'crystal',
    chips: 0xdcc4ff,
    aim: 0.24,
    light: 0.3,
  },
  cloud_moss: {
    geometry: cloudMoss,
    material: 'plant',
    chips: 0xdcebc4,
    aim: 0.24,
  },
  night_cup: {
    geometry: () => openingShape(nightCup),
    opens: nightCup,
    material: 'plant',
    chips: 0xffc36b,
    aim: 0.52,
    sway: 0.05,
    light: 0.7,
  },
  rain_funnel: {
    geometry: () => openingShape(rainFunnel),
    opens: rainFunnel,
    material: 'plant',
    chips: 0xfff0c4,
    aim: 0.7,
    sway: 0.045,
    light: 0.14,
  },
  storm_tube: { geometry: stormTube, material: 'crystal', chips: 0xcdeee7, aim: 0.5, light: 0.24 },
  glass_sponge: {
    geometry: glassSponge,
    material: 'crystal',
    chips: 0xdffcff,
    aim: 0.55,
    sway: 0.03,
    light: 0.42,
  },
  gape_clam: {
    geometry: () => openingShape(gapeClam),
    opens: gapeClam,
    stays: true,
    material: 'grain',
    chips: 0xb7a3d6,
    aim: 0.24,
    light: 0.12,
  },
  ring_stone: {
    geometry: ringStone,
    material: 'crystal',
    chips: 0xffe08a,
    aim: 0.5,
    light: 0.5,
    pulse: true,
  },
  old_offcut: { geometry: oldOffcut, material: 'stone', chips: 0xc7dadb, aim: 0.5, light: 0.1 },
  ember_vent: {
    geometry: emberVent,
    skin: emberSkin,
    stays: true,
    material: 'crystal',
    chips: 0xff8a3a,
    aim: 0.3,
  },
  indigo_slate: {
    geometry: () => indigoSlate(0),
    looks: pieces(3, indigoSlate),
    material: 'stone',
    chips: 0x8f92de,
    aim: 0.55,
  },
  paper_lichen: {
    geometry: paperLichen,
    material: 'plant',
    chips: 0xfffaf0,
    aim: 0.24,
    sway: 0.03,
  },
  trench_iron: {
    geometry: () => trenchIron(0),
    looks: pieces(3, trenchIron),
    material: 'stone',
    chips: 0xb9c7ce,
    aim: 0.5,
    light: 0.1,
  },
  fire_ice: { geometry: fireIce, material: 'crystal', chips: 0xe4f6ff, aim: 0.3, light: 0.4 },
  abyss_floss: {
    geometry: abyssFloss,
    material: 'plant',
    chips: 0xffffff,
    aim: 0.8,
    sway: 0.26,
    light: 0.4,
  },
  shed_bells: {
    geometry: shedBells,
    material: 'crystal',
    chips: 0xffe9c2,
    aim: 0.2,
    light: 0.42,
    pulse: true,
  },
  citron_spar: {
    geometry: () =>
      sparCluster({
        base: [0x1c2520, 0x56674a, 0x767a5e],
        foot: 0x7d8a12,
        body: 0xc6d02c,
        tip: 0xfbffb4,
        count: 10,
        tall: 1.1,
        seed: 14,
      }),
    material: 'crystal',
    chips: 0xf6ff9a,
    aim: 0.45,
    light: 0.7,
    pulse: true,
  },
};
