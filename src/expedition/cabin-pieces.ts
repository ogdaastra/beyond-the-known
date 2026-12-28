import type { BufferGeometry } from 'three';
import { blade, mug, onFloor, paints, pull, unlit, type Pair, type Triple } from './cabin-bits';
import { Forge } from './forge';
import type { Parts } from './habitat-models';
import { dice, ease, Joiner, made, rounded, TAU, through, type Look } from './joinery';

/**
 * Furniture for the open floor. The front of a piece is +X. What hands take hold of
 * (home-grasps.ts) and what people walk into (habitat-solids.ts) says how large each of them is.
 */
const { abs, cos, exp, max, min, PI, sin } = Math;
const { cream, pale, orange, steel, brass, rubber, oak, dark, iron, sea } = paints;

/** The cord that is sewn round a cushion of this size, `y` over its middle. */
function piping(
  j: Joiner,
  look: Look,
  [w, h, d]: Triple,
  y: number,
  full: number,
  placing: { readonly at: Triple; readonly turn: Triple },
): void {
  const by = (1 - abs((2 * y) / h) ** full) ** (1 / full);
  const line = Array.from({ length: 33 }, (_, i): Triple => {
    const a = (i / 32) * TAU;
    // Closer together in the corners.
    const [c, s] = [cos(a - sin(a * 4) * 0.09), sin(a - sin(a * 4) * 0.09)];
    const far = (abs(c) ** full + abs(s) ** full) ** (-1 / full) * by;
    return [(c * far * w) / 2, y, (s * far * d) / 2];
  });
  j.tube(look, line, 0.0058, { ...placing, sides: 4, ring: true });
}

/** A low chair of bent oak with loose cushions, and a blanket over one arm. */
export function armchair(): Parts {
  const j = new Joiner();
  // Each side is a frame: two legs that splay, and an arm that is wide where a hand lies.
  for (const s of [-1, 1]) {
    j.tube(
      oak,
      [
        [0.3, 0, s * 0.385],
        [0.27, 0.2, s * 0.37],
        [0.245, 0.505, s * 0.36],
      ],
      (t) => 0.0125 + 0.0085 * t,
      { sides: 12 },
    );
    j.tube(
      oak,
      [
        [-0.37, 0, s * 0.385],
        [-0.3, 0.2, s * 0.37],
        [-0.24, 0.505, s * 0.36],
      ],
      (t) => 0.0125 + 0.0085 * t,
      { sides: 12 },
    );
    j.board(
      oak,
      rounded(
        [
          [-0.33, -0.022, 0.02],
          [0.12, -0.046, 0.15],
          [0.36, -0.042, 0.04],
          [0.375, 0.02, 0.055],
          [0.1, 0.035, 0.1],
          [-0.33, 0.02, 0.02],
        ],
        5,
      ),
      0.028,
      { at: [0, 0.52, s * 0.365], turn: [-PI / 2, 0, 0], edge: 0.009 },
    );
    j.block(oak, [0.6, 0.055, 0.024], {
      at: [-0.015, 0.215, s * 0.335],
      edge: 0.008,
      steps: 2,
      turn: [0, 0, 0.05],
    });
    for (const x of [0.25, -0.27])
      j.turned(
        brass,
        [
          [0.0145, 0],
          [0.0145, 0.022],
        ],
        { at: [x + (x > 0 ? 0.049 : -0.099), 0.0, s * 0.385], sides: 12 },
      );
  }
  j.block(oak, [0.024, 0.055, 0.67], { at: [0.27, 0.225, 0], edge: 0.008, steps: 2 });
  j.block(oak, [0.024, 0.055, 0.67], { at: [-0.29, 0.2, 0], edge: 0.008, steps: 2 });
  for (const x of [-0.17, -0.05, 0.07, 0.19])
    j.block(rubber, [0.055, 0.004, 0.66], {
      at: [x, 0.232 + x * 0.05, 0],
      edge: 0,
      turn: [0, 0, 0.05],
    });
  // Slats that carry the back.
  const lean = 0.27;
  j.group({ at: [-0.265, 0.21, 0], turn: [0, 0, lean] }, () => {
    for (const s of [-1, 1])
      j.block(oak, [0.026, 0.76, 0.034], { at: [-0.03, 0.37, s * 0.3], edge: 0.009, steps: 2 });
    for (const y of [0.18, 0.4, 0.6])
      j.block(oak, [0.014, 0.05, 0.6], { at: [-0.032, y, 0], edge: 0.006 });
    j.block(oak, [0.03, 0.075, 0.68], { at: [-0.03, 0.75, 0], edge: 0.013, steps: 2 });
  });
  const worn = ([x, y, z]: Triple): Triple => [
    x,
    y -
      (y > 0 ? 0.018 * exp(-((x / 0.17) ** 2) - (z / 0.18) ** 2) : 0) +
      0.004 * sin(z * 16 + x * 9),
    z,
  ];
  j.cushion(sea, [0.6, 0.165, 0.625], {
    at: [0.03, 0.327, 0],
    turn: [0, 0, 0.05],
    full: 4.6,
    steps: 9,
    shape: worn,
  });
  const cord: Look = { ...sea, tint: 0x26414f };
  for (const y of [-0.05, 0.05])
    piping(j, cord, [0.6, 0.165, 0.625], y, 4.6, { at: [0.03, 0.327, 0], turn: [0, 0, 0.05] });
  j.group({ at: [-0.265, 0.21, 0], turn: [0, 0, lean] }, () => {
    j.cushion(sea, [0.15, 0.56, 0.6], {
      at: [0.058, 0.475, 0],
      full: 4.4,
      steps: 9,
      shape: ([x, y, z]) => [
        x - (x > 0 ? 0.022 * exp(-((y / 0.2) ** 2) - (z / 0.2) ** 2) : 0),
        y,
        z * (1 - 0.05 * max(0, y)),
      ],
    });
    for (const x of [-0.045, 0.045])
      piping(j, cord, [0.56, 0.15, 0.6], x, 4.4, { at: [0.058, 0.475, 0], turn: [0, 0, -PI / 2] });
    // Two buttons, and what they do to the cloth.
    for (const z of [-0.13, 0.13])
      j.cushion(cord, [0.012, 0.026, 0.026], { at: [0.124, 0.53, z], full: 2, steps: 3 });
  });
  // A small cushion that has been leaned on.
  j.cushion(
    { ...paints.sand, tint: (_x, _y, z) => (abs(abs(z) - 0.06) < 0.016 ? 0xb4552f : 0xddc496) },
    [0.1, 0.28, 0.32],
    {
      at: [-0.09, 0.535, -0.09],
      turn: [0.16, 0.12, lean + 0.12],
      full: 2.7,
      steps: 10,
      shape: ([x, y, z]) => {
        const corner = abs(y / 0.15) * abs(z / 0.17);
        return [x * (1 - 0.35 * corner), y * (1 + 0.3 * corner), z * (1 + 0.3 * corner)];
      },
    },
  );
  // The blanket: over the arm, down both sides, in folds.
  const fold = (u: number, v: number) => 0.007 * sin(u * 19 + 0.6) + 0.005 * sin(u * 31 + v * 4);
  const hang =
    (inner: number) =>
    (u: number, v: number): Triple => {
      const x = 0.02 + u * 0.23 + 0.02 * sin(v * 5);
      const t = v * 0.62;
      const [half, r] = [0.046, 0.017 + inner];
      const w = fold(u, v);
      // Up the outside, across the arm, and down between the arm and the cushion.
      if (t < 0.34)
        return [
          x + 0.02 * (0.34 - t),
          0.522 - (0.34 - t),
          0.365 + half + r - 0.012 + w * min(1, (0.34 - t) * 9),
        ];
      const over = t - 0.34;
      if (over < 0.13) {
        const a = (over / 0.13) * PI;
        return [
          x,
          0.522 + sin(a) ** 0.6 * (r + 0.004) + w * 0.3,
          0.365 + cos(a) * (half + r - 0.012),
        ];
      }
      return [x, 0.522 - (over - 0.13), 0.365 - half - r + 0.012 - w * 0.4];
    };
  const wool: Look = {
    ...paints.rust,
    tint: (_x, _y, _z, _u, v) =>
      abs(v / 0.62 - 0.09) < 0.022 || abs(v / 0.62 - 0.17) < 0.012 ? 0xead9b6 : 0xc85a30,
  };
  const lines = [
    0, 0.04, 0.066, 0.07, 0.112, 0.116, 0.156, 0.16, 0.18, 0.184, 0.3, 0.42, 0.55, 0.585, 0.62,
    0.655, 0.69, 0.725, 0.76, 0.88, 1,
  ];
  j.sheet(wool, (u, v) => hang(0.002)(u, v), 14, lines, { size: [0.23, 0.62] });
  j.sheet({ ...wool, dim: 0.6 }, (u, v) => hang(-0.003)(1 - u, v), 7, [0, 0.1, 0.3, 0.55], {
    size: [0.23, 0.62],
  });
  for (let i = 0; i < 16; i++) {
    const at = hang(0)(1 - (i + 0.5) / 16, 0);
    j.tube(
      { ...paints.sand, tint: 0xead9b6 },
      [at, [at[0] + 0.004 * sin(i * 3), at[1] - 0.034, at[2] + 0.003]],
      0.0032,
      { sides: 4, open: true },
    );
  }
  return { cabin: onFloor(j) };
}

/** The shade of a floor lamp. It is drawn apart, because its colour can be changed. */
export function lampShade(): BufferGeometry {
  const j = new Joiner();
  // Linen, lit from within: brightest by the bulb, and pleated all round.
  const lit = (y: number) => 0.66 + 0.5 * exp(-(((y - 1.47) / 0.1) ** 2));
  const pleats = 64;
  for (const [inside, r] of [
    [false, 0],
    [true, -0.003],
  ] as const)
    j.sheet(
      {
        tint: 0xffffff,
        dim: (_x, _y, _z, u, v) =>
          inside ? 1.25 : lit(1.39 + v * 0.27) * (round(u * pleats) % 2 ? 0.93 : 1.04),
      },
      (u, v) => {
        const a = (inside ? u : -u) * TAU;
        const out = 0.212 - 0.08 * v ** 0.9 + r + (round(u * pleats) % 2 ? -0.0025 : 0.0025);
        return [cos(a) * out, 1.39 + v * 0.27, sin(a) * out];
      },
      pleats,
      inside ? 1 : 5,
    );
  return unlit(j);
}
const { round } = Math;
export function floorLamp(): Parts {
  const j = new Joiner();
  j.turned(
    iron,
    [
      [0.158, 0],
      [0.165, 0.006],
      [0.165, 0.016],
      [0.155, 0.026],
      [0.05, 0.034],
      [0, 0.034],
    ],
    { sides: 40 },
  );
  j.turned(
    brass,
    [
      [0.036, 0.033],
      [0.034, 0.04],
      [0.02, 0.05],
      [0.0165, 0.075],
      [0.0125, 0.08],
    ],
    { sides: 22 },
  );
  j.tube(
    brass,
    [
      [0, 0.05, 0],
      [0, 0.6, 0],
      [0, 1.44, 0],
    ],
    0.0105,
    { sides: 14 },
  );
  // The knob that is turned, with a milled edge.
  j.turned(
    brass,
    [
      [0.0135, 1.205],
      [0.0165, 1.212],
      [0.0165, 1.222],
      [0.0125, 1.228],
    ],
    { sides: 16 },
  );
  j.turned(
    { ...brass, dim: (_x, _y, _z, u) => (round(u * 1000) % 2 ? 0.8 : 1.1) },
    [
      [0.0125, 1.231],
      [0.0195, 1.235],
      [0.0195, 1.265],
      [0.0125, 1.269],
    ],
    { sides: 22 },
  );
  j.turned(
    brass,
    [
      [0.0105, 1.272],
      [0.0165, 1.278],
      [0.0165, 1.288],
      [0.0105, 1.294],
    ],
    { sides: 16 },
  );
  // A rim of brass wire at the foot of the shade and at its top, on three spokes.
  for (const [y, r] of [
    [1.39, 0.213],
    [1.66, 0.134],
  ] as const) {
    const hoop = Array.from({ length: 41 }, (_, i): Triple => [
      cos((i / 40) * TAU) * r,
      y,
      sin((i / 40) * TAU) * r,
    ]);
    j.tube(brass, hoop, 0.0042, { sides: 5, ring: true });
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    j.tube(
      brass,
      [
        [0, 1.42, 0],
        [cos(a) * 0.205, 1.392, sin(a) * 0.205],
      ],
      0.003,
      { sides: 5, open: true },
    );
  }
  j.turned(
    cream,
    [
      [0.013, 1.42],
      [0.016, 1.43],
      [0.016, 1.46],
    ],
    { sides: 14 },
  );
  const g = new Forge(0);
  g.rock(0xffe6bc, 0.034, { at: [0, 1.498, 0], grain: 0, scale: [1, 1.2, 1] }, 2);
  return {
    cabin: onFloor(j, { at: [0.02, 1.33, 0.02], colour: 0xffc880, power: 0.9, reach: 0.4 }),
    glow: g.build(0.001),
  };
}

/** A pot of fired clay that stands in its saucer. */
export function pot(): Parts {
  const j = new Joiner();
  const { clay, soil } = paints;
  // Lime comes through the clay, most of all near the foot.
  const fired: Look = {
    ...clay,
    dim: (x, y, z) =>
      0.94 + 0.12 * sin(x * 21 + y * 17) * sin(z * 19 + y * 33) + 0.1 * ease((0.07 - y) / 0.05),
  };
  j.turned(
    fired,
    rounded(
      [
        [0.13, 0.014],
        [0.142, 0.02, 0.006],
        [0.184, 0.232, 0.01],
        [0.2, 0.236, 0.008],
        [0.208, 0.302, 0.01],
        [0.188, 0.302, 0.008],
        [0.182, 0.26],
      ],
      3,
      false,
    ),
    { sides: 40, solid: true },
  );
  j.turned(
    fired,
    rounded(
      [
        [0.15, 0],
        [0.186, 0.004, 0.006],
        [0.196, 0.034, 0.005],
        [0.187, 0.034, 0.005],
        [0.178, 0.012, 0.004],
        [0.12, 0.012],
      ],
      2,
      false,
    ),
    { sides: 40 },
  );
  j.turned(
    soil,
    [
      [0.186, 0.284],
      [0.13, 0.292],
      [0.07, 0.3],
      [0, 0.304],
    ],
    { sides: 20 },
  );
  const some = dice(2);
  for (let i = 0; i < 13; i++) {
    const [a, out, r] = [some(0, TAU), some(0.05, 0.155), some(0.007, 0.015)];
    j.cushion({ ...soil, tint: some() > 0.55 ? 0xb9ab92 : 0x5a3f2e }, [r * 2, r * 1.3, r * 1.7], {
      at: [cos(a) * out, 0.297, sin(a) * out],
      turn: [0, some(0, 6), 0],
      full: 2.6,
      steps: 2,
      bare: '-y',
    });
  }
  return { cabin: onFloor(j) };
}

/** Leaves on long stems, standing on the soil of its pot. It is drawn apart, because it grows. */
export function houseplant(): BufferGeometry {
  const j = new Joiner();
  const some = dice(21);
  for (let i = 0; i < 15; i++) {
    const [turn, young] = [i * 2.4, i / 15];
    // The old ones hang furthest out.
    const up = 0.16 + 0.36 * young + some(-0.03, 0.03);
    const out = 0.17 - 0.12 * young;
    const [c, s] = [cos(turn), -sin(turn)];
    const tip: Triple = [c * out, up, s * out];
    j.tube(
      { ...paints.leaf, tint: 0x6f8f4c, dim: 0.75 },
      through([[c * 0.012, 0, s * 0.012], [c * out * 0.35, up * 0.6, s * out * 0.35], tip], 5),
      (t) => 0.0062 - 0.0028 * t,
      { sides: 5, open: true },
    );
    const tint = young > 0.75 ? 0x86b45a : 0x3f7d47;
    blade(
      j,
      {
        ...paints.leaf,
        tint: (_x, _y, _z, u) => (abs(u) < 0.01 ? 0x74a05a : tint),
        dim: (_x, _y, _z, _u, v) => 0.42 + 0.26 * young + 0.24 * v,
      },
      {
        long: some(0.21, 0.27) - 0.05 * young,
        wide: some(0.105, 0.135) - 0.03 * young,
        lift: 0.55 + 0.7 * young,
        droop: 1.15 - 0.4 * young,
        fold: 0.42,
        steps: 6,
        blunt: 1.25,
      },
      { at: tip, turn: [0, turn, 0] },
    );
  }
  return unlit(j);
}
/** What it does once it has been looked after for long enough. */
export function blossom(): BufferGeometry {
  const j = new Joiner();
  const some = dice(6);
  for (let i = 0; i < 7; i++) {
    const turn = i * 2.4 + 0.5;
    const [out, up] = [0.13 + 0.02 * (i % 3), 0.5 + i * 0.03];
    const at: Triple = [cos(turn) * out, up, -sin(turn) * out];
    j.tube(
      { ...paints.leaf, tint: 0x7f9a55 },
      through([[0, 0.1, 0], [at[0] * 0.4, up * 0.7, at[2] * 0.4], at], 6),
      0.003,
      { sides: 4, open: true },
    );
    j.group({ at, turn: [some(-0.4, 0.4), some(0, 6), some(-0.5, 0.1)] }, () => {
      for (let n = 0; n < 5; n++)
        blade(
          j,
          {
            of: made.enamel,
            gloss: 0.1,
            tint: (_x, _y, _z, _u, v) => (v < 0.3 ? 0xf0708f : 0xffc4d2),
          },
          { long: 0.056, wide: 0.044, lift: 0.75, droop: 0.9, fold: 0.3, steps: 3, blunt: 1.4 },
          { turn: [0, (n / 5) * TAU, 0] },
        );
      j.cushion({ tint: 0xf4c15a, of: made.wool }, [0.017, 0.015, 0.017], {
        at: [0, 0.007, 0],
        full: 2,
        steps: 2,
      });
    });
  }
  return unlit(j);
}

/** The woven part of a rug, without its colour. */
export function weave(): BufferGeometry {
  const j = new Joiner();
  // Grey here is a darker shade of whatever wool it is.
  const [plain, deep, faint] = [0xffffff, 0x6a6a6a, 0xb4b4b4];
  const lines = [0.86, 0.79, 0.76, 0.72, 0.7, 0.55].flatMap((x) => [x, x - 0.0005]);
  const xs = [...new Set([...lines.map((x) => -x), ...lines, 0])].sort((a, b) => a - b);
  const tintAt = (x: number) => {
    const far = abs(x);
    if (far < 0.7899 && far > 0.7599) return deep;
    if (far < 0.7199 && far > 0.6999) return faint;
    return plain;
  };
  j.sheet({ tint: (x) => tintAt(x), of: made.wool }, (u, v) => [u, 0.014, 0.58 - v * 1.16], xs, 2, {
    size: [1, 1.16],
  });
  // Five lozenges in a row, one inside the other.
  for (let i = 0; i < 5; i++)
    for (const [size, tint, y] of [
      [1, i % 2 ? deep : faint, 0.0146],
      [0.62, plain, 0.0151],
      [0.3, i % 2 ? faint : deep, 0.0156],
    ] as const) {
      const [w, h] = [0.1 * size, 0.42 * size];
      j.facets(
        { tint, of: made.wool },
        [
          [
            [-w, 0, 0],
            [0, 0, h],
            [w, 0, 0],
            [0, 0, -h],
          ],
        ],
        { at: [(i - 2) * 0.225, y, 0] },
      );
    }
  return unlit(j);
}
export function rug(): Parts {
  const j = new Joiner();
  const wool: Look = { ...paints.sand, tint: 0xd9cbab };
  j.block(wool, [1.86, 0.011, 1.2], {
    at: [0, 0.0055, 0],
    edge: 0.005,
    cells: [6, 1, 4],
    bare: '-y',
  });
  // Knotted ends, no two of which lie quite alike.
  const some = dice(17);
  for (let i = 0; i < 40; i++)
    for (const side of [-1, 1]) {
      const z = -0.575 + i * 0.0295;
      const [a, b] = [some(-0.006, 0.006), some(-0.014, 0.014)];
      j.tube(
        wool,
        [
          [side * 0.925, 0.006, z],
          [side * 0.95, 0.0055, z + a],
          [side * (0.985 + some(0, 0.012)), 0.003, z + b],
        ],
        (t) => 0.0055 - 0.002 * t,
        { sides: 4, open: true },
      );
    }
  return { cabin: onFloor(j) };
}

/** An oak table with a chart on a plate of light let into its top. */
export function chartTable(): Parts {
  const j = new Joiner();
  const g = new Forge(0);
  const top = rounded(
    [
      [-0.4, -0.6, 0.05],
      [0.4, -0.6, 0.05],
      [0.4, 0.6, 0.05],
      [-0.4, 0.6, 0.05],
    ],
    5,
  );
  j.board(oak, top, 0.036, { at: [0, 0.75, 0], turn: [-PI / 2, 0, 0], edge: 0.009 });
  for (const x of [-0.26, 0.26])
    for (const z of [-0.47, 0.47]) {
      const [fx, fz] = [x * 1.24, z * 1.1];
      j.tube(
        oak,
        [
          [fx, 0.0, fz],
          [x, 0.72, z],
        ],
        (t) => 0.0145 + 0.011 * t,
        { sides: 14 },
      );
      j.turned(
        brass,
        [
          [0.0165, 0.001],
          [0.0172, 0.045],
        ],
        { at: [fx, 0, fz], sides: 14, turn: [(fz - z) * -1.3, 0, (fx - x) * 1.3] },
      );
    }
  j.block(oak, [0.56, 0.075, 0.022], { at: [0, 0.695, -0.47], edge: 0.006 });
  j.block(oak, [0.56, 0.075, 0.022], { at: [0, 0.695, 0.47], edge: 0.006 });
  j.block(oak, [0.022, 0.075, 0.94], { at: [-0.265, 0.695, 0], edge: 0.006 });
  j.block(oak, [0.022, 0.075, 0.94], { at: [0.265, 0.695, 0], edge: 0.006 });
  // A shallow drawer for rulers.
  j.block({ tint: 0x17120e, dim: 0.6 }, [0.002, 0.06, 0.5], {
    at: [0.277, 0.695, 0],
    edge: 0,
    bare: '-x',
  });
  j.block({ ...oak, tint: 0xb9916a }, [0.014, 0.05, 0.49], {
    at: [0.281, 0.695, 0],
    edge: 0.004,
    bare: '-x',
  });
  pull(j, brass, 0.1, { at: [0.288, 0.7, 0] });
  // The sheet lies over a plate of light in a frame of brass.
  j.block(brass, [0.668, 0.008, 0.968], { at: [0, 0.7705, 0], edge: 0.003, bare: '-y' });
  g.box(0xbfe4dc, [0.636, 0.004, 0.936], { at: [0, 0.7745, 0], grain: 0 });
  const sheet = 0.7775;
  const some = dice(31);
  const wander = [some(0, 6), some(0, 6), some(0, 6)];
  /** A line of the same depth round an island: how far out it is, for each way from the middle. */
  const contour = (n: number, a: number) =>
    (0.05 + n * 0.04) *
    (1 +
      0.2 * sin(a * 2 + (wander[0] ?? 0) + n * 0.25) +
      0.12 * sin(a * 3 + (wander[1] ?? 0)) +
      0.05 * sin(a * 5 + (wander[2] ?? 0) + n));
  const inks = [0x2c6d76, 0x3f8a90, 0x5aa2a6, 0x78b6b6, 0x93c6c4];
  inks.forEach((ink, n) => {
    const at = (i: number): Triple => {
      const a = (i / 40) * TAU;
      const r = contour(n, a);
      return [0.02 + cos(a) * r, sheet, 0.06 + sin(a) * r * 1.5];
    };
    for (let i = 0; i < 40; i++) {
      const [p, q] = [at(i), at(i + 1)];
      const [dx, dz] = [q[0] - p[0], q[2] - p[2]];
      const far = Math.hypot(dx, dz);
      const [ox, oz] = [(dz / far) * 0.0016, (-dx / far) * 0.0016];
      g.quad(
        [p[0] - ox, p[1], p[2] - oz],
        [q[0] - ox, q[1], q[2] - oz],
        [q[0] + ox, q[1], q[2] + oz],
        [p[0] + ox, p[1], p[2] + oz],
        [ink],
      );
    }
  });
  for (let i = 1; i < 6; i++)
    g.box(0x9fd0ca, [0.001, 0.0006, 0.936], {
      at: [-0.318 + i * 0.106, sheet - 0.0006, 0],
      grain: 0,
    });
  for (let i = 1; i < 9; i++)
    g.box(0x9fd0ca, [0.636, 0.0006, 0.001], {
      at: [0, sheet - 0.0006, -0.468 + i * 0.104],
      grain: 0,
    });
  // A pin with a round head for every camp.
  for (const [x, z] of [
    [0.05, 0.12],
    [-0.16, -0.26],
    [0.2, 0.34],
    [0.14, -0.34],
  ] as const) {
    j.tube(
      steel,
      [
        [x, 0.776, z],
        [x + 0.006, 0.82, z],
      ],
      0.0018,
      { sides: 5, open: true },
    );
    j.cushion(orange, [0.021, 0.021, 0.021], { at: [x + 0.007, 0.827, z], full: 2, steps: 4 });
  }
  // Dividers left standing open on it, a pencil, a mug at the edge, and rolled charts.
  j.group({ at: [-0.14, 0.781, 0.27], turn: [0, 0.7, 0] }, () => {
    for (const s of [-1, 1])
      j.tube(
        brass,
        [
          [0.07, 0.003, s * 0.004],
          [-0.02, 0.003, s * 0.02],
          [-0.085, 0.002, s * 0.034],
        ],
        (t) => 0.0042 - 0.0032 * t,
        { sides: 6 },
      );
    j.turned(
      brass,
      [
        [0.0085, -0.003],
        [0.0085, 0.007],
        [0, 0.009],
      ],
      { at: [0.072, 0, 0], sides: 12 },
    );
  });
  j.tube(
    { ...orange, tint: 0xd79a3a },
    [
      [0.3, 0.7725, 0.5],
      [0.315, 0.7725, 0.36],
    ],
    0.0036,
    { sides: 6 },
  );
  j.tube(
    { tint: 0x2c2622 },
    [
      [0.315, 0.7725, 0.36],
      [0.3163, 0.772, 0.348],
    ],
    (t) => 0.0034 - 0.003 * t,
    { sides: 6 },
  );
  mug(
    j,
    { ...cream, tint: 0xe9e1cc, gloss: 0.7 },
    { at: [-0.335, 0.768, 0.535], turn: [0, 2.6, 0] },
  );
  for (const [z, r, tint, x] of [
    [-0.52, 0.021, 0xeadfc4, -0.02],
    [-0.562, 0.019, 0xdccca6, 0.03],
  ] as const) {
    j.tube(
      { tint, of: made.leather, gloss: 0.08 },
      [
        [-0.27 + x, 0.768 + r, z],
        [0.24 + x, 0.768 + r, z],
      ],
      r,
      { sides: 14 },
    );
    j.turned(
      { tint: 0x8c7a5c, dim: 0.6 },
      [
        [r * 0.7, 0.0004],
        [0, 0.0004],
      ],
      { at: [0.24 + x, 0.768 + r, z], turn: [0, 0, -PI / 2], sides: 12 },
    );
    j.turned(
      paints.hide,
      [
        [r + 0.0012, -0.004],
        [r + 0.0012, 0.004],
      ],
      { at: [x, 0.768 + r, z], turn: [0, 0, -PI / 2], sides: 14 },
    );
  }
  return {
    cabin: onFloor(j, { at: [0, 1, 0], colour: 0xaef0e0, power: 0.6, reach: 0.3 }),
    glow: g.build(0.001),
  };
}

/** Warm stones in an iron bowl, behind bars. There is no flue, because nothing in it burns. */
export function hearth(): Parts {
  const j = new Joiner();
  const g = new Forge(0);
  const cast: Look = { ...iron, tint: 0x343d45, gloss: 0.34 };
  // It stands on a round slab.
  j.turned(
    { tint: 0x8d867c, of: made.leather, gloss: 0.12 },
    [
      [0.408, 0],
      [0.418, 0.006],
      [0.418, 0.036],
      [0.408, 0.044],
      [0.2, 0.044],
      [0, 0.044],
    ],
    { sides: 40 },
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    const [c, s] = [cos(a), sin(a)];
    j.tube(
      cast,
      through(
        [
          [c * 0.27, 0.046, s * 0.27],
          [c * 0.235, 0.12, s * 0.235],
          [c * 0.2, 0.24, s * 0.2],
          [c * 0.215, 0.36, s * 0.215],
        ],
        8,
      ),
      (t) => 0.0145 + 0.005 * t,
      { sides: 9 },
    );
    j.cushion(cast, [0.06, 0.022, 0.045], {
      at: [c * 0.275, 0.054, s * 0.275],
      turn: [0, -a, 0],
      full: 2.4,
      steps: 4,
      bare: '-y',
    });
  }
  j.turned(
    { ...cast, dim: (_x, y) => 0.8 + 0.4 * ease((y - 0.3) / 0.25) },
    rounded(
      [
        [0, 0.292],
        [0.13, 0.3, 0.07],
        [0.3, 0.4, 0.13],
        [0.352, 0.535, 0.04],
        [0.368, 0.54, 0.008],
        [0.368, 0.562, 0.008],
        [0.338, 0.562, 0.008],
        [0.285, 0.45, 0.06],
        [0.1, 0.4],
      ],
      3,
      false,
    ),
    { sides: 40 },
  );
  const hoop = (r: number, y: number, thick: number, look: Look, sides = 36) => {
    const line = Array.from({ length: sides + 1 }, (_, i): Triple => [
      cos((i / sides) * TAU) * r,
      y,
      sin((i / sides) * TAU) * r,
    ]);
    j.tube(look, line, thick, { sides: 5, ring: true });
  };
  hoop(0.371, 0.551, 0.009, brass, 48);
  // Lumps of ochre with fire in their seams.
  const some = dice(14);
  for (let i = 0; i < 14; i++) {
    const [a, out] = [i * 2.4, i < 1 ? 0 : 0.1 + (i % 3) * 0.075];
    const size = some(0.13, 0.175);
    const [x, y, z] = [cos(a) * out, 0.52 + (0.27 - out) * 0.2, -sin(a) * out];
    const spin = some(0, 6);
    j.cushion(
      {
        of: made.leather,
        gloss: 0.1,
        tint: (px, py, pz) =>
          sin(px * 90 + pz * 40 + i) * sin(pz * 80 - py * 60) > 0.35
            ? 0xff7e33
            : py < -0.01
              ? 0xe85a22
              : 0x7d3a24,
        dim: (_px, py) => (py < -0.01 ? 2.2 : 1),
      },
      [size, size * 0.72, size * 0.86],
      {
        at: [x, y, z],
        turn: [0.2 * sin(i), spin, 0.2 * cos(i)],
        full: 2.7,
        steps: 4,
        shape: ([px, py, pz]) => {
          const lump = 1 + 0.12 * sin(px * 52 + i * 3) * sin(pz * 47 + i);
          return [px * lump, py * lump, pz * lump];
        },
      },
    );
  }
  // Between the stones it glows.
  for (let i = 0; i < 24; i++) {
    const [a, b] = [(i / 24) * TAU, ((i + 1) / 24) * TAU];
    const at = (r: number, y: number, t: number): Triple => [cos(t) * r, y, sin(t) * r];
    g.quad(at(0.17, 0.535, b), at(0.17, 0.535, a), at(0, 0.545, a), at(0, 0.545, b), [0xff8a3c]);
    g.quad(
      at(0.31, 0.505, b),
      at(0.31, 0.505, a),
      at(0.17, 0.535, a),
      at(0.17, 0.535, b),
      [0xf0561e],
    );
  }
  // A cage over it, for sleeves and elbows: every bar leans in to the ring that holds the lid.
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    const [c, s] = [cos(a), sin(a)];
    j.tube(
      cast,
      through(
        [
          [c * 0.352, 0.552, s * 0.352],
          [c * 0.34, 0.68, s * 0.34],
          [c * 0.306, 0.82, s * 0.306],
          [c * 0.262, 0.915, s * 0.262],
        ],
        6,
      ),
      0.0066,
      { sides: 6, open: true },
    );
  }
  hoop(0.341, 0.68, 0.0062, cast);
  hoop(0.262, 0.915, 0.0105, cast, 36);
  j.turned(
    cast,
    rounded(
      [
        [0.24, 0.914],
        [0.274, 0.92, 0.006],
        [0.27, 0.934, 0.008],
        [0.16, 0.966, 0.08],
        [0.04, 0.974],
        [0, 0.975],
      ],
      2,
      false,
    ),
    { sides: 40 },
  );
  j.turned(
    { ...cast, dim: (x, _y, z) => 1 + 2 * ease(1 - Math.hypot(x, z) / 0.25) },
    [
      [0, 0.916],
      [0.24, 0.914],
    ],
    { sides: 32 },
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    j.block({ tint: 0xc8552a, dim: 1.4 }, [0.07, 0.0012, 0.009], {
      at: [cos(a) * 0.14, 0.9685, sin(a) * 0.14],
      turn: [0, -a, -0.05],
      edge: 0,
      bare: '-y',
    });
  }
  j.turned(
    brass,
    [
      [0.012, 0.973],
      [0.01, 0.986],
      [0.021, 0.996],
      [0.022, 1.004],
      [0.014, 1.012],
      [0, 1.014],
    ],
    { sides: 18 },
  );
  // A glove hung over the ring to dry.
  j.group({ at: [0.3, 0.86, 0.06], turn: [0, 0.15, 0.36] }, () => {
    j.cushion(sea, [0.028, 0.105, 0.09], { full: 3, steps: 6 });
    j.block(paints.rust, [0.034, 0.024, 0.096], { at: [-0.001, 0.058, 0], edge: 0.01, steps: 2 });
    for (let n = 0; n < 4; n++)
      j.cushion(sea, [0.022, 0.082 - abs(n - 1.4) * 0.012, 0.0215], {
        at: [0.002, -0.077 + abs(n - 1.4) * 0.004, -0.033 + n * 0.022],
        full: 2.4,
        steps: 4,
      });
    j.cushion(sea, [0.022, 0.066, 0.023], {
      at: [0.002, -0.016, 0.055],
      turn: [-0.6, 0, 0],
      full: 2.4,
      steps: 4,
    });
  });
  return {
    cabin: onFloor(j, { at: [0, 0.66, 0], colour: 0xff7a34, power: 1.7, reach: 0.3 }),
    glow: g.build(0.001),
  };
}

/** Records and tapes: a cabinet on brass feet, with a cloth front and two reels that can be seen. */
export function tapePlayer(): Parts {
  const j = new Joiner();
  const g = new Forge(0);
  for (const x of [-0.14, 0.14])
    for (const z of [-0.38, 0.38])
      j.tube(
        brass,
        [
          [x * 1.15, 0, z * 1.04],
          [x, 0.08, z],
        ],
        (t) => 0.008 + 0.006 * t,
        { sides: 10 },
      );
  const shell: Look = { ...oak, tint: 0xa87850 };
  j.block(shell, [0.42, 0.48, 0.96], {
    at: [0, 0.31, 0],
    edge: 0.026,
    steps: 3,
    cells: [1, 1, 3],
    bare: '+x',
  });
  j.block({ ...dark, dim: 0.7 }, [0.008, 0.45, 0.93], {
    at: [0.192, 0.31, 0],
    edge: 0,
    bare: '-x',
  });
  // Two speakers behind woven cloth, each in a frame.
  const weaveOf: Look = { tint: 0xc9b083, of: made.cloth };
  for (const z of [-0.305, 0.305]) {
    j.cushion(weaveOf, [0.026, 0.375, 0.275], {
      at: [0.199, 0.31, z],
      full: 9,
      steps: 5,
      bare: '-x',
    });
    const line = rounded(
      [
        [-0.138, -0.188, 0.02],
        [0.138, -0.188, 0.02],
        [0.138, 0.188, 0.02],
        [-0.138, 0.188, 0.02],
      ],
      4,
    ).map(([a, y]): Triple => [0.203, 0.31 + y, z - a]);
    const [first] = line;
    if (first) line.push(first);
    j.tube(brass, line, 0.0042, { sides: 6, ring: true });
  }
  // The deck between them.
  j.block(cream, [0.022, 0.405, 0.285], {
    at: [0.203, 0.31, 0],
    edge: 0.008,
    steps: 2,
    cells: [1, 3, 2],
    bare: '-x',
  });
  for (const y of [0.225, 0.375]) {
    const at = { at: [0.214, y, 0] as Triple, turn: [0, 0, -PI / 2] as Triple };
    j.turned(
      { tint: 0x3a2a20, of: made.enamel, gloss: 0.6 },
      [
        [0.05, 0],
        [0.05, 0.007],
        [0.02, 0.007],
      ],
      { ...at, sides: 30 },
    );
    j.turned(
      steel,
      [
        [0.064, 0.007],
        [0.064, 0.0095],
        [0.057, 0.0095],
        [0.057, 0.007],
      ],
      { ...at, sides: 34 },
    );
    for (let n = 0; n < 3; n++)
      j.group(at, () =>
        j.block(steel, [0.042, 0.0022, 0.017], {
          at: [cos((n / 3) * TAU) * 0.038, 0.0086, sin((n / 3) * TAU) * 0.038],
          turn: [0, (-n / 3) * TAU, 0],
          edge: 0.0008,
          bare: '-y',
        }),
      );
    j.turned(
      orange,
      [
        [0.02, 0.006],
        [0.02, 0.014],
        [0.016, 0.017],
        [0, 0.017],
      ],
      { ...at, sides: 20 },
    );
  }
  j.tube(
    { tint: 0x3a2a20 },
    [
      [0.2175, 0.225, -0.0495],
      [0.2175, 0.3, -0.058],
      [0.2175, 0.375, -0.0495],
    ],
    0.0016,
    { sides: 4, open: true },
  );
  // Keys under a window that is lit while it plays, and a knob to each side.
  j.block({ ...rubber, tint: 0x1b2126 }, [0.006, 0.036, 0.12], {
    at: [0.2145, 0.485, 0],
    edge: 0.003,
    bare: '-x',
  });
  g.box(0xffd68a, [0.004, 0.022, 0.09], { at: [0.2165, 0.485, 0], grain: 0 });
  for (const z of [-0.105, 0.105]) {
    j.turned(
      brass,
      [
        [0.017, 0],
        [0.0165, 0.013],
        [0.0135, 0.0165],
        [0, 0.0165],
      ],
      { at: [0.214, 0.478, z], turn: [0, 0, -PI / 2], sides: 20 },
    );
    j.block({ tint: 0x20272d }, [0.001, 0.011, 0.0022], {
      at: [0.231, 0.486, z],
      edge: 0,
      bare: '-x',
    });
  }
  for (let i = 0; i < 5; i++)
    j.block(i === 1 ? orange : pale, [0.018, 0.017, 0.032], {
      at: [0.219, 0.142, (i - 2) * 0.04],
      edge: 0.004,
      bare: '-x',
    });
  // Tapes that did not go back in their boxes, and one that did.
  const lids = [0x8a4432, 0x2f5168, 0xb98a3e, 0x4a6848];
  lids.forEach((tint, i) => {
    j.group(
      { at: [-0.03, 0.5625 + i * 0.025, 0.27], turn: [0, [0.1, -0.32, 0.38, 0.05][i] ?? 0, 0] },
      () => {
        j.block({ tint, of: made.enamel, gloss: 0.3 }, [0.17, 0.023, 0.115], {
          edge: 0.003,
          bare: '-y',
        });
        j.block({ tint: 0xefe6cf }, [0.001, 0.014, 0.088], {
          at: [0.0855, 0, 0],
          edge: 0,
          bare: '-x',
        });
        j.block({ tint: 0x6b5a48 }, [0.001, 0.003, 0.055], {
          at: [0.0863, 0, 0.01],
          edge: 0,
          bare: '-x',
        });
      },
    );
  });
  return { cabin: onFloor(j), glow: g.build(0.001) };
}
