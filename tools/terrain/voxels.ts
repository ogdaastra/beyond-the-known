import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { face, smax, smin, type Piece } from './shapes';
import { clamp, noise, smooth } from './noise';
import { TILE, type Land, type Tile } from './world';

/** Points past the edge of a tile that it shares with its neighbours, for joins and shading. */
export const RIM = 2;
export const SPAN = TILE + 2 * RIM + 1;
/** Metres either side of the surface that the stored distances can tell apart. */
const DEEPEST = 8;
export const PACK = 32767 / DEEPEST;

export const cache = join(process.cwd(), 'node_modules/.cache/terrain');
type Which = Pick<Tile, 'x' | 'z' | 'under'>;
export const voxelFile = ({ x, z, under }: Which) =>
  join(cache, `${x}_${z}${under ? '_under' : ''}.vox`);
/** The same just as it was carved, before anything in it was mended. */
export const rawFile = (tile: Which) => voxelFile(tile).replace(/vox$/, 'raw');

/** Signed distances for one tile, a metre apart. Below zero is rock. Ordered y, then z, then x. */
export interface Voxels {
  readonly low: number;
  readonly tall: number;
  readonly data: Int16Array;
}

/** The first look goes a little past the last point, so that neighbours agree on what is there. */
const WIDE = SPAN + 4;

/** Everything worth knowing about the open ground, a metre apart, for one tile and its rim. */
function survey(land: Land, ox: number, oz: number) {
  const height = new Float32Array(WIDE * WIDE),
    lean = new Float32Array(WIDE * WIDE),
    bare = new Float32Array(WIDE * WIDE),
    worn = new Float32Array(WIDE * WIDE);
  for (let k = 0; k < WIDE; k++)
    for (let i = 0; i < WIDE; i++) {
      const x = ox + i - RIM,
        z = oz + k - RIM;
      const at = k * WIDE + i;
      height[at] = land.height(x, z);
      const dx = (land.height(x + 1.5, z) - land.height(x - 1.5, z)) / 3,
        dz = (land.height(x, z + 1.5) - land.height(x, z - 1.5)) / 3;
      const steep = Math.hypot(dx, dz);
      lean[at] = 1 / Math.sqrt(1 + steep * steep);
      bare[at] = clamp(smooth(steep, 0.75, 1.7) + (land.bare?.(x, z) ?? 0));
      worn[at] = smooth(steep, 1.2, 2.6) * (land.worn?.(x, z) ?? 0);
    }
  return { height, lean, bare, worn };
}

/** Metres that a cliff is worn back at this level: a thick soft bed between two hard ones. */
function hollowed(x: number, y: number, z: number): number {
  const level = (y + 7 * noise(x / 97, 15, z / 97) + 0.06 * x) / 23;
  const part = level - Math.floor(level);
  const deep = 4.4 + 2.6 * noise(x / 29, 16 + Math.floor(level), z / 29);
  return deep * smooth(part, 0.3, 0.44) * (1 - smooth(part, 0.5, 0.72));
}

export function carve(land: Land, tile: Tile): Voxels {
  const ox = tile.x * TILE,
    oz = tile.z * TILE;
  const { low } = tile;
  const tall = tile.high - low + 1;
  const { height, lean, bare, worn } = survey(land, ox, oz);
  const eaten = worn.some((v) => v > 0.02);
  const CLOSE = eaten ? 9 : 5;
  const data = new Int16Array(SPAN * SPAN * tall);
  const local = land.pieces.filter(
    // As far as the cells below look, or this tile and the next do not agree on what is between them.
    ({ box: [x0, , z0, x1, , z1], k: soft }) =>
      x1 > ox - 11 - soft &&
      x0 < ox + TILE + 11 + soft &&
      z1 > oz - 11 - soft &&
      z0 < oz + TILE + 11 + soft,
  );

  const point = (pieces: readonly Piece[], x: number, y: number, z: number) => {
    const at = (z - oz + RIM) * WIDE + (x - ox + RIM);
    let d = (y - (height[at] ?? 0)) * (lean[at] ?? 1);
    const rock = bare[at] ?? 0;
    if (rock > 0.02 && Math.abs(d) < 5) {
      const usual = () => face(x, y, z);
      d += rock * (land.grain?.(x, y, z, usual) ?? usual());
    }
    const give = worn[at] ?? 0;
    if (give > 0.02 && Math.abs(d) < 9) {
      const usual = hollowed(x, y, z);
      d += give * (land.hollow?.(x, y, z, usual) ?? usual);
    }
    for (const { add, k: soft, box, d: shape } of pieces) {
      const pad = soft + 5;
      if (
        x < box[0] - pad ||
        y < box[1] - pad ||
        z < box[2] - pad ||
        x > box[3] + pad ||
        y > box[4] + pad ||
        z > box[5] + pad
      )
        continue;
      const s = shape(x, y, z);
      d = add ? smin(d, s, soft) : smax(d, -s, soft);
    }
    return d;
  };

  // Look every four metres first, and only look closer where the surface could be.
  const STEP = 4;
  const wide = Math.ceil(SPAN / STEP) + 1,
    up = Math.ceil(tall / STEP) + 1;
  const coarse = new Float32Array(wide * wide * up);
  const near: Piece[][] = [];
  const CELL = 16;
  const cells = Math.ceil(SPAN / CELL) + 1;
  for (let k = 0; k < cells; k++)
    for (let i = 0; i < cells; i++) {
      const x = ox - RIM + i * CELL,
        z = oz - RIM + k * CELL;
      near.push(
        local.filter(
          ({ box: [x0, , z0, x1, , z1], k: soft }) =>
            x1 > x - 9 - soft &&
            x0 < x + CELL + 9 + soft &&
            z1 > z - 9 - soft &&
            z0 < z + CELL + 9 + soft,
        ),
      );
    }
  const piecesAt = (i: number, k: number) =>
    near[Math.floor(k / CELL) * cells + Math.floor(i / CELL)] ?? [];
  for (let j = 0; j < up; j++)
    for (let k = 0; k < wide; k++)
      for (let i = 0; i < wide; i++)
        coarse[(j * wide + k) * wide + i] = point(
          piecesAt(i * STEP, k * STEP),
          ox - RIM + i * STEP,
          low + j * STEP,
          oz - RIM + k * STEP,
        );
  for (let j = 0; j < tall; j += STEP)
    for (let k = 0; k < SPAN; k += STEP)
      for (let i = 0; i < SPAN; i += STEP) {
        const base = ((j / STEP) * wide + k / STEP) * wide + i / STEP;
        const first = coarse[base] ?? 0;
        let least = Infinity,
          crosses = false;
        for (const step of [0, 1, wide, wide + 1]) {
          for (const over of [0, wide * wide]) {
            const v = coarse[base + step + over] ?? 0;
            least = Math.min(least, Math.abs(v));
            if (v < 0 !== first < 0) crosses = true;
          }
        }
        const close = crosses || least < CLOSE;
        const pieces = piecesAt(i, k);
        for (let b = j; b < Math.min(tall, j + STEP); b++)
          for (let c = k; c < Math.min(SPAN, k + STEP); c++)
            for (let a = i; a < Math.min(SPAN, i + STEP); a++) {
              const d = close ? point(pieces, ox - RIM + a, low + b, oz - RIM + c) : first;
              data[(b * SPAN + c) * SPAN + a] = pack(d);
            }
      }
  const firm = new Uint8Array(SPAN * SPAN);
  for (let k = 0; k < SPAN; k++)
    for (let i = 0; i < SPAN; i++)
      firm[k * SPAN + i] = (land.worn?.(ox + i - RIM, oz + k - RIM) ?? 0) > 0.02 ? 0 : 1;
  return { low, tall, data: thicken(blunt(data, tall), { low, tall }, firm) };
}

/**
 * Wears away tips that are one point thick each way, from the top down. At a metre to the point
 * they come out as needles. A thin neck with rock on top of it is left alone: it holds that up.
 */
function blunt(data: Int16Array, tall: number): Int16Array {
  const out = data.slice();
  const AIR = Math.round(0.25 * PACK);
  for (let j = tall - 2; j >= 0; j--)
    for (let k = 1; k < SPAN - 1; k++)
      for (let i = 1; i < SPAN - 1; i++) {
        const at = (j * SPAN + k) * SPAN + i;
        const alone =
          (data[at] ?? 0) < 0 &&
          (out[at + SPAN * SPAN] ?? 0) > 0 &&
          (data[at - 1] ?? 0) > 0 &&
          (data[at + 1] ?? 0) > 0 &&
          (data[at - SPAN] ?? 0) > 0 &&
          (data[at + SPAN] ?? 0) > 0;
        if (alone) out[at] = AIR;
      }
  return out;
}

/**
 * A ledge or a roof that is thinner than a metre comes out like paper, and may vanish altogether when
 * its shape is made simpler. So it is given some body, above and below alike. Where people have
 * built already (`firm`) the top stays just as it is, and under water nothing is changed at all.
 */
function thicken(
  data: Int16Array,
  { low, tall }: Pick<Voxels, 'low' | 'tall'>,
  firm: Uint8Array,
): Int16Array {
  const LAYER = SPAN * SPAN;
  const HEART = -Math.round(0.6 * PACK),
    SKIN = Math.round(0.35 * PACK);
  for (let at = 2 * LAYER; at < (tall - 1) * LAYER; at++) {
    const here = data[at] ?? 1,
      above = data[at + LAYER] ?? -1,
      below = data[at - LAYER] ?? -1;
    if (here >= 0 || above < 0 || below < 0) continue;
    if (here / (here - above) + here / (here - below) > 0.95) continue;
    if (firm[at % LAYER]) {
      const beneath = data[at - 2 * LAYER] ?? -1;
      if (low + Math.floor(at / LAYER) > 2 && beneath > SKIN) data[at - LAYER] = HEART / 2;
      continue;
    }
    data[at] = Math.min(here, HEART);
    data[at + LAYER] = Math.min(above, SKIN);
    data[at - LAYER] = Math.min(below, SKIN);
  }
  return data;
}

/** Nothing is stored as exactly zero: that would be neither rock nor air. */
function pack(d: number): number {
  const v = Math.round(clamp(d, -DEEPEST, DEEPEST) * PACK);
  return v === 0 ? 1 : v;
}
export const unpack = (v: number) => v / PACK;
export { pack };

export function save(tile: Which, { low, tall, data }: Voxels, file = voxelFile(tile)): void {
  mkdirSync(cache, { recursive: true });
  const head = Int32Array.of(low, tall);
  writeFileSync(
    file,
    Buffer.concat([
      Buffer.from(head.buffer),
      Buffer.from(data.buffer, data.byteOffset, data.byteLength),
    ]),
  );
}
export const loadRaw = (tile: Which): Voxels => load(tile, rawFile(tile));
export function load(tile: Which, file = voxelFile(tile)): Voxels {
  const bytes = new Uint8Array(readFileSync(file)).buffer;
  const [low = 0, tall = 0] = new Int32Array(bytes, 0, 2);
  return { low, tall, data: new Int16Array(bytes, 8) };
}
