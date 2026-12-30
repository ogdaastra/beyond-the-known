import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cache, loadRaw, PACK, RIM, save, SPAN, type Voxels } from './voxels';
import { nameOf, TILE, type Land, type Tile } from './world';

/**
 * Where two worn beds nearly part, or a groove is as narrow as the points are apart, strings, teeth
 * and pinholes are left that no rock has. This finds them all, and says for each point of them what
 * it should be: a string that holds nothing goes, one that holds something up gets a proper neck,
 * a sheet as thin as paper gets some body, and a hole that is too small for a diver is shut.
 */

/** Points that are looked at past the edge of a tile. Nothing longer than this counts as a string. */
const MORE = 12;
/** A prong shorter than this is only a rough place on the ground. */
const PRONG = 3;
/** A hole of so few points goes through a wall and no further. */
const WINDOW = 4;

/** Four numbers for each point that changes: x, y, z in the world, and 1 for rock or 0 for air. */
type Edits = Int32Array;
const editFile = (tile: Tile) => join(cache, `${nameOf(tile).replaceAll(',', '_')}.edits`);

/** Marks the points of one kind that lie in nothing broader than a string of them. */
export function strings(solid: Uint8Array, kind: number, wide: number, layer: number): Uint8Array {
  const many = solid.length;
  const broad = new Uint8Array(many);
  const steps = [1, wide, layer] as const;
  const like = (at: number) => solid[at] === kind;
  // Two by two by two of them are a body.
  const [a, b, c] = steps;
  const body = [0, a, b, c, a + b, a + c, b + c, a + b + c];
  for (let at = 0; at < many - layer - wide - 1; at++)
    if (body.every((step) => like(at + step))) for (const step of body) broad[at + step] = 1;
  // Three by three in one layer are a ledge, or a crack.
  for (const [p, q] of [
    [a, b],
    [a, c],
    [b, c],
  ] as const)
    for (let at = p + q; at < many - p - q; at++) {
      if (!like(at) || !like(at - p) || !like(at + p) || !like(at - q) || !like(at + q)) continue;
      if (!like(at - p - q) || !like(at - p + q) || !like(at + p - q) || !like(at + p + q))
        continue;
      for (const u of [-p, 0, p]) for (const v of [-q, 0, q]) broad[at + u + v] = 1;
    }
  const thin = new Uint8Array(many);
  for (let at = 0; at < many; at++) if (like(at) && !broad[at]) thin[at] = 1;
  return thin;
}

/** Points that touch, face to face, as lists. */
function clusters(marked: Uint8Array, steps: readonly number[]): number[][] {
  const left = marked.slice();
  const all: number[][] = [];
  for (let at = 0; at < left.length; at++) {
    if (!left[at]) continue;
    left[at] = 0;
    const own = [at];
    for (const here of own)
      for (const step of steps)
        if (left[here + step]) {
          left[here + step] = 0;
          own.push(here + step);
        }
    all.push(own);
  }
  return all;
}

/** Which body of rock each point belongs to, numbered from 1. */
function bodies(rock: Uint8Array, steps: readonly number[]): Int32Array {
  const label = new Int32Array(rock.length);
  const queue = new Int32Array(rock.length);
  let next = 0;
  for (let at = 0; at < rock.length; at++) {
    if (!rock[at] || label[at]) continue;
    label[at] = ++next;
    let [head, tail] = [0, 0];
    queue[tail++] = at;
    while (head < tail) {
      const here = queue[head++] ?? 0;
      for (const step of steps) {
        const to = here + step;
        if (!rock[to] || label[to]) continue;
        label[to] = next;
        queue[tail++] = to;
      }
    }
  }
  return label;
}

/** What has to change in the strings that begin in this tile. */
export function untangle(land: Land, tile: Tile): Edits {
  const wide = TILE + 2 * MORE;
  const layer = wide * wide;
  const [low, high] = [tile.low - MORE, tile.high + MORE];
  const tall = high - low + 1;
  const solid = new Uint8Array(layer * tall);
  /** Points more than half a metre inside their own kind: a post, or a way through for a diver. */
  const stout = new Uint8Array(layer * tall);
  const HALF = 0.45 * PACK;
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const at = (under: boolean) =>
        land.tiles.find((t) => t.x === tile.x + dx && t.z === tile.z + dz && !!t.under === under);
      const [over, below] = [at(false), at(true)];
      const [top, foot] = [over && loadRaw(over), below && loadRaw(below)];
      const [x0, z0] = [dx * TILE + MORE, dz * TILE + MORE];
      for (let k = Math.max(0, z0); k < Math.min(wide, z0 + TILE); k++)
        for (let i = Math.max(0, x0); i < Math.min(wide, x0 + TILE); i++)
          for (let j = 0; j < tall; j++) {
            const y = low + j;
            const from: Voxels | undefined = top && y >= top.low ? top : (foot ?? top);
            let d = -PACK;
            if (from && y >= from.low + from.tall) d = PACK;
            else if (from && y >= from.low)
              d = from.data[((y - from.low) * SPAN + k - z0 + RIM) * SPAN + i - x0 + RIM] ?? 1;
            const at = (j * wide + k) * wide + i;
            if (d < 0) solid[at] = 1;
            if (Math.abs(d) > HALF) stout[at] = 1;
          }
    }
  const steps = [1, -1, wide, -wide, layer, -layer];
  const round: number[] = [];
  for (const a of [-layer, 0, layer])
    for (const b of [-wide, 0, wide])
      for (const c of [-1, 0, 1]) if (a || b || c) round.push(a + b + c);
  const place = (at: number) =>
    [at % wide, Math.floor((at % layer) / wide), Math.floor(at / layer)] as const;
  const box = (own: readonly number[]) => {
    const [min, max] = [
      [Infinity, Infinity, Infinity],
      [-Infinity, -Infinity, -Infinity],
    ];
    for (const at of own)
      place(at).forEach((v, e) => {
        min[e] = Math.min(min[e] ?? v, v);
        max[e] = Math.max(max[e] ?? v, v);
      });
    return { min, max };
  };
  /** It lies wholly in what can be seen from here. */
  const whole = ({ min, max }: ReturnType<typeof box>) =>
    min.every((v) => v > 1) && max.every((v, e) => v < (e === 2 ? tall : wide) - 2);
  /** In how many separate places a string is fixed to more of its own kind. */
  const ends = (own: readonly number[], thin: Uint8Array, kind: number): number[] => {
    const touched = new Set<number>();
    for (const at of own)
      for (const step of steps)
        if (solid[at + step] === kind && !thin[at + step]) touched.add(at + step);
    const firsts: number[] = [];
    while (touched.size) {
      const [at = 0] = touched;
      firsts.push(at);
      touched.delete(at);
      const queue = [at];
      for (const here of queue)
        for (const step of round) if (touched.delete(here + step)) queue.push(here + step);
    }
    return firsts;
  };
  const edits: number[] = [];
  const edited = new Map<number, 0 | 1>();
  const mine = (own: readonly number[]) => {
    const [i, k, j] = place(own[0] ?? 0);
    return (
      i >= MORE && i < MORE + TILE && k >= MORE && k < MORE + TILE && j >= MORE && j <= tall - MORE
    );
  };
  const write = (at: number, rock: 0 | 1) => {
    if (rock || !edited.has(at)) edited.set(at, rock);
    const [i, k, j] = place(at);
    edits.push(tile.x * TILE + i - MORE, low + j, tile.z * TILE + k - MORE, rock);
  };

  // Where the rim of a ledge was given some body from below, some points of it got it and others did
  // not. Those that hang there by themselves are a row of teeth.
  const sides = [1, -1, wide, -wide];
  const teeth: number[] = [];
  for (let at = layer; at < solid.length - layer; at++)
    if (solid[at] && solid[at + layer] && !solid[at - layer])
      if (sides.reduce((sum, step) => sum + (solid[at + step] ?? 0), 0) < 2) teeth.push(at);
  for (const at of teeth) {
    solid[at] = 0;
    if (mine([at])) write(at, 0);
  }

  // Holes first: with those shut, a row of teeth is a wall.
  const holes = strings(solid, 0, wide, layer);
  const open = bodies(
    solid.map((rock, at) => (rock || holes[at] ? 0 : 1)),
    steps,
  );
  // One that a diver fits through is only a window when it is short, with the same water on both sides.
  for (const own of clusters(holes, steps)) {
    if (!own.some((at) => stout[at])) continue;
    const sides = new Set(ends(own, holes, 0).map((at) => open[at]));
    if (sides.size > 1 || own.length > WINDOW) for (const at of own) if (stout[at]) holes[at] = 0;
  }
  for (const own of clusters(holes, steps)) {
    if (!whole(box(own)) || ends(own, holes, 0).length < 2) continue;
    for (const at of own) solid[at] = 1;
    if (mine(own)) for (const at of own) write(at, 1);
  }
  const thin = strings(solid, 1, wide, layer);
  for (const own of clusters(thin, steps))
    if (own.filter((at) => stout[at]).length > 0.6 * own.length) for (const at of own) thin[at] = 0;
  const rest = solid.map((rock, at) => (rock && !thin[at] ? 1 : 0));
  const label = bodies(rest, steps);
  for (const own of clusters(thin, steps)) {
    if (!mine(own)) continue;
    const size = box(own);
    if (!whole(size)) continue;
    const fixed = ends(own, thin, 1);
    const long = Math.max(...size.max.map((v, e) => v - (size.min[e] ?? v) + 1));
    if (fixed.length < 2) {
      if (long >= PRONG || !fixed.length) for (const at of own) write(at, 0);
      continue;
    }
    if (new Set(fixed.map((at) => label[at])).size < 2) {
      for (const at of own) write(at, 0);
      continue;
    }
    const neck = new Set<number>();
    for (const at of own) for (const step of steps) if (!solid[at + step]) neck.add(at + step);
    for (const at of neck) write(at, 1);
  }

  // A sheet that is one point thick is paper. It gets a second one behind it: a roof from below, so
  // that the ground on it stays as it is, and a wall on the side where there is more room.
  for (const [at, rock] of edited) solid[at] = rock;
  for (const step of [layer, 1, wide]) {
    const sheet = new Uint8Array(solid.length);
    for (let at = step; at < solid.length - step; at++)
      if (solid[at] && !solid[at - step] && !solid[at + step]) sheet[at] = 1;
    const along = steps.filter((other) => Math.abs(other) !== step);
    for (const own of clusters(sheet, along)) {
      if (!mine(own) || !whole(box(own))) continue;
      const hearts = own.filter((at) => along.every((other) => sheet[at + other]));
      if (hearts.length < (step === layer ? 4 : 2)) continue;
      const room = (way: number) => own.reduce((sum, at) => sum + (solid[at + 2 * way] ? 0 : 1), 0);
      const way = step === layer || room(-step) > room(step) ? -step : step;
      // The rim stays as thin as it was.
      const inner = new Set(hearts.flatMap((at) => [at, ...along.map((other) => at + other)]));
      for (const at of inner) write(at + way, 1);
    }
  }
  return Int32Array.from(edits);
}

export function keep(tile: Tile, edits: Edits): void {
  mkdirSync(cache, { recursive: true });
  writeFileSync(editFile(tile), Buffer.from(edits.buffer, edits.byteOffset, edits.byteLength));
}

/** Everything that has been found, by the tile that it begins in. */
export const kept = (tile: Tile): Edits =>
  new Int32Array(new Uint8Array(readFileSync(editFile(tile))).buffer);

/** Puts the changes in, on both sides of every border alike. */
export function knit(land: Land): number {
  const all = land.tiles.map((tile) => [tile, kept(tile)] as const);
  let many = 0;
  const [ROCK, AIR] = [-Math.round(0.55 * PACK), Math.round(0.45 * PACK)];
  for (const tile of land.tiles) {
    const voxels = loadRaw(tile);
    const { low, tall, data } = voxels;
    const [x0, z0] = [tile.x * TILE - RIM, tile.z * TILE - RIM];
    // Where a neck is made in the place of what another string has left, the rock wins.
    for (const pass of [0, 1])
      for (const [from, edits] of all) {
        if (Math.abs(from.x - tile.x) > 1 || Math.abs(from.z - tile.z) > 1) continue;
        for (let n = 0; n < edits.length; n += 4) {
          if (edits[n + 3] !== pass) continue;
          const [i, j, k] = [
            (edits[n] ?? 0) - x0,
            (edits[n + 1] ?? 0) - low,
            (edits[n + 2] ?? 0) - z0,
          ];
          if (i < 0 || k < 0 || i >= SPAN || k >= SPAN || j < 0 || j >= tall) continue;
          data[(j * SPAN + k) * SPAN + i] = pass ? ROCK : AIR;
        }
        if (from === tile) many += edits.length / 8;
      }
    save(tile, voxels);
  }
  return many;
}
