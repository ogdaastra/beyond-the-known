import type { BufferGeometry } from 'three';
import { grip, halo, inCorner, paints, type Pair, type Triple } from './cabin-bits';
import { front } from './cabin-kitchen';
import { BAYS } from './charger';
import { across as bayAt, chargerAt, FOOT, PITCH } from './charger-model';
import { bedAt, bedWide, dockAt, railAt, sheetAt } from './fabricator-shape';
import { Forge } from './forge';
import { Joiner, made, rounded, through, type Look } from './joinery';

/**
 * The machine that makes things, and the charger on the wall, as they stand in a home. The ones in
 * a vehicle are drawn with less (fabricator-shape.ts and charger-model.ts), and those files say
 * where everything on them is.
 */
interface Fitting {
  readonly cabin: BufferGeometry;
  readonly glow: BufferGeometry;
}
const { atan2, floor, max, min, PI, tan } = Math;
const { cream, pale, orange, grey, steel, brass, rubber, oak, iron, navy } = paints;
const out: Triple = [0, 0, -PI / 2];
const across: Triple = [PI / 2, 0, 0];
const dull: Look = { tint: 0x181d20, dim: 0.6 };
const shell: Look = { ...grey, tint: 0x7d959c };
const lit = 0x8df1ff;

/** Any place along a line of points, counted from one point to the next. */
function on(line: readonly Pair[], t: number): Pair {
  const i = max(0, min(line.length - 2, floor(t + 1e-9)));
  const [a, b] = [line[i] ?? [0, 0], line[i + 1] ?? [0, 0]];
  const part = t - i;
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}
const counted = (line: readonly unknown[]) => line.map((_, i) => i);

/** A bar along Z between two places, drawn from its end as [x, y] against the clock. */
function beam(j: Joiner, look: Look, line: readonly Pair[], [from, to]: Pair, cells: number): void {
  j.sheet(look, (u, v) => [...on(line, v), to + (from - to) * u], cells, counted(line), {
    uv: ([x, y, z]) => [z, x + y],
  });
}

/** From one side to the other, with places in between for the light. */
const rod = (x: number, y: number) =>
  Array.from({ length: 8 }, (_, i): Triple => [x, y, -0.6845 + (i / 7) * 1.369]);

/** One of its two sides: a board from the floor to the top, with its front edge worn round. */
function cheek(j: Joiner, side: number): void {
  const line = rounded(
    [
      [0.22, 0.02],
      [0.262, 0.26],
      [0.3, 0.5, 0.05],
      [0.3, 0.9],
      [0.3, 1.33, 0.06],
      [0.1, 1.45, 0.11],
      [0.072, 1.82],
      [0.05, 2.14],
    ],
    4,
    false,
  );
  const [z0, z1] = side > 0 ? [0.685, 0.75] : [-0.75, -0.685];
  const e = 0.014;
  // From its back to the front on one face, over the edge, and back again on the other.
  const section: Pair[] = [
    [1, z1],
    [0.5, z1],
    [0, z1],
    [-0.3, z1 - e * 0.3],
    [-1, z1 - e],
    [-1, z0 + e],
    [-0.3, z0 + e * 0.3],
    [0, z0],
    [0.5, z0],
    [1, z0],
  ];
  j.sheet(
    shell,
    (u, v) => {
      const [edge, y] = on(line, v);
      const [far, z] = on(section, u);
      const flat = edge - e;
      return [far >= 0 ? flat + (-0.42 - flat) * far : flat - far * e, y, z];
    },
    counted(section),
    counted(line),
    { uv: ([x, y]) => [y, x] },
  );
  j.behind([-0.42, 0.02, z0], [0.25, 1.33, z1]).behind([-0.42, 1.33, z0], [0.05, 2.15, z1]);
}

/** What it stands on, with two hatches held by quarter-turn screws. */
function cabinet(j: Joiner): void {
  j.block(rubber, [0.6, 0.07, 1.34], { at: [-0.1, 0.035, 0], edge: 0, bare: '-x-y+y' });
  j.block({ ...grey, tint: 0x6f858d }, [0.668, 0.41, 1.37], {
    at: [-0.087, 0.265, 0],
    edge: 0.01,
    cells: [1, 1, 3],
    bare: '-x-y+y-z+z',
  });
  j.block(dull, [0.003, 0.35, 1.3], { at: [0.249, 0.27, 0], edge: 0, bare: '-x' });
  for (const [z, wide] of [
    [0.22, 0.8],
    [-0.44, 0.46],
  ] as const) {
    front(j, cream, [0.34, wide], { at: [0.264, 0.27, z] });
    for (const y of [0.125, 0.415])
      for (const side of [-1, 1])
        j.screw(steel, 0.0125, {
          at: [0.277, y, z + side * (wide / 2 - 0.022)],
          turn: [0, 0, -PI / 2],
        });
  }
  // Slots for the warm air under the bar one pulls it by.
  for (let i = 0; i < 4; i++) {
    const y = 0.25 - i * 0.032;
    j.block(dull, [0.002, 0.012, 0.44], { at: [0.2775, y, 0.22], edge: 0, bare: '-x' });
    j.block(cream, [0.012, 0.005, 0.45], { at: [0.281, y + 0.0085, 0.22], edge: 0, bare: '-x' });
  }
  grip(j, { ...orange, gloss: 0.5 }, 0.34, 0.034, 0.0105, {
    at: [0.277, 0.35, 0.22],
    turn: across,
  });
  j.block(brass, [0.004, 0.07, 0.17], { at: [0.278, 0.27, -0.44], edge: 0.0015, bare: '-x' });
  for (const [y, long] of [
    [0.286, 0.12],
    [0.27, 0.09],
    [0.254, 0.105],
  ] as const)
    j.block({ tint: 0x4a3a20 }, [0.0008, 0.005, long], {
      at: [0.2803, y, -0.44],
      edge: 0,
      bare: '-x',
    });
}

/** What it makes things from, in the order of the canisters, and how much there is of it. */
const feeds = [
  [0xa9d5de, 0.21],
  [0xd9743c, 0.15],
  [0xe6b24e, 0.18],
] as const;

/** The three canisters on their shelf, held by two rails. Their pipes go up to the head. */
function store(j: Joiner, g: Forge): void {
  const shelf = rounded(
    [
      [0.2, 0.46],
      [0.34, 0.46, 0.02],
      [0.362, 0.488, 0.03],
      [0.34, 0.515, 0.025],
      [0.1, 0.515],
      [-0.42, 0.515],
    ],
    3,
    false,
  );
  beam(j, oak, shelf, [-0.752, 0.752], 8);
  for (const side of [-1, 1])
    j.board(
      oak,
      rounded(
        [
          [0.24, 0.46],
          [0.34, 0.46, 0.02],
          [0.362, 0.488, 0.03],
          [0.34, 0.515, 0.025],
          [0.24, 0.515],
        ],
        3,
      ),
      0.012,
      { at: [0, 0, side * 0.752], edge: 0 },
    );
  j.behind([-0.42, 0.46, -0.75], [0.33, 0.514, 0.75]);
  // The wall behind them, darker towards the top, with ribs.
  j.sheet(
    { tint: 0x41616e, of: made.enamel, gloss: 0.3, dim: (_x, y) => 1 - 0.55 * ((y - 0.5) / 0.81) },
    (u, v) => [-0.38, 0.5 + v * 0.81, 0.69 - u * 1.38],
    10,
    4,
    { size: [1.38, 0.81] },
  );
  for (let i = 0; i < 9; i++)
    j.block({ tint: 0x35525e, of: made.enamel, gloss: 0.3, dim: 0.75 }, [0.012, 0.79, 0.018], {
      at: [-0.374, 0.905, -0.56 + i * 0.14],
      edge: 0.004,
      cells: [1, 3, 1],
      bare: '-x-y+y',
    });
  for (const [i, [tint, full]] of feeds.entries()) {
    const at: Triple = [-0.06, 0, (1 - i) * 0.42];
    const sides = 32;
    j.turned(
      steel,
      [
        [0.156, 0.515],
        [0.158, 0.522],
        [0.156, 0.592],
        [0.151, 0.598],
        [0.141, 0.6],
      ],
      { at, sides },
    );
    j.turned(
      { tint, of: made.enamel, gloss: 0.9 },
      [
        [0.14, 0.598],
        [0.14, 0.82],
        [0.14, 1.04],
      ],
      { at, sides, solid: true },
    );
    // A paper band, and lines on it that say what it is.
    j.turned(
      { tint: 0xefe6d0 },
      [
        [0.1408, 0.65],
        [0.1408, 0.75],
      ],
      { at, sides },
    );
    for (const [y, wide, ink] of [
      [0.72, 0.42, tint],
      [0.695, 0.34, 0x5b554c],
      [0.678, 0.24, 0x5b554c],
    ] as const)
      j.turned(
        { tint: ink },
        [
          [0.1413, y],
          [0.1413, y + (ink === tint ? 0.016 : 0.006)],
        ],
        { at, sides: 6, from: -wide, to: wide },
      );
    j.turned(
      steel,
      [
        [0.141, 1.034],
        [0.152, 1.036],
        [0.154, 1.044],
        [0.152, 1.062],
        [0.145, 1.066],
      ],
      { at, sides },
    );
    j.turned(
      cream,
      [
        [0.145, 1.064],
        [0.138, 1.086],
        [0.11, 1.116],
        [0.075, 1.132],
        [0.056, 1.138],
      ],
      { at, sides },
    );
    j.turned(
      rubber,
      [
        [0.05, 1.134],
        [0.05, 1.146],
        [0.043, 1.15],
        [0.043, 1.162],
        [0.05, 1.166],
        [0.05, 1.178],
        [0.03, 1.184],
      ],
      { at, sides: 20 },
    );
    j.turned(
      brass,
      [
        [0.028, 1.182],
        [0.028, 1.2],
        [0.021, 1.206],
      ],
      { at, sides: 6 },
    );
    j.turned(
      { tint, of: made.enamel, gloss: 0.6 },
      [
        [0.019, 1.2],
        [0.019, 1.302],
      ],
      { at, sides: 12 },
    );
    // How much there is in it.
    j.block(steel, [0.01, 0.28, 0.044], { at: [0.0825, 0.898, at[2]], edge: 0.004, bare: '-x' });
    j.block({ tint: 0x10181c }, [0.002, 0.256, 0.026], {
      at: [0.0878, 0.898, at[2]],
      edge: 0,
      bare: '-x',
    });
    g.box(tint, [0.003, full, 0.016], { at: [0.0895, 0.775 + full / 2, at[2]], grain: 0 });
  }
  for (const y of [0.62, 1.0]) {
    j.tube(steel, rod(0.2, y), 0.0125, { sides: 12, open: true });
    for (const side of [-1, 1])
      j.turned(
        brass,
        [
          [0.027, 0],
          [0.026, 0.006],
          [0.016, 0.01],
          [0.016, 0.02],
        ],
        { at: [0.2, y, side * 0.685], turn: [side * -PI * 0.5, 0, 0], sides: 16 },
      );
  }
}

/** The plate, and over it the two rods that the head runs on, with its dock at one end. */
function stage(j: Joiner, g: Forge): void {
  const [x, y, z] = bedAt;
  for (const side of [-1, 1])
    j.tube({ ...steel, gloss: 0.85 }, rod(x + side * 0.13, railAt), 0.012, {
      sides: 12,
      open: true,
    });
  // With a brush at its mouth.
  j.block(cream, [0.4, 0.17, 0.22], {
    at: [x, railAt - 0.052, dockAt + 0.02],
    edge: 0.022,
    steps: 3,
    cells: [2, 1, 1],
    bare: '-x+z',
  });
  j.block({ tint: 0x14191c, of: made.wool }, [0.35, 0.13, 0.014], {
    at: [x, railAt - 0.057, dockAt - 0.092],
    edge: 0.003,
    bare: '+z',
  });
  const face = x + 0.2;
  j.block(orange, [0.008, 0.018, 0.12], {
    at: [face, railAt - 0.03, dockAt + 0.02],
    edge: 0.003,
    bare: '-x',
  });
  j.block(dull, [0.003, 0.018, 0.062], {
    at: [face, railAt - 0.085, dockAt + 0.02],
    edge: 0,
    bare: '-x',
  });
  g.box(lit, [0.004, 0.01, 0.05], { at: [face + 0.001, railAt - 0.085, dockAt + 0.02], grain: 0 });
  const plate: Triple = [x, y, z];
  j.turned(
    { ...iron, gloss: 0.45 },
    [
      [bedWide + 0.035, -0.032],
      [bedWide + 0.034, -0.02],
      [bedWide + 0.026, -0.007],
      [bedWide + 0.018, -0.004],
      [bedWide + 0.002, -0.004],
      [bedWide + 0.002, -0.008],
    ],
    { at: plate, sides: 48 },
  );
  // Turned on a lathe, with a line round it every few centimetres.
  j.turned(
    { ...steel, tint: 0x8d9a9f },
    [
      [bedWide, -0.008],
      [bedWide, -0.002],
      [bedWide - 0.003, 0],
      [0.171, 0],
      [0.1695, -0.0014],
      [0.168, 0],
      [0.091, 0],
      [0.0895, -0.0014],
      [0.088, 0],
      [0, 0],
    ],
    { at: plate, sides: 48, uv: ([a, , c]) => [a, c] },
  );
  halo(g, 0x9ff3ff, [bedWide + 0.0045, bedWide + 0.0145], [x, y - 0.0032, z], 48);
}

/** The brow over the canisters, and what is set into its slope. */
function brow(j: Joiner, g: Forge): void {
  const [deep] = sheetAt;
  const line = rounded(
    [
      [-0.42, 1.3],
      [-0.1, 1.3],
      [0.26, 1.3, 0.03],
      [0.31, 1.335, 0.04],
      [0.27, 1.375, 0.03],
      [0.15, 1.395],
      [deep + 0.05, 1.415],
      [-0.42, 1.415],
    ],
    4,
    false,
  );
  beam(j, cream, line, [-0.686, 0.686], 12);
  j.behind([-0.42, 1.302, -0.684], [0.27, 1.374, 0.684]);
  j.block(orange, [0.012, 0.016, 1.3], { at: [0.297, 1.337, 0], edge: 0.004, bare: '-x' });
  const slope = atan2(0.04, 0.24);
  const spot = (x: number, z: number, high = 0): Triple => [
    x,
    1.375 + (0.27 - x) * tan(slope) + high,
    z,
  ];
  const tilt: Triple = [0, 0, -slope];
  // What it is, how warm it runs, and three lamps. Then a seam at both ends.
  j.block(brass, [0.118, 0.006, 0.308], { at: spot(0.155, 0.44), turn: tilt, edge: 0.002 });
  j.block({ tint: 0x22333d, of: made.enamel, gloss: 0.6 }, [0.108, 0.001, 0.298], {
    at: spot(0.155, 0.44, 0.0034),
    turn: tilt,
    edge: 0,
    bare: '-y',
  });
  for (const [x, z, long] of [
    [0.128, 0.44, 0.24],
    [0.158, 0.49, 0.14],
    [0.158, 0.38, 0.05],
    [0.184, 0.51, 0.1],
  ] as const)
    j.block({ tint: x < 0.13 ? 0xe0662f : 0xe4dcc6 }, [x < 0.13 ? 0.014 : 0.008, 0.0008, long], {
      at: spot(x, z, 0.0044),
      turn: tilt,
      edge: 0,
      bare: '-y',
    });
  for (let i = 0; i < 7; i++) {
    const z = -0.36 - i * 0.026;
    j.block(dull, [0.085, 0.001, 0.009], {
      at: spot(0.155, z, 0.0006),
      turn: tilt,
      edge: 0,
      bare: '-y',
    });
    j.block(cream, [0.09, 0.007, 0.004], {
      at: spot(0.155, z + 0.007, 0.002),
      turn: tilt,
      edge: 0,
      bare: '-y',
    });
  }
  for (const [i, tint] of [0x86f3c8, 0x86f3c8, 0xffdc97].entries()) {
    const at = spot(0.2, 0.05 - i * 0.05);
    j.turned(
      brass,
      [
        [0.0145, 0],
        [0.0145, 0.003],
        [0.011, 0.006],
        [0.0085, 0.006],
      ],
      { at, turn: tilt, sides: 18 },
    );
    g.tube(tint, 0.0085, 0.0085, 0.004, 14, {
      at: spot(0.2, 0.05 - i * 0.05, 0.0045),
      turn: tilt,
      grain: 0,
    });
  }
  for (const side of [-1, 1]) {
    j.block(dull, [0.22, 0.0008, 0.0035], {
      at: spot(0.155, side * 0.645, 0.0004),
      turn: tilt,
      edge: 0,
      bare: '-y',
    });
    for (const x of [0.08, 0.235]) j.screw(steel, 0.009, { at: spot(x, side * 0.665), turn: tilt });
  }
  // The slot of light under the picture, in a dark tray on both sides of the plate.
  const inner = bedWide + 0.045;
  for (const side of [-1, 1]) {
    const [long, z] = [0.684 - inner, (side * (0.684 + inner)) / 2];
    j.block({ ...iron, tint: 0x20272c }, [0.075, 0.014, long], {
      at: [deep, 1.416, z],
      edge: 0.005,
      bare: '-y',
    });
    g.panel(0xb8fbff, [0.014, 0.008, long - 0.03], { at: [deep, 1.423, z], grain: 0 }, 0.002);
  }
}

/** A dark wall behind the plate, full of small points, and the cap over it all. */
function top(j: Joiner, g: Forge): void {
  const back = -0.365;
  j.sheet(
    {
      tint: 0x2a4652,
      of: made.enamel,
      gloss: 0.25,
      dim: (_x, y) => 1 - 0.55 * ((y - 1.41) / 0.72),
    },
    (u, v) => [back, 1.41 + v * 0.72, 0.69 - u * 1.38],
    10,
    5,
    { size: [1.38, 0.72] },
  );
  for (let i = 0; i < 27; i++)
    for (let row = 0; row < 14; row++) {
      const [y, z] = [1.455 + row * 0.05, (i - 13) * 0.05];
      const s = 0.0035;
      const tint = [0x7fcfe0, 0x71bccd, 0x62a5b5, 0x558f9e][floor(row / 3)] ?? 0x558f9e;
      j.facets({ tint }, [
        [
          [back + 0.0015, y - s, z + s],
          [back + 0.0015, y - s, z - s],
          [back + 0.0015, y + s, z - s],
          [back + 0.0015, y + s, z + s],
        ],
      ]);
    }
  j.board(
    cream,
    rounded(
      [
        [-0.42, 2.12],
        [0.09, 2.12, 0.012],
        [0.11, 2.145, 0.014],
        [0.07, 2.17, 0.03],
        [-0.42, 2.17],
      ],
      3,
    ),
    1.504,
    { edge: 0.003 },
  );
  j.behind([-0.42, 2.121, -0.75], [0.08, 2.17, 0.75]);
  j.block(brass, [0.004, 0.006, 1.46], { at: [0.1035, 2.146, 0], edge: 0, bare: '-x' });
  g.panel(0x6fdff0, [0.012, 0.006, 1.33], { at: [sheetAt[0], 2.118, 0], grain: 0 }, 0.002);
}

/** The machine that makes things. Its head is not in it (`Printer`): that waits in its dock. */
export function fabricator(): Fitting {
  const j = new Joiner();
  const g = new Forge(0);
  cabinet(j);
  store(j, g);
  stage(j, g);
  brow(j, g);
  top(j, g);
  for (const side of [-1, 1]) cheek(j, side);
  return {
    cabin: inCorner(
      j,
      ...[-0.4, 0, 0.4].map((z) => ({
        at: [0.16, 1.2, z] as Triple,
        colour: 0xbfeef6,
        power: 0.42,
        reach: 0.45,
      })),
      ...[-0.4, 0.3].map((z) => ({
        at: [-0.04, 1.95, z] as Triple,
        colour: 0x9aeaff,
        power: 0.4,
        reach: 0.45,
      })),
    ),
    glow: g.build(0.001),
  };
}

/** The housing of a charger. It hangs with its back at x = 0 and faces +X, over a floor at 0. */
export function charger(): Fitting {
  const { up, wide, high, deep } = chargerAt;
  const j = new Joiner();
  const g = new Forge(0);
  const inside = wide * 2 - 0.074;
  const put = (look: Look, size: Triple, [x, y, z]: Triple, edge = 0.006, more = {}) =>
    j.block(look, size, { at: [x, up + y, z], edge, ...more });
  put(
    { ...navy, of: made.enamel, gloss: 0.3 },
    [0.03, high * 2 - 0.03, wide * 2 - 0.03],
    [0.015, 0, 0],
    0,
    {
      cells: [1, 4, 4],
      bare: '-x-y+y-z+z',
    },
  );
  // Cast sides round the bays, with an orange lip that the batteries stand behind.
  for (const side of [-1, 1])
    put(cream, [deep, high * 2 - 0.02, 0.036], [deep / 2, 0, side * (wide - 0.018)], 0.01, {
      steps: 2,
      cells: [1, 3, 1],
      bare: '-x',
    });
  put(pale, [deep + 0.012, 0.05, wide * 2], [deep / 2 + 0.006, high - 0.025, 0], 0.013, {
    steps: 2,
    cells: [1, 1, 2],
    bare: '-x',
  });
  put(cream, [deep, 0.05, wide * 2], [deep / 2, 0.025 - high, 0], 0.013, {
    steps: 2,
    cells: [1, 1, 2],
    bare: '-x',
  });
  put(orange, [0.018, 0.026, inside], [deep - 0.018, 0.034, 0], 0.006, { steps: 2, bare: '-z+z' });
  put(rubber, [deep - 0.02, 0.022, inside], [(deep - 0.02) / 2, FOOT - 0.011, 0], 0.003, {
    cells: [1, 1, 3],
    bare: '-x-z+z',
  });
  put(cream, [0.05, 0.19, inside], [0.04, -0.107, 0], 0.006, { cells: [1, 1, 3], bare: '-x-z+z' });
  for (let bay = 0; bay < BAYS; bay++) {
    const z = bayAt(bay);
    // Two contacts and a clip behind each battery, and the dark window of its meter below.
    for (const side of [-1, 1])
      put(brass, [0.012, 0.07, 0.007], [0.036, 0.1, z + side * 0.012], 0.002, { bare: '-x' });
    for (const side of [-1, 1])
      j.tube(
        steel,
        through(
          [
            [0.03, up + 0.186, z + side * 0.02],
            [0.05, up + 0.186, z + side * 0.031],
            [0.072, up + 0.186, z + side * 0.032],
            [0.084, up + 0.186, z + side * 0.027],
          ],
          6,
        ),
        0.0026,
        { sides: 6 },
      );
    put(steel, [0.008, 0.15, 0.07], [0.0655, -0.106, z], 0.003, { bare: '-x' });
    put(
      { tint: 0x0f171b, of: made.enamel, gloss: 0.9 },
      [0.003, 0.14, 0.06],
      [0.0705, -0.106, z],
      0,
      {
        bare: '-x',
      },
    );
    if (bay)
      put(
        { ...steel, tint: 0x7d959c, of: made.enamel },
        [0.07, 0.17, 0.006],
        [0.05, 0.115, z + PITCH / 2],
        0.002,
      );
  }
  // Four screws, a paper label, and the lead that goes up into the wall.
  for (const side of [-1, 1])
    for (const [y, x] of [
      [high - 0.026, deep + 0.012],
      [0.026 - high, deep],
    ] as const)
      j.screw(steel, 0.0078, {
        at: [x - 0.0005, up + y, side * (wide - 0.02)],
        turn: [side * 0.6 + y, 0, -PI / 2],
      });
  put(brass, [0.003, 0.03, 0.137], [deep + 0.0125, high - 0.026, 0.06], 0.001, { bare: '-x' });
  put({ tint: 0xefe8d6 }, [0.001, 0.024, 0.13], [deep + 0.0143, high - 0.026, 0.06], 0, {
    bare: '-x',
  });
  for (const [i, long] of [0.1, 0.07].entries())
    put(
      { tint: 0x4a4a46 },
      [0.0006, 0.004, long],
      [deep + 0.015, high - 0.021 - i * 0.01, 0.06 + (0.1 - long) / 2],
      0,
      { bare: '-x' },
    );
  for (let i = 0; i < 3; i++)
    put(orange, [0.002, 0.024, 0.012], [deep + 0.0125, high - 0.026, -0.13 + i * 0.022], 0, {
      bare: '-x',
    });
  j.tube(
    rubber,
    through(
      [
        [0.03, up + high - 0.004, -0.15],
        [0.03, up + high + 0.05, -0.15],
        [0.036, up + high + 0.1, -0.142],
        [0.03, up + high + 0.15, -0.15],
        [0.028, up + high + 0.18, -0.15],
      ],
      14,
    ),
    0.0105,
    { sides: 9 },
  );
  j.turned(
    brass,
    [
      [0.018, 0],
      [0.018, 0.016],
      [0.0125, 0.022],
    ],
    { at: [0.03, up + high - 0.001, -0.15], sides: 6 },
  );
  put(cream, [0.044, 0.09, 0.09], [0.022, high + 0.2, -0.15], 0.01, { steps: 2, bare: '-x' });
  j.turned(
    brass,
    [
      [0.024, 0],
      [0.022, 0.004],
      [0, 0.005],
    ],
    { at: [0.044, up + high + 0.206, -0.15], turn: out, sides: 18 },
  );
  // A lamp over the bays, so that they can be seen into.
  g.box(0xffe2b4, [0.012, 0.006, wide * 2 - 0.12], { at: [0.1, up + high - 0.053, 0], grain: 0 });
  return {
    cabin: inCorner(j, {
      at: [0.12, up + high - 0.06, 0],
      colour: 0xffd9a8,
      power: 0.6,
      reach: 0.3,
    }),
    glow: g.build(0.001),
  };
}
