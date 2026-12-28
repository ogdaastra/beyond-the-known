import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { rockOf } from './rock';
import {
  ALONG,
  BIN,
  BIN_RIM,
  BINS,
  KINDS,
  LOOK_BYTES,
  OVERHANG,
  PLACE_BYTES,
  SHOWN,
  SQUARES,
  STRAYS,
  unfold,
  UPWARD,
  type TerrainTile,
  type TileHead,
} from './tile-file';

/** Reads one stored tile, already unzipped. `coarse` leaves out what only matters close by. */
export async function readTile(bytes: Uint8Array, coarse: boolean): Promise<TerrainTile> {
  await MeshoptDecoder.ready;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headBytes = view.getUint32(0, true);
  const head = JSON.parse(
    new TextDecoder().decode(bytes.subarray(4, 4 + headBytes)),
  ) as unknown as TileHead;
  if ((head.version as number) !== 1) throw new Error('Unknown terrain tile');
  const count = head.corners;
  let at = 4 + headBytes;
  const streams = head.streams.map((size) => bytes.subarray(at, (at += size)));
  const stream = (i: number) => streams[i] ?? new Uint8Array(0);

  const places = new Uint8Array(count * PLACE_BYTES),
    looks = new Uint8Array(count * LOOK_BYTES);
  MeshoptDecoder.decodeVertexBuffer(places, count, PLACE_BYTES, stream(0));
  MeshoptDecoder.decodeVertexBuffer(looks, count, LOOK_BYTES, stream(1));
  const place = new Uint16Array(places.buffer);
  const positions = new Float32Array(count * 3),
    normals = new Int8Array(count * 4),
    colours = new Uint16Array(count * 4),
    kinds = new Uint8Array(count),
    floors = new Uint8Array(count * 4);
  const way = new Float32Array(3);
  for (let i = 0; i < count; i++) {
    positions[3 * i] = (place[4 * i] ?? 0) / ALONG - OVERHANG;
    positions[3 * i + 1] = (place[4 * i + 1] ?? 0) / UPWARD + head.low;
    positions[3 * i + 2] = (place[4 * i + 2] ?? 0) / ALONG - OVERHANG;
    const from = i * LOOK_BYTES;
    const signed = (n: number) => (((looks[from + n] ?? 0) << 24) >> 24) / 127;
    unfold(signed(0), signed(1), way, 0);
    for (let k = 0; k < 3; k++) {
      normals[4 * i + k] = Math.round((way[k] ?? 0) * 127);
      // Stored as square roots, so that the dark ones keep their steps.
      const c = (looks[from + 4 + k] ?? 0) / 255;
      colours[4 * i + k] = Math.round(c * c * 65535);
    }
    colours[4 * i + 3] = (looks[from + 2] ?? 0) * 257;
    const kind = looks[from + 3] ?? 0;
    kinds[i] = kind;
    const [stony, loose, grown] = SHOWN[KINDS[kind >> 4] ?? 'rock'];
    floors[4 * i] = stony * 255;
    floors[4 * i + 1] = loose * 255;
    floors[4 * i + 2] = (kind & 15) * 17;
    floors[4 * i + 3] = grown * 255;
  }

  const levels: { stray: number; squares: Uint16Array<ArrayBuffer>[] }[] = [];
  let solid: Uint32Array<ArrayBuffer> | null = null;
  const spheres = new Float32Array(SQUARES ** 2 * 4);
  head.squares.forEach((sizes, level) => {
    if (coarse && level < 2) return;
    const total = sizes.reduce((sum, n) => sum + n, 0);
    const flat = new Uint8Array(total * 4);
    MeshoptDecoder.decodeIndexBuffer(flat, total, 4, stream(2 + level));
    const indices = new Uint32Array(flat.buffer);
    if (level === 0) solid = indices;
    let from = 0;
    const squares = sizes.map((size) => {
      const list = Uint16Array.from(indices.subarray(from, from + size));
      from += size;
      return list;
    });
    if (!levels.length)
      squares.forEach((list, n) => {
        sphere(positions, list, spheres, 4 * n);
      });
    levels.push({ stray: STRAYS[level] ?? 1, squares });
  });
  return {
    positions,
    normals,
    colours,
    kinds,
    floors,
    levels,
    spheres,
    solid,
    ...underfoot(positions, solid),
    lows: rockOf(positions, levels[0]),
  };
}

function sphere(points: Float32Array, list: Uint16Array, out: Float32Array, at: number): void {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (const n of list)
    for (let k = 0; k < 3; k++) {
      const v = points[3 * n + k] ?? 0;
      low[k] = Math.min(low[k] ?? v, v);
      high[k] = Math.max(high[k] ?? v, v);
    }
  if (!list.length) return;
  let most = 0;
  for (let k = 0; k < 3; k++) out[at + k] = ((low[k] ?? 0) + (high[k] ?? 0)) / 2;
  for (const n of list) {
    let far = 0;
    for (let k = 0; k < 3; k++) far += ((points[3 * n + k] ?? 0) - (out[at + k] ?? 0)) ** 2;
    most = Math.max(most, far);
  }
  out[at + 3] = Math.sqrt(most);
}

/** Sorts every face that looks up at all by the columns it lies over. */
function underfoot(
  points: Float32Array,
  solid: Uint32Array | null,
): Pick<TerrainTile, 'starts' | 'faces'> {
  const starts = new Uint32Array(BINS * BINS + 1);
  if (!solid) return { starts, faces: new Uint32Array(0) };
  const p = (n: number, k: number) => points[3 * (solid[n] ?? 0) + k] ?? 0;
  const bin = (v: number) => Math.min(BINS - 1, Math.max(0, Math.floor(v / BIN) + BIN_RIM));
  const each = (visit: (column: number, face: number) => void) => {
    for (let i = 0; i < solid.length; i += 3) {
      const ax = p(i, 0),
        az = p(i, 2),
        bx = p(i + 1, 0),
        bz = p(i + 1, 2),
        cx = p(i + 2, 0),
        cz = p(i + 2, 2);
      if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) <= 1e-7) continue;
      const x1 = bin(Math.max(ax, bx, cx)),
        z1 = bin(Math.max(az, bz, cz));
      for (let z = bin(Math.min(az, bz, cz)); z <= z1; z++)
        for (let x = bin(Math.min(ax, bx, cx)); x <= x1; x++) visit(z * BINS + x, i);
    }
  };
  each((column) => (starts[column + 1] = (starts[column + 1] ?? 0) + 1));
  for (let i = 1; i < starts.length; i++) starts[i] = (starts[i] ?? 0) + (starts[i - 1] ?? 0);
  const faces = new Uint32Array(starts[starts.length - 1] ?? 0);
  const next = starts.slice();
  each((column, face) => {
    faces[next[column] ?? 0] = face;
    next[column] = (next[column] ?? 0) + 1;
  });
  return { starts, faces };
}
