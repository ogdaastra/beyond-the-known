/**
 * What is too heavy for one hand, as both hands have it: what the wrecks give, from the drawings
 * that are printed, and one piece of each of the dense stones. Everything lies across the hands,
 * with its middle at the origin and X from the left one to the right one, in metres.
 */
import {
  Box3,
  BufferAttribute,
  Euler,
  IcosahedronGeometry,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { blend, dice, lumps, shade, smooth, TAU, type Shade } from '../carve';
import { components } from './components';
import { copper, dark, ivory, navy, orange, steel, WEAVE } from './finishes';
import { HALF, Smith, type Triple } from './smith';

const { abs, hypot, max, sin } = Math;

interface Drawing {
  /** Where the palms are: metres to the side of the middle, and below it. */
  readonly half: number;
  readonly low: number;
  readonly draw: () => BufferGeometry;
}

/** Brings the longest side of a drawing to `size`, and its middle to the origin. */
function centred(shape: BufferGeometry, size: number, turn: Triple = [0, 0, 0]): BufferGeometry {
  const way = new Quaternion().setFromEuler(new Euler(...turn));
  shape.applyMatrix4(new Matrix4().makeRotationFromQuaternion(way));
  const box = new Box3().setFromBufferAttribute(shape.getAttribute('position') as BufferAttribute);
  const [middle, span] = [box.getCenter(new Vector3()), box.getSize(new Vector3())];
  const scale = size / max(span.x, span.y, span.z);
  shape.translate(-middle.x, -middle.y, -middle.z).scale(scale, scale, scale);
  shape.computeBoundingSphere();
  return shape;
}
function drawn(make: (s: Smith) => unknown, size: number, turn?: Triple): BufferGeometry {
  const s = new Smith();
  make(s);
  return centred(s.asDrawn().solid, size, turn);
}
/** One of the printed ones, as large as it is. */
const part = (item: string, size: number, turn?: Triple) =>
  drawn((s) => components[item]?.[1](s), size, turn);

/** A break: the way that it faces, and how far it is from the middle. */
type Break = readonly [way: Triple, far: number];
interface Block {
  /** Half of it to each side. */
  readonly size: Triple;
  readonly breaks: readonly Break[];
  /** How sharp the edges between them are. 8 is worn, and 40 is fresh. */
  readonly edge: number;
  /** How deep the broad lumps and the small ones are. */
  readonly lump: number;
  readonly rough: number;
  readonly seed: number;
  /** `rise` is above nothing where it stands out, and `worn` from 0 to 1 along its edges. */
  readonly paint: (x: number, y: number, z: number, rise: number, worn: number) => Shade;
  /** How much of a metal it is wherever it shines. */
  readonly metal?: number;
  readonly fine?: number;
}

/** A lump of stone cut down by breaks, and worn at their edges, with every point of it painted. */
function block(look: Block): BufferGeometry {
  const { size, breaks, edge, lump, rough, seed, paint, metal = 0, fine = 22 } = look;
  const ball = new IcosahedronGeometry(1, fine);
  ball.deleteAttribute('normal').deleteAttribute('uv');
  const shape = mergeVertices(ball, 1e-5);
  const at = shape.getAttribute('position') as BufferAttribute;
  const [colour, finish] = [new Float32Array(at.count * 3), new Float32Array(at.count * 4)];
  const off = seed * 13.7;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    let [sum, most] = [0, 0];
    for (const [[a, b, c], far] of breaks) {
      const toward = max(0, (x * a + y * b + z * c) / far) ** edge;
      sum += toward;
      most = max(most, toward);
    }
    const [px, py, pz] = [x * 2.1 + off, y * 2.1, z * 2.1 - off];
    const small = lumps(px * 3.1, py * 3.1, pz * 3.1) + 0.5 * lumps(px * 7.3, py * 7.3, pz * 7.3);
    const r = sum ** (-1 / edge) * (1 + 2 * lump * lumps(px, py, pz) + 2 * rough * small);
    at.setXYZ(i, x * r * size[0], y * r * size[1], z * r * size[2]);
    // Where two breaks have an equal say there is an edge.
    const [red, green, blue, gloss] = paint(x, y, z, small, 1 - most / sum);
    colour.set([red, green, blue], i * 3);
    finish.set([metal * gloss, 0.95 - 0.88 * gloss, 0, gloss > 0.7 ? 0 : WEAVE.stone], i * 4);
  }
  shape.setAttribute('color', new BufferAttribute(colour, 3));
  shape.setAttribute('finish', new BufferAttribute(finish, 4));
  shape.computeVertexNormals();
  return shape;
}

/** What breaks off a stone column: its walls run along X, and both ends are broken across. */
function drum(seed: number, sides: number, long: number, chips = 4): readonly Break[] {
  const roll = dice(seed);
  const start = roll(0, TAU);
  const wall = (round: number, far: number): Break => [
    [roll(-0.03, 0.03), Math.cos(round), sin(round)],
    far,
  ];
  const end = (way: number, tip: number, far: number): Break => {
    const [y, z] = [roll(-tip, tip), roll(-tip, tip)];
    const span = hypot(1, y, z);
    return [[way / span, y / span, z / span], far];
  };
  return [
    ...Array.from({ length: sides }, (_, i) =>
      wall(start + ((i + roll(-0.18, 0.18)) / sides) * TAU, roll(0.82, 1)),
    ),
    ...[1, -1].flatMap((way) => [end(way, 0.14, long), end(way, 0.75, long * 1.04)]),
    ...Array.from({ length: chips }, (): Break => {
      const round = roll(0, TAU);
      const [x, y, z] = [roll(-1, 1), Math.cos(round), sin(round)];
      const span = hypot(x, y, z);
      return [[x / span, y / span, z / span], roll(1.02, 1.14)];
    }),
  ];
}
/** Breaks all over it, none of them like the next. */
function broken(seed: number, count: number, from: number, to: number): readonly Break[] {
  const roll = dice(seed);
  return Array.from({ length: count }, (_, i): Break => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const round = i * 2.39996 + roll(-0.4, 0.4);
    const level = Math.sqrt(max(0, 1 - y * y));
    return [[Math.cos(round) * level, y, sin(round) * level], roll(from, to)];
  });
}

/** Weathered on its walls, darker where it was broken, and paler along every edge. */
const weathered =
  (skin: Shade, deep: Shade, edge: Shade, fresh: Shade, ends: number) =>
  (x: number, y: number, z: number, rise: number, worn: number): Shade => {
    const patch = lumps(x * 3 + 5, y * 3, z * 3) + 0.4 * lumps(x * 9, y * 9 + 3, z * 9);
    const wall = blend(deep, skin, 0.55 + 1.1 * patch + 0.5 * rise);
    const open = smooth(abs(x), ends - 0.06, ends + 0.05);
    return blend(blend(wall, fresh, open * (0.75 + rise)), edge, 0.85 * smooth(worn, 0.12, 0.5));
  };

function kidneys(): BufferGeometry {
  const lumpsOfIt = [
    [0, 0, 0, 0.15],
    [-0.115, -0.015, 0.02, 0.105],
    [0.12, 0.01, 0.01, 0.1],
    [-0.04, 0.075, 0.02, 0.09],
    [0.06, 0.07, -0.03, 0.085],
    [0.03, -0.03, 0.09, 0.09],
  ] as const;
  const [dull, red, pale] = [shade(0x24130f, 0.3), shade(0x7a3b2b, 0.42), shade(0xb87058, 0.5)];
  const all = lumpsOfIt.map(([x, y, z, r], i) =>
    block({
      ...{ size: [r, r * 0.86, r * 0.96], breaks: broken(i + 4, 40, 1, 1), edge: 8 },
      ...{ lump: 0.1, rough: 0.035, seed: i + 4, metal: 0.55, fine: 12 },
      paint: (_x, up, _z, rise) =>
        blend(blend(dull, red, 0.55 + 1.2 * rise), pale, 0.6 * smooth(up + rise, 0.3, 1.1)),
    }).translate(x, y, z),
  );
  return centred(mergeGeometries(all), 0.36);
}

/** A quarter of a ring that was cut out of the rest, so its ends are bright. */
function ringPiece(): BufferGeometry {
  const [black, iron, rust] = [shade(0x16191d, 0.24), shade(0x49525b, 0.36), shade(0x7c4021)];
  const [worn, bright] = [shade(0x9aa6ad, 0.55), shade(0xc9d5da, 0.68)];
  const shape = block({
    ...{ size: [0.19, 0.1, 0.075], edge: 26, lump: 0.02, rough: 0.02, seed: 31, metal: 0.9 },
    breaks: [
      ...([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const).map(
        (way): Break => [way, 1],
      ), // prettier-ignore
      ...broken(8, 5, 1.2, 1.32),
    ],
    paint: (x, y, z, rise, edge) => {
      const patch = lumps(x * 3, y * 3 + 7, z * 3) + 0.5 * lumps(x * 8, y * 8, z * 8);
      const wall = blend(blend(black, iron, 0.5 + patch + rise), rust, smooth(patch, 0.1, 0.4));
      const cut = smooth(abs(x), 0.72, 0.8);
      return blend(blend(wall, bright, cut * 0.9), worn, 0.7 * smooth(edge, 0.1, 0.5));
    },
  });
  // It is a part of something round.
  const at = shape.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < at.count; i++) at.setZ(i, at.getZ(i) - 1.9 * at.getX(i) ** 2);
  shape.computeVertexNormals();
  return centred(shape, 0.37);
}

/**
 * A panel off the outside of something that came down: curved, with ribs on its back, and burnt
 * along one edge, where the paint has blistered and there is bare metal under it.
 */
function hullPanel(): BufferGeometry {
  const s = new Smith();
  const at = (u: number, v: number, up: number): [Triple, Triple] => {
    const a = (u - 0.5) * 1.25;
    return [
      [sin(a) * (9 + up), Math.cos(a) * (9 + up) - 6.6, (v - 0.5) * 8.2],
      [0, 0, -a],
    ];
  };
  s.sheet(ivory, (u, v) => at(u, v, 0)[0], 128, 96, 0.42);
  // A rim turned over, a row of rivets along it, and a hatch that nobody opens any more.
  for (const v of [0.012, 0.988])
    for (let i = 0; i < 30; i++) s.box(ivory, [0.4, 0.16, 0.24], ...at((i + 0.5) / 30, v, 0.22), 0.05); // prettier-ignore
  for (const v of [0.06, 0.94])
    for (let i = 0; i < 13; i++) s.rod(steel, 0.15, 0.1, ...at(0.04 + i * 0.0767, v, 0.24));
  const hatch = Array.from({ length: 25 }, (_, i): Triple => {
    const [turn, side] = [(i / 24) * TAU, 0.62];
    const [c, d] = [Math.cos(turn), sin(turn)];
    const square = max(abs(c), abs(d)) ** side;
    return at(0.64 + (0.13 * c) / square, 0.4 + (0.17 * d) / square, 0.22)[0];
  });
  s.hose(dark, 0.028, hatch, undefined, undefined, false, 2);
  for (const v of [0.2, 0.5, 0.8])
    for (let i = 0; i < 12; i++) s.box(steel, [0.98, 0.8, 0.34], ...at((i + 0.5) / 12, v, -0.6), 0.06); // prettier-ignore
  const shape = s.asDrawn().solid;
  const [place, colour, finish] = ['position', 'color', 'finish'].map(
    (name) => shape.getAttribute(name) as BufferAttribute,
  );
  if (!place || !colour || !finish) return shape;
  const paints = { stripe: shade(0xf06a2c), line: shade(0x27445a), soot: shade(0x15110f) };
  const [brown, bare] = [shade(0x6a4a34), shade(0x8f979b)];
  for (let i = 0; i < place.count; i++) {
    const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)];
    const v = z / 8.2 + 0.5;
    const shows = hypot(x, y + 6.6) > 8.95;
    let now: Shade = [colour.getX(i), colour.getY(i), colour.getZ(i), 0];
    if (shows && finish.getX(i) < 0.5) {
      if (v > 0.655 && v < 0.745) now = paints.stripe;
      else if (v > 0.77 && v < 0.805) now = paints.line;
    }
    const patch = lumps(x * 0.7, 3, z * 0.7) + 0.55 * lumps(x * 2.1, 5, z * 2.1) + 0.3 * lumps(x * 6, 7, z * 6); // prettier-ignore
    // From the edge that went first, further in here and there.
    const burnt = smooth(-x + 3.4 * patch, 1.1, 5.2);
    now = blend(now, brown, 0.75 * smooth(burnt, 0.02, 0.4));
    now = blend(now, paints.soot, smooth(burnt, 0.3, 0.85));
    const flaked = smooth(burnt, 0.34, 0.5) * smooth(lumps(x * 1.9 + 9, 1, z * 1.9), 0.08, 0.2);
    now = blend(now, bare, flaked);
    // Dirt gathers in the corners, and dulls what was paint.
    now = blend(now, brown, 0.22 * smooth(patch, 0.1, 0.5));
    colour.setXYZ(i, now[0], now[1], now[2]);
    finish.setX(i, max(finish.getX(i) * (1 - burnt), 0.9 * flaked));
    finish.setY(i, finish.getY(i) + (0.95 - finish.getY(i)) * burnt * (1 - 0.6 * flaked));
    if (burnt > 0.45 && !flaked) finish.setW(i, WEAVE.stone);
  }
  return centred(shape, 0.47, [0.35, 0, 0]);
}

/** Copper wound on a frame, lying down, so that a hand has each of the two flanges. */
function mastCoil(s: Smith): void {
  s.group([0, 0, 0], [0, 0, HALF], 1, () => {
    for (const y of [-4.1, 4.1]) {
      s.rod(ivory, 4.2, 0.6, [0, y, 0], undefined, 0.16);
      s.ring(orange, 3.7, 0.12, [0, y + Math.sign(y) * 0.3, 0]);
      s.round(6, () => s.screw(steel, 0.3, [0, y + Math.sign(y) * 0.32, 2.7], [-HALF * Math.sign(y), 0, 0])); // prettier-ignore
    }
    s.rod(dark, 2.7, 8);
    // Three layers of it, the last one not quite full.
    s.coil(copper, 2.95, 0.24, 7.3, 15.5);
    s.coil(copper, 3.32, 0.24, 7.1, 15);
    s.coil(copper, 3.66, 0.23, 5.4, 11.5, [0, 0.8, 0]);
    s.rod(steel, 1.1, 10.4);
    s.rod(navy, 1.5, 9.4);
    s.hose(copper, 0.2, [
      [3.4, -2, 1.4],
      [3.9, -2.9, 1.5],
      [4.1, -4, 1.2],
      [4.35, -4.7, 0.8],
    ]);
  });
}

const drawings = {
  itm_hull_panel: { half: 0.215, low: 0.02, draw: hullPanel }, // prettier-ignore
  itm_wheel_hub: { half: 0.17, low: 0.03, draw: () => part('itm_wheel_hub', 0.37, [-0.3, 0, 0]) },
  itm_mast_coil: { half: 0.165, low: 0.03, draw: () => drawn(mastCoil, 0.34) },
  itm_weightstone: {
    half: 0.15,
    low: 0.035,
    draw: () =>
      centred(
        block({
          ...{ size: [0.135, 0.135, 0.13], breaks: drum(5, 5, 1.12), edge: 30, seed: 5 },
          ...{ lump: 0.03, rough: 0.022, metal: 0.45 },
          paint: weathered(
            ...([shade(0x8a6248, 0.18), shade(0x3a281e, 0.1), shade(0xc3946a, 0.5)] as const),
            ...([shade(0xa97c55, 0.34), 0.9] as const),
          ),
        }),
        0.33,
      ),
  },
  itm_grey_basalt: {
    half: 0.165,
    low: 0.03,
    draw: () =>
      centred(
        block({
          ...{ size: [0.12, 0.115, 0.115], breaks: drum(12, 6, 1.5), edge: 34, seed: 12 },
          ...{ lump: 0.025, rough: 0.024 },
          paint: weathered(
            ...([shade(0x7d8791, 0.16), shade(0x474f58, 0.12), shade(0xb4bcc2, 0.2)] as const),
            ...([shade(0x59636d, 0.3), 1.05] as const),
          ),
        }),
        0.36,
      ),
  },
  itm_ballast_basalt: {
    half: 0.15,
    low: 0.035,
    draw: () =>
      centred(
        block({
          ...{ size: [0.17, 0.13, 0.14], breaks: broken(21, 13, 0.78, 0.98), edge: 30, seed: 21 },
          ...{ lump: 0.03, rough: 0.02 },
          paint: weathered(
            ...([shade(0x5a546c, 0.24), shade(0x2b2836, 0.2), shade(0x9790b0, 0.34)] as const),
            ...([shade(0x4a4560, 0.4), 0.95] as const),
          ),
        }),
        0.33,
      ),
  },
  itm_trench_iron: { half: 0.16, low: 0.035, draw: kidneys },
  itm_keel_iron: { half: 0.165, low: 0.03, draw: ringPiece },
  itm_night_glass: {
    half: 0.155,
    low: 0.03,
    draw: () =>
      centred(
        block({
          ...{
            size: [0.17, 0.1, 0.12],
            breaks: broken(17, 14, 0.7, 1),
            edge: 44,
            seed: 17,
            fine: 34,
          },
          ...{ lump: 0.008, rough: 0, metal: 0 },
          paint: (x, y, z, _rise, worn) => {
            const flow = 0.5 + 0.5 * sin(x * 9 + 5 * lumps(x * 2, y * 2, z * 2));
            const glass = blend(shade(0x05090d, 0.94), shade(0x15262f, 0.98), 0.6 * flow);
            return blend(glass, shade(0x4d8ea4, 1), 0.55 * smooth(worn, 0.02, 0.5));
          },
        }),
        0.34,
      ),
  },
} as const satisfies Record<string, Drawing>;

export type HeavyName = keyof typeof drawings;
export const heavyNames = Object.keys(drawings) as readonly HeavyName[];
export const isHeavy = (item: string): item is HeavyName => Object.hasOwn(drawings, item);
export const drawHeavy = (item: HeavyName): BufferGeometry => drawings[item].draw();
/** Where the palms go. */
export const heldBy = (item: HeavyName): Pick<Drawing, 'half' | 'low'> => drawings[item];
