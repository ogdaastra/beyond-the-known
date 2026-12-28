import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  type Matrix4,
  Vector3,
} from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';
import {
  COMPASS,
  DIALS,
  HOOD,
  KEY,
  KEYS,
  mount,
  onShelf,
  plateOf,
  PRESSED,
  SHELF,
  TOGGLES,
} from './manta-mounts';

/** The room that there is, as the model of the hull makes it. */
export interface CabinShape {
  /** Half the width between the linings at a height. */
  readonly wall: (x: number, y: number) => number;
  /** The closed deck behind the seat, under the glass. */
  readonly deck: (x: number, z: number) => number;
  /** The glass, from the rim at 0 over the top to the other rim at 1. */
  readonly canopy: (x: number, across: number) => Vec3;
}

const cream = 0xd9d0b8;
const accent = 0xf47736;
const slate = 0x39505c;
const deep = 0x26363f;
const seal = 0x17222d;
const steel = 0x8b9aa2;
/** Bolts have dulled in the sea. */
const iron = 0x74848c;
const cloth = 0x345368;
const quilt = 0x44687e;
const amber = 0xffb35c;
const mint = 0x6fe8d2;

const sides = [-1, 1] as const;
const between = (from: number, to: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * i) / Math.max(1, count - 1));

/** Builds something flat on its back and fixes it to a mount. */
function fixed(f: Forge, at: Matrix4, build: (g: Forge) => void): void {
  const g = new Forge(0);
  build(g);
  const p = new Vector3();
  f.graft(g, (point) =>
    p
      .set(...point)
      .applyMatrix4(at)
      .toArray(),
  );
}

/** A pipe or a cable that bends through some points. */
function hose(
  f: Forge,
  tint: number,
  points: readonly Vec3[],
  radius: number,
  rows = 14,
  round = 6,
) {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    false,
    'centripetal',
  );
  const { normals, binormals } = curve.computeFrenetFrames(rows, false);
  const middles = curve.getSpacedPoints(rows);
  const p = new Vector3();
  const none = new Vector3();
  const at = (row: number, side: number): Vec3 => {
    const turn = (side / round) * Math.PI * 2;
    return p
      .copy(middles[row] ?? none)
      .addScaledVector(normals[row] ?? none, radius * Math.cos(turn))
      .addScaledVector(binormals[row] ?? none, radius * Math.sin(turn))
      .toArray();
  };
  for (let row = 0; row < rows; row++)
    for (let side = 0; side < round; side++)
      f.quad(at(row, side), at(row, side + 1), at(row + 1, side + 1), at(row + 1, side), [tint]);
}

/** Webbing that bends over some points, `wide` from edge to edge. `face` is where its top looks. */
function strap(
  f: Forge,
  tint: number,
  points: readonly Vec3[],
  wide: number,
  face: Vec3 = [0.5, 1, 0],
  thick = 0.005,
): void {
  const curve = new CatmullRomCurve3(
    points.map((point) => new Vector3(...point)),
    false,
    'centripetal',
  );
  const rows = points.length * 3;
  const edges = Array.from({ length: rows + 1 }, (_, row): readonly Vec3[] => {
    const middle = curve.getPointAt(row / rows);
    const run = curve.getTangentAt(row / rows);
    const across = new Vector3(...face).cross(run).normalize();
    const top = run.clone().cross(across).multiplyScalar(thick);
    across.multiplyScalar(wide / 2);
    const [one, two] = [middle.clone().sub(across), middle.clone().add(across)];
    return [one, two, two.clone().add(top), one.clone().add(top)].map((point) => point.toArray());
  });
  for (let row = 0; row < rows; row++)
    for (const side of [1, 2, 3]) {
      const [a, b] = [edges[row], edges[row + 1]];
      const [p, q, r, s] = [a?.[side], a?.[(side + 1) % 4], b?.[(side + 1) % 4], b?.[side]];
      if (p && q && r && s) f.quad(p, q, r, s, [tint]);
    }
}

/**
 * A box whose edges are cut off, which catch the light. It takes less than half the triangles of a
 * rounded one.
 */
function block(f: Forge, tint: number, size: Vec3, at: Vec3, cut: number, turn?: Vec3): void {
  const half = size.map((length) => length / 2);
  const corners: number[] = [];
  const spot = (signs: Vec3, long: number): Vec3 => {
    const [x, y, z] = signs.map((sign, i) => sign * ((half[i] ?? 0) - (i === long ? 0 : cut)));
    return [x ?? 0, y ?? 0, z ?? 0];
  };
  const face = (points: readonly Vec3[]) => {
    const [a, b, c] = points.map((point) => new Vector3(...point));
    if (!a || !b || !c) return;
    const out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.add(b).add(c)) > 0;
    for (let i = 1; i + 1 < points.length; i++)
      for (const k of out ? [0, i, i + 1] : [0, i + 1, i]) corners.push(...(points[k] ?? []));
  };
  for (const axis of [0, 1, 2]) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const signs = (a: number, b: number, c: number): Vec3 => {
      const out: [number, number, number] = [0, 0, 0];
      out[axis] = a;
      out[u] = b;
      out[v] = c;
      return out;
    };
    for (const a of sides) {
      const flat = [signs(a, -1, -1), signs(a, 1, -1), signs(a, 1, 1), signs(a, -1, 1)];
      face(flat.map((corner) => spot(corner, axis)));
      for (const b of sides) {
        const [one, two] = [signs(-1, a, b), signs(1, a, b)];
        face([spot(one, u), spot(two, u), spot(two, v), spot(one, v)]);
        if (axis === 0) for (const x of sides) face([0, 1, 2].map((i) => spot([x, a, b], i)));
      }
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(corners, 3));
  f.part(shape, tint, { at, grain: 0, ...(turn && { turn }) });
}

/** Head of a bolt, on a mount that faces the way that it does. */
const bolt = (g: Forge, x: number, y: number, z: number, radius = 0.0055, tint = iron) =>
  g.tube(tint, radius * 0.8, radius, 0.006, 6, { at: [x, y, z], turn: [1.571, 0, 0], grain: 0 });
const corners = (g: Forge, wide: number, tall: number, z: number, radius = 0.006) => {
  for (const x of sides) for (const y of sides) bolt(g, x * wide, y * tall, z, radius);
};

function keycap(p: Forge, i: number, at: Vec3): void {
  block(p, i === 6 ? accent : i === 3 ? steel : cream, [0.044, 0.024, 0.014], at, 0.004);
}
/** One of the keys that go down, on its own pivot. */
export const keyOf = (action: keyof typeof PRESSED): Forge => {
  const f = new Forge(0);
  keycap(f, PRESSED[action], [0, 0, 0]);
  return f;
};

/**
 * Everything in the cabin that is not its lining, its console or its seat. `f` is what is lit and
 * `g` what shines. All of it goes into the batches of the cabin, so it adds nothing to draw.
 */
export function fitOut(f: Forge, g: Forge, shape: CabinShape): void {
  dash(f);
  for (const side of sides) shelf(f, g, side);
  port(f);
  starboard(f, g);
  walls(f, shape);
  floor(f, shape);
  seat(f);
  stern(f, shape);
  overhead(f, g, shape);
  aft(f, shape);
}

/** Round the screen: its bezel, a row of keys at its foot, vents in the hood and the compass. */
function dash(f: Forge): void {
  const pane = mount([0.7285, 0.198, 0], [-0.814, 0.581, 0]);
  fixed(f, pane, (p) => {
    for (const y of sides) p.box(steel, [0.436, 0.007, 0.012], { at: [0, y * 0.139, 0], grain: 0 });
    for (const x of sides) {
      p.box(steel, [0.007, 0.285, 0.012], { at: [x * 0.215, 0, 0], grain: 0 });
      for (const y of [-0.12, 0, 0.12]) bolt(p, x * 0.253, y, 0.032);
      // A bar on either side to pull the whole unit out by.
      block(p, seal, [0.014, 0.1, 0.016], [x * 0.253, 0.06, 0.044], 0.004);
      for (const y of [0.02, 0.1])
        p.box(seal, [0.012, 0.012, 0.02], { at: [x * 0.253, y, 0.034], grain: 0 });
    }
  });
  fixed(f, KEYS, (p) => {
    block(p, seal, [0.46, 0.058, 0.04], [0, 0, -0.012], 0.0096);
    // Those that a pilot presses are drawn apart.
    for (let i = 0; i < 7; i++)
      if (i !== PRESSED.scan && i !== PRESSED.quiet)
        keycap(p, i, [KEY.first + i * KEY.every, KEY.y, KEY.z]);
  });

  // The hood blows warm air at the glass, or that would mist over.
  fixed(f, HOOD, (p) => {
    for (const x of sides) {
      block(p, deep, [0.25, 0.09, 0.008], [x * 0.2, 0.115, 0.002], 0.0024);
      for (const y of between(0.082, 0.148, 5))
        p.box(slate, [0.225, 0.006, 0.012], {
          at: [x * 0.2, y, 0.007],
          turn: [0.7, 0, 0],
          grain: 0,
        });
      // Its lid, held by four bolts.
      block(p, slate, [0.19, 0.13, 0.008], [x * 0.225, -0.05, 0.002], 0.0024);
      for (const u of sides)
        for (const v of sides) bolt(p, x * 0.225 + u * 0.082, -0.05 + v * 0.052, 0.008);
    }
    // A switch on each lid, between two guards.
    for (const [x, y] of Object.values(TOGGLES)) {
      block(p, seal, [0.066, 0.056, 0.01], [x, y, 0.008], 0.003);
      p.tube(steel, 0.0105, 0.0125, 0.01, 10, { at: [x, y, 0.016], turn: [1.571, 0, 0], grain: 0 });
      for (const u of sides)
        p.box(steel, [0.004, 0.046, 0.026], { at: [x + u * 0.026, y, 0.02], grain: 0 });
    }
  });
  for (const at of Object.values(TOGGLES))
    fixed(f, plateOf(at), (p) => {
      block(p, seal, [0.06, 0.017, 0.016], [0, 0, 0.0025], 0.003);
    });
  // The bowl of the compass. Its card is in there by itself, because that stays level.
  const [x, y] = COMPASS.at;
  f.tube(seal, 0.034, 0.046, 0.016, 16, { at: [x, y - 0.03, 0], grain: 0 });
  f.hoop(steel, COMPASS.bowl, 0.0035, 20, { at: [x, y - 0.018, 0], turn: [1.571, 0, 0], grain: 0 });
  f.tube(deep, 0.03, 0.033, 0.008, 16, { at: [x, y - 0.021, 0], grain: 0 });
  f.box(accent, [0.002, 0.03, 0.002], { at: [x - 0.0315, y - 0.003, 0], grain: 0 });

  for (const side of sides) {
    // An arm from the console carries each column, in a gaiter that keeps the water out of it.
    const foot: Vec3 = [0.62, 0.135, side * 0.33];
    hose(
      f,
      slate,
      [foot, [0.625, 0.06, side * 0.325], [0.7, -0.02, side * 0.26], [0.84, -0.05, side * 0.13]],
      0.026,
      10,
      8,
    );
    for (const [i, radius] of [0.05, 0.045, 0.039].entries())
      f.tube(seal, radius, radius * 0.86, 0.017, 14, {
        at: [foot[0], 0.172 - i * 0.017, foot[2]],
        grain: 0,
      });
    f.hoop(steel, 0.03, 0.005, 14, { at: [...foot], turn: [1.571, 0, 0], grain: 0 });
    hose(
      f,
      accent,
      [
        [0.66, 0.12, side * 0.34],
        [0.71, 0.02, side * 0.335],
        [0.82, 0.03, side * 0.27],
        [0.9, 0.06, side * 0.14],
      ],
      0.006,
      10,
      5,
    );
    // Cables out of the back of the console, down into the nose.
    for (const [i, tint] of [steel, accent, cream].entries())
      hose(
        f,
        tint,
        [
          [1.18, 0.06 - i * 0.03, side * (0.06 + i * 0.03)],
          [1.27, 0.04 - i * 0.03, side * (0.12 + i * 0.04)],
          [1.27, -0.12, side * (0.2 + i * 0.05)],
          [1.12, -0.3, side * (0.26 + i * 0.05)],
        ],
        0.009,
        10,
        5,
      );
  }
}

/** What both shelves have: two dials, a switch panel with its lamps, and a rail to hold. */
function shelf(f: Forge, g: Forge, side: -1 | 1): void {
  const long = SHELF.fore - SHELF.aft;
  block(
    f,
    slate,
    [long, SHELF.thick, SHELF.wide],
    [(SHELF.fore + SHELF.aft) / 2, SHELF.y, side * SHELF.z],
    0.02,
    [side * -0.22, 0, 0],
  );
  // Two drawers under its edge, with a strip of steel where knees rub along it.
  const edge = (x: number) =>
    mount([x, SHELF.y + 0.022, side * (SHELF.z - 0.0975)], [0, -0.22, -side]);
  fixed(f, edge((SHELF.fore + SHELF.aft) / 2), (p) =>
    p.box(steel, [long - 0.08, 0.008, 0.008], { at: [0, 0.018, 0], grain: 0 }),
  );
  for (const x of [0.02, 0.33])
    fixed(f, edge(x), (p) => {
      block(p, deep, [0.27, 0.042, 0.01], [0, -0.018, 0], 0.0032);
      block(p, accent, [0.05, 0.01, 0.014], [0, -0.012, 0.006], 0.0032);
    });
  for (const { at, radius } of DIALS) {
    const { x, y, z } = new Vector3().setFromMatrixPosition(at);
    if (Math.sign(z) !== side) continue;
    fixed(f, at, (p) => {
      const flat = [1.571, 0, 0] as const;
      p.tube(seal, radius * 1.16, radius * 0.95, 0.05, 24, {
        at: [0, 0, -0.03],
        turn: flat,
        grain: 0,
      });
      p.hoop(steel, radius * 1.05, radius * 0.075, 26, { at: [0, 0, -0.001], grain: 0 });
      for (const turn of [0.785, 2.356, 3.927, 5.498])
        bolt(p, Math.cos(turn) * radius * 1.12, Math.sin(turn) * radius * 1.12, -0.003, 0.004);
    });
    hose(
      f,
      deep,
      [
        [x + 0.02, y - 0.02, z + side * 0.02],
        [x + 0.03, y - 0.07, z + side * 0.035],
        [x + 0.02, 0.15, z + side * 0.045],
      ],
      radius * 0.34,
      5,
      8,
    );
  }

  const panel = onShelf(side, 0.2);
  fixed(f, panel, (p) => {
    block(p, deep, [0.44, 0.15, 0.016], [0, 0, 0.002], 0.004);
    corners(p, 0.209, 0.064, 0.011, 0.005);
  });
  // The rail stands on three posts.
  const [from, to] = [-0.34, 0.24];
  hose(
    f,
    steel,
    [
      [from, 0.2, side * 0.69],
      [from + 0.02, 0.26, side * 0.672],
      [from + 0.08, 0.275, side * 0.665],
      [(from + to) / 2, 0.275, side * 0.665],
      [to - 0.08, 0.275, side * 0.665],
      [to - 0.02, 0.26, side * 0.672],
      [to, 0.2, side * 0.69],
    ],
    0.011,
    20,
    8,
  );
  f.tube(steel, 0.007, 0.007, 0.09, 6, { at: [(from + to) / 2, 0.232, side * 0.672], grain: 0 });

  fixed(g, panel, (p) => {
    for (const i of [0, 1, 2])
      block(
        p,
        i === 2 ? amber : mint,
        [0.022, 0.009, 0.006],
        [-side * (i * 0.045 - 0.16), -0.052, 0.011],
        0.0024,
      );
  });
}

/** To port: the trim wheel, a bank of switches behind their guards, and a flask in its ring. */
function port(f: Forge): void {
  fixed(f, onShelf(-1, 0.415), (p) => {
    block(p, deep, [0.05, 0.15, 0.012], [0, 0, 0.002], 0.0032);
    const across = [0, 0, 1.571] as const;
    p.tube(steel, 0.056, 0.056, 0.02, 30, { at: [0, 0, -0.004], turn: across, grain: 0 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      if (Math.sin(a) < -0.2) continue;
      p.box(i === 5 ? accent : seal, [0.024, 0.009, 0.007], {
        at: [0, Math.cos(a) * 0.056, -0.004 + Math.sin(a) * 0.056],
        turn: [1.571 - a, 0, 0],
        grain: 0,
      });
    }
  });
  fixed(f, onShelf(-1, 0.2, 0, 0.008), (p) => {
    for (const [i, x] of between(-0.165, 0.165, 6).entries()) {
      p.tube(steel, 0.009, 0.011, 0.008, 8, {
        at: [x, 0.008, 0.005],
        turn: [1.571, 0, 0],
        grain: 0,
      });
      // One of them is thrown the other way.
      p.tube(i === 4 ? accent : cream, 0.0055, 0.0035, 0.034, 8, {
        at: [x, i === 4 ? 0 : 0.016, 0.022],
        turn: [i === 4 ? 2.05 : 1.09, 0, 0],
        grain: 0,
      });
      if (i % 2) continue;
      for (const u of [-0.018, 0.018])
        p.box(steel, [0.003, 0.05, 0.02], { at: [x + u, 0.008, 0.01], grain: 0 });
    }
  });
  const [x, z] = [-0.09, -0.615];
  f.tube(cream, 0.031, 0.033, 0.15, 18, { at: [x, 0.265, z], grain: 0 });
  f.tube(accent, 0.0335, 0.0335, 0.02, 18, { at: [x, 0.225, z], grain: 0 });
  f.tube(steel, 0.022, 0.029, 0.018, 18, { at: [x, 0.349, z], grain: 0 });
  f.tube(seal, 0.02, 0.021, 0.024, 14, { at: [x, 0.369, z], grain: 0 });
  f.tube(seal, 0.041, 0.043, 0.05, 18, { at: [x, 0.2, z], grain: 0 });
  f.hoop(steel, 0.04, 0.004, 20, { at: [x, 0.29, z], turn: [1.571, 0, 0], grain: 0 });
  f.box(steel, [0.01, 0.1, 0.008], { at: [x, 0.24, z - 0.043], grain: 0 });
}

/** To starboard: selectors, breakers, and a handset on a curly cord. */
function starboard(f: Forge, g: Forge): void {
  fixed(f, onShelf(1, 0.415), (p) => {
    // Two switches that nobody should throw by accident, under lids.
    block(p, deep, [0.1, 0.15, 0.012], [0, 0, 0.002], 0.0032);
    for (const y of sides) {
      block(p, accent, [0.07, 0.036, 0.024], [0, y * 0.035, 0.018], 0.0064);
      p.box(seal, [0.074, 0.006, 0.01], { at: [0, y * 0.035 + 0.02, 0.012], grain: 0 });
    }
  });
  fixed(f, onShelf(1, 0.2, 0, 0.008), (p) => {
    for (const [i, x] of [0.155, 0.075].entries()) {
      p.tube(steel, 0.027, 0.029, 0.008, 20, {
        at: [x, 0.018, 0.005],
        turn: [1.571, 0, 0],
        grain: 0,
      });
      p.tube(seal, 0.018, 0.022, 0.024, 12, {
        at: [x, 0.018, 0.018],
        turn: [1.571, 0, 0],
        grain: 0,
      });
      p.box(cream, [0.005, 0.03, 0.006], {
        at: [x, 0.018, 0.031],
        turn: [0, 0, i ? 0.7 : -0.5],
        grain: 0,
      });
    }
    for (const [i, x] of between(-0.17, -0.01, 5).entries())
      for (const [j, y] of [-0.012, 0.034].entries()) {
        // One has come out.
        const out = i === 3 && j === 1;
        p.tube(seal, 0.011, 0.012, 0.006, 10, { at: [x, y, 0.004], turn: [1.571, 0, 0], grain: 0 });
        p.tube(out ? accent : cream, 0.007, 0.007, out ? 0.026 : 0.014, 8, {
          at: [x, y, out ? 0.014 : 0.009],
          turn: [1.571, 0, 0],
          grain: 0,
        });
      }
  });
  // The handset lies in a cradle.
  fixed(f, onShelf(1, -0.09, 0, 0), (p) => {
    block(p, seal, [0.1, 0.17, 0.02], [0, 0, 0.004], 0.0048);
    block(p, cream, [0.034, 0.15, 0.024], [0, 0, 0.044], 0.008);
    for (const y of sides) {
      block(p, cream, [0.05, 0.044, 0.034], [0, y * 0.062, 0.03], 0.0096);
      p.box(seal, [0.03, 0.022, 0.004], { at: [0, y * 0.062, 0.012], grain: 0 });
    }
    block(p, accent, [0.012, 0.04, 0.01], [0.018, 0, 0.044], 0.0032);
  });
  const turns = 11;
  const coil = Array.from({ length: turns * 6 + 1 }, (_, i): Vec3 => {
    const t = i / (turns * 6);
    const a = t * turns * Math.PI * 2;
    const sag = Math.sin(t * Math.PI);
    return [
      -0.12 + 0.21 * t + 0.011 * Math.cos(a) * 0.3,
      0.12 - 0.1 * sag + 0.012 * Math.sin(a),
      0.508 - 0.02 * sag + 0.012 * Math.cos(a),
    ];
  });
  hose(f, seal, coil, 0.0036, turns * 8, 4);
  g.box(amber, [0.006, 0.006, 0.012], { at: [-0.035, 0.226, 0.57], grain: 0 });
}

/** Ribs of the hull with quilted pads between them, and the pipes that run past below. */
function walls(f: Forge, { wall }: CabinShape): void {
  const ribs = [0.98, 0.52, 0.12, -0.28];
  const on = (x: number, y: number, side: number, off: number): Vec3 => [
    x,
    y,
    side * (wall(x, y) - off),
  ];
  for (const side of sides) {
    /** A strip of the wall between two heights and two places along it, as thick as it says. */
    const patch = (
      tint: number,
      [aft, fore]: readonly [number, number],
      [low, high]: readonly [number, number],
      cells: readonly [number, number],
      thick: (u: number, v: number) => number,
    ) => {
      const at = (i: number, j: number) => {
        const [u, v] = [i / cells[0], j / cells[1]];
        return on(aft + (fore - aft) * u, low + (high - low) * v, side, thick(u, v));
      };
      for (let i = 0; i < cells[0]; i++)
        for (let j = 0; j < cells[1]; j++) {
          const quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as const;
          const [a, b, c, d] = quad;
          if (side > 0) f.quad(d, c, b, a, [tint]);
          else f.quad(a, b, c, d, [tint]);
        }
    };
    const proud = (by: number) => (u: number, v: number) =>
      u === 0 || u === 1 || v === 0 || v === 1 ? 0 : by;
    for (const x of ribs) {
      patch(slate, [x - 0.02, x + 0.02], [-0.44, 0.1], [3, 9], proud(0.028));
      for (const y of [-0.3, -0.12, 0.05])
        fixed(f, mount(on(x, y, side, 0.03), [0, 0, -side]), (p) => bolt(p, 0, 0, 0));
    }
    // Pads: two rows of three between each pair of ribs.
    for (let bay = 0; bay + 1 < ribs.length; bay++) {
      const [fore = 0, aft = 0] = [ribs[bay], ribs[bay + 1]];
      const wide = (fore - aft - 0.06) / 3;
      for (let i = 0; i < 3; i++)
        for (const low of [-0.07, -0.19])
          patch(
            quilt,
            [aft + 0.03 + i * wide, aft + 0.03 + (i + 1) * wide],
            [low, low + 0.12],
            [4, 3],
            (u, v) => 0.004 + 0.015 * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2),
          );
    }
    const pipes =
      side > 0
        ? ([
            [steel, 0.013],
            [accent, 0.009],
            [cream, 0.011],
          ] as const)
        : ([
            [cream, 0.015],
            [steel, 0.009],
            [steel, 0.009],
          ] as const);
    for (const [i, [tint, radius]] of pipes.entries()) {
      const y = -0.235 - i * 0.034;
      hose(
        f,
        tint,
        between(1.05, -0.5, 9).map((x) => on(x, y, side, 0.03)),
        radius,
        10,
        6,
      );
    }
    for (const x of [0.75, 0.32, -0.08, -0.42])
      patch(seal, [x - 0.014, x + 0.014], [-0.325, -0.21], [3, 4], proud(0.05));
    // A valve on the largest of them.
    const at = on(side > 0 ? 0.24 : 0.42, -0.235, side, 0.06);
    fixed(f, mount(at, [0, 0.3, -side]), (p) => {
      p.tube(steel, 0.012, 0.016, 0.03, 8, { at: [0, 0, -0.008], turn: [1.571, 0, 0], grain: 0 });
      p.hoop(accent, 0.026, 0.005, 14, { at: [0, 0, 0.012], grain: 0 });
      for (const turn of [0, 1.571])
        p.box(accent, [0.05, 0.006, 0.005], { at: [0, 0, 0.012], turn: [0, 0, turn], grain: 0 });
    });
  }
}

/** A slatted floor over the bilge, and the pedals that the pilot's feet rest on. */
function floor(f: Forge, { wall }: CabinShape): void {
  const top = -0.452;
  for (const x of between(-0.52, 1.0, 25)) {
    const half = wall(x, top) - 0.03;
    f.box(slate, [0.036, 0.014, half * 2], { at: [x, top, 0], grain: 0 });
  }
  for (const z of [-0.3, 0, 0.3])
    f.box(deep, [1.56, 0.022, 0.03], { at: [0.24, top - 0.018, z], grain: 0 });
  for (const side of sides) {
    // Under the boots, tipped as they are.
    const at = mount([0.895, -0.43, side * 0.17], [-Math.sin(0.5), Math.cos(0.5), 0], [1, 0, 0]);
    fixed(f, at, (p) => {
      block(p, steel, [0.115, 0.27, 0.012], [0, 0, 0], 0.004);
      for (const y of between(-0.105, 0.105, 7))
        p.box(seal, [0.1, 0.012, 0.006], { at: [0, y, 0.008], grain: 0 });
      for (const x of sides)
        p.box(accent, [0.006, 0.2, 0.024], { at: [x * 0.06, -0.02, 0.008], grain: 0 });
    });
    hose(
      f,
      slate,
      [
        [0.93, -0.44, side * 0.17],
        [1.04, -0.4, side * 0.16],
        [1.12, -0.24, side * 0.12],
      ],
      0.014,
      6,
      6,
    );
  }
}

/** Rolls and stitching on the seat, its harness, and the rails that it slides on. */
function seat(f: Forge): void {
  const lean = 0.16;
  const back = mount([-0.29, 0.07, 0], [Math.cos(lean), Math.sin(lean), 0]);
  fixed(f, back, (p) => {
    for (const y of between(-0.16, 0.18, 5))
      p.panel(quilt, [0.27, 0.078, 0.05], { at: [0, y, 0.036], grain: 0 }, 0.022);
    for (const x of sides)
      p.panel(cloth, [0.075, 0.47, 0.13], { at: [x * 0.195, 0, 0.03], grain: 0 }, 0.03);
    // Its shell from behind: three ribs, and a flat pouch buttoned shut.
    for (const x of [-0.15, 0, 0.15]) block(p, slate, [0.03, 0.42, 0.02], [x, 0, -0.152], 0.0064);
    p.panel(cloth, [0.24, 0.17, 0.03], { at: [0, -0.06, -0.166], grain: 0 }, 0.012);
    p.panel(quilt, [0.25, 0.06, 0.036], { at: [0, 0.01, -0.167], grain: 0 }, 0.012);
    for (const x of [-0.08, 0.08]) bolt(p, x, -0.004, -0.187, 0.008);
    // The reel of the harness lies across its shoulders.
    p.tube(steel, 0.02, 0.02, 0.3, 12, { at: [0, 0.29, -0.09], turn: [0, 0, 1.571], grain: 0 });
    for (const x of sides)
      p.tube(seal, 0.028, 0.028, 0.03, 12, {
        at: [x * 0.16, 0.29, -0.09],
        turn: [0, 0, 1.571],
        grain: 0,
      });
  });
  for (const side of sides) {
    const z = side * 0.1;
    strap(
      f,
      accent,
      [
        [-0.43, 0.352, z],
        [-0.36, 0.352, z],
        [-0.31, 0.3, side * 0.13],
        [-0.245, 0.06, side * 0.2],
        [-0.2, -0.12, side * 0.245],
      ],
      0.036,
    );
    block(f, steel, [0.02, 0.05, 0.05], [-0.19, -0.13, side * 0.247], 0.0048);
    // Lap belts lie over the edge of the seat, undone.
    strap(
      f,
      accent,
      [
        [-0.2, -0.13, side * 0.265],
        [-0.04, -0.155, side * 0.262],
        [0.05, -0.16, side * 0.272],
        [0.09, -0.25, side * 0.285],
      ],
      0.036,
    );
    block(f, steel, [0.03, 0.05, 0.045], [0.095, -0.275, side * 0.286], 0.0048);
    f.panel(
      cloth,
      [0.46, 0.07, 0.07],
      { at: [-0.03, -0.165, side * 0.235], turn: [0, 0, 0.1], grain: 0 },
      0.025,
    );
    block(f, steel, [0.86, 0.022, 0.034], [-0.06, -0.432, side * 0.17], 0.0048);
    for (const x of [-0.24, 0.12])
      block(f, seal, [0.09, 0.14, 0.05], [x, -0.355, side * 0.17], 0.0096);
  }
  for (const x of between(0.02, 0.16, 3))
    f.panel(
      quilt,
      [0.066, 0.03, 0.34],
      { at: [x, -0.153 + x * 0.1, 0], turn: [0, 0, 0.1], grain: 0 },
      0.013,
    );
  // The lever that lets it slide.
  hose(
    f,
    steel,
    [
      [0.0, -0.33, 0.2],
      [0.1, -0.33, 0.29],
      [0.2, -0.29, 0.3],
    ],
    0.008,
    6,
    6,
  );
  block(f, accent, [0.06, 0.022, 0.022], [0.22, -0.282, 0.3], 0.0072, [0, 0, 0.38]);
}

/** Against the wall behind the seat: spare air on one side, a float and an extinguisher on the other. */
function stern(f: Forge, { wall }: CabinShape): void {
  const x = -0.5;
  const air = 0.43;
  f.tube(cream, 0.062, 0.062, 0.46, 20, { at: [x, -0.05, air], grain: 0 });
  f.rock(cream, 0.0615, { at: [x, 0.18, air], scale: [1, 0.7, 1], grain: 0 }, 2);
  f.tube(accent, 0.063, 0.063, 0.05, 20, { at: [x, 0.13, air], grain: 0 });
  f.tube(steel, 0.016, 0.02, 0.05, 10, { at: [x, 0.24, air], grain: 0 });
  f.tube(seal, 0.026, 0.026, 0.02, 12, { at: [x, 0.272, air], grain: 0 });
  for (const y of [-0.17, 0.05]) {
    f.hoop(steel, 0.064, 0.006, 20, { at: [x, y, air], turn: [1.571, 0, 0], grain: 0 });
    f.box(steel, [0.05, 0.03, 0.04], { at: [x - 0.075, y, air], grain: 0 });
  }
  hose(
    f,
    seal,
    [
      [x + 0.02, 0.24, air],
      [x + 0.1, 0.24, air + 0.05],
      [x + 0.13, 0.1, air + 0.16],
      [x + 0.18, -0.1, wall(x + 0.18, -0.1) - 0.04],
      [x + 0.22, -0.23, wall(x + 0.22, -0.23) - 0.04],
    ],
    0.01,
    14,
    6,
  );
  const float_ = mount([-0.545, 0.05, -0.46], [1, 0, 0]);
  fixed(f, float_, (p) => {
    block(p, accent, [0.2, 0.3, 0.09], [0, 0, 0], 0.028);
    block(p, cream, [0.21, 0.03, 0.096], [0, 0.07, 0], 0.0064);
    block(p, cream, [0.21, 0.03, 0.096], [0, -0.07, 0], 0.0064);
    block(p, steel, [0.04, 0.04, 0.012], [0.03, 0.07, 0.05], 0.0032);
    block(p, steel, [0.04, 0.04, 0.012], [0.03, -0.07, 0.05], 0.0032);
  });
  const small = -0.42;
  f.tube(slate, 0.04, 0.04, 0.2, 16, { at: [x, -0.28, small], grain: 0 });
  f.tube(seal, 0.014, 0.034, 0.04, 14, { at: [x, -0.16, small], grain: 0 });
  block(f, seal, [0.08, 0.016, 0.022], [x + 0.02, -0.13, small], 0.0048, [0, 0, 0.3]);
  f.hoop(steel, 0.042, 0.005, 16, { at: [x, -0.26, small], turn: [1.571, 0, 0], grain: 0 });
}

/** Along the frame of the canopy: bolts in the rim, a lamp, and the handle that lets it go. */
function overhead(f: Forge, g: Forge, { canopy }: CabinShape): void {
  for (const x of between(1.18, -0.54, 18)) {
    const [, y, z] = canopy(x, 0);
    for (const side of sides)
      f.tube(iron, 0.005, 0.0065, 0.006, 5, { at: [x, y + 0.03, side * (z - 0.004)], grain: 0 });
  }
  const bow = 0.02;
  /** Under the bow, `down` from the glass. */
  const under = (across: number, down: number, x = bow): Vec3 => {
    const [, y, z] = canopy(x, across);
    const [, foot] = canopy(x, 0);
    const far = Math.hypot(y - foot, z) || 1;
    return [x, y - ((y - foot) * down) / far, z - (z * down) / far];
  };
  const [, high] = under(0.5, 0.028);
  f.tube(seal, 0.05, 0.042, 0.03, 20, { at: [bow, high, 0], grain: 0 });
  f.hoop(steel, 0.043, 0.004, 20, { at: [bow, high - 0.015, 0], turn: [1.571, 0, 0], grain: 0 });
  g.tube(0xffe2b0, 0.034, 0.034, 0.006, 18, { at: [bow, high - 0.016, 0], grain: 0 });
  hose(
    f,
    cream,
    between(0.47, 0.03, 9).map((across) => under(across, 0.024, bow + 0.012)),
    0.006,
    16,
    5,
  );
  for (const across of [0.08, 0.17, 0.26, 0.35]) {
    const at = under(across, 0.022, bow + 0.012);
    f.box(steel, [0.02, 0.018, 0.018], { at, grain: 0 });
  }
  const pull = under(0.62, 0.05);
  f.box(steel, [0.03, 0.05, 0.03], { at: [pull[0], pull[1] + 0.02, pull[2]], grain: 0 });
  f.hoop(accent, 0.034, 0.008, 18, {
    at: [pull[0], pull[1] - 0.03, pull[2]],
    turn: [0, 1.571, 0],
    grain: 0,
  });
}

/** On the deck under the glass behind the seat. It stays low, so that the pilot is seen over it. */
function aft(f: Forge, { deck }: CabinShape): void {
  /** A plate that follows the deck, with its edges turned down to it. */
  const plate = (
    tint: number,
    [stern_, fore]: readonly [number, number],
    [near, far]: readonly [number, number],
    over: number,
    cells = 5,
  ) => {
    const at = (i: number, j: number): Vec3 => {
      const rim = i === 0 || j === 0 || i === cells + 2 || j === cells + 2;
      const [u, v] = [i, j].map((k) => Math.max(0, Math.min(1, (k - 1) / cells))) as [
        number,
        number,
      ];
      const [x, z] = [stern_ + (fore - stern_) * u, near + (far - near) * v];
      return [x, deck(x, z) + (rim ? 0 : over), z];
    };
    for (let i = 0; i < cells + 2; i++)
      for (let j = 0; j < cells + 2; j++)
        f.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), [tint]);
  };
  const upon = (x: number, z: number, over: number): Vec3 => [x, deck(x, z) + over, z];
  for (const side of sides) {
    // The lids over the cell on one side and the pumps on the other.
    const [near, far] = side > 0 ? [0.14, 0.46] : [-0.46, -0.14];
    plate(seal, [-1.18, -0.76], [near - 0.012, far + 0.012], 0.006);
    plate(slate, [-1.168, -0.772], [near, far], 0.014);
    for (const x of [-1.14, -0.8])
      for (const z of [near + 0.028, far - 0.028])
        f.tube(steel, 0.01, 0.012, 0.008, 8, { at: upon(x, z, 0.018), grain: 0 });
    // Latches along the edge that opens.
    for (const x of [-1.05, -0.89])
      block(f, accent, [0.05, 0.014, 0.024], upon(x, side * 0.158, 0.02), 0.004);
    // Eyes to lift it by.
    f.hoop(steel, 0.024, 0.006, 14, { at: upon(-1.32, side * 0.24, 0.014), grain: 0 });
    f.tube(seal, 0.03, 0.034, 0.01, 14, { at: upon(-1.32, side * 0.24, 0.004), grain: 0 });
  }
  // To starboard slots for the heat of the cell. To port a line, coiled and tied down.
  for (const x of between(-1.09, -0.85, 7)) {
    const [a, b] = [upon(x, 0.23, 0.02), upon(x, 0.41, 0.02)];
    const long = Math.hypot(b[1] - a[1], b[2] - a[2]);
    f.box(seal, [0.016, 0.012, long], {
      at: [x, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      turn: [Math.atan2(a[1] - b[1], b[2] - a[2]), 0, 0],
      grain: 0,
    });
  }
  const middle = [-0.97, -0.3] as const;
  const [cx, cz] = middle;
  const slope = Math.atan2(deck(cx, cz - 0.08) - deck(cx, cz + 0.08), 0.16);
  const coils = [
    [0.098, 0.026],
    [0.082, 0.027],
    [0.066, 0.026],
    [0.092, 0.042],
    [0.075, 0.043],
  ] as const;
  for (const [i, [radius, over]] of coils.entries())
    f.hoop(i === 3 ? cream : accent, radius, 0.0088, 20, {
      at: upon(cx + (i % 2) * 0.004, cz, over),
      turn: [1.571 + slope, 0, 0],
      grain: 0,
    });
  for (const x of [-0.05, 0.05])
    strap(
      f,
      seal,
      [
        upon(cx + x, cz - 0.125, 0.016),
        upon(cx + x, cz - 0.09, 0.056),
        upon(cx + x, cz + 0.09, 0.056),
        upon(cx + x, cz + 0.125, 0.016),
      ],
      0.018,
    );
}
