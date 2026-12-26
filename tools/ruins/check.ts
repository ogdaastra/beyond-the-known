/**
 * Looks for what is wrong with the ruins: `npx tsx tools/ruins/check.ts [ruin]`.
 *
 * - `ground`: land comes up through a floor, or lies bare in the middle of one
 * - `floats`: a piece that touches nothing
 * - `flicker`: two faces of different pieces in the same plane
 * - `hollow`: somebody who stands or swims there sees a face from behind, and so sees through it
 *
 * The whole list goes to node_modules/.cache/ruins. These are places to look at. Only a picture says whether something is really wrong.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Vector3 } from 'three';
import type { Vec3 } from '../../src/contracts';
import { readFaces, type Faces } from '../terrain/faces';
import { readTile } from '../../src/world/terrain/decode';
import { TILE } from '../terrain/world';
import { gather } from './gather';
import { Rays } from './rays';

/** Water, light, and what moves about has no business with the ground. */
const PASSING =
  /passing|bubble|water|^$|halo|mist|fronds|pools?$|pulse|lattice|lens|panes|collar-|slider|gate-|vault-door|shutter|platform|weight|cords|car$|hand-|leaf-|bar-|vane-\d|stone-\d|door-|needle|prism|glow|heart|core$/;

/** Everything of one piece shares its corners. */
export interface Piece {
  readonly ruin: string;
  readonly name: string;
  readonly faces: number[];
  readonly low: Vec3;
  readonly high: Vec3;
}
export interface Stones {
  /** Nine numbers for every face. */
  readonly corners: Float32Array;
  readonly pieces: Piece[];
  /** Which piece a face belongs to. */
  readonly owner: Uint32Array;
}

export function stones(only?: string, land?: Faces): Stones {
  const corners: number[] = [];
  const pieces: Piece[] = [];
  const owner: number[] = [];
  const v = new Vector3();
  for (const { ruin, name, object } of gather(only, land).drawn) {
    if (PASSING.test(name)) continue;
    const { position } = object.geometry.attributes;
    const { index } = object.geometry;
    if (!position?.count) continue;
    const names = new Map<string, number>();
    const up: number[] = [];
    const root = (i: number): number => {
      while (up[i] !== i) i = up[i] = up[up[i] ?? 0] ?? 0;
      return i;
    };
    const ids: number[] = [];
    const first = corners.length / 9;
    const many = index ? index.count : position.count;
    for (let n = 0; n < many; n++) {
      v.fromBufferAttribute(position, index ? index.getX(n) : n).applyMatrix4(object.matrixWorld);
      corners.push(v.x, v.y, v.z);
      const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
      let id = names.get(key);
      if (id === undefined) names.set(key, (id = up.push(up.length) - 1));
      ids.push(id);
      if (n % 3) up[root(id)] = root(ids[n - 1] ?? 0);
    }
    const own = new Map<number, number>();
    for (let n = 0; n < many; n += 3) {
      const r = root(ids[n] ?? 0);
      let p = own.get(r);
      if (p === undefined) {
        own.set(r, (p = pieces.length));
        pieces.push({
          ruin,
          name,
          faces: [],
          low: [Infinity, Infinity, Infinity],
          high: [-Infinity, -Infinity, -Infinity],
        });
      }
      const piece = pieces[p];
      if (!piece) continue;
      const face = first + n / 3;
      piece.faces.push(face);
      owner.push(p);
      for (let c = 0; c < 9; c++) {
        const [k, value] = [c % 3, corners[9 * face + c] ?? 0];
        const [low, high] = [piece.low, piece.high] as unknown as [number[], number[]];
        if (value < (low[k] ?? 0)) low[k] = value;
        if (value > (high[k] ?? 0)) high[k] = value;
      }
    }
  }
  return { corners: new Float32Array(corners), pieces, owner: new Uint32Array(owner) };
}

/** The faces of the land that lie near enough to any of the stones to matter. */
export async function landRound({ pieces }: Stones, reach = 16): Promise<Float32Array> {
  const CELL = 16;
  const near = new Set<string>();
  for (const { low, high } of pieces)
    for (
      let i = Math.floor((low[0] - reach) / CELL);
      i <= Math.floor((high[0] + reach) / CELL);
      i++
    )
      for (
        let k = Math.floor((low[2] - reach) / CELL);
        k <= Math.floor((high[2] + reach) / CELL);
        k++
      )
        near.add(`${String(i)},${String(k)}`);
  const tiles = join(import.meta.dirname, '../../public/streamed');
  const out: number[] = [];
  for (const file of readdirSync(tiles)) {
    const name = /^(?:land|under)_([ew])(\d+)_([ns])(\d+)\.bin$/.exec(file);
    if (!name) continue;
    const x0 = Number(name[2]) * (name[1] === 'w' ? -TILE : TILE),
      z0 = Number(name[4]) * (name[3] === 'n' ? -TILE : TILE);
    let wanted = false;
    for (let i = 0; i < 8 && !wanted; i++)
      for (let k = 0; k < 8; k++)
        if (near.has(`${String(x0 / CELL + i)},${String(z0 / CELL + k)}`)) wanted = true;
    if (!wanted) continue;
    const { positions, solid } = await readTile(gunzipSync(readFileSync(join(tiles, file))), false);
    if (!solid) continue;
    for (let n = 0; n < solid.length; n += 3) {
      const a = 3 * (solid[n] ?? 0);
      const key = `${String(Math.floor(((positions[a] ?? 0) + x0) / CELL))},${String(Math.floor(((positions[a + 2] ?? 0) + z0) / CELL))}`;
      if (!near.has(key)) continue;
      for (let c = 0; c < 3; c++) {
        const i = 3 * (solid[n + c] ?? 0);
        out.push((positions[i] ?? 0) + x0, positions[i + 1] ?? 0, (positions[i + 2] ?? 0) + z0);
      }
    }
  }
  return new Float32Array(out);
}

export interface Fault {
  readonly kind: 'ground' | 'floats' | 'flicker' | 'hollow';
  readonly what: string;
  readonly at: Vec3;
  readonly size: number;
  /** The two pieces and the way they look. */
  readonly note?: string;
}

const DOWN: Vec3 = [0, -1, 0];
const UP: Vec3 = [0, 1, 0];
const normal = (c: Float32Array, face: number): readonly [n: Vec3, area: number] => {
  const o = 9 * face;
  const u = [0, 1, 2].map((k) => (c[o + 3 + k] ?? 0) - (c[o + k] ?? 0)) as unknown as Vec3;
  const w = [0, 1, 2].map((k) => (c[o + 6 + k] ?? 0) - (c[o + k] ?? 0)) as unknown as Vec3;
  const n: Vec3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const long = Math.hypot(...n) || 1;
  return [[n[0] / long, n[1] / long, n[2] / long], long / 2];
};

/** Bare land with floor on opposite sides of it. */
export function throughFloors(stone: Rays, land: Rays, { pieces, corners }: Stones): Fault[] {
  const STEP = 0.4;
  const seen = new Set<string>();
  const found: Fault[] = [];
  /** What feet would come down on here: how high, and whether that is stone. */
  const under = (x: number, y: number, z: number) => {
    const s = stone.cast([x, y, z], DOWN, 3.4);
    const g = land.cast([x, y, z], DOWN, 3.4);
    if (!s && !g) return null;
    return (s?.far ?? 99) <= (g?.far ?? 99) + 0.004
      ? { y: y - (s?.far ?? 0), stone: true }
      : { y: y - (g?.far ?? 0), stone: false };
  };
  for (const { faces, name } of pieces)
    for (const face of faces) {
      const [[, up], area] = normal(corners, face);
      if (up < 0.9 || area < 0.1) continue;
      const o = 9 * face;
      const xs = [corners[o], corners[o + 3], corners[o + 6]].map(Number);
      const zs = [corners[o + 2], corners[o + 5], corners[o + 8]].map(Number);
      const y = corners[o + 1] ?? 0;
      for (
        let i = Math.floor((Math.min(...xs) - 1.2) / STEP);
        i <= Math.ceil((Math.max(...xs) + 1.2) / STEP);
        i++
      )
        for (
          let k = Math.floor((Math.min(...zs) - 1.2) / STEP);
          k <= Math.ceil((Math.max(...zs) + 1.2) / STEP);
          k++
        ) {
          const key = `${String(i)},${String(k)},${String(Math.round(y))}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const [x, z] = [i * STEP, k * STEP];
          const eye = y + 1.5;
          // Rock above the eye means that nobody stands here.
          if (land.cast([x, eye, z], UP, 30)?.behind) continue;
          const here = under(x, eye, z);
          if (!here || here.stone || Math.abs(here.y - y) > 0.9) continue;
          const paved = (dx: number, dz: number) =>
            [0.4, 0.8, 1.2].some((far) => {
              const it = under(x + dx * far, eye, z + dz * far);
              return it?.stone === true && Math.abs(it.y - here.y) < 0.8;
            });
          if ((paved(1, 0) && paved(-1, 0)) || (paved(0, 1) && paved(0, -1)))
            found.push({ kind: 'ground', what: name, at: [x, here.y, z], size: STEP * STEP });
        }
    }
  return found;
}

/** Pieces that no ground carries, not even by way of the pieces that they touch. */
export function floating(stone: Rays, land: Rays, { pieces, corners, owner }: Stones): Fault[] {
  const TOUCH = 0.03;
  const GROUND = pieces.length;
  const up = Array.from({ length: pieces.length + 1 }, (_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i] ?? 0] ?? 0;
    return i;
  };
  const join = (a: number, b: number) => {
    up[root(a)] = root(b);
  };
  const least = new Float32Array(pieces.length).fill(9);
  pieces.forEach((piece, own) => {
    const mine = (face: number) => owner[face] === own;
    const feel = (from: Vec3, way: Vec3, far: number) => {
      const s = stone.cast(from, way, far, mine);
      if (s) join(own, owner[s.face] ?? own);
      if (land.cast(from, way, far)) join(own, GROUND);
    };
    for (const face of piece.faces) {
      const at = [0, 1, 2].map((c) =>
        [0, 1, 2].map((k) => corners[9 * face + 3 * c + k] ?? 0),
      ) as unknown as readonly [Vec3, Vec3, Vec3];
      // Along each edge, and a little past both of its ends.
      at.forEach((a, c) => {
        const b = at[(c + 1) % 3] ?? a;
        const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
        const long = Math.hypot(...d);
        if (long < 1e-4) return;
        const way: Vec3 = [d[0] / long, d[1] / long, d[2] / long];
        feel(
          [a[0] - way[0] * TOUCH, a[1] - way[1] * TOUCH, a[2] - way[2] * TOUCH],
          way,
          long + 2 * TOUCH,
        );
      });
      const [n] = normal(corners, face);
      const middle = [0, 1, 2].map(
        (k) => ((at[0][k] ?? 0) + (at[1][k] ?? 0) + (at[2][k] ?? 0)) / 3,
      ) as unknown as Vec3;
      feel(
        [middle[0] - n[0] * 0.005, middle[1] - n[1] * 0.005, middle[2] - n[2] * 0.005],
        n,
        TOUCH,
      );
      for (const way of [n, DOWN])
        for (const rays of [stone, land]) {
          const hit = rays.cast(middle, way, least[own], rays === stone ? mine : undefined);
          if (hit) least[own] = Math.min(least[own] ?? 9, hit.far);
        }
    }
  });
  return pieces.flatMap((piece, own) =>
    root(own) === root(GROUND)
      ? []
      : [
          {
            kind: 'floats' as const,
            what: `${piece.name} x${String(piece.faces.length)}`,
            at: [0, 1, 2].map(
              (k) => ((piece.low[k] ?? 0) + (piece.high[k] ?? 0)) / 2,
            ) as unknown as Vec3,
            size: least[own] ?? 9,
          },
        ],
  );
}

/** Faces of two pieces that lie in one plane, look the same way and can both be seen. */
export function flickering(stone: Rays, land: Rays, { pieces, corners, owner }: Stones): Fault[] {
  const found: Fault[] = [];
  const NEAR = 0.0035;
  pieces.forEach((piece, own) => {
    for (const face of piece.faces) {
      const [n, area] = normal(corners, face);
      if (area < 0.01) continue;
      const o = 9 * face;
      let hits = 0;
      const tries = [
        [1 / 3, 1 / 3],
        [0.6, 0.2],
        [0.2, 0.6],
        [0.2, 0.2],
        [0.45, 0.45],
        [0.1, 0.45],
        [0.45, 0.1],
      ] as const;
      let at: Vec3 = [0, 0, 0];
      for (const [u, w] of tries) {
        const p = [0, 1, 2].map(
          (k) =>
            (corners[o + k] ?? 0) * (1 - u - w) +
            (corners[o + 3 + k] ?? 0) * u +
            (corners[o + 6 + k] ?? 0) * w,
        ) as unknown as Vec3;
        const from: Vec3 = [p[0] + n[0] * NEAR, p[1] + n[1] * NEAR, p[2] + n[2] * NEAR];
        const back: Vec3 = [-n[0], -n[1], -n[2]];
        const hit = stone.cast(from, back, 2 * NEAR, (f) => (owner[f] ?? 0) <= own);
        if (!hit || hit.behind) continue;
        const [m] = normal(corners, hit.face);
        if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] < 0.9999) continue;
        // Nobody sees what is shut in between two stones.
        const over = stone.cast(from, n, 0.12);
        if (over || land.cast(from, n, 0.12)) continue;
        hits++;
        at = p;
      }
      if (hits)
        found.push({
          kind: 'flicker',
          what: piece.name,
          at,
          size: (area * hits) / tries.length,
          note: n.map((v) => v.toFixed(1)).join(),
        });
    }
  });
  return found;
}

/** Places where somebody can be, and from there every face that is seen from behind. */
export function hollows(stone: Rays, land: Rays, { pieces, owner }: Stones): Fault[] {
  const STEP = 2.5;
  const spots = new Set<string>();
  for (const { low, high } of pieces)
    for (let i = Math.floor((low[0] - 4) / STEP); i <= Math.ceil((high[0] + 4) / STEP); i++)
      for (let j = Math.floor((low[1] - 3) / STEP); j <= Math.ceil((high[1] + 2) / STEP); j++)
        for (let k = Math.floor((low[2] - 4) / STEP); k <= Math.ceil((high[2] + 4) / STEP); k++)
          spots.add(`${String(i)},${String(j)},${String(k)}`);
  const many = 72;
  const dirs = Array.from({ length: many }, (_, i): Vec3 => {
    const h = 1 - (2 * i + 1) / many;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - h * h);
    return [r * Math.cos(a), h, r * Math.sin(a)];
  });
  const worst = new Map<number, { size: number; at: Vec3 }>();
  for (const spot of spots) {
    const [i = 0, j = 0, k = 0] = spot.split(',').map(Number);
    const eye: Vec3 = [i * STEP + 0.31, j * STEP + 0.17, k * STEP + 0.23];
    // Above the ground by a man's height and a half at most, unless it is under water.
    const sky = land.cast(eye, UP, 400);
    if (sky?.behind) continue;
    const ground = land.cast(eye, DOWN, 60);
    if (!ground || ground.behind) continue;
    const footing = stone.cast(eye, DOWN, 60);
    if (eye[1] > 0 && Math.min(ground.far, footing?.far ?? 99) > 3) continue;
    // Room to turn in. Behind a wall or inside a stone there is none.
    if (dirs.some((dir) => (stone.cast(eye, dir, 0.45) ?? land.cast(eye, dir, 0.45)) !== null))
      continue;
    let shut = 0;
    let met = 0;
    const seen: [number, Vec3][] = [];
    for (const dir of dirs) {
      const s = stone.cast(eye, dir, 40);
      if (!s) continue;
      const g = land.cast(eye, dir, s.far);
      if (g) continue;
      met++;
      if (!s.behind) continue;
      shut++;
      seen.push([
        owner[s.face] ?? 0,
        [eye[0] + dir[0] * s.far, eye[1] + dir[1] * s.far, eye[2] + dir[2] * s.far],
      ]);
    }
    if (shut > met * 0.7) continue;
    for (const [piece, at] of seen) {
      const old = worst.get(piece);
      if (old) old.size++;
      else worst.set(piece, { size: 1, at });
    }
  }
  return [...worst].map(([piece, { size, at }]) => ({
    kind: 'hollow',
    what: pieces[piece]?.name ?? '',
    at,
    size,
  }));
}

export async function check(
  only?: string,
  kinds = 'ground,floats,flicker,hollow',
): Promise<Fault[]> {
  const all = stones(only, await readFaces());
  const stone = new Rays(all.corners);
  const land = new Rays(await landRound(all));
  const found: Fault[] = [];
  for (const [kind, look] of [
    ['ground', throughFloors],
    ['floats', floating],
    ['flicker', flickering],
    ['hollow', hollows],
  ] as const) {
    if (!kinds.includes(kind)) continue;
    found.push(...look(stone, land, all));
  }
  return found;
}

if (process.argv[1]?.endsWith('check.ts')) {
  const [only, kinds] = process.argv.slice(2);
  const t = Date.now();
  const found = await check(only === 'all' ? undefined : only, kinds);
  /** Faults close together are one. */
  const near = new Map<string, Fault & { many: number }>();
  for (const fault of found) {
    const key = [fault.kind, fault.what, ...fault.at.map((v) => Math.round(v / 5))].join();
    const old = near.get(key);
    if (!old) near.set(key, { ...fault, many: 1 });
    else
      near.set(key, {
        ...old,
        size: fault.kind === 'floats' ? Math.max(old.size, fault.size) : old.size + fault.size,
        many: old.many + 1,
      });
  }
  const list = [...near.values()].sort((a, b) => a.kind.localeCompare(b.kind) || b.size - a.size);
  const out = join(import.meta.dirname, '../../node_modules/.cache/ruins');
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${only ?? 'all'}.json`), JSON.stringify(list));
  for (const kind of new Set(list.map((fault) => fault.kind))) {
    const each = list.filter((fault) => fault.kind === kind);
    console.log(`\n${kind}: ${String(each.length)} places`);
    for (const f of each.slice(0, 45))
      console.log(
        `  ${f.size.toFixed(2)}  ${f.what}  ${f.at.map((v) => v.toFixed(1)).join(',')}  (${String(f.many)}) ${f.note ?? ''}`,
      );
  }
  console.log(`\n${String((Date.now() - t) / 1000)} s`);
  process.exit(0);
}
