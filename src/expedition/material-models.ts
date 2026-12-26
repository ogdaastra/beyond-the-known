import { Euler, Vector3, type BufferGeometry } from 'three';
import type { DepositModel } from './deposit-models';
import { emberSkin, emberVent } from './ember-vent';
import { Forge } from './forge';
import { openingShape } from './opening';

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The size of a part that is folded away at 0. It never goes altogether, or its points would. */
const folded = (out: number) => Math.min(1, Math.max(1e-3, out));

/** The same model with nothing gone, then with one piece gone, and so on. */
const pieces = (count: number, build: (gone: number) => BufferGeometry) =>
  Array.from({ length: count }, (_, gone) => () => build(gone));

// ------------------------------------------------------------------------------------ Land

/** A drying pan of red clay, cracked into plates that curl at the edges. */
function clayPan(): BufferGeometry {
  const f = new Forge(0.16);
  f.tube(0x7d3220, 0.78, 1.02, 0.1, 11, { at: [0, 0.03, 0], tip: 0x8e3c27, grain: 0.06 });
  for (let i = 0; i < 15; i++) {
    const a = i * 2.39996;
    const r = 0.21 * Math.sqrt(i);
    const s = 0.17 + 0.05 * f.random();
    f.tube(0xa8492f, s, s * 0.86, 0.06, 5 + (i % 2), {
      at: [Math.cos(a) * r, 0.11 + 0.022 * r + 0.02 * f.random(), Math.sin(a) * r],
      turn: [Math.sin(a) * r * 0.24, a, -Math.cos(a) * r * 0.24],
      tip: i % 4 ? 0xd9795a : 0xe89a76,
      grain: 0.07,
    });
  }
  // Two lumps have worked loose, still dark with water.
  f.rock(0x8a3a25, 0.17, { at: [0.52, 0.2, 0.34], scale: [1.2, 0.8, 1], tip: 0xc26446 });
  f.rock(0x7d3220, 0.12, { at: [-0.6, 0.15, 0.2], scale: [1.1, 0.8, 1], tip: 0xb0573b });
  return f.build(0.1);
}

/** Blocks of close-grained lava, set like courses in a wall and coming off from the top. */
function basaltOutcrop(gone: number): BufferGeometry {
  const f = new Forge(0.4);
  const courses = [
    { y: 0.16, h: 0.42, half: 0.62, tint: 0x3a3f46 },
    { y: 0.54, h: 0.38, half: 0.5, tint: 0x434952 },
    { y: 0.9, h: 0.36, half: 0.36, tint: 0x4b525b },
  ];
  courses.forEach(({ y, h, half, tint }, course) => {
    const there = course < 3 - gone;
    for (let i = 0; i < 5; i++) {
      const a = i * 1.2566 + course * 0.7;
      const r = i ? half * 0.72 : 0;
      const [w, d] = [0.34 + 0.16 * f.random(), 0.3 + 0.14 * f.random()];
      const tilt = (f.random() - 0.5) * 0.16;
      if (!there) continue;
      f.panel(
        tint,
        [w * (1.24 - course * 0.12), h * (0.94 + 0.12 * f.random()), d * 1.2],
        {
          at: [Math.cos(a) * r, y + (f.random() - 0.5) * 0.06, Math.sin(a) * r * 0.86],
          turn: [tilt, a * 0.5, tilt * 0.8],
          tip: 0x7b858c,
          grain: 0.1,
        },
        0.035,
      );
    }
  });
  // A new break is paler than weathered rock, and leaves its crumbs behind.
  if (gone)
    for (let i = 0; i < 6; i++)
      f.panel(
        0x79838b,
        [0.24, 0.05, 0.2],
        {
          at: [
            Math.cos(i * 1.1) * 0.26,
            [0, 0.78, 0.42][gone] ?? 0.4,
            Math.sin(i * 1.1) * 0.24 * (i ? 1 : 0),
          ],
          turn: [0.2 * Math.sin(i * 3), i, 0.2 * Math.cos(i * 2)],
          tip: 0xa7b1b6,
        },
        0.012,
      );
  for (let i = 0; i < 4 + gone * 5; i++) {
    const a = i * 2.39996 + 1;
    f.rock(0x565e66, 0.05 + 0.05 * f.random(), {
      at: [Math.cos(a) * (0.72 + 0.03 * i), 0.05, Math.sin(a) * (0.62 + 0.03 * i)],
      tip: 0x949da3,
      turn: [a, i, 0],
    });
  }
  for (let i = 0; i < 3 - gone; i++)
    f.rock(0xb09a4a, 0.055, {
      at: [0.3 - i * 0.24, 0.42 + 0.02 * i, 0.44],
      scale: [1.5, 1, 0.4],
      tip: 0xd8c77a,
    });
  return f.build(0.34);
}

/** A vein across a rock face, cut out from one end to the other. +Y is out of the rock. */
function seam(
  gone: number,
  host: number,
  crest: number,
  vein: (f: Forge, x: number, z: number, i: number) => void,
  groove: number,
): BufferGeometry {
  const f = new Forge(0);
  const SPAN = 0.92;
  const line = (x: number) => 0.12 * Math.sin(x * 3.1 + 0.4) + 0.05 * Math.sin(x * 8.3);
  // Two broken lips of rock stand proud of the face, with the vein between them.
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const x = lerp(-SPAN, SPAN, (i + 0.5 * f.random()) / 6.4) * 0.96;
      const end = 1 - 0.55 * Math.abs(x / SPAN) ** 3;
      f.rock(host, 0.25 * end, {
        at: [x, 0.02, line(x) + side * (0.24 + 0.05 * f.random())],
        scale: [1.25, 0.78, 0.8],
        turn: [f.random(), i * 1.9, f.random()],
        tip: crest,
        grain: 0.13,
      });
    }
  const STEPS = 15;
  for (let i = 0; i < STEPS; i++) {
    const t = i / (STEPS - 1);
    const x = lerp(-SPAN, SPAN, t) * 0.92;
    if (t * 3 >= gone || (gone === 0 && i === 0)) vein(f, x, line(x), i);
    // Where it has been cut there is a clean slot, scorched along both sides.
    else f.box(groove, [0.15, 0.05, 0.13], { at: [x, 0.04, line(x)], turn: [0, 0.2, 0] });
  }
  return f.build(0.001);
}

const tinSeam = (gone: number) =>
  seam(
    gone,
    0x5c5f60,
    0x8d9190,
    (f, x, z, i) => {
      f.rock(0xaeb8bd, 0.1 + 0.035 * f.random(), {
        at: [x, 0.13 + 0.03 * Math.sin(i * 2.1), z],
        scale: [1.1, 0.72, 0.85],
        turn: [i, i * 2, 0],
        tip: 0xf4f9fb,
        grain: 0.12,
      });
      if (i % 3 === 1)
        f.gem(0xe9f1f4, 0.045, { at: [x + 0.03, 0.22, z + 0.04], turn: [i, i, 0], tip: 0xffffff });
    },
    0x2a2523,
  );

const lilacSeam = (gone: number) =>
  seam(
    gone,
    0x4c4a6b,
    0x7f7ba6,
    (f, x, z, i) => {
      const lean = 0.5 * Math.sin(i * 2.4);
      const tall = 0.24 + 0.2 * f.random();
      f.spar(0x8a5fd0, 0xf2e2ff, 0.045 + 0.02 * f.random(), tall, {
        at: [x, 0.03, z],
        turn: [lean, i, 0.5 * Math.cos(i * 1.7)],
        grain: 0.14,
      });
      if (i % 2)
        f.spar(0x7a55c2, 0xdcc4ff, 0.032, tall * 0.6, {
          at: [x + 0.05, 0.03, z + 0.07],
          turn: [0.7, i, -0.3],
        });
    },
    0x241f33,
  );

function cloudMoss(): BufferGeometry {
  const f = new Forge(0.3);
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
    f.rock(
      i % 3 === 1 ? 0x4f7a3c : 0x5f8c46,
      s,
      {
        at: [x, s * 0.42, z],
        scale: [1.12, 0.72, 1.12],
        turn: [0, i, 0],
        tip: 0xb4d28c,
        grain: 0.16,
      },
      2,
    );
    // Hair-thin stalks, each with one bead of water at its end.
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + i;
      const r = s * 0.5;
      const at = [x + Math.cos(a) * r, s * 0.98, z + Math.sin(a) * r] as const;
      f.tube(0xa98f5a, 0.004, 0.006, 0.12, 3, { at, turn: [0.2 * Math.sin(a), 0, 0.2] });
      f.gem(0xdff6ff, 0.016, { at: [at[0] - 0.012, at[1] + 0.066, at[2]], tip: 0xffffff });
    }
  }
  return f.build(0.2);
}

/** Folded like an umbrella by day. After dark the petals lie back from a cup of oil. */
function nightCup(open: number): BufferGeometry {
  const f = new Forge(0.34);
  const flower = (x: number, z: number, h: number, s: number, lean: number) => {
    f.tube(0x2c2f3c, 0.016 * s, 0.028 * s, h, 5, {
      at: [x + (lean * h) / 2, h / 2, z],
      turn: [0, 0, -lean],
      tip: 0x5b4a6e,
    });
    const top = x + lean * h;
    for (let i = 0; i < 7; i++)
      f.leaf(
        i % 2 ? 0x46305c : 0x3a2a4f,
        i % 2 ? 0xc98ad2 : 0xa06bb8,
        lerp(0.36, 0.27, open) * s,
        lerp(0.1, 0.16, open) * s,
        lerp(-0.045, 0.3, open) * s,
        {
          at: [top, h - 0.02, z],
          turn: [0, (i / 7) * TAU + 0.4 * (1 - open), 0],
          scale: [1, lerp(1, 0.62, open), 1],
        },
        3,
      );
    // The cup is folded away with the petals, and comes up between them.
    const out = folded(open / 0.5);
    f.cone(0xffa94d, 0.085 * s * folded(open), 0.09 * s * out, 8, {
      at: [top, h + 0.035 * s, z],
      turn: [Math.PI, 0, 0],
      tip: 0xffe3a6,
      grain: 0,
    });
    for (let i = 0; i < 5; i++)
      f.gem(0xffd98a, 0.014 * s * out, {
        at: [
          top + Math.cos(i * 1.257) * 0.05 * s,
          h + 0.13 * s * open,
          z + Math.sin(i * 1.257) * 0.05 * s,
        ],
        tip: 0xfff4cf,
      });
  };
  flower(0, 0, 0.62, 1.15, 0.1);
  flower(0.26, 0.2, 0.42, 0.92, 0.26);
  flower(-0.26, 0.12, 0.48, 1, -0.24);
  flower(0.06, -0.3, 0.34, 0.8, 0.12);
  for (let i = 0; i < 8; i++)
    f.leaf(0x222c33, 0x55686a, 0.34, 0.15, 0.36, { turn: [0, i * 0.785 + 0.2, 0] }, 3);
  return f.build(0.26);
}

/** Wrung into a spindle in dry weather. Rain unwinds it into a funnel that fills to the brim. */
function rainFunnel(open: number): BufferGeometry {
  const f = new Forge(0.3);
  const funnel = (x: number, z: number, h: number, s: number, lean: number) => {
    const wide = lerp(0.035, 0.27, open) * s;
    const deep = lerp(0.46, 0.3, open) * s;
    f.tube(0x2d5a4a, 0.024 * s, 0.045 * s, h, 6, {
      at: [x + (lean * h) / 2, h / 2, z],
      turn: [0, 0, -lean],
      tip: 0x5f9a7a,
    });
    const top = x + lean * h;
    const at = [top, h + deep / 2 - 0.02, z] as const;
    f.tube(0x3f8f77, wide, 0.03 * s, deep, 9, { at, tip: 0xb9f0d2, grain: 0.12 });
    for (let i = 0; i < 5; i++) {
      // Ribs that hold the funnel up, and make the twist when it is shut.
      const a = (i / 5) * TAU;
      const twist = 1.5 * (1 - open);
      f.tube(0x9b5a86, 0.007 * s, 0.012 * s, deep * 1.08, 4, {
        at: [
          top + Math.cos(a + twist) * wide * 0.55,
          h + deep / 2,
          z + Math.sin(a + twist) * wide * 0.55,
        ],
        turn: [
          (Math.sin(a) * wide) / deep + 0.03 * (1 - open),
          0,
          (-Math.cos(a) * wide) / deep + 0.03 * (1 - open),
        ],
        tip: 0xf0b6dc,
      });
    }
    // It fills once it is half open.
    const full = folded(2 * open - 1);
    const brim = h + deep - 0.015 - 0.1 * s * (1 - full);
    f.tube(0xf3d9a0, wide * 0.92 * full, wide * 0.92 * full, 0.012 * full, 9, {
      at: [top, brim, z],
      tip: 0xfff3cc,
    });
    f.hoop(0xe9a9cf, wide, 0.014 * s * folded(open), 12, {
      at: [top, h + deep - 0.015, z],
      turn: [Math.PI / 2, 0, 0],
      tip: 0xffe0f3,
    });
  };
  funnel(0, 0, 0.7, 1.15, 0.05);
  funnel(0.3, 0.14, 0.46, 0.9, 0.2);
  funnel(-0.26, 0.2, 0.38, 0.78, -0.24);
  funnel(-0.05, -0.32, 0.54, 0.84, -0.06);
  for (let i = 0; i < 7; i++)
    f.leaf(0x24463a, 0x7dbb8a, 0.4, 0.13, 0.32, { turn: [0, i * 0.9, 0] }, 3);
  return f.build(0.28);
}

/** Sand that one strike of lightning turned to glass, all the way down its branches. */
function stormTube(): BufferGeometry {
  const f = new Forge(0.2);
  const grow = (
    [x, y, z]: readonly [number, number, number],
    angle: number,
    lean: number,
    radius: number,
    steps: number,
  ) => {
    let [px, py, pz] = [x, y, z];
    let turn = angle;
    let tilt = lean;
    for (let i = 0; i < steps; i++) {
      const length = 0.15 + 0.06 * f.random();
      const slim = radius * (1 - i / (steps + 1.5));
      const [dx, dy, dz] = [
        Math.sin(tilt) * Math.cos(turn),
        Math.cos(tilt),
        Math.sin(tilt) * Math.sin(turn),
      ];
      f.tube(0x6f9a94, slim * 0.82, slim, length * 1.12, 6, {
        at: [px + (dx * length) / 2, py + (dy * length) / 2, pz + (dz * length) / 2],
        turn: [Math.asin(dz), 0, -Math.asin(dx / Math.max(0.2, Math.cos(Math.asin(dz))))],
        tip: i > steps - 3 ? 0xe6fff8 : 0xa9d5cf,
        grain: 0.2,
      });
      px += dx * length;
      py += dy * length;
      pz += dz * length;
      f.rock(0x8fc2ba, slim * 1.12, { at: [px, py, pz], tip: 0xdcf6ef, turn: [i, i, 0] });
      if (i === 1 || i === 3) grow([px, py, pz], turn + 2.1 + i, 0.8, slim * 0.66, steps - i - 1);
      turn += (f.random() - 0.5) * 1.6;
      tilt = lean + (f.random() - 0.5) * 0.5;
    }
  };
  grow([0, 0, 0], 0.4, 0.14, 0.1, 6);
  grow([0.32, 0, 0.16], 1.9, 0.3, 0.065, 4);
  // The ground round it is burnt, with drops of glass thrown out.
  f.tube(0x3d342c, 0.5, 0.62, 0.05, 11, { at: [0, 0.015, 0], tip: 0x574a3e, grain: 0.18 });
  for (let i = 0; i < 10; i++)
    f.gem(0xe8f3ee, 0.02 + 0.018 * f.random(), {
      at: [Math.cos(i * 2.4) * (0.2 + 0.04 * i), 0.06, Math.sin(i * 2.4) * (0.2 + 0.04 * i)],
      tip: 0xffffff,
    });
  return f.build(0.14);
}

// ------------------------------------------------------------------------------------- Sea

/** A woven vase of glass threads. Everything between the threads is water. */
function glassSponge(): BufferGeometry {
  const f = new Forge(0.24);
  const vase = (x: number, z: number, h: number, s: number, lean: number) => {
    const wide = (t: number) => s * (0.06 + 0.17 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.8)));
    const RINGS = 7;
    for (let i = 0; i <= RINGS; i++) {
      const t = i / RINGS;
      f.hoop(0x8fc4c8, wide(t), 0.009 * s, 10, {
        at: [x + lean * h * t * t, h * t + 0.02, z],
        turn: [Math.PI / 2, 0, 0],
        tip: 0xe9ffff,
        grain: 0.04,
      });
    }
    for (let k = 0; k < 9; k++)
      for (const hand of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const [t0, t1] = [i / 4, (i + 1) / 4];
          const [a0, a1] = [(k / 9) * TAU + hand * t0 * 1.9, (k / 9) * TAU + hand * t1 * 1.9];
          strand(
            f,
            [x + lean * h * t0 * t0 + Math.cos(a0) * wide(t0), h * t0, z + Math.sin(a0) * wide(t0)],
            [x + lean * h * t1 * t1 + Math.cos(a1) * wide(t1), h * t1, z + Math.sin(a1) * wide(t1)],
            0.006 * s,
            0xa9d8da,
          );
        }
  };
  vase(0, 0, 1.05, 1.1, 0.06);
  vase(0.36, 0.18, 0.68, 0.84, 0.16);
  vase(-0.3, 0.24, 0.52, 0.72, -0.18);
  f.rock(0x5c6a66, 0.24, { at: [0.02, 0.02, 0.06], scale: [1.7, 0.42, 1.3], tip: 0x90a39c });
  return f.build(0.2);
}

/** A thin four-sided thread between two points. */
function strand(
  f: Forge,
  [ax, ay, az]: readonly [number, number, number],
  [bx, by, bz]: readonly [number, number, number],
  w: number,
  tint: number,
): void {
  f.quad([ax - w, ay, az], [ax + w, ay, az], [bx + w, by, bz], [bx - w, by, bz], [tint]);
  f.quad([bx - w, by, bz], [bx + w, by, bz], [ax + w, ay, az], [ax - w, ay, az], [tint]);
  f.quad([ax, ay, az - w], [ax, ay, az + w], [bx, by, bz + w], [bx, by, bz - w], [tint]);
  f.quad([bx, by, bz - w], [bx, by, bz + w], [ax, ay, az + w], [ax, ay, az - w], [tint]);
}

/** Two ribbed shells on a hinge, with a dark pearl on the soft floor between them. */
function gapeClam(open: number): BufferGeometry {
  const f = new Forge(0.2);
  const RIBS = 12;
  const ROWS = 4;
  const [out, inside] = [0x8a7f92, 0xf0c7c2];
  const valve = (angle: number, up: 1 | -1) => {
    const point = (rib: number, row: number, skin: number): [number, number, number] => {
      const across = (rib / RIBS - 0.5) * 2;
      const v = row / ROWS;
      const flute = rib % 2 ? 1 : 0.9;
      const reach = v * 0.62 * (1 - 0.3 * across * across) * lerp(1, flute, v);
      const x = Math.sin(across * 1.25) * 0.62 * (0.25 + 0.75 * v);
      const dome = 0.26 * Math.sin(Math.PI * (0.14 + 0.78 * v)) * (1 - 0.5 * across * across);
      const y = up * (dome * flute - skin);
      // Turn about the hinge, which runs along X at the back.
      return [
        x,
        0.2 + y * Math.cos(angle) + reach * Math.sin(angle),
        -0.32 + reach * Math.cos(angle) - y * Math.sin(angle),
      ];
    };
    for (let rib = 0; rib < RIBS; rib++)
      for (let row = 0; row < ROWS; row++) {
        const shade = row > 2 ? 0xb9a6bb : rib % 2 ? out : 0x6f6679;
        const a = [
          point(rib, row, 0),
          point(rib + 1, row, 0),
          point(rib + 1, row + 1, 0),
          point(rib, row + 1, 0),
        ] as const;
        const b = [
          point(rib, row, 0.02),
          point(rib + 1, row, 0.02),
          point(rib + 1, row + 1, 0.02),
          point(rib, row + 1, 0.02),
        ] as const;
        if (up > 0) {
          f.quad(a[3], a[2], a[1], a[0], [shade]);
          f.quad(b[0], b[1], b[2], b[3], [inside]);
        } else {
          f.quad(a[0], a[1], a[2], a[3], [shade]);
          f.quad(b[3], b[2], b[1], b[0], [inside]);
        }
      }
  };
  valve(-0.05, -1);
  valve(lerp(0.05, 1.05, open), 1);
  {
    // Drawn in while it is shut.
    const out = folded(open * 2);
    for (let i = 0; i < 9; i++) {
      // The frill of the animal itself, drawn back from the light.
      const across = (i / 8 - 0.5) * 2;
      f.rock(0x3e6f8c, 0.075 * out, {
        at: [Math.sin(across * 1.2) * 0.44, 0.19, 0.13 - 0.2 * across * across],
        scale: [1.1, 0.5 + 0.4 * open, 0.8],
        turn: [0, i, 0.3],
        tip: 0x8fe3e0,
      });
    }
    f.rock(0x2b2438, 0.09 * out, { at: [0.02, 0.24, -0.08], tip: 0xb7a3d6, grain: 0.02 }, 2);
  }
  f.rock(0x5a5f5c, 0.3, { at: [0, 0, -0.1], scale: [1.7, 0.4, 1.3], tip: 0x87908a });
  return f.build(0.16);
}

/** Rings of stone, one inside the next, standing on their edges as if set down there. */
function ringStone(): BufferGeometry {
  const f = new Forge(0.36);
  const ring = (
    at: readonly [number, number, number],
    radius: number,
    yaw: number,
    lean: number,
  ) => {
    const BLOCKS = 12;
    for (let i = 0; i < BLOCKS; i++) {
      const a = (i / BLOCKS) * TAU;
      f.panel(
        i % 3 ? 0x77736a : 0x8b8475,
        [radius * 0.5, radius * 0.24, radius * 0.26],
        {
          at: [
            at[0] + Math.cos(yaw) * Math.cos(a) * radius,
            at[1] + radius * 0.92 + Math.sin(a) * radius,
            at[2] - Math.sin(yaw) * Math.cos(a) * radius + lean * Math.sin(a) * radius,
          ],
          turn: [lean, yaw, a + Math.PI / 2],
          tip: 0xb9ae95,
        },
        0.03,
      );
    }
    // A bright grain runs round the middle of each, unbroken.
    f.hoop(0xe2c26a, radius * 1.01, radius * 0.045, 28, {
      at: [at[0], at[1] + radius * 0.92, at[2]],
      turn: [lean, yaw, 0],
      scale: [1, 1, 3.05],
      tip: 0xffedb0,
      grain: 0,
    });
  };
  ring([0, 0, 0], 0.46, 0.3, 0.06);
  ring([0.02, 0.17, 0.02], 0.27, 0.3, 0.06);
  ring([0.62, 0, 0.3], 0.2, 1.4, -0.2);
  f.rock(0x55544f, 0.26, { at: [0.1, 0, 0.05], scale: [2.1, 0.4, 1.3], tip: 0x86837a });
  return f.build(0.24);
}

/** A squared length of metal with one clean end, and rock grown up round the other. */
function oldOffcut(): BufferGeometry {
  const f = new Forge(0.34);
  const metal = 0x4f6a70;
  f.panel(
    metal,
    [0.2, 0.96, 0.2],
    { at: [0.08, 0.44, 0], turn: [0.12, 0.5, -0.36], tip: 0x9fbcbf, grain: 0.02 },
    0.012,
  );
  f.panel(
    0xc7dadb,
    [0.17, 0.02, 0.17],
    { at: [0.25, 0.89, 0.055], turn: [0.12, 0.5, -0.36], grain: 0 },
    0.004,
  );
  f.panel(
    metal,
    [0.62, 0.12, 0.2],
    { at: [-0.34, 0.16, 0.24], turn: [0, 0.8, 0.1], tip: 0x8aa8ab, grain: 0.02 },
    0.012,
  );
  // One line is let into every length of it, in a lighter metal.
  f.box(0xe8d79a, [0.024, 0.78, 0.206], {
    at: [0.07, 0.42, 0],
    turn: [0.12, 0.5, -0.36],
    grain: 0,
  });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    f.rock(0x4d524c, 0.2 - 0.008 * i, {
      at: [Math.cos(a) * 0.09 * Math.sqrt(i) * 1.6, 0.05, Math.sin(a) * 0.09 * Math.sqrt(i) * 1.4],
      turn: [a, i, 0],
      tip: 0x8a9183,
    });
  }
  return f.build(0.26);
}

// ------------------------------------------------------------------------------ High ground

/** Even sheets on edge, like the pages of a book left open. */
function indigoSlate(gone: number): BufferGeometry {
  const f = new Forge(0.36);
  const SHEETS = 15;
  for (let i = 0; i < SHEETS; i++) {
    const t = i / (SHEETS - 1);
    const tall = 0.62 + 0.42 * Math.sin(t * Math.PI) + 0.1 * f.random();
    const wide = 0.62 + 0.16 * f.random();
    const lean = (t - 0.5) * 0.9;
    // They come off from one side, and a stub of each stays in the ground.
    const taken = t * 3 < gone;
    const height = taken ? 0.1 + 0.05 * f.random() : tall;
    f.panel(
      taken ? 0x6a68b4 : i % 3 ? 0x34357a : 0x42459a,
      [0.045, height, wide],
      {
        at: [(t - 0.5) * 0.92 + lean * height * 0.4, height / 2 - 0.02, (f.random() - 0.5) * 0.08],
        turn: [0, (f.random() - 0.5) * 0.08, -lean],
        tip: taken ? 0xa9a7ea : 0x8f92de,
        grain: 0.08,
      },
      0.008,
    );
  }
  for (let i = 0; i < 3 + gone * 3; i++)
    f.panel(
      0x4a4ca2,
      [0.2, 0.02, 0.15],
      {
        at: [Math.cos(i * 2.4) * 0.62, 0.03 + 0.004 * i, Math.sin(i * 2.4) * 0.52],
        turn: [0.1 * Math.sin(i), i, 0.08],
        tip: 0xa0a2e6,
      },
      0.006,
    );
  return f.build(0.3);
}

function paperLichen(): BufferGeometry {
  const f = new Forge(0.26);
  for (let i = 0; i < 16; i++) {
    const a = i * 2.39996;
    const r = 0.06 + 0.032 * i;
    const wide = 0.32 + 0.12 * f.random();
    f.leaf(
      i % 3 ? 0x8f9a76 : 0x7f8c80,
      i % 4 === 1 ? 0xb9c4a0 : 0xdde4c4,
      0.3 + 0.16 * f.random(),
      wide,
      0.1 + 0.2 * f.random(),
      {
        at: [Math.cos(a) * r, -0.02, Math.sin(a) * r],
        turn: [0, Math.PI / 2 - a + (f.random() - 0.5), 0],
        grain: 0.05,
      },
      3,
    );
  }
  // Small dark cups of spores at the edges.
  for (let i = 0; i < 9; i++)
    f.tube(0x6d4a6a, 0.022, 0.014, 0.018, 6, {
      at: [Math.cos(i * 1.9) * 0.36, 0.26 + 0.03 * (i % 3), Math.sin(i * 1.9) * 0.34],
      turn: [0.4, i, 0.2],
      tip: 0xc58ab8,
    });
  return f.build(0.16);
}

// ------------------------------------------------------------------------------ Deep water

/** Iron laid down in round skins under great weight. Broken lumps shine like a knife. */
function trenchIron(gone: number): BufferGeometry {
  const f = new Forge(0.4);
  const lumps = [
    [0, 0.24, 0, 0.4],
    [0.42, 0.18, 0.16, 0.3],
    [-0.38, 0.2, 0.12, 0.31],
    [0.08, 0.18, -0.4, 0.29],
    [-0.12, 0.58, -0.02, 0.31],
    [0.24, 0.54, 0.02, 0.25],
    [-0.02, 0.86, 0.04, 0.22],
  ] as const;
  const left = [7, 5, 3][gone] ?? 3;
  for (const [i, [x, y, z, s]] of lumps.entries()) {
    if (i >= left) continue;
    f.rock(
      i % 2 ? 0x3b2422 : 0x452a26,
      s,
      { at: [x, y, z], scale: [1.08, 0.9, 1.02], turn: [i, i * 2, 0], tip: 0x9a5a48 },
      1,
    );
    f.rock(0x6f7f88, s * 0.3, {
      at: [x + s * 0.5, y + s * 0.62, z + s * 0.36],
      scale: [1.3, 0.5, 1.1],
      turn: [0.5, i, -0.6],
      tip: 0xc4d2d8,
    });
  }
  if (gone)
    for (let i = 0; i < 5; i++)
      f.rock(0x8b9aa3, 0.13, {
        at: [
          Math.cos(i * 1.3) * 0.2,
          ([0, 0.72, 0.4][gone] ?? 0.4) - 0.03 * i,
          Math.sin(i * 1.3) * 0.2,
        ],
        scale: [1.3, 0.35, 1.2],
        turn: [i, i, 0],
        tip: 0xe0eaee,
      });
  return f.build(0.34);
}

/** White ice that belongs at the bottom of the sea, venting threads of gas. */
function fireIce(): BufferGeometry {
  const f = new Forge(0.14);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.39996;
    const r = 0.12 * Math.sqrt(i) * 1.15;
    const s = 0.27 - 0.013 * i;
    f.part(new Forge(0).gem(0xffffff, s, { scale: [1, 0.86, 0.9] }).build(), 0xa9cfe4, {
      at: [Math.cos(a) * r, s * 0.55 + (i < 3 ? 0.2 : 0), Math.sin(a) * r],
      turn: [a * 0.6, a, 0.4 + f.random()],
      tip: 0xffffff,
      grain: 0.05,
    });
  }
  for (let i = 0; i < 8; i++)
    f.rock(0xd8f4ff, 0.02 + 0.014 * f.random(), {
      at: [0.1 * Math.sin(i * 2.3), 0.5 + i * 0.1, 0.1 * Math.cos(i * 1.6)],
      tip: 0xffffff,
      grain: 0,
    });
  // Where it meets the mud it has gone the blue of a gas flame.
  f.tube(0x2f6fd0, 0.52, 0.66, 0.06, 10, { at: [0, 0.02, 0], tip: 0x7ec4ff, grain: 0.14 });
  return f.build(0.05);
}

function abyssFloss(): BufferGeometry {
  const f = new Forge(0.36);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996;
    const r = 0.035 * Math.sqrt(i);
    const tall = 1.05 + 0.75 * f.random();
    f.leaf(
      0x5b6a78,
      i % 5 === 2 ? 0xffd9e6 : 0xf4fbff,
      tall,
      0.032,
      0.24 + 0.42 * f.random(),
      { at: [Math.cos(a) * r, 0, Math.sin(a) * r], turn: [0, a, 0], grain: 0.03 },
      6,
    );
  }
  f.rock(0x38414b, 0.17, { at: [0, 0.03, 0], scale: [1.6, 0.6, 1.5], tip: 0x707f8c });
  return f.build(0.4);
}

/** A length of cord with the bells still on it, snagged on a stone. */
function shedBells(): BufferGeometry {
  const f = new Forge(0.2);
  f.rock(0x3a444c, 0.24, { at: [-0.12, 0.04, 0.05], scale: [1.5, 0.75, 1.1], tip: 0x77858c });
  // Over the stone and down into the silt, first one way and then the other.
  const way = (t: number): [number, number, number] => [
    -0.62 + 1.3 * t,
    0.04 + 0.23 * Math.exp(-(((t - 0.38) / 0.2) ** 2)),
    0.24 * Math.sin(t * 5.4 + 0.6),
  ];
  const steps = 22;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [way(i / steps), way((i + 1) / steps)];
    const [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const flat = Math.hypot(x, z);
    f.tube(0xb9b39a, 0.011, 0.011, 1.12 * Math.hypot(flat, y), 5, {
      at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      turn: [Math.PI / 2 - Math.atan2(y, flat), Math.atan2(x, z), 0],
      tip: 0xded6b8,
    });
  }
  for (const [t, tip, lean, size] of [
    [0.06, 1.1, 0.5, 0.9],
    [0.24, 0.75, -0.9, 1.1],
    [0.41, 0.5, 0.7, 1.25],
    [0.6, 0.9, -0.4, 1],
    [0.78, 1.25, 0.9, 1.15],
    [0.95, 0.95, -0.8, 0.85],
  ] as const) {
    const [x, y, z] = way(t);
    const turn: [number, number, number] = [tip, t * 9, lean];
    const at: [number, number, number] = [x, y + 0.045 * size, z + 0.05 * Math.sign(lean)];
    // Each lies on its side, and its light shows at the mouth.
    const mouth = new Vector3(0, -0.07 * size, 0).applyEuler(new Euler(...turn));
    f.rock(
      0xffe6b0,
      0.052 * size,
      { at: [x + mouth.x, at[1] + mouth.y, at[2] + mouth.z], tip: 0xffffff, grain: 0.02 },
      1,
    );
    f.tube(0xe9c9d6, 0.03 * size, 0.082 * size, 0.1 * size, 10, { at, turn, tip: 0xa9c6d4 });
  }
  return f.build(0.3);
}

function citronSpar(): BufferGeometry {
  const f = new Forge(0.28);
  f.rock(0x26302a, 0.36, { at: [0, 0.05, 0], scale: [1.4, 0.5, 1.2], tip: 0x4f5f45 });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996;
    const h = i ? 0.34 + 0.4 * f.random() : 1.06;
    const lean = i ? 0.3 + 0.045 * i : 0.05;
    f.spar(i % 3 ? 0x9fae1c : 0xb9b52a, 0xfbffb4, 0.045 + 0.06 * h, h, {
      at: [Math.cos(a) * 0.04 * i, 0.08, Math.sin(a) * 0.04 * i],
      turn: [Math.sin(a) * lean, a, -Math.cos(a) * lean],
      grain: 0.12,
    });
  }
  return f.build(0.2);
}

export const materialModels: Readonly<Record<string, DepositModel>> = {
  clay_pan: { geometry: clayPan, material: 'grain', chips: 0xc26446, aim: 0.14 },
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
    geometry: citronSpar,
    material: 'crystal',
    chips: 0xf6ff9a,
    aim: 0.45,
    light: 0.7,
    pulse: true,
  },
};
