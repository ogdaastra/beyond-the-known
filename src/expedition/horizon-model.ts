import { BufferAttribute, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import {
  EYE_LOW,
  FRAMES,
  NOSE,
  RIBS,
  SAIL_POINTS,
  SHROUD,
  vane,
  STERN,
  Shade,
  Slipway,
  TOPSIDE,
  box,
  evenly,
  eyeAt,
  gaze,
  girth,
  glazing,
  halfAt,
  mount,
  outrigger,
  outward,
  plate,
  ports,
  riggingOutside,
  roundTo,
  sailWall,
  shellOutside,
  skin,
  tints,
  under,
  weathered,
  worksOutside,
  type Knot,
  type Rigging,
  type Triple,
} from './horizon-hull';
import {
  DECK,
  FLOOR,
  HEADLAMPS,
  SCREWS,
  deck,
  place,
  pool,
  sail,
  type Stage,
} from './horizon-plan';
import {
  awaiting,
  furnish,
  hung,
  makeshift,
  net,
  packed,
  poles,
  screenFaces,
  tread,
  unfurnished,
  working,
  ZONES,
  type Zone,
} from './horizon-rooms';

export { ZONES, type Zone };
export { CORE, reaches } from './horizon-rooms';
export { VENTS, tunnel } from './horizon-hull';

const { ivory, accent, slate, deep, seal, steel, brass } = tints;
const pine = 0xc7a46d;
/** Red lead, which every frame gets before anything else does. */
const primer = 0xa5533a;
const bare = 0x93a0a5;
const canvas = 0xcbb78c;
const LYING = { turn: [0, 0, -Math.PI / 2] } as const;
const mixed = (a: number, b: number, t: number) => a + (b - a) * t;

// ------------------------------------------------------------------------------------ Frame

/** A plain square section, for whatever nobody comes near enough to feel the edges of. */
const slab = (wide: number, high: number): (readonly [number, number])[] => [
  [wide / 2, -high / 2],
  [wide / 2, high / 2],
  [-wide / 2, high / 2],
  [-wide / 2, -high / 2],
];
/** Where her ribs stand, from the great window back. */
const ribs = [
  12.3, 11.1, 10.1, 9.35, 8.1, 6.9, 5.7, 4.5, 3.25, 2.05, 0.85, -0.35, -1.55, -2.6, -3.9, -5.1,
  -6.3, -7.55, -8.35, -9.7, -11.0, -12.3, -13.5, -14.3, -14.75, -15.9, -17.0, -18.1, -19.2, -20.1,
];
const overPool = (x: number) => x < pool.fore + 0.05 && x > pool.aft - 0.05;

/** Her bones: a keel, ribs, the frame of the great window, and stringers to hold them apart. */
function bones(f: Slipway): void {
  const run = (from: number, to: number) => {
    const line = evenly(from, to, Math.ceil(Math.abs(to - from) / 0.9)).map((x): Knot => ({
      at: [x, skin(x, -Math.PI / 2)[1] + 0.12, 0],
      up: [0, 1, 0],
    }));
    f.sweep(deep, line, box(0.62, 0.42, 0.06));
    f.sweep(
      primer,
      line.map(({ at, up }) => ({ at: [at[0], at[1] + 0.34, 0], up })),
      box(0.16, 0.34, 0.02),
    );
  };
  run(16.2, pool.fore + 0.2);
  run(pool.aft - 0.2, -18.9);
  for (const x of ribs) {
    const heavy = FRAMES.some((at) => Math.abs(at - x) < 0.02);
    f.sides(() => {
      const from = roundTo(x, overPool(x) ? pool.half + 0.12 : 0.1, -1);
      const line = evenly(from, Math.PI / 2, 20).map((turn): Knot => ({
        at: skin(x, turn, -0.1),
        up: outward(x, turn),
      }));
      f.sweep(heavy ? 0x7d4331 : primer, line, slab(heavy ? 0.24 : 0.11, 0.2));
      // A lighter flange along the inside of it, as on any beam that has to stand up to the sea.
      f.sweep(
        bare,
        line.map(({ at, up }) => ({
          at: [at[0], at[1] - up[1] * 0.1, at[2] - up[2] * 0.1],
          up,
        })),
        slab(heavy ? 0.3 : 0.18, 0.025),
      );
    });
  }
  f.sides(() => {
    for (const y of [-3.3, -2.3, -1.45, 1.35]) {
      const line = evenly(14.2, -19.8, 32).map((x): Knot => ({
        at: skin(x, girth(y), -0.06),
        up: outward(x, girth(y)),
      }));
      f.sweep(y > 0 ? bare : primer, line, slab(0.12, 0.08));
    }
    for (const z of [1.2, 2.6]) {
      const line = evenly(11.6, -19.4, 24).map((x): Knot => ({
        at: skin(x, roundTo(0, z, 1), -0.12),
        up: [0, 1, 0],
      }));
      f.sweep(bare, line, slab(0.09, 0.1));
    }
  });
  // The great window, before there is any glass in it.
  const rim = evenly(EYE_LOW, Math.PI - EYE_LOW, 40).map((turn): Knot => ({
    at: skin(eyeAt(turn), turn, -0.04),
    up: outward(eyeAt(turn), turn),
  }));
  f.sweep(primer, rim, box(0.26, 0.2, 0.03));
  for (const turn of [EYE_LOW, ...RIBS, Math.PI - EYE_LOW])
    f.sweep(
      primer,
      evenly(0, 1, 12).map((t): Knot => ({
        at: gaze(t, turn, -0.05),
        up: outward(eyeAt(turn) + (NOSE - eyeAt(turn)) * t, turn),
      })),
      box(0.13, 0.17, 0.02),
    );
  const nose = evenly(0, 1, 32)
    .slice(0, -1)
    .map((t): Knot => ({
      at: skin(17.02, t * Math.PI * 2, -0.04),
      up: outward(17.02, t * Math.PI * 2),
    }));
  f.sweep(0x7d4331, nose, box(0.26, 0.22, 0.03), true);
  // The stem, up from the keel to the ring that all of them run into.
  f.sweep(
    deep,
    evenly(15.9, 17.12, 10).map((x): Knot => ({
      at: skin(x, -Math.PI / 2, -0.12),
      up: outward(x, -Math.PI / 2),
    })),
    box(0.5, 0.32, 0.05),
  );
  // Braces across the stern, where nothing else is there to stiffen it yet.
  for (const [a, b] of [
    [-15.9, -17.0],
    [-17.0, -18.1],
    [-18.1, -19.2],
  ] as const)
    f.sides(() => f.rod(bare, skin(a, girth(-2.6), -0.2), skin(b, girth(1.2), -0.2), 0.035, 7));
}

/** Plates in red lead up to a hand over the water, so that what is there of her floats. */
function belly(f: Slipway): void {
  const rows = [-2.75, -1.75, -0.8, 0.42].map(girth);
  const ends = [Infinity, ...ribs.filter((_x, i) => i % 2 === 0), STERN + 0.2];
  f.sides(() => {
    for (let j = 0; j + 1 < rows.length; j++)
      for (let i = 0; i + 1 < ends.length; i++) {
        const [fore = 0, aft = 0] = [ends[i], ends[i + 1]];
        const [low = 0, high = 0] = [rows[j], rows[j + 1]];
        const tint =
          (i * 5 + j * 3) % 7 === 0
            ? bare
            : ([primer, 0x9b4d36, 0xad5a40][(i + j * 2) % 3] ?? primer);
        // The foremost of them end at the frame of the great window.
        const at = (u: number, v: number, out: number): Triple => {
          const turn = mixed(low, high, v);
          return skin(mixed(Math.min(fore, eyeAt(turn)), aft, u), turn, out);
        };
        f.sheet(tint, i ? 3 : 6, 3, (u, v) => at(u, v, -0.05 - 0.03 * ((i + j) % 2)));
        f.sheet(0x8f4a34, i ? 3 : 6, 3, (u, v) => at(1 - u, v, -0.1));
        // Rivets down the lap of every plate.
        for (const v of i ? [0.2, 0.5, 0.8] : [])
          f.on(mount(fore - 0.09, mixed(low, high, v), -0.05 - 0.03 * ((i + j) % 2)), () =>
            f.stud(0x7d4331, 0.028),
          );
      }
    // A batten along the top of them, with the orange that all of her will have in the end.
    const line = evenly(eyeAt(girth(0.42)), STERN + 0.2, 40).map((x): Knot => ({
      at: skin(x, girth(0.42), -0.04),
      up: outward(x, girth(0.42)),
    }));
    f.sweep(accent, line, box(0.1, 0.09, 0.015));
  });
}

/** What holds her up and what drives her: tanks, battery cases, and one screw with its motor. */
function tanks(f: Slipway): void {
  f.sides((side) => {
    for (const [i, x] of [7.4, 1.6, -4.4].entries()) {
      f.within({ at: [x, -2.3, 2.75], ...LYING }, () =>
        f.turned(
          [ivory, ivory, accent, ivory, ivory, ivory, accent, ivory, ivory, ivory],
          [
            0, -2.62, 0.5, -2.45, 0.72, -2.05, 0.735, -1.9, 0.735, -1.7, 0.72, -1.68, 0.72, 1.68,
            0.735, 1.7, 0.735, 1.9, 0.5, 2.45, 0, 2.62,
          ],
          24,
        ),
      );
      for (const dx of [-1.15, 0, 1.15])
        f.hoop(slate, 0.745, 0.028, 26, { at: [x + dx, -2.3, 2.75], turn: [0, Math.PI / 2, 0] });
      f.turned([steel, accent, accent], [0.07, 0.68, 0.07, 0.86, 0.13, 0.87, 0.13, 0.9], 10, {
        at: [x + 0.6, -2.3, 2.75],
      });
      if (i < 2)
        f.pipe(
          0x55808c,
          [x - 2.2, -1.72, 2.75, x - 2.9, -1.5, 2.75, x - 3.6, -1.72, 2.75],
          0.045,
          8,
          0.2,
        );
      // Cradles that carry it.
      for (const dx of [-1.9, 1.9])
        f.beam(primer, [x + dx, -3.05, 1.6], [x + dx, -3.05, 3.7], 0.14, 0.16);
    }
    for (let i = 0; i < 7; i++) {
      const x = 8.6 - i * 2.2;
      f.block(deep, [1.5, 0.62, 0.86], { at: [x, -2.75, 0.62] }, 0.05);
      f.block(accent, [1.52, 0.07, 0.88], { at: [x, -2.5, 0.62] }, 0.015);
      for (const dx of [-0.4, 0.4])
        f.turned([brass, brass], [0.05, 0, 0.045, 0.07, 0, 0.08], 10, {
          at: [x + dx, -2.44, 0.62],
        });
      if (i < 6)
        f.pipe(
          i % 2 ? accent : seal,
          [x - 0.4, -2.38, 0.62, x - 0.7, -2.2, 0.62, x - 1.5, -2.2, 0.62, x - 1.8, -2.38, 0.62],
          0.028,
          6,
          0.12,
        );
    }
    if (side < 0) return;
    // A motor out of some workboat, and a long shaft to the only screw she has so far.
    const [z = 3, y = -1.2] = SCREWS[1] ?? [];
    f.within({ at: [-16.6, -1.75, 1.7] }, () => {
      f.block(0x4f7f70, [1.3, 0.62, 0.7], {}, 0.09);
      for (let i = 0; i < 4; i++)
        f.turned([bare, brass], [0.13, 0.28, 0.13, 0.5, 0, 0.52], 12, {
          at: [-0.42 + i * 0.28, 0, 0.05],
        });
      f.block(primer, [1.6, 0.14, 0.9], { at: [0, -0.4, 0] }, 0.03);
      f.turned([accent, slate, accent], [0, -0.05, 0.34, -0.05, 0.34, 0.05, 0, 0.05], 20, {
        at: [0.76, 0, 0],
        ...LYING,
      });
    });
    f.rod(steel, [-17.2, -1.7, 1.75], [-19.9, y, z], 0.055, 10);
    for (const t of [0.3, 0.7])
      f.turned([slate, slate], [0.13, -0.1, 0.13, 0.1], 12, {
        at: [mixed(-17.2, -19.9, t), mixed(-1.7, y, t), mixed(1.75, z, t)],
        ...LYING,
      });
  });
}

/** What there is to stand on, inside and out, and what keeps anybody from walking off it. */
function staging(f: Slipway): void {
  const { fore, aft, half, water } = pool;
  const plates = (x0: number, x1: number, z0: number, z1: number) => {
    tread(f, [x0, x1], () => [z0, z1], 0x77858b, 0.36);
    f.sheet(0x6b3f30, 2, 2, (u, v) => [mixed(x0, x1, u), FLOOR - 0.05, mixed(z0, z1, v)]);
    for (let x = x0 + 0.3; x < x1; x += 0.62)
      f.beam(primer, [x, FLOOR - 0.14, z0], [x, FLOOR - 0.14, z1], 0.06, 0.16);
  };
  plates(-19.4, -14.75, -2.9, 2.9);
  plates(-14.75, aft - 0.1, -3.7, 3.7);
  for (const [z0, z1] of [
    [-3.7, -half - 0.1],
    [half + 0.1, 3.7],
  ] as const)
    plates(aft - 0.1, fore + 0.1, z0, z1);
  plates(fore + 0.1, 9.35, -3.7, 3.7);
  plates(9.35, 12, -3.3, 3.3);
  plates(12, 14.7, -2.7, 2.7);
  // Planks, wherever the plates are too slippery.
  for (const [x0, x1, z] of [
    [4.2, 8.8, 0.4],
    [9.7, 12.0, -0.8],
    [-6.9, 2.8, 0],
    [-13.8, -9, 3.28],
    [-18, -15, 0.2],
  ] as const)
    for (const k of [-0.13, 0.13])
      f.block(k > 0 ? pine : 0xbb9660, [x1 - x0, 0.035, 0.235], {
        at: [(x0 + x1) / 2 + k, FLOOR + 0.02, z + k],
      });
  // The opening for the bay, boxed in with timber down to the ribs.
  const low = -3.6;
  for (const [a, b] of [
    [
      [fore, half],
      [aft, half],
    ],
    [
      [aft, -half],
      [fore, -half],
    ],
    [
      [fore, -half],
      [fore, half],
    ],
    [
      [aft, half],
      [aft, -half],
    ],
  ] as const)
    for (const flip of [false, true]) {
      const [[x0, z0], [x1, z1]] = flip ? [b, a] : [a, b];
      const push = flip ? 0.05 : 0;
      const [dx, dz] = [Math.sign(z1 - z0) * push, -Math.sign(x1 - x0) * push];
      f.sheet(
        (_u, v) => (v > 0.86 ? accent : Math.floor(v * 7) % 2 ? 0xb58f5b : pine),
        8,
        7,
        (u, v) => [mixed(x0, x1, u) - dx, mixed(low, FLOOR + 0.06, v), mixed(z0, z1, u) - dz],
      );
    }
  f.block(seal, [0.05, 0.04, half * 2], { at: [fore - 0.03, water, 0] });

  // Boards over her back, and beams under them.
  for (const x of ribs) {
    if (x > deck.fore + 0.3 || x < deck.aft - 0.3) continue;
    f.beam(primer, [x, DECK - 0.13, -3.1], [x, DECK - 0.13, 3.1], 0.12, 0.18);
  }
  const wide = 0.238;
  for (let i = 0; i < 26; i++) {
    const z = -3.1 + (i + 0.5) * wide;
    let x = deck.fore + 0.12;
    for (let k = 0; x > deck.aft - 0.1; k++) {
      const long = Math.min(k ? 3.6 : 1.4 + ((i * 7) % 5) * 0.55, x - deck.aft + 0.12);
      f.box(
        [pine, 0xbb9660, 0xd0b07c, 0xb08a55, 0xc4a068][(i * 3 + k * 2) % 5] ?? pine,
        [long - 0.02, 0.045, wide - 0.014],
        { at: [x - long / 2, DECK - 0.02, z] },
      );
      x -= long;
    }
  }
  f.sheet(0xffe2b4, 6, 2, (u, v) => [
    mixed(deck.aft - 0.1, deck.fore + 0.1, u),
    DECK - 0.05,
    mixed(-3.1, 3.1, v),
  ]);
  const edge = deck.half + 0.06;
  const gate = [-12.9, -11.9] as const;
  poles(f, [deck.fore, DECK, edge], [gate[1], DECK, edge], 1.2, [0.55, 1.1]);
  poles(f, [gate[0], DECK, edge], [deck.aft, DECK, edge], 1.2, [0.55, 1.1], 0.8);
  poles(f, [deck.fore, DECK, -edge], [deck.aft, DECK, -edge], 1.2, [0.55, 1.1]);
  for (const x of [deck.fore, deck.aft])
    poles(f, [x, DECK, -edge], [x, DECK, edge], 1.2, [0.55, 1.1], 1.5);
  f.pipe(
    0xcfc6a8,
    [
      gate[0],
      DECK + 1.0,
      edge,
      (gate[0] + gate[1]) / 2,
      DECK + 0.72,
      edge,
      gate[1],
      DECK + 1,
      edge,
    ],
    0.014,
    6,
    0.4,
  );
  for (const [x0, x1, side, tint] of [
    [8, 4.65, -1, canvas],
    [1.2, -2.2, -1, 0x5d7f8c],
    [-5.6, -9.0, -1, canvas],
    [6.3, 2.9, 1, 0x5d7f8c],
    [-3.8, -7.2, 1, canvas],
  ] as const)
    hung(
      f,
      [x0, DECK + 0.1, side * (edge - 0.06)],
      [x1, DECK + 0.1, side * (edge - 0.06)],
      0.95,
      tint,
      side * 0.06,
    );
  hung(
    f,
    [deck.fore - 0.06, DECK + 0.1, 2.9],
    [deck.fore - 0.06, DECK + 0.1, -2.9],
    0.95,
    accent,
    -0.06,
  );
}

/** Where rooms are going to be: canvas and netting, lamps on hooks, and everything in its case. */
function camp(f: Slipway): void {
  const wall = (x0: number, x1: number, z: number, tarps: readonly (readonly [number, number])[]) =>
    f.sides((side) => {
      poles(f, [x0, FLOOR, z], [x1, FLOOR, z], 2.35, [0.55, 1.1, 2.3], 1.6);
      for (const [i, [a, b]] of tarps.entries())
        hung(
          f,
          [a, FLOOR + 0.08, z - 0.06],
          [b, FLOOR + 0.08, z - 0.06],
          (i + (side > 0 ? 1 : 0)) % 2 ? 0.98 : 2.1,
          (i + (side > 0 ? 1 : 0)) % 3 ? canvas : 0x5d7f8c,
          0.08,
        );
    });
  wall(9.2, 3.35, 3.62, [
    [8.6, 6.9],
    [5.2, 3.7],
  ]);
  wall(3.1, -7.4, 3.62, [
    [2.9, 0.2],
    [-2.7, -4.4],
    [-5.4, -7.2],
  ]);
  wall(-7.7, -14.6, 3.62, [
    [-8, -10],
    [-12.4, -14.4],
  ]);
  wall(-14.9, -19.3, 2.84, [[-15.2, -17.2]]);
  wall(12, 9.5, 3.24, [[11.8, 9.8]]);
  wall(14.5, 12.1, 2.62, [[13.2, 12.2]]);
  poles(f, [14.6, FLOOR, -2.55], [14.6, FLOOR, 2.55], 1.15, [0.55, 1.1], 1.3);
  poles(f, [-19.38, FLOOR, -2.8], [-19.38, FLOOR, 2.8], 1.15, [0.55, 1.1], 1.4);
  // Sheets across her, tied back at the doorways.
  for (const [i, [x, door, wide]] of (
    [
      [9.35, 1.5, 3.3],
      [3.25, 0.65, 3.6],
      [-7.55, 0.65, 3.6],
      [-14.75, 0.55, 2.9],
    ] as const
  ).entries())
    f.sides((side) => {
      f.rod(bare, [x, FLOOR, door + 0.03], [x, DECK - 0.2, door + 0.03], 0.03, 8);
      f.block(slate, [0.14, 0.016, 0.14], { at: [x, FLOOR + 0.01, door + 0.03] });
      hung(
        f,
        [x, FLOOR + 0.07, door + 0.08],
        [x, FLOOR + 0.07, wide],
        2.15,
        (i + (side > 0 ? 1 : 0)) % 2 ? canvas : 0x8a9a7a,
        side * 0.07,
      );
    });
  // Along the passage there is only a net and a rail.
  for (const [z, x0, x1] of [
    [-0.91, 3.1, 0.8],
    [-0.91, -0.4, -4.5],
    [-0.91, -5.7, -7.4],
    [0.91, 3.1, 0.8],
    [0.91, -0.4, -2.5],
    [0.91, -4.4, -5.4],
    [0.91, -6.6, -7.4],
  ] as const) {
    poles(f, [x0, FLOOR, z], [x1, FLOOR, z], 2.35, [0.12, 1.1, 2.3], 1.5);
    net(f, [x1, FLOOR + 0.12, z], [x0 - x1, 2.15], 0xc9b27c, 0.2);
  }
  for (const [x, z0, z1] of [
    [-2.45, 0.95, 3.6],
    [-2.45, -3.6, -0.95],
    [-4.42, 0.95, 3.6],
  ] as const)
    hung(f, [x, FLOOR + 0.07, z0], [x, FLOOR + 0.07, z1], 2.15, 0x8a9a7a, 0.05);
  hung(f, [-4.3, FLOOR + 0.07, 1.82], [-2.7, FLOOR + 0.07, 1.82], 2.15, canvas, 0.05);
  const [x0, x1, z] = [pool.aft - 0.06, pool.fore + 0.06, pool.half + 0.06];
  for (const side of [z, -z]) poles(f, [x0, FLOOR, side], [x1, FLOOR, side], 1.2, [0.55, 1.1], 1.4);
  for (const x of [x0, x1]) poles(f, [x, FLOOR, -z], [x, FLOOR, z], 1.2, [0.55, 1.1], 1.4);

  // Steps of pine from the passage up to the deck.
  for (const x of [-3.05, -3.85])
    f.beam(pine, [x, FLOOR, 1.42], [x, DECK - 0.05, 1.72], 0.09, 0.045, [1, 0, 0]);
  for (let i = 0; i < 9; i++)
    f.beam(
      0xbb9660,
      [-3.05, FLOOR + 0.3 + i * 0.3, 1.45 + i * 0.03],
      [-3.85, FLOOR + 0.3 + i * 0.3, 1.45 + i * 0.03],
      0.06,
      0.035,
    );
  awaiting(f, 'furniture');
  awaiting(f, 'machines');
  makeshift(f, true);
  for (const [x, z] of hooks) working(f, [x, DECK - 0.2, z], 0.42);
  // Ropes from beam to beam, for whatever has to be lifted next.
  for (const [a, b, s] of [
    [11, 4.5, 0.6],
    [4.5, -3.9, -0.5],
    [-3.9, -11, 0.4],
    [-11, -18.1, -0.4],
  ] as const)
    f.sweep(
      0xcfc6a8,
      evenly(0, 1, 14).map((t): Knot => ({
        at: [mixed(a, b, t), DECK - 0.28 - 0.3 * Math.sin(t * Math.PI), s * (1 - 2 * t)],
        up: [0, 1, 0],
      })),
      box(0.022, 0.022, 0.007),
    );
}
/** Where lamps hang until there are proper ones. */
const hooks = [
  [11, 0.4],
  [7.6, 1.2],
  [4.8, -1.2],
  [1.5, 0],
  [-1.6, 0],
  [-5, 0],
  [-9, 3.2],
  [-13.4, -3.2],
  [-16.4, 0],
] as const;

/** The tower on her deck as poles and canvas, and a post for the wheel. */
function shelter(f: Slipway): void {
  const { fore, aft, half, top, door } = sail;
  const [x0, x1, z] = [aft + 0.05, fore - 0.2, half - 0.1];
  const posts: readonly Triple[] = [
    [x0, DECK, z],
    [x0, DECK, -z],
    [(x0 + x1) / 2, DECK, z],
    [(x0 + x1) / 2, DECK, -z],
    [x1 - 0.4, DECK, z],
    [x1 - 0.4, DECK, -z],
    [x1, DECK, 0.65],
    [x1, DECK, -0.65],
  ];
  for (const [x, y, side] of posts) {
    f.rod(bare, [x, y, side], [x, top, side], 0.035, 8);
    f.block(slate, [0.18, 0.02, 0.18], { at: [x, DECK + 0.01, side] });
  }
  for (const y of [DECK + 1.15, DECK + 2.2, top - 0.05]) {
    const ring: Triple[] = [
      [x0, y, door + 0.05],
      [x0, y, z],
      [x1 - 0.4, y, z],
      [x1, y, 0.65],
      [x1, y, -0.65],
      [x1 - 0.4, y, -z],
      [x0, y, -z],
      [x0, y, -door - 0.05],
    ];
    if (y > DECK + 2) ring.push([x0, y, door + 0.05]);
    for (let i = 0; i + 1 < ring.length; i++) {
      const [a, b] = [ring[i], ring[i + 1]];
      if (a && b) f.rod(y > 4 ? primer : bare, a, b, 0.028, 7);
    }
  }
  for (const side of [1, -1]) {
    f.rod(bare, [x0, DECK, side * (door + 0.05)], [x0, DECK + 2.2, side * (door + 0.05)], 0.03, 8);
    f.rod(bare, [x0, DECK + 2.2, side * z], [x1 - 0.4, top, side * z], 0.022, 6);
    hung(
      f,
      [x0, DECK + 0.06, side * (z - 0.05)],
      [x1 - 0.4, DECK + 0.06, side * (z - 0.05)],
      2.08,
      canvas,
      side * -0.08,
    );
    hung(
      f,
      [x1 - 0.4, DECK + 0.06, side * z],
      [x1, DECK + 0.06, side * 0.65],
      2.08,
      0x5d7f8c,
      side * 0.04,
    );
    hung(f, [x0, DECK + 0.06, side * 0.62], [x0, DECK + 0.06, side * z], 2.08, canvas, 0.04);
  }
  hung(f, [x1 - 0.05, DECK + 0.06, 0.65], [x1 - 0.05, DECK + 0.06, -0.65], 2.08, accent, -0.05);
  // Boards for a roof, and a lamp and a flag on a stick, so that somebody can find her.
  for (let i = 0; i < 9; i++)
    f.box(i % 2 ? pine : 0xbb9660, [x1 - x0 - 0.5, 0.04, 0.28], {
      at: [(x0 + x1 - 0.4) / 2, DECK + 2.26, -1.2 + i * 0.3],
    });
  f.rod(pine, [x1 - 0.1, DECK + 2.2, 0], [x1 - 0.1, top + 1.3, 0], 0.03, 7);
  f.turned([seal, 0xfff1d2, accent], [0, 0, 0.09, 0.03, 0.09, 0.18, 0, 0.25], 10, {
    at: [x1 - 0.1, top + 1.3, 0],
  });
  // The hatch over the steps.
  for (let i = 0; i < 5; i++)
    f.box(i % 2 ? 0xbb9660 : pine, [1.3, 0.05, 0.22], {
      at: [-3.45, DECK + 0.03, 0.72 + i * 0.23],
    });
  for (const x of [-3.9, -3.0]) f.box(0xa9854f, [0.09, 0.05, 1.12], { at: [x, DECK + 0.08, 1.18] });

  const post = 0.32;
  f.beam(pine, [post, DECK, 0], [post, TOPSIDE + 1.16, 0], 0.16, 0.16, [1, 0, 0]);
  f.beam(pine, [post + 0.62, DECK, 0], [post + 0.05, DECK + 0.7, 0], 0.09, 0.09);
  for (const s of [1, -1])
    f.beam(
      pine,
      [post, DECK + 0.02, s * 0.5],
      [post, DECK + 0.62, s * 0.06],
      0.08,
      0.08,
      [1, 0, 0],
    );
  f.rod(steel, [post + 0.12, TOPSIDE + 1, 0], [-0.12, TOPSIDE + 1, 0], 0.028, 8);
  f.turned([slate, slate], [0.09, -0.04, 0.09, 0.04, 0, 0.05], 12, {
    at: [post - 0.09, TOPSIDE + 1, 0],
    turn: [0, 0, Math.PI / 2],
  });
  f.block(brass, [0.02, 0.09, 0.16], { at: [post - 0.09, TOPSIDE + 0.82, 0] });
  // What is always left lying about.
  packed(f, [5.6, 6.7, DECK, DECK + 0.62, 1.6, 2.5]);
  packed(f, [4.7, 5.4, DECK, DECK + 0.44, 1.8, 2.5]);
  packed(f, [-10.6, -9.4, DECK, DECK + 0.7, -2.6, -1.7]);
  for (let i = 0; i < 5; i++)
    f.block(i % 2 ? pine : 0xbb9660, [3.4, 0.05, 0.24], {
      at: [-9.2 + i * 0.05, DECK + 0.03 + i * 0.052, 2.1 + (i % 2) * 0.06],
    });
  for (let i = 0; i < 4; i++)
    f.hoop(0xcfc6a8, 0.26 - i * 0.012, 0.022, 20, {
      at: [2.1, DECK + 0.03 + i * 0.036, -2.2],
      turn: [Math.PI / 2, 0, 0],
    });
}

function skeleton(): Slipway {
  const f = new Slipway();
  bones(f);
  belly(f);
  tanks(f);
  staging(f);
  camp(f);
  shelter(f);
  return f;
}

// ---------------------------------------------------------------------------------- Fittings

/** What can be bolted on afterwards, by its name among the things that are carried. */
export const FITTINGS = [
  'itm_pressure_ribs',
  'itm_silent_screws',
  'itm_long_cells',
  'itm_flood_array',
  'itm_heavy_plating',
  'itm_leaning_vanes',
] as const;
export type Fitting = (typeof FITTINGS)[number];

/** Along her sides, a hand under the rubbing strake: where the bars of lamps are. */
const bars = [10.6, 5.6, 0.6, -4.4] as const;
const barAt = (x: number) => mount(x, girth(-1.15), 0.02);

const fittings: Readonly<Record<Fitting, (f: Slipway) => void>> = {
  // Hoops of forged steel round her belly.
  itm_pressure_ribs: (f) =>
    f.sides(() => {
      for (const x of [8.3, 6.3, 2.0, -0.8, -4.6, -6.4, -10.1, -12.4, -16.3]) {
        const from = roundTo(x, overPool(x) ? 3.0 : 0.5, -1);
        const line = evenly(from, girth(-0.5), 12).map((turn): Knot => ({
          at: skin(x, turn, 0.05),
          up: outward(x, turn),
        }));
        f.sweep((t) => (t < 0.07 || t > 0.93 ? accent : 0x6d7c84), line, box(0.2, 0.2, 0.05));
        f.sweep(
          steel,
          line.map(({ at, up }) => ({
            at: [at[0] + up[0] * 0.1, at[1] + up[1] * 0.1, at[2] + up[2] * 0.1],
            up,
          })),
          slab(0.09, 0.04),
        );
        for (const [i, turn] of evenly(from, girth(-0.5), 5).entries())
          if (i % 5)
            for (const dx of [-0.075, 0.075])
              f.on(mount(x + dx, turn, 0.14), () => f.stud(steel, 0.024));
      }
    }),
  // A collar with teeth behind each screw, which lets the water go without a sound.
  itm_silent_screws: (f) =>
    f.sides(() => {
      const [z = 3, y = -1.2] = SCREWS[1] ?? [];
      f.within({ at: [-20.6, y, z], ...LYING }, () => {
        const r = SHROUD + 0.05;
        f.turned(
          [0x2c3f49, 0x2c3f49, accent, 0x2c3f49, 0x2c3f49],
          [
            r - 0.03,
            -0.62,
            r + 0.16,
            -0.5,
            r + 0.215,
            -0.24,
            r + 0.225,
            -0.2,
            r + 0.14,
            -0.56,
            r + 0.02,
            -0.82,
          ],
          44,
        );
        const teeth = 26;
        for (let i = 0; i < teeth; i++) {
          const a = (i / teeth) * Math.PI * 2;
          const wide = (Math.PI / teeth) * 0.96;
          const at = (turn: number, radius: number, high: number): Triple => [
            Math.cos(turn) * radius,
            high,
            Math.sin(turn) * radius,
          ];
          const [p, q, tip] = [
            at(a - wide, r + 0.05, -0.76),
            at(a + wide, r + 0.05, -0.76),
            at(a, r - 0.03, -1.12),
          ];
          const [s, t] = [at(a - wide, r - 0.02, -0.76), at(a + wide, r - 0.02, -0.76)];
          f.quad(p, q, tip, tip, [0x38505c]);
          f.quad(t, s, tip, tip, [0x38505c]);
          f.quad(s, p, tip, tip, [0x38505c]);
          f.quad(q, t, tip, tip, [0x38505c]);
        }
      });
    }),
  // Bottles of charge in cradles, on the turn of the bilge.
  itm_long_cells: (f) =>
    f.sides(() => {
      for (const x of [5.6, 2.7, -0.2, -3.1])
        f.on(mount(x, under(3.35), 0.2), () => {
          f.turned(
            [seal, ivory, ivory, 0x5fb3ae, ivory, 0x5fb3ae, ivory, ivory, seal],
            [
              0, -1.12, 0.2, -1.06, 0.27, -0.9, 0.275, -0.62, 0.28, -0.6, 0.28, 0.6, 0.275, 0.62,
              0.27, 0.9, 0.2, 1.06, 0, 1.12,
            ],
            14,
            LYING,
          );
          for (const dx of [-0.45, 0.45]) {
            f.hoop(slate, 0.285, 0.026, 14, { at: [dx, 0, 0], turn: [0, Math.PI / 2, 0] });
            f.block(slate, [0.14, 0.24, 0.42], { at: [dx, -0.16, 0] }, 0.03);
          }
          f.pipe(accent, [-1.06, 0, 0, -1.3, 0, 0, -1.42, -0.2, 0], 0.035, 7, 0.1);
          f.block(accent, [0.3, 0.02, 0.1], { at: [0, 0.285, 0] }, 0.006);
        });
    }),
  // Bars of lamps along both sides.
  itm_flood_array: (f) =>
    f.sides(() => {
      for (const x of bars)
        f.on(barAt(x), () => {
          f.block(slate, [2.3, 0.12, 0.3], { at: [0, 0.05, 0] }, 0.04);
          f.block(seal, [2.2, 0.1, 0.22], { at: [0, 0.13, 0] }, 0.03);
          f.block(accent, [2.34, 0.03, 0.06], { at: [0, 0.12, -0.17] }, 0.01);
          for (let i = 0; i < 6; i++)
            f.turned([steel, steel, seal], [0.1, 0, 0.105, 0.05, 0.085, 0.052, 0.08, 0.02], 10, {
              at: [-0.9 + i * 0.36, 0.17, 0],
            });
          for (const s of [1, -1])
            f.pipe(
              steel,
              [s * 1.05, 0.04, 0, s * 1.05, 0.3, 0, s * 0.72, 0.3, 0, s * 0.72, 0.04, 0],
              0.016,
              6,
              0.06,
            );
        });
    }),
  // Thick plates over her cheeks and along the waterline, with the marks of the torch still on them.
  itm_heavy_plating: (f) =>
    f.sides(() => {
      const [low, high] = [girth(-2.45), girth(-0.45)];
      const joints = [13.55, 10.9, 8.3, 5.4, 2.5, -0.4, -3.3, -6.2, -9.1, -12];
      const bolts = (x0: number, x1: number, y0: number, y1: number, out: number) => {
        for (const y of [y0, y1])
          for (const x of evenly(x0, x1, 4))
            f.on(mount(x, mixed(low, high, y), out), () => f.stud(steel, 0.034));
      };
      for (let i = 0; i + 1 < joints.length; i++) {
        const [fore = 0, aft = 0] = [joints[i], joints[i + 1]];
        plate(f, i % 2 ? 0x46606d : 0x4d6976, aft + 0.05, fore - 0.05, low, high, {
          up: 3,
          out: 0.085,
        });
        bolts(fore - 0.25, aft + 0.25, 0.09, 0.91, 0.085);
      }
      plate(f, accent, 13.62, (turn) => eyeAt(turn) - 0.32, girth(-2.05), girth(-0.62), {
        up: 3,
        out: 0.1,
      });
    }),
  // Spars in a ring ahead of each screw, all leaning one way, with a hoop to keep them so.
  itm_leaning_vanes: (f) =>
    f.sides(() => {
      const [z = 3, y = -1.2] = SCREWS[1] ?? [];
      f.within({ at: [-19.35, y, z] }, () => {
        const r = SHROUD + 0.02;
        for (let i = 0; i < 7; i++) {
          const turn = (i / 7) * Math.PI * 2;
          vane(
            f,
            0x9fc4d4,
            turn,
            [0.26, r],
            [0.1, 0],
            [0.28, 0.5],
            [0.5, 0.9],
            0.07,
            0.34,
            accent,
            [6, 4],
          );
        }
        f.hoop(accent, r, 0.045, 24, { turn: [0, Math.PI / 2, 0] });
        // It stands on the lip of the shroud.
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.3;
          const [up, out] = [Math.sin(a) * r, Math.cos(a) * r];
          f.rod(steel, [0, up, out], [-0.62, up * 1.04, out * 1.04], 0.03, 5);
        }
      });
    }),
};

// ------------------------------------------------------------------------------------- Lamps

const [RED, GREEN, WHITE, AMBER] = [0xff3524, 0x22f08a, 0xfff1da, 0xffac2c];
/** What shines by itself outside, and what it is fastened to. */
function lamps(): { readonly limb: string; readonly shines: number; readonly made: Slipway }[] {
  const list: { limb: string; shines: number; made: Slipway }[] = [];
  const on = (limb: string, shines: number, work: (f: Slipway) => void) => {
    const made = new Slipway();
    work(made);
    list.push({ limb, shines, made });
  };
  /** As the paint of the rooms has it: this comes on with the lamps, and that shines always. */
  const [flood, mark] = [-0.25, -0.75];
  on('fitted', flood, (f) => {
    for (const [z, y, along] of HEADLAMPS.slice(0, 2))
      f.turned([WHITE, WHITE, 0xffffff], [0.285, 0, 0.2, 0.035, 0.1, 0.05, 0, 0.055], 24, {
        at: [-along + 0.61, y, z],
        ...LYING,
      });
    // Two rows over the deck, for whoever works on it at night.
    for (const side of [1, -1])
      f.box(WHITE, [0.15, 0.09, 0.03], { at: [-2.75, DECK + 1.72, side * (sail.half + 0.085)] });
  });
  on('searchlight-drum', flood, (f) => {
    f.turned([WHITE, WHITE, 0xffffff], [0.225, 0, 0.16, 0.03, 0.08, 0.042, 0, 0.045], 20, {
      at: [0.13, 0, 0],
      ...LYING,
    });
  });
  on('itm_flood_array', flood, (f) =>
    f.sides(() => {
      for (const x of bars)
        f.on(barAt(x), () => {
          for (let i = 0; i < 6; i++)
            f.turned([WHITE, 0xffffff], [0.083, 0.205, 0.05, 0.215, 0, 0.22], 12, {
              at: [-0.9 + i * 0.36, 0, 0],
            });
        });
    }),
  );
  on('hull', mark, (f) => {
    for (const [side, tint] of [
      [1, GREEN],
      [-1, RED],
    ] as const) {
      f.rock(tint, 0.075, { at: [7.86, DECK + 1.13, side * 3.02], scale: [1, 1.15, 1] }, 1);
      for (const x of [pool.fore + 0.14, pool.aft - 0.14])
        for (const z of [2.45, 0.9])
          f.rock(AMBER, 0.05, { at: [x, skin(x, roundTo(x, z, -1), 0.09)[1], side * z] }, 1);
    }
    f.rock(WHITE, 0.07, { at: [-20.4, 4.2, 0] }, 1);
  });
  on('mast', mark, (f) => f.rock(WHITE, 0.05, { at: [-0.13, 1.05, 0] }, 1));
  return list;
}

/** All of those as one piece, on the same bones as everything else that moves outside. */
function shining(rig: Rigging): BufferGeometry {
  const list = lamps().map(({ limb, shines, made }) => ({
    geometry: made.finish(),
    bone: Math.max(
      0,
      rig.limbs.findIndex(({ name }) => name === limb),
    ),
    shines,
  }));
  const count = list.reduce(
    (sum, { geometry }) => sum + geometry.getAttribute('position').count,
    0,
  );
  const merged = new BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const all = new Float32Array(count * 3);
    let n = 0;
    for (const { geometry } of list) {
      const { array } = geometry.getAttribute(name);
      all.set(array, n);
      n += array.length;
    }
    merged.setAttribute(name, new Float32BufferAttribute(all, 3));
  }
  const [lit, which, much] = [
    new Float32Array(count * 4),
    new Uint8Array(count * 4),
    new Uint8Array(count * 4),
  ];
  let n = 0;
  for (const { geometry, bone, shines } of list) {
    const { count: corners } = geometry.getAttribute('position');
    for (let i = 0; i < corners; i++, n++) {
      lit[n * 4 + 3] = shines;
      which[n * 4] = bone;
      much[n * 4] = 255;
    }
    geometry.dispose();
  }
  merged.setAttribute('lit', new Float32BufferAttribute(lit, 4));
  merged.setAttribute('skinIndex', new BufferAttribute(which, 4));
  merged.setAttribute('skinWeight', new BufferAttribute(much, 4, true));
  return merged;
}

// ------------------------------------------------------------------------------------- Parts

/** Something that moves by itself: `at` is where it turns, from the middle of the ship. */
export interface MovingPart {
  readonly name: string;
  readonly at: Triple;
  /** The stage that brings it, from 1, and the number of the part that carries it, or -1. */
  readonly stage: number;
  readonly parent: number;
}
/** Everything that moves together with one draw, each corner fastened to one of its parts. */
export interface Moving {
  readonly geometry: BufferGeometry;
  readonly parts: readonly MovingPart[];
}
/** One piece of her inside: what works, what makes it a home, and what moves in it. */
export interface Furnished {
  readonly works: BufferGeometry;
  readonly home: BufferGeometry;
  readonly moving: Moving;
}

/** Her own lamps and windows, on the plan: where, how strong, and how far their light carries. */
const glows: readonly (readonly [at: Triple, power: number, far: number])[] = [
  // Under the rail of the sail, over the deck.
  ...[1, -1].map((side) => [[-2.75, DECK + 1.9, side * (sail.half + 0.35)], 2.1, 9] as const),
  // The great window lights its own frame and the stem under it.
  ...[0, 1, -1].flatMap((side) =>
    [15.2, 16.6].map(
      (x) => [[x, 0.7 - Math.abs(side) * 1.4, side * (halfAt(x, -0.6) + 0.5)], 0.55, 2.6] as const,
    ),
  ),
  ...ports.flatMap(({ side, x, y, wide }) =>
    evenly(-1, 1, Math.max(1, Math.round(wide / 0.5))).map(
      (t) =>
        [
          [x + t * wide * 0.8, y, side * (halfAt(x, y) + 0.32)],
          wide > 0.5 ? 0.42 : 0.3,
          2.2,
        ] as const,
    ),
  ),
  ...HEADLAMPS.slice(0, 2).map(([z, y, along]) => [[-along + 1.1, y - 0.2, z], 1.1, 5] as const),
  ...[1, -1].map((side) => [[-20.2, 0.3, side * 1.6], 0.5, 4] as const),
];
/** What falls on her from those is kept with every corner, for when there is no other light. */
function glowing(geometry: BufferGeometry, lamps = glows): BufferGeometry {
  if (!geometry.hasAttribute('position')) return geometry;
  const p = geometry.getAttribute('position').array;
  const n = geometry.getAttribute('normal').array;
  const own = new Uint8Array((p.length / 3) * 4);
  const flat = new Float64Array(lamps.flatMap(([at, power, far]) => [...at, power, far]));
  for (let i = 0, k = 0; i < p.length; i += 3, k += 4) {
    const [x = 0, y = 0, z = 0] = [p[i], p[i + 1], p[i + 2]];
    let sum = 0;
    for (let one = 0; one < flat.length; one += 5) {
      const dx = (flat[one] ?? 0) - x;
      const far = flat[one + 4] ?? 0;
      if (dx > far || dx < -far) continue;
      const dy = (flat[one + 1] ?? 0) - y;
      const dz = (flat[one + 2] ?? 0) - z;
      const power = flat[one + 3] ?? 0;
      const square = dx * dx + dy * dy + dz * dz;
      if (square > far * far) continue;
      const away = Math.sqrt(square) || 1e-6;
      const facing = (dx * (n[i] ?? 0) + dy * (n[i + 1] ?? 0) + dz * (n[i + 2] ?? 0)) / away;
      if (facing <= -0.1) continue;
      sum +=
        (power * (0.12 + 0.88 * Math.max(0, facing)) * (1 - away / far)) / (0.35 + 0.5 * square);
    }
    const much = 1 - Math.exp(-sum);
    own[k] = 255 * much;
    own[k + 1] = 208 * much;
    own[k + 2] = 148 * much;
  }
  geometry.setAttribute('own', new BufferAttribute(own, 4, true));
  return geometry;
}

/** From the plan into her own frame. */
const turned = (geometry: BufferGeometry) =>
  geometry.hasAttribute('position') ? geometry.rotateY(Math.PI / 2) : geometry;
const moving = (rig: Rigging, geometry: BufferGeometry): Moving => ({
  geometry: turned(geometry),
  parts: rig.limbs.map(({ name, at, stage, parent }) => ({
    name,
    at: place(at),
    stage,
    parent: parent === null ? -1 : rig.limbs.findIndex((one) => one.name === parent),
  })),
});
/** Several pieces as one, without what only the rooms or the bones need. */
function joined(pieces: readonly BufferGeometry[]): BufferGeometry {
  const merged = new BufferGeometry();
  const all = pieces.filter((one) => one.hasAttribute('position'));
  for (const name of ['position', 'normal', 'color']) {
    const total = all.reduce((sum, one) => sum + one.getAttribute(name).array.length, 0);
    const list = new Float32Array(total);
    let n = 0;
    for (const one of all) {
      list.set(one.getAttribute(name).array, n);
      n += one.getAttribute(name).array.length;
    }
    merged.setAttribute(name, new Float32BufferAttribute(list, 3));
  }
  return merged;
}

/** Everything that moves, standing where it rests. `wanted` picks what is there at all. */
function atRest(
  { geometry, parts }: Moving,
  wanted: (part: MovingPart) => boolean,
): BufferGeometry {
  const which = geometry.getAttribute('skinIndex').array;
  const from = geometry.getAttribute('position').array;
  const [normals, colours] = [
    geometry.getAttribute('normal').array,
    geometry.getAttribute('color').array,
  ];
  const picked: number[] = [];
  const show = parts.map(wanted);
  for (let v = 0; v < from.length / 3; v++) if (show[which[v * 4] ?? 0]) picked.push(v);
  const [p, n, c] = [0, 1, 2].map(() => new Float32Array(picked.length * 3)) as [
    Float32Array,
    Float32Array,
    Float32Array,
  ];
  for (const [i, v] of picked.entries())
    for (let k = 0; k < 3; k++) {
      p[i * 3 + k] = (from[v * 3 + k] ?? 0) + (parts[which[v * 4] ?? 0]?.at[k] ?? 0);
      n[i * 3 + k] = normals[v * 3 + k] ?? 0;
      c[i * 3 + k] = colours[v * 3 + k] ?? 0;
    }
  const result = new BufferGeometry();
  result.setAttribute('position', new Float32BufferAttribute(p, 3));
  result.setAttribute('normal', new Float32BufferAttribute(n, 3));
  result.setAttribute('color', new Float32BufferAttribute(c, 3));
  return result;
}

/**
 * Everything that she is made of. Nothing is made until somebody looks at it, so whoever has not
 * laid her keel yet pays nothing for her, and her rooms wait until somebody comes near.
 */
class Horizons {
  private readonly made = new Map<string, unknown>();
  private keep<T>(name: string, make: () => T): T {
    if (!this.made.has(name)) this.made.set(name, make());
    return this.made.get(name) as T;
  }
  /** The outside is lit all at once, because the parts of it stand in one another's shade. */
  private get outside() {
    return this.keep('outside', () => {
      const [shell, works] = [shellOutside().finish(), worksOutside().finish()];
      const shade = new Shade([-22, -5, -6], [18, 8, 6], 0.13).fill(shell).fill(works);
      return {
        shell: turned(glowing(weathered(shell, shade))),
        works: turned(glowing(weathered(works, shade))),
        shade,
      };
    });
  }

  /** 1: what is there from the first stage until she has a skin. */
  get skeleton(): BufferGeometry {
    return this.keep('skeleton', () => {
      const geometry = skeleton().finish();
      // Light off the water gets in from below, and so the boards overhead are never quite black.
      const [p, n, c] = ['position', 'normal', 'color'].map(
        (name) => geometry.getAttribute(name).array,
      );
      if (p && n && c)
        for (let i = 0; i < p.length; i += 3)
          if ((n[i + 1] ?? 0) < -0.6 && (p[i + 1] ?? 0) > 1)
            for (let k = 0; k < 3; k++) c[i + k] = (c[i + k] ?? 0) * 2.4;
      return turned(
        glowing(
          weathered(geometry, new Shade([-22, -5, -6], [18, 8, 6], 0.16).fill(geometry), false),
          hooks.map(([x, z]) => [[x, DECK - 0.7, z], 1.3, 5] as const),
        ),
      );
    });
  }
  /** The one screw that she has until the works come aboard. */
  get outrigger(): BufferGeometry {
    return this.keep('outrigger', () => {
      const f = new Slipway();
      outrigger(f, 1);
      const geometry = f.finish();
      return turned(
        glowing(weathered(geometry, new Shade([-22, -5, -6], [-16, 2, 6], 0.13).fill(geometry))),
      );
    });
  }
  /** 2: plating, windows, the sail and the deck. */
  get shell(): BufferGeometry {
    return this.outside.shell;
  }
  get glass(): BufferGeometry {
    return this.keep('glass', () => turned(glazing()));
  }
  /** What the sea stands against while she floats: her windows, and the hollow of her nose. */
  get wetted(): BufferGeometry {
    return this.keep('wetted', () => {
      const f = new Slipway();
      const [, middle] = skin(NOSE, 0);
      f.sheet(0xffffff, 32, 2, (u, v) => {
        const [x, y, z] = skin(NOSE, -u * Math.PI * 2);
        return [x, mixed(y, middle, v), z * (1 - v)];
      });
      const hollow = turned(f.finish());
      const all = joined([this.glass, hollow]);
      hollow.dispose();
      return all;
    });
  }
  /** 3: both screws, lamps, thrusters and the anchor's pipe. */
  get works(): BufferGeometry {
    return this.outside.works;
  }
  /** What moves outside, what can be bolted on, and the bones for what shines. */
  get rig(): Moving {
    return this.both.rig;
  }
  /** What shines outside. It hangs on the bones of `rig`. */
  get lamps(): BufferGeometry {
    return this.both.lamps;
  }
  private get both() {
    return this.keep('rig', () => {
      const rig = riggingOutside();
      rig.limb('hull', 2, [0, 0, 0], () => {});
      rig.limb('fitted', 3, [0, 0, 0], () => {});
      for (const name of FITTINGS)
        rig.limb(
          name,
          name === 'itm_pressure_ribs' || name === 'itm_heavy_plating' ? 2 : 3,
          [0, 0, 0],
          fittings[name],
        );
      const lamps = turned(shining(rig));
      const shade = this.made.has('outside') ? this.outside.shade : null;
      const geometry = rig.finish((one) =>
        glowing(weathered(one, shade ?? new Shade([-22, -5, -6], [18, 8, 6], 0.16).fill(one))),
      );
      return { rig: moving(rig, geometry), lamps };
    });
  }

  /** Bare walls, from her second stage until the rooms are lined, and what stands in for machines. */
  get bare(): { readonly walls: BufferGeometry; readonly early: BufferGeometry } {
    return this.keep('bare', () => {
      const { walls, early } = unfurnished();
      return { walls: turned(walls), early: turned(early) };
    });
  }
  /** 3 and 4: one piece of her inside. */
  room(zone: Zone): Furnished {
    return this.keep(zone, () => {
      const { works, home, rig, moving: geometry } = furnish(zone);
      return { works: turned(works), home: turned(home), moving: moving(rig, geometry) };
    });
  }
  /** Whether that piece has been made already. */
  ready(zone: Zone): boolean {
    return this.made.has(zone);
  }
  /** The faces of the screens on the bridge. Each shows a quarter of one picture. */
  get faces(): BufferGeometry {
    return this.keep('faces', () => turned(screenFaces()));
  }

  /** Makes all that she shows at this stage, in a moment when nobody waits for the next frame. */
  prepare(stages: number): void {
    const wanted: unknown[] = [this.rig, this.lamps];
    if (stages < 2) wanted.push(this.skeleton);
    if (stages < 3) wanted.push(this.outrigger);
    if (stages > 2) wanted.push(this.works);
    if (stages > 1) wanted.push(this.shell, this.glass, this.wetted, this.faces);
    if (stages > 1 && stages < 4) wanted.push(this.bare);
    if (stages > 1) for (const zone of ZONES) wanted.push(this.room(zone));
  }

  /** What each stage brings. */
  stage(name: Stage): readonly BufferGeometry[] {
    switch (name) {
      case 'frame':
        return [this.skeleton, this.outrigger];
      case 'shell':
        return [this.shell, this.glass, this.bare.walls, this.bare.early];
      case 'works':
        return [
          this.works,
          this.rig.geometry,
          this.lamps,
          this.faces,
          ...ZONES.map((zone) => this.room(zone).works),
        ];
      case 'rooms':
        return ZONES.flatMap((zone) => [this.room(zone).home, this.room(zone).moving.geometry]);
    }
  }

  /** The finished ship and the first of her, each as one piece, to be looked at while she is built. */
  get whole(): BufferGeometry {
    return this.keep('whole', () => {
      const { shell, works } = this;
      const rest = atRest(this.rig, ({ name }) => !name.startsWith('itm_'));
      const all = joined([shell, works, rest]);
      rest.dispose();
      return all;
    });
  }
  get frame(): BufferGeometry {
    return this.keep('frame', () => {
      const rest = atRest(this.rig, ({ stage }) => stage < 2);
      const all = joined([this.skeleton, this.outrigger, rest]);
      rest.dispose();
      return all;
    });
  }

  dispose(): void {
    const drop = (value: unknown): void => {
      if (value instanceof BufferGeometry) value.dispose();
      else if (value && typeof value === 'object' && !(value instanceof Shade))
        for (const one of Object.values(value)) drop(one);
    };
    for (const value of this.made.values()) drop(value);
    this.made.clear();
  }
}
export type HorizonParts = Omit<Horizons, 'dispose'>;

let made: Horizons | null = null;
export const horizonParts = (): HorizonParts => (made ??= new Horizons());
/** Lets go of everything. It is made again when it is next asked for. */
export function releaseHorizon(): void {
  made?.dispose();
  made = null;
}
// ------------------------------------------------------------------------------ Light and water

/** Light that leaves her: what carries the lamp, and from there where it is and the way it points. */
export interface Beam {
  readonly limb: string;
  readonly at: Triple;
  readonly way: Triple;
  /** Half its width and its height at the lamp, and what it opens by, for every metre. */
  readonly half: readonly [number, number];
  readonly open: readonly [number, number];
  /** Metres that it reaches at most, and how strong it is. */
  readonly long: number;
  readonly power: number;
  /** Metres across the shine round the lamp itself. */
  readonly halo: number;
}
export const BEAMS: readonly Beam[] = [
  ...HEADLAMPS.slice(0, 2).map(([x, y, z]): Beam => ({
    limb: 'fitted',
    at: [x, y, z - 0.66],
    way: [Math.sign(x) * 0.1, -0.13, -1],
    half: [0.27, 0.27],
    open: [0.24, 0.24],
    long: 42,
    power: 1,
    halo: 3.4,
  })),
  {
    limb: 'searchlight-drum',
    at: [0, 0, -0.18],
    way: [0, 0, -1],
    half: [0.22, 0.22],
    open: [0.085, 0.085],
    long: 64,
    power: 1.15,
    halo: 3,
  },
  ...bars.flatMap((x) =>
    [1, -1].map((side): Beam => {
      const [, y, z] = new Vector3().setFromMatrixPosition(barAt(x)).toArray();
      return {
        limb: 'itm_flood_array',
        at: [side * (z + 0.24), y - 0.05, -x],
        way: [side, -0.42, 0],
        half: [1.05, 0.1],
        open: [0.34, 0.3],
        long: 17,
        power: 0.8,
        halo: 2.2,
      };
    }),
  ),
];

/**
 * Where water runs off her when she comes up: over the edge of her deck and down her sides, down
 * her sail, and over the deck itself. `fall` is how far along that is, how far down from where it
 * started, and how freely it falls there.
 */
export function cascades(): BufferGeometry {
  const [corners, falls, index]: [number[], number[], number[]] = [[], [], []];
  const sheet = (
    long: number,
    high: number,
    at: (i: number, j: number) => readonly [Triple, Triple],
  ) => {
    const first = corners.length / 3;
    for (let i = 0; i <= long; i++)
      for (let j = 0; j <= high; j++) {
        const [corner, fall] = at(i, j);
        corners.push(...place(corner));
        falls.push(...fall);
        if (i === long || j === high) continue;
        const a = first + i * (high + 1) + j;
        index.push(a, a + 1, a + high + 1, a + 1, a + high + 2, a + high + 1);
      }
  };
  for (const side of [1, -1]) {
    sheet(76, 9, (i, j) => {
      const x = mixed(16.6, -19.6, i / 76);
      const edge = x > 11 || x < -15 ? Math.PI / 2 - 0.1 : roundTo(x, 3.3, 1);
      const turn = mixed(edge, girth(-2.6), j / 9);
      const top = skin(x, edge)[1];
      const [a, b, c] = skin(x, turn, 0.05 + 0.02 * j);
      return [
        [a, b, c * side],
        [x + side * 40, top - b + 0.1, Math.min(1, j / 4)],
      ];
    });
    sheet(SAIL_POINTS, 5, (i, j) => {
      const y = mixed(sail.top - 0.05, DECK + 0.04, j / 5);
      const [a, b, c] = sailWall(i, y, -0.05 - 0.02 * j);
      return [
        [a, b, c * side],
        [i * 0.42 + side * 20, sail.top - y + 0.1, 1],
      ];
    });
    sheet(24, 3, (i, j) => [
      [mixed(deck.fore + 0.5, deck.aft - 0.4, i / 24), DECK + 0.04, side * (0.1 + 1.06 * j)],
      [i * 0.92, 0.2 + j * 0.8, 0],
    ]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(corners, 3));
  geometry.setAttribute('fall', new Float32BufferAttribute(falls, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Half her width at the waterline, `x` metres forward of her middle: where foam gathers. */
export const beamAt = (x: number, y = 0): number => halfAt(x, y);
