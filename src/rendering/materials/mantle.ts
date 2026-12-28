import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A hollow swimmer: a wound tube that is open at both ends, with three long windows between its ribs
 * and a frilled skirt behind. +Z is the way it swims. Both levels of detail are cut from the same
 * surface, so that nobody sees one give way to the other.
 */
type Triple = [number, number, number];

const { PI, cos, sin, min, max, sqrt } = Math;
const SECTOR = (2 * PI) / 3;
/** Where the windows are along the body, and how long and wide half of one is. */
const MIDDLE = 0.01;
const HALF = 0.37;
const WIDE = 0.5;
/** The part of the body that is cut out of squares with a window in each. */
const [BACK, FRONT] = [-0.42, 0.46];

/** Along the body: how wide it is, how far its ribs stand out, and its colour between them. */
const stations: readonly (readonly [z: number, radius: number, rib: number, tint: number])[] = [
  [-0.64, 0.9, 0.05, 0xc5dec8],
  [-0.6, 0.86, 0.055, 0x8fc0b4],
  [-0.51, 0.69, 0.05, 0x2f5f6e],
  [-0.4, 0.53, 0.05, 0x38626e],
  [-0.2, 0.69, 0.13, 0x2c5663],
  [0.09, 0.89, 0.14, 0x447986],
  [0.36, 0.8, 0.1, 0x39747d],
  [0.56, 0.61, 0.05, 0x254654],
  [0.65, 0.485, 0.02, 0x5a8c91],
  [0.7, 0.45, 0, 0xb2d4c4],
];

const soft = (value: number, from: number, to: number) => {
  const t = min(1, max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** What is at `z`, along a line without a corner in it. */
function along(z: number, of: 1 | 2): number {
  let i = 0;
  while (i < stations.length - 2 && z > (stations[i + 1]?.[0] ?? 0)) i++;
  const [b, c] = [stations[i], stations[i + 1]];
  if (!b || !c) return 0;
  const [a, d] = [stations[i - 1] ?? b, stations[i + 2] ?? c];
  const long = c[0] - b[0];
  const t = min(1, max(0, (z - b[0]) / long));
  const [from, to] = [
    ((c[of] - a[of]) / (c[0] - a[0])) * long,
    ((d[of] - b[of]) / (d[0] - b[0])) * long,
  ];
  const [t2, t3] = [t * t, t * t * t];
  return (
    (2 * t3 - 3 * t2 + 1) * b[of] +
    (t3 - 2 * t2 + t) * from +
    (3 * t2 - 2 * t3) * c[of] +
    (t3 - t2) * to
  );
}

const ribbed = (turn: number) => (0.5 + 0.5 * cos(3 * turn)) ** 3;
/** From 0 at its waist to 1 at the hem. */
const flare = (z: number) => max(0, (-z - 0.38) / 0.26);

/** A point of the flesh: `deep` is 0 on the outside of it and 1 on the inside. */
function flesh(turn: number, z: number, deep: number): Triple {
  const rib = ribbed(turn);
  const frill = flare(z) ** 1.5 * cos(6 * turn);
  // It thins towards the hem, which is no more than skin.
  const thick = (0.092 + 0.046 * rib) * (1 - 0.45 * min(1, flare(z)));
  const radius = along(z, 1) + along(z, 2) * rib + 0.075 * frill - deep * thick;
  const wound = turn + 0.56 * z;
  return [0.332 * radius * cos(wound), 0.414 * radius * sin(wound), z - 0.05 * frill];
}

const [inside, ice, edge, hemmed] = [0x182d3a, 0xd4e6c8, 0xa9cdbd, 0x769e90].map(
  (tint) => new Color(tint),
);

/** Put the colour there is at a point into `into`. `lip` is 1 where the flesh turns inwards. */
function coloured(into: Color, turn: number, z: number, deep: number, lip: number): void {
  let i = 0;
  while (i < stations.length - 2 && z > (stations[i + 1]?.[0] ?? 0)) i++;
  const [b, c] = [stations[i], stations[i + 1]];
  if (!b || !c || !inside || !ice || !edge || !hemmed) return;
  into.setHex(b[3]).lerp(other.setHex(c[3]), soft(z, b[0], c[0]));
  into.lerp(ice, 0.9 * ribbed(turn) * soft(z, -0.42, -0.2) * soft(z, 0.62, 0.4));
  into.lerp(other.copy(inside).lerp(hemmed, soft(z, -0.56, -0.64)), soft(deep, 0.35, 0.9));
  into.lerp(edge, 0.75 * lip);
}
const other = new Color();

/** How finely one third of it is cut: round it, along a window, along both ends, and outside in. */
interface Cut {
  readonly round: number;
  readonly long: number;
  readonly ends: number;
  readonly deep: number;
}

function shell({ round, long, ends, deep }: Cut) {
  const [points, tints, body, band]: number[][] = [[], [], [], []];
  const tint = new Color();
  const put = (at: Triple, turn: number, z: number, inner: number, lip = 0): number => {
    points?.push(...at);
    coloured(tint, turn, z, inner, lip);
    tints?.push(tint.r, tint.g, tint.b);
    return (points?.length ?? 0) / 3 - 1;
  };
  /** Sew two rows of points together. */
  const sew = (last: readonly number[], next: readonly number[], lit: boolean) => {
    for (let i = 0; i + 1 < last.length; i++) {
      const [a = 0, b = 0, c = 0, d = 0] = [last[i], last[i + 1], next[i + 1], next[i]];
      (lit ? band : body)?.push(a, b, c, a, c, d);
    }
  };
  const turns = Array.from({ length: 3 * round + 1 }, (_, i) => (i / round) * SECTOR);

  // Both ends: up the outside, round the rim, and back down the inside.
  for (const [from, to, rim] of [
    [BACK, -0.64, 0.02],
    [FRONT, 0.7, 0.02],
  ] as const) {
    const path: { readonly z: number; readonly inner: number; readonly over: number }[] = [];
    for (let i = 0; i <= ends; i++)
      path.push({ z: from + ((to - from) * i) / ends, inner: 0, over: 0 });
    for (let i = 1; i < deep; i++)
      path.push({ z: to, inner: 0.5 - 0.5 * cos((i / deep) * PI), over: sin((i / deep) * PI) });
    for (let i = ends; i >= 0; i--)
      path.push({ z: from + ((to - from) * i) / ends, inner: 1, over: 0 });
    let last: number[] = [];
    let was = 0;
    for (const { z, inner, over } of path) {
      const row = turns.map((turn) => {
        const [x, y, on] = flesh(turn, z, inner);
        return put([x, y, on + Math.sign(to) * rim * over], turn, z, inner);
      });
      // Light comes out of its lip, and out of a band above the hem and the skin inside of that.
      const mid = (z + was) / 2;
      const lit =
        to > 0 ? over > 0 || mid > 0.697 : inner < 0.5 ? mid < -0.505 && mid > -0.6 : mid < -0.6;
      if (last.length && to > 0) sew(last, row, lit);
      else if (last.length) sew(row, last, lit);
      last = row;
      was = z;
    }
  }

  // Between them: three squares of flesh with a window in each. Its lines run from the edge of the
  // square to that of the window, then round into the hollow, and out to the square again.
  const square: (readonly [across: number, up: number])[] = [];
  for (let i = 0; i < round; i++) square.push([i / round, 0]);
  for (let i = 0; i < long; i++) square.push([1, i / long]);
  for (let i = 0; i < round; i++) square.push([1 - i / round, 1]);
  for (let i = 0; i <= long; i++) square.push([0, 1 - i / long]);
  for (let sector = 0; sector < 3; sector++) {
    const centre = (sector + 0.5) * SECTOR;
    const path: { readonly near: number; readonly inner: number; readonly over: number }[] = [];
    for (let i = 0; i <= deep; i++)
      path.push({ near: 1 - (1 - i / deep) ** 1.5, inner: 0, over: 0 });
    for (let i = 1; i < deep; i++)
      path.push({ near: 1, inner: 0.5 - 0.5 * cos((i / deep) * PI), over: sin((i / deep) * PI) });
    for (let i = deep; i >= 0; i--)
      path.push({ near: 1 - (1 - i / deep) ** 1.5, inner: 1, over: 0 });
    let last: number[] = [];
    for (const { near, inner, over } of path) {
      const row = square.map(([across, up]) => {
        const [x, y] = [2 * across - 1, 2 * up - 1];
        // On the window, which has round ends, the point that lies in the same direction.
        const reach =
          (x ** 4 + y ** 4) ** -0.25 *
          sqrt(1 / (1 + (0.32 * (x * x * y * y)) / max(x ** 4, y ** 4)));
        const narrow = 1 - 0.16 * over;
        // The rear of a window is the narrower end.
        const waist = 1 - 0.22 * soft(-y * reach, -0.2, 1);
        const turn =
          centre + (x * (SECTOR / 2) * (1 - near) + x * reach * WIDE * waist * narrow * near);
        const z =
          (BACK + (FRONT - BACK) * up) * (1 - near) +
          (MIDDLE + y * reach * HALF * (1 - 0.05 * over)) * near;
        const lip = near ** 8 * (1 - inner);
        return put(flesh(turn, z, inner), turn, z, inner, lip);
      });
      if (last.length) sew(last, row, false);
      last = row;
    }
  }

  const whole = new BufferGeometry();
  whole.setAttribute('position', new Float32BufferAttribute(points ?? [], 3));
  whole.setAttribute('color', new Float32BufferAttribute(tints ?? [], 3));
  whole.setIndex([...(body ?? []), ...(band ?? [])]);
  // The seams are closed before it is known which way each point looks, so that none of them shows.
  const joined = mergeVertices(whole, 1e-4);
  joined.computeVertexNormals();
  const index = joined.getIndex()?.array ?? [];
  const part = (from: number, to: number) => {
    const loose = new BufferGeometry();
    loose.setIndex(Array.from(index.slice(from, to)));
    for (const name of ['position', 'normal', 'color'])
      loose.setAttribute(name, joined.getAttribute(name));
    // Only the points that this part has any use for.
    const own = mergeVertices(loose.toNonIndexed(), 1e-5);
    return own;
  };
  const split = body?.length ?? 0;
  return { body: part(0, split), band: part(split, index.length) };
}

/** A hollow swimmer at two levels of detail. Whoever moves it draws it. */
export function createMantle() {
  const levels = [
    shell({ round: 20, long: 26, ends: 11, deep: 6 }),
    shell({ round: 10, long: 12, ends: 6, deep: 3 }),
  ];
  let closed = false;
  const skin = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.05,
    emissive: 0x163944,
  });
  skin.color.setRGB(0.9, 1.1, 1);
  const glow = new MeshStandardMaterial({ color: 0xdadc8d });
  const light = new Color(0xdadc8d);
  return {
    levels,
    skin,
    glow,
    light,
    dispose() {
      if (closed) return;
      closed = true;
      skin.dispose();
      glow.dispose();
      for (const level of levels) {
        level.body.dispose();
        level.band.dispose();
      }
    },
  };
}
