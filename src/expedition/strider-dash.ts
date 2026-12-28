import { Matrix4 } from 'three';
import type { Vec3 } from '../contracts';
import {
  between,
  block,
  bolt,
  corners,
  fixed,
  hose,
  inset,
  sides,
  strap,
  turned,
} from './fittings';
import { Forge } from './forge';
import { mount } from './manta-mounts';
import {
  accent,
  AISLE,
  amber,
  cloth,
  COLUMN,
  cream,
  deep,
  FLOOR,
  mint,
  pale,
  quilt,
  seal,
  slate,
  steel,
} from './strider-plan';
import { sectionAt } from './strider-skin';

/** Where the driver sits: the console, the seat, the columns and the pedals. */

const HALF = Math.PI / 2;
const shade = 0x364851;
const plate = 0x3d515c;

/** The middle of the screen, which leans back to face the driver, and how large it is. */
export const PANE = mount([1.775, 1.405, 0], [-0.933, 0.359, 0]);
export const PANE_SIZE = [0.415, 0.279] as const;
/** A row of switches along the foot of it, and a board with two dials on either side. */
export const ROW = mount([1.652, 1.222, 0], [-0.62, 0.78, 0]);
export const wing = (side: -1 | 1): Matrix4 =>
  mount([1.712, 1.4, side * 0.39], [-0.8, 0.46, side * -0.36]);
/** The consoles in both corners. */
export const corner = (side: -1 | 1): Matrix4 =>
  mount([1.615, 1.222, side * 0.765], [-0.6, 0.76, side * -0.24]);
/** On a wing, from its middle: the large dial, the small one, and the switch below the large one. */
export const BIG = { x: 0.066, y: 0.034, radius: 0.06 } as const;
export const SMALL = { x: 0.073, y: 0.04, radius: 0.05 } as const;
export const THROWN = { x: 0.066, y: -0.066 } as const;
/** On the row: how far the first of its switches is to the side, and how many there are. */
export const TOGGLES = { first: -0.19, every: 0.076, many: 6 } as const;
/** The small buttons beside a real switch, from the middle of the wing outwards. */
export const BUTTONS = [0.036, 0.073, 0.11] as const;
export const SHELF = [
  [1.655, 1.238],
  [1.72, 1.254],
  [1.82, 1.281],
  [1.95, 1.289],
  [2.12, 1.282],
  [2.28, 1.257],
  [2.4, 1.215],
  [2.5, 1.16],
] as const;
/** Height of the shelf under the windscreen. */
export function shelfAt(x: number): number {
  const i = Math.max(
    1,
    SHELF.findIndex(([at]) => at >= x),
  );
  const [a, b] = [SHELF[i - 1], SHELF[i]];
  if (!a || !b) return 1.3;
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

const shift = (at: Matrix4, x: number, y: number, z = 0) =>
  at.clone().multiply(new Matrix4().makeTranslation(x, y, z));
/** The foot of the real switch on a wing. */
export const switchOn = (side: -1 | 1): Matrix4 =>
  shift(wing(side), side * -THROWN.x, THROWN.y, 0.01);
/** Where the soles are pressed, and the way they lie when nothing is. */
export const PEDAL = [1.47, FLOOR + 0.095, 0.16] as const;

export function dash(f: Forge, g: Forge): void {
  shelf(f);
  body(f);
  binnacle(f, g);
  for (const side of sides) {
    wingOf(f, g, side);
    cornerOf(f, g, side);
    stand(f, side);
  }
  row(f, g);
  seat(f);
}

/** The shelf under the glass, with vents that keep it clear, and what has ended up on it. */
function shelf(f: Forge): void {
  const wide = (x: number) => sectionAt(x).half - 0.04;
  for (const [i, [x, y]] of SHELF.entries()) {
    const next = SHELF[i + 1];
    if (!next) break;
    const [u, v] = next;
    const [a, b] = [wide(x), wide(u)];
    f.quad([x, y, -a], [x, y, a], [u, v, b], [u, v, -b], [0x465760]);
  }
  for (const side of sides) {
    const at = mount([2.18, shelfAt(2.18) + 0.004, side * 0.5], [-0.17, 0.98, 0], [1, 0, 0]);
    fixed(f, at, (p) => {
      inset(p, seal, [0.72, 0.1, 0.012], [0, 0, 0]);
      for (const y of between(-0.032, 0.032, 4))
        p.box(plate, [0.68, 0.008, 0.014], { at: [0, y, 0.007], turn: [0.7, 0, 0], grain: 0 });
    });
  }
  // On the right the chart, held at its corners. Its face is printed.
  fixed(f, CHART, (p) => {
    block(p, 0x9c7f55, [0.36, 0.26, 0.012], [0, 0, 0], 0.004);
    for (const x of sides) block(p, steel, [0.03, 0.022, 0.01], [x * 0.15, 0.118, 0.01], 0.003);
  });
  f.tube(accent, 0.0045, 0.0045, 0.15, 6, {
    at: [1.8, shelfAt(1.8) + 0.028, 0.56],
    turn: [0.1, 0.5, HALF],
    grain: 0,
  });
  // On the left three stones that somebody liked, in a tray with a lip.
  const tray: Vec3 = [1.94, shelfAt(1.94), -0.78];
  fixed(f, mount(tray, [0, 1, 0], [1, 0, 0]), (p) => {
    block(p, 0x9c7f55, [0.32, 0.16, 0.02], [0, 0, 0.012], 0.0056);
    block(p, 0x6f5a3c, [0.28, 0.12, 0.012], [0, 0, 0.018], 0.0031);
  });
  for (const [i, tint] of [0xa8674b, 0x7f9b94, 0xcdb67a].entries())
    f.rock(
      tint,
      0.046 - i * 0.007,
      {
        at: [tray[0] + 0.01 - i * 0.012, tray[1] + 0.045 - i * 0.004, tray[2] - 0.09 + i * 0.088],
        scale: [1, 0.66, 1.2 - i * 0.12],
        turn: [0.1, i * 1.1, 0.06],
        grain: 0,
      },
      2,
    );
}
/** The chart on the shelf. */
export const CHART = mount(
  [1.93, shelfAt(1.93) + 0.022, 0.78],
  [-0.2, 0.98, -0.06],
  [0.96, 0.1, -0.26],
);

/** What stands under the shelf: a wall with room for the driver's legs in its middle. */
function body(f: Forge): void {
  const [near, far, knees] = [1.548, 1.76, 0.44];
  const top = 1.19;
  for (const side of sides) {
    const [a, b] = [side * knees, side * (AISLE + 0.02)];
    const [z, wide] = [(a + b) / 2, Math.abs(b - a)];
    block(f, slate, [0.1, top - FLOOR + 0.04, wide], [near + 0.05, (top + FLOOR) / 2, z], 0.0186);
    f.box(deep, [far - near, top - FLOOR, 0.02], {
      at: [(near + far) / 2, (top + FLOOR) / 2, a],
      grain: 0,
    });
    fixed(f, mount([near, 0.8, z], [-1, 0, 0]), (p) => {
      // A door with a turn-latch in each corner, and slots for the fan behind it.
      block(p, plate, [0.42, 0.56, 0.014], [0, 0, 0.004], 0.0037);
      corners(p, 0.19, 0.258, 0.013, 0.0085);
      for (const y of between(-0.2, -0.06, 6)) inset(p, seal, [0.28, 0.01, 0.008], [0, y, 0.011]);
      inset(p, seal, [0.13, 0.05, 0.01], [0, 0.2, 0.01]);
      block(p, steel, [0.1, 0.014, 0.014], [0, 0.205, 0.018], 0.004);
    });
  }
  // Between it and the hull, over the ends of the worktops.
  for (const side of sides)
    f.box(slate, [0.02, 0.3, 0.34], { at: [near + 0.03, 1.08, side * 1.12], grain: 0 });
  f.box(deep, [0.02, top - FLOOR, 2 * knees], { at: [far, (top + FLOOR) / 2, 0], grain: 0 });
  f.box(shade, [far - near + 0.04, 0.03, 2 * knees], {
    at: [(near + far) / 2 + 0.02, top - 0.01, 0],
    grain: 0,
  });
  // A lip along its edge, padded for whoever is thrown against it.
  for (const [z, wide] of [
    [-0.68, 0.6],
    [0, 0.5],
    [0.68, 0.6],
  ] as const)
    block(f, accent, [0.05, 0.035, wide], [1.572, 1.176, z], 0.0099);
  // A mat with ribs, where heels rest.
  inset(f, seal, [0.44, 0.014, 0.78], [1.5, FLOOR + 0.012, 0]);
  for (const z of between(-0.33, 0.33, 12))
    inset(f, plate, [0.38, 0.008, 0.018], [1.49, FLOOR + 0.021, z]);
  // Cables behind their knees, tied together.
  for (const [i, tint] of [accent, cream, steel, 0x3f7f8a].entries())
    hose(
      f,
      tint,
      [
        [far - 0.02, 1.18, -0.3 + i * 0.03],
        [far - 0.05, 0.98, -0.2 + i * 0.025],
        [far - 0.05, 0.86, 0.02 + i * 0.03],
        [far - 0.04, 1.0, 0.24 + i * 0.02],
        [far - 0.02, 1.18, 0.3 + i * 0.03],
      ],
      0.009,
      12,
      5,
    );
}

/** The hood that keeps the sun off the screen. */
function binnacle(f: Forge, g: Forge): void {
  const [wide, tall] = PANE_SIZE;
  fixed(f, PANE, (p) => {
    block(p, shade, [wide + 0.09, tall + 0.09, 0.12], [0, -0.004, -0.066], 0.0217);
    // A bezel with a step in it, and a bolt in every corner.
    for (const y of sides)
      inset(p, seal, [wide + 0.05, 0.026, 0.024], [0, y * (tall / 2 + 0.011), 0.003]);
    for (const x of sides)
      inset(p, seal, [0.026, tall + 0.05, 0.024], [x * (wide / 2 + 0.011), 0, 0.003]);
    corners(p, wide / 2 + 0.013, tall / 2 + 0.013, 0.017, 0.006);
    // The peak over it, with a soft edge.
    p.panel(
      slate,
      [wide + 0.1, 0.018, 0.13],
      { at: [0, tall / 2 + 0.023, 0.012], turn: [-0.1, 0, 0], grain: 0 },
      0.008,
    );
    p.panel(
      seal,
      [wide + 0.104, 0.026, 0.02],
      { at: [0, tall / 2 + 0.028, 0.076], turn: [-0.1, 0, 0], grain: 0 },
      0.009,
    );
    for (const x of sides)
      inset(p, slate, [0.016, tall + 0.07, 0.085], [x * (wide / 2 + 0.036), 0.006, 0.0]);
  });
  fixed(g, PANE, (p) => {
    p.box(mint, [0.006, 0.006, 0.004], {
      at: [wide / 2 + 0.011, -tall / 2 + 0.03, 0.0165],
      grain: 0,
    });
  });
}

/** Two dials, the switch that the driver really throws, and three small buttons. */
function wingOf(f: Forge, g: Forge, side: -1 | 1): void {
  fixed(f, wing(side), (p) => {
    block(p, shade, [0.33, 0.24, 0.1], [0, 0, -0.054], 0.0186);
    block(p, plate, [0.3, 0.212, 0.012], [0, 0, 0.0], 0.0031);
    corners(p, 0.138, 0.094, 0.006, 0.0055);
    for (const [x, { y, radius }] of [
      [side * -BIG.x, BIG],
      [side * SMALL.x, SMALL],
    ] as const)
      turned(
        p,
        [
          [radius + 0.013, 0.004, seal],
          [radius + 0.011, 0.016, steel],
          [radius + 0.004, 0.02, steel],
          [radius - 0.001, 0.0075, seal],
        ],
        32,
        [x, y, 0],
      );
    // Between two guards, as nobody should lean on it.
    const [x, y] = [side * -THROWN.x, THROWN.y];
    inset(p, seal, [0.07, 0.05, 0.008], [x, y, 0.007]);
    p.tube(steel, 0.0105, 0.0125, 0.008, 12, { at: [x, y, 0.014], turn: [HALF, 0, 0], grain: 0 });
    for (const u of sides)
      block(p, steel, [0.004, 0.044, 0.028], [x + u * 0.028, y, 0.022], 0.0015);
    for (const [i, u] of BUTTONS.entries()) {
      p.tube(seal, 0.0125, 0.0135, 0.006, 14, {
        at: [side * u, -0.05, 0.008],
        turn: [HALF, 0, 0],
        grain: 0,
      });
      p.tube(i === 1 ? cream : i ? 0x7f9b94 : accent, 0.009, 0.0095, 0.01, 14, {
        at: [side * u, -0.05, 0.013],
        turn: [HALF, 0, 0],
        grain: 0,
      });
    }
  });
  fixed(g, wing(side), (p) => {
    p.box(side > 0 ? amber : mint, [0.012, 0.005, 0.004], {
      at: [side * -0.012, THROWN.y, 0.0075],
      grain: 0,
    });
  });
}

/** The row under the screen: switches of all the small things that a rover has. */
function row(f: Forge, g: Forge): void {
  fixed(f, ROW, (p) => {
    block(p, plate, [0.5, 0.088, 0.02], [0, 0, -0.006], 0.005);
    corners(p, 0.236, 0.032, 0.006, 0.005);
    for (let i = 0; i < TOGGLES.many; i++) {
      const x = TOGGLES.first + i * TOGGLES.every;
      inset(p, seal, [0.034, 0.042, 0.008], [x, -0.01, 0.006]);
      // Rockers, some up and some down.
      const up = i === 0 || i === 1 || i === 3;
      block(p, i === 5 ? accent : cream, [0.022, 0.032, 0.012], [x, -0.01, 0.01], 0.003, [
        up ? 0.28 : -0.28,
        0,
        0,
      ]);
    }
  });
  fixed(g, ROW, (p) => {
    for (const i of [0, 1, 3])
      p.box(i === 1 ? amber : mint, [0.01, 0.004, 0.003], {
        at: [TOGGLES.first + i * TOGGLES.every, 0.018, 0.005],
        grain: 0,
      });
  });
}

/** On the left the radio, and on the right the breakers. */
function cornerOf(f: Forge, g: Forge, side: -1 | 1): void {
  const at = corner(side);
  fixed(f, at, (p) => {
    block(p, shade, [0.44, 0.19, 0.12], [0, 0, -0.064], 0.0186);
    block(p, plate, [0.41, 0.162, 0.012], [0, 0, 0], 0.0031);
    corners(p, 0.192, 0.068, 0.006, 0.0055);
    if (side < 0) {
      inset(p, seal, [0.15, 0.12, 0.008], [-0.105, 0, 0.006]);
      for (const y of between(-0.044, 0.044, 6))
        inset(p, slate, [0.13, 0.008, 0.008], [-0.105, y, 0.009]);
      inset(p, seal, [0.12, 0.034, 0.01], [0.055, 0.04, 0.007]);
      for (const [x, r] of [
        [0.022, 0.021],
        [0.088, 0.021],
        [0.15, 0.014],
      ] as const) {
        turned(
          p,
          [
            [r + 0.004, 0.005, seal],
            [r + 0.002, 0.01, seal],
            [r, 0.012, steel],
            [r * 0.92, 0.026, cream],
            [r * 0.8, 0.029, cream],
            [0, 0.029, cream],
          ],
          18,
          [x, -0.022, 0],
        );
        block(p, accent, [0.003, r * 0.8, 0.002], [x, -0.022 + r * 0.45, 0.0295], 0.0008);
      }
    } else {
      for (let i = 0; i < 10; i++) {
        const [x, y] = [-0.16 + (i % 5) * 0.044, i < 5 ? 0.036 : -0.026];
        inset(p, seal, [0.03, 0.04, 0.008], [x, y, 0.006]);
        const out = i === 7;
        block(p, out ? accent : cream, [0.016, 0.018, out ? 0.026 : 0.016], [x, y, 0.012], 0.003);
      }
      // A lid with a pull, for the fuses.
      inset(p, slate, [0.12, 0.12, 0.012], [0.115, 0, 0.006]);
      for (const x of sides)
        for (const y of sides) bolt(p, 0.115 + x * 0.048, y * 0.048, 0.013, 0.005);
      block(p, steel, [0.05, 0.01, 0.012], [0.115, 0, 0.018], 0.003);
    }
  });
  fixed(g, at, (p) => {
    if (side < 0) p.box(0x9ff7e4, [0.1, 0.02, 0.002], { at: [0.055, 0.04, 0.0125], grain: 0 });
    else p.box(amber, [0.01, 0.005, 0.003], { at: [0.028, 0.036, 0.0075], grain: 0 });
  });
}

/** An arm out of the console that carries a column, and the boot that keeps sand out of it. */
function stand(f: Forge, side: -1 | 1): void {
  const [x, y, z] = [COLUMN[0], COLUMN[1], COLUMN[2] * side];
  block(f, slate, [0.2, 0.07, 0.15], [x + 0.045, y - 0.078, z], 0.0186);
  block(f, shade, [0.13, 0.012, 0.12], [x + 0.005, y - 0.04, z], 0.0031);
  fixed(f, mount([x, y - 0.036, z], [0, 1, 0], [1, 0, 0]), (p) => {
    turned(
      p,
      [
        [0.056, 0, seal],
        [0.052, 0.008, seal],
        [0.043, 0.01, seal],
        [0.047, 0.018, seal],
        [0.036, 0.021, seal],
        [0.039, 0.03, seal],
        [0.028, 0.033, seal],
        [0.03, 0.041, seal],
        [0.018, 0.046, seal],
      ],
      20,
    );
  });
}

/** One of the columns on its pivot. A hand closes round it 14 cm up. */
export function column(): Forge {
  const f = new Forge(0);
  f.tube(steel, 0.0125, 0.0155, 0.1, 12, { at: [0, 0.04, 0], grain: 0 });
  const g = new Forge(0);
  // Shaped for a hand, with a ridge between each two fingers.
  turned(
    g,
    [
      [0.014, 0.068, seal],
      [0.027, 0.072, seal],
      [0.0275, 0.08, seal],
      [0.0225, 0.088, seal],
      [0.021, 0.1, seal],
      [0.0228, 0.112, seal],
      [0.021, 0.124, seal],
      [0.0228, 0.137, seal],
      [0.021, 0.15, seal],
      [0.0228, 0.163, seal],
      [0.0215, 0.176, seal],
      [0.0235, 0.19, seal],
      [0.0265, 0.2, slate],
      [0.0255, 0.212, slate],
      [0.018, 0.22, slate],
      [0, 0.222, slate],
    ],
    16,
  );
  // It leans towards whoever holds it.
  f.graft(g, ([x, y, z]) => [x * 1.12 - (z - 0.08) * 0.1, z, -y]);
  f.panel(
    accent,
    [0.024, 0.012, 0.022],
    { at: [-0.022, 0.221, 0], turn: [0, 0, 0.35], grain: 0 },
    0.005,
  );
  block(f, steel, [0.012, 0.03, 0.014], [0.017, 0.188, 0], 0.004);
  return f;
}

/** A pedal under one sole, which is at the origin with the toes along +X. */
export function pedal(): Forge {
  const f = new Forge(0);
  f.panel(steel, [0.25, 0.014, 0.105], { at: [0.01, -0.013, 0], grain: 0 }, 0.006);
  for (const x of between(-0.085, 0.105, 6))
    block(f, seal, [0.02, 0.009, 0.092], [x, -0.0055, 0], 0.003);
  block(f, accent, [0.012, 0.02, 0.1], [0.14, -0.008, 0], 0.004);
  // Its arm goes down to the wall in front.
  hose(
    f,
    slate,
    [
      [0.03, -0.024, 0],
      [0.1, -0.034, 0],
      [0.19, -0.02, 0],
      [0.29, 0.02, 0],
    ],
    0.014,
    8,
    8,
  );
  return f;
}

/** The driver's seat: a shell on a sprung post, with rolls to sit in and a harness. */
function seat(f: Forge): void {
  const lean = 0.14;
  // Rails, a slide and the post, with a coil round it.
  for (const z of sides) {
    block(f, steel, [0.6, 0.02, 0.036], [0.86, FLOOR + 0.02, z * 0.14], 0.005);
    for (const x of sides) bolt3(f, [0.86 + x * 0.27, FLOOR + 0.033, z * 0.14]);
  }
  block(f, slate, [0.36, 0.035, 0.36], [0.87, FLOOR + 0.045, 0], 0.01);
  f.tube(steel, 0.045, 0.045, 0.3, 16, { at: [0.87, FLOOR + 0.2, 0], grain: 0 });
  f.tube(seal, 0.07, 0.09, 0.05, 18, { at: [0.87, FLOOR + 0.08, 0], grain: 0 });
  const coil = Array.from({ length: 37 }, (_, i): Vec3 => {
    const a = (i / 9) * Math.PI * 2;
    return [0.87 + 0.075 * Math.cos(a), FLOOR + 0.1 + 0.2 * (i / 36), 0.075 * Math.sin(a)];
  });
  hose(f, accent, coil, 0.0105, 36, 4);
  // The pan, with a lever to slide it.
  block(f, seal, [0.52, 0.08, 0.5], [0.88, FLOOR + 0.35, 0], 0.026);
  inset(f, slate, [0.3, 0.04, 0.3], [0.87, FLOOR + 0.3, 0]);
  hose(
    f,
    steel,
    [
      [0.95, FLOOR + 0.3, 0.12],
      [1.1, FLOOR + 0.3, 0.2],
      [1.16, FLOOR + 0.33, 0.24],
    ],
    0.008,
    6,
    6,
  );
  block(f, accent, [0.07, 0.022, 0.022], [1.18, FLOOR + 0.338, 0.248], 0.007, [0, 0, 0.3]);
  for (const x of between(0.77, 1.08, 4))
    f.panel(
      quilt,
      [0.098, 0.075, 0.33],
      { at: [x, FLOOR + 0.425 + (x - 0.9) * 0.08, 0], turn: [0, 0, 0.08], tip: 0x527a90, grain: 0 },
      0.032,
    );
  for (const z of sides)
    f.panel(
      cloth,
      [0.46, 0.105, 0.1],
      { at: [0.9, FLOOR + 0.435, z * 0.205], turn: [0, 0, 0.08], tip: 0x416578, grain: 0 },
      0.042,
    );
  const back = mount([0.69, 1.24, 0], [Math.cos(lean), Math.sin(lean), 0]);
  fixed(f, back, (p) => {
    p.panel(seal, [0.48, 0.74, 0.08], { at: [0, 0, -0.045], grain: 0 }, 0.036);
    for (const y of between(-0.24, 0.27, 6))
      p.panel(quilt, [0.29, 0.1, 0.06], { at: [0, y, 0.018], grain: 0 }, 0.028);
    for (const x of sides) {
      p.panel(cloth, [0.09, 0.6, 0.11], { at: [x * 0.192, -0.02, 0.018], grain: 0 }, 0.042);
      p.panel(
        cloth,
        [0.1, 0.16, 0.08],
        { at: [x * 0.15, 0.3, 0.012], turn: [0, 0, x * 0.5], grain: 0 },
        0.034,
      );
      p.tube(steel, 0.009, 0.009, 0.14, 8, { at: [x * 0.07, 0.41, -0.035], grain: 0 });
    }
    p.panel(cloth, [0.27, 0.17, 0.1], { at: [0, 0.53, -0.022], grain: 0 }, 0.042);
    p.panel(quilt, [0.2, 0.11, 0.03], { at: [0, 0.53, 0.03], grain: 0 }, 0.013);
    // From behind: ribs, a bar to hold on to, and a pouch with a book in it.
    for (const x of [-0.17, 0.17]) block(p, slate, [0.034, 0.6, 0.02], [x, 0, -0.09], 0.006);
    hose(
      p,
      steel,
      [
        [-0.17, 0.3, -0.09],
        [-0.165, 0.33, -0.135],
        [0, 0.335, -0.145],
        [0.165, 0.33, -0.135],
        [0.17, 0.3, -0.09],
      ],
      0.011,
      16,
      7,
    );
    block(p, 0x7d4634, [0.14, 0.2, 0.025], [0.02, 0.04, -0.105], 0.004, [0, 0, 0.05]);
    block(p, pale, [0.13, 0.19, 0.018], [0.022, 0.045, -0.105], 0.003, [0, 0, 0.05]);
    p.panel(cloth, [0.28, 0.24, 0.045], { at: [0, -0.1, -0.106], grain: 0 }, 0.018);
    p.panel(quilt, [0.285, 0.03, 0.052], { at: [0, 0.015, -0.106], grain: 0 }, 0.012);
    for (const x of [-0.1, 0.1]) bolt(p, x, -0.02, -0.129, 0.008);
  });
  for (const side of sides) {
    const z = side * 0.09;
    const over: Vec3 = [0.6, 1.634, z];
    strap(f, accent, [[0.548, 1.45, z], [0.545, 1.6, z], over], 0.042, [-1, 1, 0]);
    strap(
      f,
      accent,
      [
        over,
        [0.685, 1.6, side * 0.1],
        [0.757, 1.36, side * 0.13],
        [0.8, 1.06, side * 0.2],
        [0.83, 0.93, side * 0.262],
      ],
      0.042,
      [1, 1, 0],
    );
    block(f, steel, [0.016, 0.05, 0.05], [0.835, 0.925, side * 0.27], 0.004);
    strap(
      f,
      accent,
      [
        [0.8, 0.88, side * 0.262],
        [0.95, 0.905, side * 0.255],
        [1.04, 0.9, side * 0.262],
        [1.08, 0.8, side * 0.272],
      ],
      0.042,
    );
    block(f, steel, [0.034, 0.05, 0.016], [1.083, 0.77, side * 0.274], 0.004);
    // Rests for the elbows, that fold up.
    f.tube(seal, 0.026, 0.026, 0.04, 14, {
      at: [0.72, 1.12, side * 0.28],
      turn: [HALF, 0, 0],
      grain: 0,
    });
    f.panel(
      cloth,
      [0.36, 0.045, 0.075],
      { at: [0.88, 1.13, side * 0.31], tip: 0x416578, grain: 0 },
      0.02,
    );
    block(f, slate, [0.33, 0.016, 0.05], [0.88, 1.102, side * 0.31], 0.005);
  }
}
const bolt3 = (f: Forge, at: Vec3) => f.tube(0x74848c, 0.007, 0.009, 0.008, 6, { at, grain: 0 });
