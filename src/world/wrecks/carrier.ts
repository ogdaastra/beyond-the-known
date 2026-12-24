import type { Vec3 } from '../../contracts';
import { tone, type Mason } from '../city/mason';
import { beams, buildShell, buildStem, cold, metal, railLights, shell, type Shell } from './hull';
import { carrier, parted, SUNK } from './plan';
import { bar, block8, frame, inside, ring, slab, strip, type Frame } from './shape';

const { cos, PI, sin } = Math;
const plates = [cold.mass, cold.face, 0x33505f, 0x2a3f4e] as const;
const courses = [0.2, 0.4, 0.56, 0.7, 0.84, 1] as const;

const whole: Shell = {
  lines: carrier.lines,
  bay: 3.25,
  courses,
  thick: 0.2,
  colours: plates,
  trim: metal,
  // One long opening on the side towards the shelf, and a few plates that slipped by themselves.
  gone: ['p:3:4', 'p:4:3', 'p:4:4', 'p:5:4', 'p:5:6', 's:4:6', 's:5:1', 's:3:2'],
};

/** Part of a ring of stone, on its side: what one course of a pylon is laid from. */
function voussoir(m: Mason, f: Frame, radius: number, colour: number, light: number) {
  const [deep, high, span, parts] = [1.15, 0.42, PI / 4, 4];
  const cut = (i: number): Vec3[] => {
    const a = -span / 2 + (span * i) / parts;
    const at = (r: number, h: number) => f(r * cos(a) - radius + deep / 2, h, r * sin(a));
    return [at(radius - deep, -high), at(radius, -high), at(radius, high), at(radius - deep, high)];
  };
  for (let i = 0; i < parts; i++) block8(m, [cut(i), cut(i + 1)], colour, { light });
}

/** Two bearers and four posts, with `high` stones on them. */
function cradle(m: Mason, f: Frame, u: number, high: number, turn = 0) {
  const own = inside(f, { at: [u, SUNK + 0.1, 0], turn });
  for (const v of [-1.25, 1.25]) {
    slab(m, own, [0, 0.05, v], [1.05, 0.26, 0.2], metal[1], { bevel: 0.05 });
    for (const s of [-1, 1])
      bar(m, own, [s * 0.98, 0, v], [s * 1.04, high ? 2.9 : 2.7, v], [0.16, 0.16], tone.alloy);
  }
  for (let i = 0; i < high; i++)
    voussoir(
      m,
      inside(own, { at: [0, 0.75 + i * 0.88, 0], turn: 0 }),
      5,
      plates[(i + 1) % 3] ?? cold.mass,
      1.05 + i * 0.05,
    );
}

/** A short round neck in the floor, open, with its handle tied back. */
export function valve(m: Mason, f: Frame, [u, h, v]: Vec3, size: number, toRib: number) {
  ring(m, f, [u, h, v], 0.42 * size, 0.2 * size, tone.alloy, { sides: 10 });
  ring(m, f, [u, h - 0.24 * size, v], 0.47 * size, 0.3 * size, cold.dark, { sides: 10 });
  slab(m, f, [u, h - 0.2 * size, v], [0.3 * size, 0.02, 0.3 * size], 0x070b0e, { loose: true });
  // The lid stands on its hinge, and the handle leans to the side of the hull.
  const lid = inside(f, { at: [u, h + 0.1 * size, v - toRib * 0.5 * size], turn: 0, roll: 0 });
  slab(m, lid, [0, 0.42 * size, 0], [0.42 * size, 0.42 * size, 0.05 * size], metal[1], {
    bevel: 0.02 * size,
    loose: true,
  });
  const [low, tip]: [Vec3, Vec3] = [
    [u + 0.5 * size, h, v],
    [u + 0.62 * size, h + 1.15 * size, v + toRib * 0.5 * size],
  ];
  bar(m, f, low, tip, [0.09 * size, 0.09 * size], tone.bright, { loose: true });
  slab(m, f, tip, [0.07 * size, 0.09 * size, 0.07 * size], tone.bone, { loose: true });
  bar(
    m,
    f,
    [tip[0], tip[1] - 0.12 * size, tip[2]],
    [tip[0], tip[1] - 0.05 * size, tip[2] + toRib * 0.75 * size],
    [0.03 * size, 0.03 * size],
    tone.bright,
    { loose: true },
  );
}

/** Where the six valves are, along and across. */
const valves = [-11.4, -1.6, 17.9].flatMap((u) => [-1, 1].map((side) => [u, side] as const));
/** Next to the shell, wherever the hull is that wide at the level of the sand. */
const beside = ({ lines }: Shell, u: number, h: number, size: number) => {
  let t = 0.1;
  while (t < 1 && shell(lines, u, t)[1] < h) t += 0.02;
  return shell(lines, u, t)[2] - 0.75 - size * 0.55;
};

/** Seen from a long way off: two frames over the hold, with a rail and what ran along it. */
function gantry(m: Mason, f: Frame) {
  const top = 12.2;
  const at = [-9.75, 9.75] as const;
  for (const u of at) {
    const [, y, z] = shell(carrier.lines, u, 1);
    for (const side of [-1, 1]) {
      bar(m, f, [u, y, side * z], [u, top, side * 0.9], [0.42, 0.6], cold.dark, { up: [1, 0, 0] });
      slab(m, f, [u, y + 0.15, side * z], [0.62, 0.42, 0.5], tone.alloy, { bevel: 0.1 });
      // A brace along the rail.
      const lean = u < 0 ? 1 : -1;
      const [, yb, zb] = shell(carrier.lines, u + lean * 3.25, 1);
      bar(
        m,
        f,
        [u + lean * 3.25, yb, side * zb],
        [u, y + (top - y) * 0.52, side * (z + (0.9 - z) * 0.52)],
        [0.2, 0.24],
        metal[1],
      );
    }
    slab(m, f, [u, top, 0], [0.4, 0.34, 1.35], tone.alloy, { bevel: 0.1 });
  }
  for (const v of [-0.42, 0.42])
    bar(m, f, [at[0] - 1.3, top + 0.5, v], [at[1] + 1.3, top + 0.5, v], [0.22, 0.36], cold.dark);
  // The carriage has been run to the end and pinned, with its sling folded up under it.
  const u = -6.3;
  slab(m, f, [u, top + 0.86, 0], [0.8, 0.2, 0.8], tone.alloy, { bevel: 0.06 });
  slab(m, f, [u, top + 0.1, 0], [0.32, 0.55, 0.16], cold.dark, { bevel: 0.05 });
  for (const v of [-0.3, 0.3]) {
    ring(m, f, [u, top - 0.95, v], 0.46, 0.08, tone.bright, {
      plane: 'uh',
      sides: 10,
      loose: true,
    });
    bar(m, f, [u, top - 0.4, v * 0.4], [u, top - 0.52, v], [0.08, 0.08], tone.bright, {
      loose: true,
    });
  }
}

/** A raised floor in the stern, under a hood, with a seat for one and a slab to steer by. */
function helm(m: Mason, lights: Mason, f: Frame) {
  const h = 3.4;
  const [back, front] = [-20.4, -15.4];
  const wide = (u: number) => shell(carrier.lines, u, 0.62)[2] - 0.62;
  // Long stones laid across, each cut to the hull.
  for (let i = 0; i < 6; i++) {
    const [a, b] = [back + ((front - back) * i) / 6 + 0.03, back + ((front - back) * (i + 1)) / 6];
    const end = (u: number) => [
      f(u, h - 0.24, -wide(u)),
      f(u, h - 0.24, wide(u)),
      f(u, h, wide(u)),
      f(u, h, -wide(u)),
    ];
    block8(m, [end(a), end(b)], i % 2 ? cold.face : cold.worn, { light: 0.95 + (i % 3) * 0.06 });
  }
  slab(m, f, [front + 0.1, h - 0.2, 0], [0.16, 0.34, wide(front)], tone.alloy, { bevel: 0.05 });
  // Steps down into the hold.
  for (let i = 0; i < 4; i++)
    slab(m, f, [front + 0.55 + i * 0.62, h - 0.5 - i * 0.5, 0], [0.34, 0.12, 1.1], cold.worn, {
      bevel: 0.04,
    });
  for (const v of [-1.05, 1.05])
    bar(m, f, [front + 0.15, h - 0.4, v], [front + 2.75, h - 2.5, v], [0.14, 0.3], metal[1]);
  // The hood: three ribs, and stone between them.
  const arch = (u: number, r: number) =>
    Array.from({ length: 9 }, (_, i): Vec3 => {
      const a = (i / 8) * PI;
      return [u, h + 0.9 + sin(a) * r * 0.86, -cos(a) * r];
    });
  const ribs = [-20.2, -18.6, -17] as const;
  const r = 2.5;
  ribs.forEach((u, k) => {
    const line: Vec3[] = [[u, h - 0.1, -r], ...arch(u, r), [u, h - 0.1, r]];
    strip(m, f, line, [0.3, 0.26], metal[k % 2] ?? tone.alloy, { up: [1, 0, 0] });
    const next = ribs[k + 1];
    if (next === undefined) return;
    const [one, two] = [arch(u + 0.17, r + 0.1), arch(next - 0.17, r + 0.1)];
    for (let i = 0; i < 8; i++) {
      // One stone of the hood is missing, and lies on the floor behind the seat.
      if (k === 0 && i === 2) continue;
      const [a, b, c, d] = [one[i], one[i + 1], two[i + 1], two[i]];
      if (!a || !b || !c || !d) continue;
      const down = (p: Vec3): Vec3 => [p[0], h + 0.9 + (p[1] - h - 0.9) * 0.93, p[2] * 0.93];
      block8(
        m,
        [[a, b, c, d].map((p) => f(...p)), [a, b, c, d].map((p) => f(...down(p)))],
        plates[(i + k) % 4] ?? cold.mass,
        { light: 1.04 },
      );
    }
  });
  slab(
    m,
    inside(f, { at: [-19.7, h + 0.1, -1.3], turn: 0.5, roll: 0.1 }),
    [0, 0, 0],
    [0.62, 0.09, 0.45],
    cold.mass,
  );
  // The seat, with its strap folded over it.
  const seat = -18.3;
  slab(m, f, [seat, h + 0.24, 0], [0.4, 0.24, 0.44], tone.pale, { bevel: 0.05 });
  slab(m, f, [seat - 0.36, h + 0.8, 0], [0.08, 0.42, 0.42], tone.pale, { bevel: 0.04 });
  slab(m, f, [seat + 0.04, h + 0.5, 0], [0.07, 0.018, 0.45], tone.bright, { loose: true });
  slab(m, f, [seat + 0.18, h + 0.5, 0.04], [0.07, 0.018, 0.4], tone.bright, { loose: true });
  // What it was steered by: a slab with one groove across it.
  const table = -16.95;
  slab(m, f, [table, h + 0.36, 0], [0.22, 0.36, 0.3], cold.dark, { bevel: 0.05 });
  const face = inside(f, { at: [table, h + 0.84, 0], turn: 0, pitch: 0.42 });
  slab(m, face, [0, 0, 0], [0.42, 0.07, 0.95], cold.worn, { bevel: 0.035 });
  const groove = Array.from({ length: 13 }, (_, i): Vec3 => {
    const t = i / 12;
    return [0.2 * sin(t * 9) * (1 - t * 0.75), 0.078, -0.78 + t * 1.42];
  });
  strip(m, face, groove, [0.045, 0.012], tone.bright, { loose: true });
  slab(m, face, [0, 0.085, 0.7], [0.16, 0.015, 0.02], tone.bone, { loose: true });
  for (const v of [-2.36, 2.36])
    slab(lights, f, [-17, h + 0.55, v * 0.93], [0.05, 0.3, 0.03], 0xb6c78e, { loose: true });
}

/** Plates that came off, where they came down: along, across, level over the sand, and how they lie. */
const fallen: readonly (readonly [
  u: number,
  v: number,
  h: number,
  long: number,
  turn: number,
  roll: number,
  pitch: number,
])[] = [
  [0.4, -8.3, 0.18, 2.9, 0.05, -0.16, 0.02],
  [2.2, -9.6, 0.22, 2.7, 0.22, -0.1, -0.03],
  [-3.4, -8.7, 0.05, 3, -0.08, 0.09, 0.05],
  [5.7, -7.9, 0.62, 2.8, 0.03, -0.9, 0.02],
  [13.6, -7.6, 0.16, 2.6, -0.14, -0.2, 0],
  [12.4, 7.4, 0.5, 2.7, 0.06, 0.82, 0.03],
  [-16.6, 6.9, 0.35, 2.8, 0.1, 0.24, 0.02],
  [-10.2, 8.4, 0.34, 2.9, -0.2, 0.12, -0.02],
];

export function buildCarrier(m: Mason, lights: Mason): void {
  const f = frame(carrier);
  const [x, , z] = carrier.at;
  m.within([x, z], () => {
    lights.within([x, z], () => {
      m.mark('expanse_laid_up_hull');
      buildShell(m, f, whole);
      railLights(lights, f, whole);
      buildStem(m, lights, f, whole, 1);
      buildStem(m, lights, f, whole, -1);
      beams(m, f, whole, [-13, -6.5, 6.5, 13, 19.5], 0.55);
      gantry(m, f);
      m.mark('expanse_single_helm');
      helm(m, lights, f);
      m.mark('expanse_curved_cargo');
      cradle(m, f, 13.4, 3, PI);
      cradle(m, f, 8.4, 3, PI);
      cradle(m, f, 3.4, 2, PI);
      cradle(m, f, -4.9, 0, PI);
      m.mark('expanse_tied_valves');
      for (const [u, side] of valves) {
        const h = SUNK + 0.32;
        valve(m, f, [u, h, side * beside(whole, u, h, 1)], 1, side);
      }
      m.mark('expanse_laid_up_hull');
      fallen.forEach(([u, v, h, long, turn, roll, pitch], i) => {
        slab(
          m,
          inside(f, { at: [u, SUNK + h, v], turn, roll, pitch }),
          [0, 0, 0],
          [long, 0.1, 0.72],
          plates[i % 4] ?? cold.mass,
          { light: 1.05 },
        );
      });
    });
  });
}

const sister = (from: number, to: number, gone: readonly string[]): Shell => ({
  lines: parted.lines,
  from,
  to,
  bay: 2.7,
  courses,
  thick: 0.18,
  colours: plates,
  trim: metal,
  gone,
});

/** The same kind of hull, in two halves that were once one. */
export function buildParted(m: Mason, lights: Mason): void {
  const { half } = parted.lines;
  const { cut, halves } = parted;
  m.mark('fracture_parted_hull');
  const stern = sister(-half, cut, ['s:4:2', 's:5:2', 'p:5:1']);
  const bow = sister(cut, half, ['p:4:5', 's:5:5']);
  for (const [i, hull] of [stern, bow].entries()) {
    const berth = halves[i];
    if (!berth) continue;
    const f = frame(berth);
    m.within([berth.at[0], berth.at[2]], () => {
      lights.within([berth.at[0], berth.at[2]], () => {
        buildShell(m, f, hull);
        railLights(lights, f, hull);
        buildStem(m, lights, f, hull, i ? 1 : -1);
        beams(m, f, hull, i ? [5.4, 10.8] : [-10.8, -5.4], 0.45);
        // The beam that the line went through. Both of its ends are as bright as a mirror.
        const [, y, z] = shell(parted.lines, cut, 1);
        const s = i ? 1 : -1;
        for (const v of [-0.45, 0.45])
          bar(m, f, [cut, y - 0.4, v * z], [cut + s * 4.2, y - 0.4, v * z], [0.3, 0.34], cold.dark);
        slab(m, f, [cut + s * 4.2, y - 0.4, 0], [0.18, 0.24, z - 0.2], metal[1], { bevel: 0.04 });
        bar(m, f, [cut, 0.62, 0], [cut + s * 9, 0.62, 0], [0.7, 0.36], tone.alloy);
        slab(m, f, [cut + s * 0.012, 0.62, 0], [0.012, 0.17, 0.34], tone.bone, { loose: true });
        for (const side of [-1, 1])
          for (const u of i ? [6.6] : [-4, -9.6])
            valve(m, f, [u, 1.1, side * beside(hull, u, 1.1, 0.8)], 0.8, side);
      });
    });
  }
}
