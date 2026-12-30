import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptEncoder } from 'meshoptimizer';
import { Triangle, Vector3 } from 'three';
import { readTile } from '../../src/world/terrain/decode';
import { LOOK_BYTES, type TileHead } from '../../src/world/terrain/tile-file';

/**
 * keep-looks.ts OLD NEW: run it after a bake that mends the land in some places. `OLD` holds the
 * tiles from before, and those in `NEW` are written again.
 *
 * Water runs down the whole land, so a small change up on a slope moves it to another side far below.
 * What is damp then grows woods and moss somewhere else, and the player finds their woods gone. This
 * gives all ground that is still where it was the damp, the light and the paint that it had.
 */
const [, , oldDir = '', newDir = ''] = process.argv;
/** Metres that ground may have moved and still be the same. */
const SAME = 0.3;
/** How much alike the two have to face, as a cosine. */
const FACING = 0.6;
const CELL = 2;

const load = (file: string) => {
  const bytes = gunzipSync(readFileSync(file));
  const headBytes = bytes.readUInt32LE(0);
  const head = JSON.parse(bytes.toString('utf8', 4, 4 + headBytes)) as TileHead;
  return { bytes, headBytes, head };
};

async function keep(name: string) {
  const { bytes, headBytes, head } = load(join(newDir, name));
  const before = await readTile(load(join(oldDir, name)).bytes, false);
  const now = await readTile(bytes, false);
  const { solid } = before;
  if (!solid) return [0, 0] as const;
  const cells = new Map<string, number[]>();
  const p = (n: number, k: number) => before.positions[3 * (solid[n] ?? 0) + k] ?? 0;
  for (let i = 0; i < solid.length; i += 3) {
    const [x0, x1, z0, z1] = [0, 2].flatMap((k) => {
      const all = [p(i, k), p(i + 1, k), p(i + 2, k)];
      return [
        Math.floor((Math.min(...all) - SAME) / CELL),
        Math.floor((Math.max(...all) + SAME) / CELL),
      ];
    }) as [number, number, number, number];
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++) {
        const key = `${String(x)},${String(z)}`;
        const list = cells.get(key);
        if (list) list.push(i);
        else cells.set(key, [i]);
      }
  }
  const count = head.corners;
  const [places, , ...lists] = head.streams.reduce<Uint8Array[]>((all, size) => {
    const from = 4 + headBytes + all.reduce((sum, one) => sum + one.length, 0);
    return [...all, bytes.subarray(from, from + size)];
  }, []);
  const looks = new Uint8Array(count * LOOK_BYTES);
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  const at = 4 + headBytes + (head.streams[0] ?? 0);
  MeshoptDecoder.decodeVertexBuffer(
    looks,
    count,
    LOOK_BYTES,
    bytes.subarray(at, at + (head.streams[1] ?? 0)),
  );
  const [spot, near, share] = [new Vector3(), new Vector3(), new Vector3()];
  const face = new Triangle();
  let kept = 0;
  for (let n = 0; n < count; n++) {
    spot.fromArray(now.positions, 3 * n);
    let [best, from] = [SAME, -1];
    const key = `${String(Math.floor(spot.x / CELL))},${String(Math.floor(spot.z / CELL))}`;
    for (const i of cells.get(key) ?? []) {
      face.a.fromArray(before.positions, 3 * (solid[i] ?? 0));
      face.b.fromArray(before.positions, 3 * (solid[i + 1] ?? 0));
      face.c.fromArray(before.positions, 3 * (solid[i + 2] ?? 0));
      const metres = face.closestPointToPoint(spot, near).distanceTo(spot);
      if (metres >= best) continue;
      const own = solid[i] ?? 0;
      let alike = 0;
      for (let k = 0; k < 3; k++)
        alike += (before.normals[4 * own + k] ?? 0) * (now.normals[4 * n + k] ?? 0);
      if (alike < FACING * 127 * 127) continue;
      if (!face.getBarycoord(near, share)) continue;
      best = metres;
      from = i;
    }
    if (from < 0) continue;
    kept++;
    face.a.fromArray(before.positions, 3 * (solid[from] ?? 0));
    face.b.fromArray(before.positions, 3 * (solid[from + 1] ?? 0));
    face.c.fromArray(before.positions, 3 * (solid[from + 2] ?? 0));
    face.closestPointToPoint(spot, near);
    face.getBarycoord(near, share);
    const corners = [0, 1, 2].map((k) => ({
      i: solid[from + k] ?? 0,
      much: Math.max(0, share.getComponent(k)),
    }));
    const mix = (value: (i: number) => number) =>
      corners.reduce((sum, { i, much }) => sum + much * value(i), 0);
    const [most] = [...corners].sort((a, b) => b.much - a.much);
    const to = n * LOOK_BYTES;
    looks[to + 2] = Math.round(mix((i) => (before.colours[4 * i + 3] ?? 0) / 257));
    looks[to + 3] =
      ((before.kinds[most?.i ?? 0] ?? 0) & 0xf0) |
      Math.round(mix((i) => (before.kinds[i] ?? 0) & 15));
    for (let k = 0; k < 3; k++)
      looks[to + 4 + k] = Math.round(
        mix((i) => Math.sqrt((before.colours[4 * i + k] ?? 0) / 65535) * 255),
      );
  }
  const streams = [
    places ?? new Uint8Array(0),
    MeshoptEncoder.encodeVertexBuffer(looks, count, LOOK_BYTES),
    ...lists,
  ];
  const text = Buffer.from(
    JSON.stringify({ ...head, streams: streams.map(({ byteLength }) => byteLength) }),
  );
  const size = Buffer.alloc(4);
  size.writeUInt32LE(text.byteLength);
  writeFileSync(
    join(newDir, name),
    gzipSync(Buffer.concat([size, text, ...streams]), { level: 9 }),
  );
  return [kept, count] as const;
}

await MeshoptEncoder.ready;
const old = new Set(readdirSync(oldDir));
let [kept, all] = [0, 0];
for (const name of readdirSync(newDir)) {
  if (!/^(land|under)_.*\.bin$/.test(name) || !old.has(name)) continue;
  const [some, of] = await keep(name);
  kept += some;
  all += of;
}
console.log(`${((100 * kept) / all).toFixed(1)} % of ${String(all)} corners look as before`);
