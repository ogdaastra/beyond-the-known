import { type BufferGeometry, Vector3 } from 'three';
import { paints, roomAir, roomLamps } from './cabin-bits';
import { bar, cornice, joined, joint, nut, panelled, plate, strip } from './cabin-walls';
import { Forge, type Lamp } from './forge';
import { HATCH, STOREY } from './habitat-shapes';
import { Joiner, rounded, type Look } from './joinery';
import {
  cornerOf,
  edges,
  floor,
  fourfold,
  level,
  LEVEL,
  plan,
  quarter,
  sides,
  SUNK,
  type Plan,
} from './round-room';

/** The insides of the other rooms with four doors: the junction, the shaft and the dome. */
type Triple = readonly [number, number, number];
const { cos, exp, hypot, PI, sin } = Math;

export interface Inside {
  readonly cabin: BufferGeometry;
  readonly glow: BufferGeometry;
}

/** A lamp of white glass in the middle of a small ceiling, in a ring of oak. */
function crown(j: Joiner, g: Forge, eye: number): void {
  const { oak, steel, pale } = paints;
  const down = (outline: readonly (readonly [number, number])[]) => [...outline].reverse();
  j.turned(
    oak,
    down(
      rounded(
        [
          [eye + 0.012, LEVEL + 0.01],
          [eye + 0.012, LEVEL - 0.034, 0.012],
          [eye - 0.045, LEVEL - 0.034, 0.012],
          [eye - 0.045, LEVEL + 0.012],
        ],
        2,
        false,
      ),
    ),
    { sides: 40 },
  );
  j.turned(
    { ...pale, dim: (x, _y, z) => 0.55 + 1.1 * exp(-(hypot(x, z) - 0.2) * 5) },
    down([
      [eye - 0.043, LEVEL],
      [eye - 0.043, SUNK - 0.03],
      [eye - 0.066, SUNK],
      [0.15, SUNK],
    ]),
    { sides: 40 },
  );
  j.turned(
    steel,
    down([
      [0.215, SUNK],
      [0.215, SUNK - 0.03],
      [0.2, SUNK - 0.038],
      [0.186, SUNK - 0.03],
    ]),
    { sides: 32 },
  );
  // The glass, a shallow bowl.
  for (const [n, [r0, y0]] of bowl.entries()) {
    const [r1, y1] = bowl[n + 1] ?? [0, 0];
    if (r1)
      g.tube(0xffe9c9, r0, r1, y0 - y1, 24, {
        at: [0, SUNK - (0.03 - (y0 + y1) / 2), 0],
        grain: 0,
      });
  }
}
/** How wide it is at each height below its rim. */
const bowl = [
  [0.186, 0],
  [0.17, -0.03],
  [0.125, -0.052],
  [0.04, -0.064],
] as const;
/** The light of that lamp, and what comes in from the four sides. */
const small = (wall: number): readonly Lamp[] => [
  ...[0, 1, 2, 3].map((i): Lamp => ({
    at: [cos((i * PI) / 2) * 0.25, 2.5, sin((i * PI) / 2) * 0.25],
    colour: 0xffe2bf,
    power: 0.4,
    reach: 1.5,
  })),
  ...[0, 1, 2, 3].map((i): Lamp => ({
    at: [cos((i * PI) / 2) * (wall - 0.1), 1.3, sin((i * PI) / 2) * (wall - 0.1)],
    colour: 0x9fdcec,
    power: 0.24,
    reach: 0.6,
  })),
];

// --------------------------------------------------------------------------- Junction

const crossing: Plan = plan({
  ...{ wall: 1.3, side: 0.95, bend: 0.13, end: 1.5 },
  ...{ eye: 0.46, rug: 0.68, plate: 'frame' },
});
export function junctionInside(): Inside {
  const [corner, rest, glow] = [new Joiner(), new Joiner(), new Forge(0)];
  quarter(corner, crossing);
  floor(rest, crossing);
  crown(rest, glow, crossing.eye);
  edges(glow, crossing);
  const lamps = small(crossing.wall);
  return {
    cabin: joined([...fourfold(corner.bake(lamps, roomAir)), rest.bake(lamps, roomAir)]),
    glow: glow.build(0.001),
  };
}

// ------------------------------------------------------------------------------ Shaft

const well: Plan = plan({ wall: 1.55, side: 1.12, bend: 0.125, end: 1.75, eye: 0.5, rug: 0 });
/** The underside of the upper floor. */
const UNDER = STOREY - 0.24;
/** Two storeys round one ladder. */
export function shaftInside(): Inside {
  const [low, high] = [new Joiner(), new Joiner()];
  const [lowRest, highRest] = [new Joiner(), new Joiner()];
  const [glow, above] = [new Forge(0), new Forge(0)];
  const { around } = well;
  const { cream, pale, orange, brass } = paints;
  const whole = [0, around.long] as const;

  // Below, the walls go on up past the cornice, with a second row of plates.
  sides(low, well);
  strip(low, around, { tint: 0x3a3d3c, dim: 0.6 }, whole, [
    [0.03, 2.34],
    [0.014, 2.42],
    [0.014, 3.5],
  ]);
  const bent = cornerOf(well);
  // A plate across each corner, and one over each door.
  const across = [bent + 0.004, around.long - bent - 0.004] as const;
  const lines = around.stops(across[0] + 0.04, across[1] - 0.04).slice(1, -1);
  plate(low, cream, [...across, 2.41, 3.42], lines, around.on, 0.04);
  const over = (s: number, y: number, deep: number): Triple => [well.wall + deep, y, s];
  plate(low, cream, [0.004 - bent, bent - 0.004, 2.41, 3.42], [-0.5, 0, 0.5], over, 0.04);
  cornice(low, around, whole, 3.43);
  low.sheet(
    { ...pale, dim: (_x, _y, _z, _u, v) => 0.8 + 0.8 * exp(-v * 3) },
    (s, v) => around.on(s, 3.49 + (UNDER - 3.49) * v, 0.004),
    around.stops(...whole),
    [0, 0.3, 1],
  );
  edges(glow, well);
  const lit: Look = {
    ...pale,
    gloss: 0.12,
    dim: (x, _y, z) => 0.74 + 0.5 * exp(-(1.55 - Math.min(1.55, hypot(x, z))) * 4),
  };
  level(lowRest, well, lit, { y: UNDER, border: -0.03, hole: HATCH, down: true });
  floor(lowRest, well);
  ladder(lowRest);
  lip(lowRest);
  // The second line of light, behind the upper cornice.
  const upper = new Forge(0);
  edges(upper, { ...well, end: well.wall });
  glow.graft(upper, ([x, y, z]) => [x, y + 3.43 - 2.284, z]);

  quarter(high, well);
  floor(highRest, well, HATCH);
  crown(highRest, above, well.eye);
  edges(above, well);
  rails(highRest);

  for (const [n, j] of [low, high].entries())
    // One bar beside the door on the lower floor, and two on the upper.
    for (let i = 0; i <= n; i++)
      j.block(orange, [0.05, 0.2, 0.012], {
        at: [0.98 + i * 0.075, 1.86, -well.wall + 0.004],
        edge: 0.004,
        bare: '-z',
      });
  for (const [j, g, tall] of [
    [low, glow, 0.8],
    [high, above, 0.8],
  ] as const) {
    // A lamp in each corner, in a channel of brass.
    const { x, z, nx, nz } = around.at(around.long / 2);
    const y = 1.62;
    j.group({ at: [x, y, z], turn: [0, Math.atan2(nx, nz), 0] }, () => {
      j.block(brass, [0.075, tall, 0.022], { at: [0, 0, 0.008], edge: 0.007, bare: '-z' });
      for (const end of [-1, 1])
        j.block(brass, [0.085, 0.035, 0.045], {
          at: [0, end * (tall / 2 - 0.01), 0.02],
          edge: 0.008,
          bare: '-z',
        });
    });
    for (let k = 0; k < 4; k++) {
      const turn = (k * PI) / 2 + PI / 4;
      const out = hypot(x, z) - 0.028;
      g.box(0xffe2b4, [0.024, tall - 0.06, 0.044], {
        at: [cos(turn) * out, y, -sin(turn) * out],
        turn: [0, turn, 0],
        grain: 0,
      });
    }
  }
  const strips = [0, 1, 2, 3].map((i): Lamp => {
    const turn = PI / 4 + (i * PI) / 2;
    return {
      at: [cos(turn) * 1.68, 1.62, -sin(turn) * 1.68],
      colour: 0xffc27a,
      power: 0.6,
      reach: 0.5,
    };
  });
  const tall: Lamp[] = [
    ...strips,
    ...[0, 1, 2, 3].flatMap((i) =>
      [1.9, 3.3].map((y): Lamp => ({
        at: [cos((i * PI) / 2) * 0.9, y, sin((i * PI) / 2) * 0.9],
        colour: 0xffdcb2,
        power: 0.34,
        reach: 1.25,
      })),
    ),
  ];
  const lamps = [...strips, ...small(well.wall)];
  const lift = (shape: BufferGeometry) => shape.translate(0, STOREY, 0);
  return {
    cabin: joined([
      ...fourfold(low.bake(tall, roomAir)),
      lowRest.bake(tall, roomAir),
      ...fourfold(high.bake(lamps, roomAir)).map(lift),
      lift(highRest.bake(lamps, roomAir)),
    ]),
    glow: glow.graft(above, ([x, y, z]) => [x, y + STOREY, z]).build(0.001),
  };
}

/** Rungs of oak between two rails, and the spine that they are fixed to, with the pipes in it. */
function ladder(j: Joiner): void {
  const { grey, orange, oak, steel, brass, iron } = paints;
  const { x1 } = HATCH;
  j.block(grey, [0.12, UNDER, 0.78], {
    at: [x1 + 0.12, UNDER / 2, 0],
    edge: 0.02,
    steps: 2,
    cells: [1, 6, 2],
    bare: '-y+y',
  });
  for (const [z, look, r] of [
    [-0.22, steel, 0.03],
    [0, brass, 0.022],
    [0.22, steel, 0.03],
  ] as const) {
    j.tube(
      look,
      [
        [x1 + 0.205, 0, z],
        [x1 + 0.205, UNDER / 2, z],
        [x1 + 0.205, UNDER, z],
      ],
      r,
      { sides: 12 },
    );
    for (const y of [0.5, 1.6, 2.7])
      j.block(iron, [0.05, 0.035, r * 2 + 0.02], {
        at: [x1 + 0.2, y, z],
        edge: 0,
        bare: '-x',
      });
  }
  for (const side of [-1, 1]) {
    j.tube(
      orange,
      [
        [x1 - 0.02, 0, side * 0.3],
        [x1 - 0.02, STOREY / 2, side * 0.3],
        [x1 - 0.02, STOREY, side * 0.3],
      ],
      0.026,
      { sides: 12 },
    );
    for (const y of [0.16, 1.36, 2.56, 3.6])
      j.block(iron, [0.1, 0.04, 0.03], {
        at: [x1 + 0.025, y, side * 0.3],
        edge: 0,
        bare: '+x',
      });
  }
  for (let y = 0.3; y < STOREY - 0.01; y += 0.3)
    j.turned(
      oak,
      [
        [0.018, -0.285],
        [0.021, -0.2],
        [0.021, 0.2],
        [0.018, 0.285],
      ],
      { sides: 10, at: [x1 - 0.02, y, 0], turn: [PI / 2, 0, 0] },
    );
}

/** The edge of the hatch, between the two floors. */
function lip(j: Joiner): void {
  const { orange, steel } = paints;
  const { x0, x1, half } = HATCH;
  const middle = (x0 + x1) / 2;
  const [y, high] = [STOREY - 0.118, 0.264];
  for (const side of [-1, 1]) {
    j.block(orange, [x1 - x0 + 0.03, high, 0.03], {
      at: [middle, y, side * half],
      edge: 0.007,
      cells: [2, 1, 1],
    });
    j.block(steel, [x1 - x0 + 0.09, 0.012, 0.05], {
      at: [middle, STOREY + 0.012, side * (half + 0.012)],
      edge: 0.004,
      bare: '-y',
    });
  }
  for (const [x, side] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    j.block(orange, [0.03, high, half * 2 + 0.03], {
      at: [x, y, 0],
      edge: 0.007,
      cells: [1, 1, 2],
    });
    j.block(steel, [0.05, 0.012, half * 2 + 0.09], {
      at: [x + side * 0.012, STOREY + 0.012, 0],
      edge: 0.004,
      bare: '-y',
    });
  }
}

/** What keeps people out of it: a rail of oak on posts, open where the ladder comes up. */
function rails(j: Joiner): void {
  const { oak, steel, brass } = paints;
  const { x0, x1, half } = HATCH;
  const [near, far, edge] = [x0 - 0.04, x1 - 0.03, half + 0.04];
  const loop = (y: number, end: number): Triple[] => {
    const corner = rounded(
      [
        [end, -edge],
        [near, -edge, 0.09],
        [near, edge, 0.09],
        [end, edge],
      ],
      4,
      false,
    );
    return corner.map(([x, z]): Triple => [x, y, z]);
  };
  j.tube(oak, loop(1.02, far + 0.05), 0.028, { sides: 12 });
  j.tube(steel, loop(0.52, far), 0.0125, { sides: 8 });
  for (const side of [-1, 1])
    for (const x of [near + 0.09, far]) {
      const at: Triple = [x, 0, side * edge];
      j.turned(
        steel,
        [
          [0.045, 0.006],
          [0.042, 0.016],
          [0.019, 0.022],
          [0.017, 0.98],
        ],
        { sides: 12, at },
      );
      j.turned(
        brass,
        [
          [0.017, 0.96],
          [0.03, 0.985],
          [0.03, 1.0],
        ],
        { sides: 12, at },
      );
      j.turned(
        brass,
        [
          [0.017, 0.5],
          [0.022, 0.505],
          [0.022, 0.535],
          [0.017, 0.54],
        ],
        { sides: 12, at },
      );
    }
}

// ------------------------------------------------------------------------------- Dome

const vaulted: Plan = plan({ wall: 2.72, side: 1.55, bend: 0.13, end: 3, eye: 0, rug: 1.362 });
/** The rings that the panes are held at: height, and half the length and the width there. */
export const domeRings = [
  [0.72, 2.78, 1.586],
  [2.2, 2.78, 1.586],
  [2.86, 2.36, 1.35],
  [3.26, 1.6, 0.93],
  [3.44, 0.42, 0.18],
] as const;

/** Glass from the sill to the crown, and between the doors down to where one can sit at it. */
export function domeInside(): Inside {
  const [corner, rest, glow] = [new Joiner(), new Joiner(), new Forge(0)];
  const { around } = vaulted;
  const { grey, oak, navy, steel, rubber } = paints;
  const bent = cornerOf(vaulted);
  // The walls beside the doors are those of any other room.
  walls(corner, bent);
  // Between them it is only padded, up to a sill of oak.
  const glazed = [bent - 0.012, around.long - bent + 0.012] as const;
  panelled(corner, around, { from: glazed[0], to: glazed[1], soft: navy, sill: 0.655 });
  strip(
    corner,
    around,
    oak,
    glazed,
    rounded(
      [
        [0.012, 0.65],
        [-0.034, 0.65, 0.01],
        [-0.034, 0.694, 0.012],
        [0.07, 0.694],
      ],
      3,
      false,
    ),
  );
  strip(
    corner,
    around,
    { ...rubber, dim: 0.8 },
    [bent - 0.05, around.long - bent + 0.05],
    [
      [0.036, 0.694],
      [0.04, 0.728],
      [0.075, 0.732],
    ],
  );
  // The bars, from the sill up to the crown.
  const eye: Triple = [0, 1.5, 0];
  const points = domeRings.map(([y, a, c]): readonly [Triple, Triple, Triple] => [
    [c, y, -a],
    [a, y, -c],
    [a, y, c],
  ]);
  for (const [n, here] of points.entries()) {
    const next = points[n + 1];
    for (const k of [0, 1] as const) {
      if (next)
        bar(corner, grey, here[k], next[k], { wide: 0.1, deep: n ? 0.075 : 0.088, from: eye });
      if (!n || n === 4) continue;
      // A round plate over each joint, bolted through to its other half outside.
      const at = new Vector3(...here[k]);
      const way = new Vector3(...eye).sub(at);
      if (n === 1) way.y = 0;
      way.normalize();
      at.addScaledVector(way, n === 1 ? 0.086 : 0.072);
      joint(corner, at, way, 0.078);
    }
    if (!n || n === 4) continue;
    bar(corner, grey, here[0], here[1], { wide: 0.075, deep: 0.055, from: eye });
    if (n > 1) bar(corner, grey, here[1], here[2], { wide: 0.075, deep: 0.055, from: eye });
  }
  floor(rest, vaulted);
  // Where all the bars meet: a collar with a lamp in it.
  const down = (outline: readonly (readonly [number, number])[]) => [...outline].reverse();
  rest.turned(
    grey,
    down(
      rounded(
        [
          [0.54, 3.47],
          [0.54, 3.385, 0.02],
          [0.46, 3.35, 0.02],
          [0.37, 3.35, 0.012],
          [0.36, 3.4],
        ],
        2,
        false,
      ),
    ),
    { sides: 40 },
  );
  rest.turned(
    { ...paints.pale, dim: 1.2 },
    down([
      [0.365, 3.37],
      [0.35, 3.42],
      [0, 3.42],
    ]),
    { sides: 40 },
  );
  rest.turned(
    oak,
    down([
      [0.262, 3.42],
      [0.262, 3.385],
      [0.246, 3.372],
      [0.232, 3.385],
      [0.232, 3.42],
    ]),
    { sides: 32 },
  );
  for (let i = 0; i < 16; i++) {
    const turn = ((i + 0.5) / 16) * 2 * PI;
    nut(rest, steel, { at: [cos(turn) * 0.415, 3.35, sin(turn) * 0.415], turn: [PI, 0, 0] });
  }
  glow.tube(0xffe9c9, 0.232, 0.19, 0.03, 28, { at: [0, 3.378, 0], turn: [PI, 0, 0], grain: 0 });
  edges(glow, vaulted, bent - 0.02);
  const lamps: Lamp[] = [
    { at: [0, 3.1, 0], colour: 0xffe2bf, power: 1.5, reach: 2 },
    ...roomLamps.slice(8),
    ...[0, 1, 2, 3].map((i): Lamp => ({
      at: [cos((i * PI) / 2 + PI / 4) * 2.3, 1.7, sin((i * PI) / 2 + PI / 4) * 2.3],
      colour: 0x9fdcec,
      power: 0.45,
      reach: 0.9,
    })),
  ];
  return {
    cabin: joined([...fourfold(corner.bake(lamps, roomAir)), rest.bake(lamps, roomAir)]),
    glow: glow.build(0.001),
  };
}

/** The flat walls that the doors of a dome are in, as far as the glass on either side. */
function walls(j: Joiner, bent: number): void {
  const { around } = vaulted;
  sides(j, vaulted, bent);
  for (const [a, b] of [
    [0, bent],
    [around.long - bent, around.long],
  ] as const)
    // From the cornice back to the glass.
    strip(
      j,
      around,
      { ...paints.pale, dim: 1.2 },
      [a, b],
      [
        [0, 2.35],
        [0.08, 2.35],
      ],
    );
}
