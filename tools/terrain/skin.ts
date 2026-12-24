import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import {
  ALONG,
  fold,
  KINDS,
  LOOK_BYTES,
  OVERHANG,
  PLACE_BYTES,
  SQUARES,
  STRAYS,
  UPWARD,
  type TileHead,
} from '../../src/world/terrain/tile-file';
import type { Columns } from './join';
import { openTo } from './light';
import { share } from './land/hollow';
import { SEA } from '../../src/world/hollow/plan';
import { clamp, mix } from './noise';
import { paintAt } from './paint';
import type { Paint } from './shapes';
import { load, RIM, SPAN, unpack } from './voxels';
import { TILE, type Land, type Tile } from './world';

/** The surface between rock and air in one tile, with a corner in every metre it passes through. */
function skin(tile: Tile) {
  const { low, tall, data } = load(tile);
  /** The last layer belongs to the tile above, where there is one. */
  const last = tile.under ? tall - 2 : tall;
  const at = (i: number, j: number, k: number) =>
    data[(j * SPAN + (k + RIM)) * SPAN + i + RIM] ?? 1;
  const N = TILE + 1;
  // Two layers of corners at a time are enough to join them up.
  let under = new Int32Array(N * N).fill(-1),
    here = new Int32Array(N * N).fill(-1);
  const points: number[] = [],
    faces: number[] = [];
  const slot = (i: number, k: number) => (k + 1) * N + i + 1;
  const corner = new Float32Array(8);
  const quad = (a: number, b: number, c: number, d: number, turn: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const p = (n: number, m: number) => points[3 * n + m] ?? 0;
    const far = (n: number, m: number) =>
      (p(n, 0) - p(m, 0)) ** 2 + (p(n, 1) - p(m, 1)) ** 2 + (p(n, 2) - p(m, 2)) ** 2;
    if (far(a, c) <= far(b, d)) {
      if (turn) faces.push(a, c, b, a, d, c);
      else faces.push(a, b, c, a, c, d);
    } else if (turn) faces.push(b, a, d, b, d, c);
    else faces.push(b, d, a, b, c, d);
  };
  for (let j = 0; j < tall - 1; j++) {
    here.fill(-1);
    for (let k = -1; k < TILE; k++)
      for (let i = -1; i < TILE; i++) {
        let mask = 0;
        for (let n = 0; n < 8; n++) {
          const v = at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2));
          corner[n] = v;
          if (v < 0) mask |= 1 << n;
        }
        if (mask === 0 || mask === 255) continue;
        let x = 0,
          y = 0,
          z = 0,
          n = 0;
        for (let a = 0; a < 8; a++)
          for (const step of [1, 2, 4]) {
            const b = a | step;
            if (b === a) continue;
            const u = corner[a] ?? 0,
              v = corner[b] ?? 0;
            if (u < 0 === v < 0) continue;
            const t = u / (u - v);
            x += (a & 1) + (step === 1 ? t : 0);
            y += ((a >> 1) & 1) + (step === 2 ? t : 0);
            z += (a >> 2) + (step === 4 ? t : 0);
            n++;
          }
        here[slot(i, k)] = points.length / 3;
        points.push(
          Math.round((i + x / n) * ALONG) / ALONG,
          Math.round((low + j + y / n) * UPWARD) / UPWARD,
          Math.round((k + z / n) * ALONG) / ALONG,
        );
      }
    // One face for every pair of neighbours where rock meets air. This tile owns those that start
    // inside it.
    for (let k = 0; k < TILE; k++)
      for (let i = 0; i < TILE; i++) {
        const own = at(i, j, k) < 0;
        const c = (a: number, b: number) => here[slot(a, b)] ?? -1;
        const u = (a: number, b: number) => under[slot(a, b)] ?? -1;
        // Up the way.
        if (j !== last && own !== at(i, j + 1, k) < 0)
          quad(c(i - 1, k - 1), c(i, k - 1), c(i, k), c(i - 1, k), own);
        if (j === 0) continue;
        if (own !== at(i + 1, j, k) < 0) quad(u(i, k - 1), c(i, k - 1), c(i, k), u(i, k), !own);
        if (own !== at(i, j, k + 1) < 0) quad(u(i - 1, k), c(i - 1, k), c(i, k), u(i, k), own);
      }
    [under, here] = [here, under];
  }
  const count = points.length / 3;
  const normals = new Float32Array(points.length);
  const d = (x: number, y: number, z: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z);
    const u = x - i,
      v = y - j,
      w = z - k;
    const row = (b: number, c: number) => mix(at(i, b, c), at(i + 1, b, c), u);
    return unpack(
      mix(mix(row(j, k), row(j + 1, k), v), mix(row(j, k + 1), row(j + 1, k + 1), v), w),
    );
  };
  for (let n = 0; n < count; n++) {
    const x = clamp(points[3 * n] ?? 0, -1, TILE),
      y = clamp((points[3 * n + 1] ?? 0) - low, 1, tall - 2.01),
      z = clamp(points[3 * n + 2] ?? 0, -1, TILE);
    const e = 0.9;
    const nx = d(x + e, y, z) - d(x - e, y, z),
      ny = d(x, y + e, z) - d(x, y - e, z),
      nz = d(x, y, z + e) - d(x, y, z - e);
    const length = Math.hypot(nx, ny, nz) || 1;
    normals.set([nx / length, ny / length, nz / length], 3 * n);
  }
  return { points: Float32Array.from(points), normals, faces: Uint32Array.from(faces) };
}

function keepOnly(used: Uint32Array, ...fields: { from: Float32Array; size: number }[]) {
  return fields.map(({ from, size }) => {
    const to = new Float32Array(used.length * size);
    used.forEach((n, i) => {
      for (let k = 0; k < size; k++) to[i * size + k] = from[n * size + k] ?? 0;
    });
    return to;
  });
}

/** The same faces, in an order that packs and draws well. */
function tidy(faces: Uint32Array): Uint32Array {
  if (!faces.length) return faces;
  const next = faces.slice();
  const [order, count] = MeshoptEncoder.reorderMesh(next, true, true);
  const back = new Uint32Array(count);
  order.forEach((to, from) => {
    if (to < count) back[to] = from;
  });
  return next.map((n) => back[n] ?? 0);
}

export interface Report {
  readonly bytes: number;
  readonly corners: number;
  readonly triangles: readonly number[];
}

export async function finish(
  land: Land,
  columns: Columns,
  damp: (x: number, z: number) => number,
  tile: Tile,
  file: string,
): Promise<Report> {
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const { x: tx, z: tz } = tile;
  const ox = tx * TILE,
    oz = tz * TILE;
  const raw = skin(tile);
  // Corners in a level sheet of ground say nothing that their neighbours do not.
  const loose = tile.loose ?? STRAYS[0];
  const [thin] = MeshoptSimplifier.simplifyWithAttributes(
    raw.faces,
    raw.points,
    3,
    raw.normals,
    3,
    [0.06, 0.06, 0.06],
    null,
    0,
    loose,
    ['LockBorder', 'ErrorAbsolute'],
  );
  const used = Uint32Array.from(new Set(thin)).sort();
  const where = new Uint32Array(raw.points.length / 3);
  used.forEach((n, i) => (where[n] = i));
  const [points = raw.points, normals = raw.normals] = keepOnly(
    used,
    { from: raw.points, size: 3 },
    { from: raw.normals, size: 3 },
  );
  const faces = thin.map((n) => where[n] ?? 0);

  // Cut into squares by the middle of each face.
  const squares: number[][] = Array.from({ length: SQUARES ** 2 }, () => []);
  const side = TILE / SQUARES;
  for (let i = 0; i < faces.length; i += 3) {
    const corners = [faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0];
    const middle = (k: number) => corners.reduce((sum, n) => sum + (points[3 * n + k] ?? 0), 0) / 3;
    const a = clamp(Math.floor(middle(0) / side), 0, SQUARES - 1),
      b = clamp(Math.floor(middle(2) / side), 0, SQUARES - 1);
    squares[b * SQUARES + a]?.push(...corners);
  }
  const levels = STRAYS.map((stray, level) =>
    squares.map((list) => {
      const own = Uint32Array.from(list);
      if (level === 0 || own.length === 0) return own;
      return MeshoptSimplifier.simplifyWithAttributes(
        own,
        points,
        3,
        normals,
        3,
        [0.35 * stray, 0.35 * stray, 0.35 * stray],
        null,
        0,
        stray,
        ['LockBorder', 'ErrorAbsolute', 'Sparse'],
      )[0];
    }),
  );

  // Neighbouring faces next to each other, then corners in the order they are first drawn.
  const lists = levels.map((level) => level.map((list) => tidy(list)));
  const everything = Uint32Array.from(lists.flatMap((level) => level.flatMap((list) => [...list])));
  const [order, count] = MeshoptEncoder.reorderMesh(everything, false, false);
  const back = new Uint32Array(count);
  order.forEach((to, from) => {
    if (to < count) back[to] = from;
  });
  let low = Infinity;
  for (let i = 1; i < points.length; i += 3) low = Math.min(low, Math.floor(points[i] ?? 0));
  const places = new Uint8Array(count * PLACE_BYTES),
    looks = new Uint8Array(count * LOOK_BYTES);
  const place = new DataView(places.buffer),
    look = new DataView(looks.buffer);
  const pieces = land.pieces.filter(
    ({ paint, box: [x0, , z0, x1, , z1] }) =>
      paint && x1 > ox - 2 && x0 < ox + TILE + 2 && z1 > oz - 2 && z0 < oz + TILE + 2,
  );
  const covers = land.cover.filter(
    ({ box: [x0, , z0, x1, , z1] }) =>
      x1 > ox - 2 && x0 < ox + TILE + 2 && z1 > oz - 2 && z0 < oz + TILE + 2,
  );
  for (let i = 0; i < count; i++) {
    const n = back[i] ?? 0;
    const [lx = 0, y = 0, lz = 0] = points.subarray(3 * n, 3 * n + 3);
    const [nx = 0, ny = 1, nz = 0] = normals.subarray(3 * n, 3 * n + 3);
    const x = ox + lx,
      z = oz + lz;
    place.setUint16(i * PLACE_BYTES, Math.round((lx + OVERHANG) * ALONG), true);
    place.setUint16(i * PLACE_BYTES + 2, Math.round((y - low) * UPWARD), true);
    place.setUint16(i * PLACE_BYTES + 4, Math.round((lz + OVERHANG) * ALONG), true);
    const open =
      y < -70 && !tile.under && share(x, y, z) < 0.5 ? 1 : openTo(columns, [x, y, z], [nx, ny, nz]);
    let paint: Paint = 'none',
      strength = 0;
    for (const piece of pieces) {
      const [a, b, c, d, e, f] = piece.box;
      if (x < a || y < b || z < c || x > d || y > e || z > f || !piece.paint) continue;
      if (Math.abs(piece.d(x, y, z)) < 0.7) {
        paint = piece.paint;
        strength = 1;
      }
    }
    for (const cover of covers) {
      const [a, b, c, d, e, f] = cover.box;
      if (x < a || y < b || z < c || x > d || y > e || z > f) continue;
      const much = cover.at(x, y, z);
      if (much > 0.02 && (much > 0.5 || paint === 'none' || paint === cover.paint)) {
        paint = cover.paint;
        strength = clamp(much);
      }
    }
    // Water that falls on the land does not reach what is under it.
    const wet = share(x, y, z) > 0.5 ? clamp(1 - (y - SEA) / 5) : damp(x, z);
    const [kind, colour] = paintAt({ x, y, z, up: ny, damp: wet, open, paint, strength });
    const [u, v] = fold(nx, ny, nz);
    look.setInt8(i * LOOK_BYTES, Math.round(u * 127));
    look.setInt8(i * LOOK_BYTES + 1, Math.round(v * 127));
    look.setUint8(i * LOOK_BYTES + 2, Math.round(open * 255));
    look.setUint8(i * LOOK_BYTES + 3, KINDS.indexOf(kind) * 16 + Math.round(clamp(wet) * 15));
    colour.forEach((c, k) => {
      look.setUint8(i * LOOK_BYTES + 4 + k, Math.round(Math.sqrt(clamp(c)) * 255));
    });
  }
  const streams = [
    MeshoptEncoder.encodeVertexBuffer(places, count, PLACE_BYTES),
    MeshoptEncoder.encodeVertexBuffer(looks, count, LOOK_BYTES),
    ...lists.map((level) => {
      const flat = Uint32Array.from(
        level.flatMap((list) => [...list]),
        (n) => order[n] ?? 0,
      );
      return MeshoptEncoder.encodeIndexBuffer(new Uint8Array(flat.buffer), flat.length, 4);
    }),
  ];
  const head: TileHead = {
    version: 1,
    low,
    corners: count,
    squares: lists.map((level) => level.map((list) => list.length)),
    streams: streams.map((stream) => stream.byteLength),
  };
  const text = Buffer.from(JSON.stringify(head));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(text.byteLength);
  const packed = gzipSync(Buffer.concat([size, text, ...streams]), { level: 9 });
  writeFileSync(file, packed);
  return {
    bytes: packed.byteLength,
    corners: count,
    triangles: lists.map((level) => level.reduce((sum, list) => sum + list.length / 3, 0)),
  };
}
