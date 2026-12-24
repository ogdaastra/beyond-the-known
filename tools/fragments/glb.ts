/** A library of small coloured shapes in one GLB: 16 bytes a corner, then packed by meshopt. */
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { BufferGeometry } from 'three';

/** One shape as it is in the file. Its corners are whole numbers of `step` metres. */
export interface Packed {
  readonly name: string;
  readonly step: number;
  /** x, y, z and nothing as int16; the normal and nothing as int8; r, g, b and 255 as uint8. */
  readonly corners: Uint8Array;
  readonly index: Uint32Array;
}

const STRIDE = 16;
const extension = 'EXT_meshopt_compression';

function quantized(name: string, shape: BufferGeometry): Packed {
  const [position, normal, colour, order] = [
    shape.getAttribute('position'),
    shape.getAttribute('normal'),
    shape.getAttribute('color'),
    shape.index,
  ];
  if (!order) throw new Error(`${name} has no index`);
  let farthest = 0;
  for (const value of position.array) farthest = Math.max(farthest, Math.abs(value));
  // A millimetre is plenty for anything that has lain in the sea.
  const step = Math.max(0.001, farthest / 32767);
  // Coarse steps make corners alike that nobody could tell apart, and those are kept once.
  const facing = (value: number) => Math.round(value * 15) * 8;
  const shade = (value: number) =>
    Math.min(255, Math.round(Math.min(1, Math.max(0, value)) * 42.5) * 6);
  const alike = new Map<string, number>();
  const made: Buffer[] = [];
  const index = new Uint32Array(order.count);
  for (let k = 0; k < order.count; k++) {
    const i = order.getX(k);
    const corner = Buffer.alloc(STRIDE);
    corner.writeInt16LE(Math.round(position.getX(i) / step), 0);
    corner.writeInt16LE(Math.round(position.getY(i) / step), 2);
    corner.writeInt16LE(Math.round(position.getZ(i) / step), 4);
    corner.writeInt8(facing(normal.getX(i)), 8);
    corner.writeInt8(facing(normal.getY(i)), 9);
    corner.writeInt8(facing(normal.getZ(i)), 10);
    corner[12] = shade(colour.getX(i));
    corner[13] = shade(colour.getY(i));
    corner[14] = shade(colour.getZ(i));
    corner[15] = 255;
    const key = corner.toString('latin1');
    let at = alike.get(key);
    if (at === undefined) {
      alike.set(key, (at = made.length));
      made.push(corner);
    }
    index[k] = at;
  }
  // Corners in the order they are used: they pack smaller, and draw sooner.
  const [seats, used] = MeshoptEncoder.reorderMesh(index, true, false);
  const corners = Buffer.alloc(used * STRIDE);
  for (const [i, corner] of made.entries()) corners.set(corner, (seats[i] ?? 0) * STRIDE);
  return { name, step, corners, index };
}

const padded = (bytes: Buffer, fill = 0) =>
  Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, fill)]);
function chunk(type: number, bytes: Buffer, fill: number): Buffer {
  const body = padded(bytes, fill);
  const head = Buffer.alloc(8);
  head.writeUInt32LE(body.length);
  head.writeUInt32LE(type, 4);
  return Buffer.concat([head, body]);
}

export async function pack(
  shapes: readonly { readonly name: string; readonly shape: BufferGeometry | Packed }[],
): Promise<Buffer> {
  await MeshoptEncoder.ready;
  const parts = shapes.map(({ name, shape }) =>
    shape instanceof BufferGeometry ? quantized(name, shape) : shape,
  );
  const body: Buffer[] = [];
  let [at, plain] = [0, 0];
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const view = (raw: Uint8Array, stride: number, mode: 'ATTRIBUTES' | 'TRIANGLES') => {
    const count = raw.length / stride;
    const exact = Buffer.from(MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode));
    const packedAs = { buffer: 0, byteOffset: at, byteLength: exact.length, count, mode };
    const bytes = padded(exact);
    bufferViews.push({
      buffer: 1,
      byteOffset: plain,
      byteLength: raw.length,
      ...(mode === 'ATTRIBUTES' ? { byteStride: stride, target: 34962 } : { target: 34963 }),
      extensions: { [extension]: { ...packedAs, byteStride: stride } },
    });
    body.push(bytes);
    at += bytes.length;
    plain += raw.length;
    return bufferViews.length - 1;
  };
  const add = (accessor: object) => accessors.push(accessor) - 1;
  const meshes = parts.map(({ name, corners, index }) => {
    const count = corners.length / STRIDE;
    const read = Buffer.from(corners.buffer, corners.byteOffset, corners.length);
    const [min, max] = [
      [Infinity, Infinity, Infinity],
      [-Infinity, -Infinity, -Infinity],
    ];
    for (let i = 0; i < count; i++)
      for (let c = 0; c < 3; c++) {
        const value = read.readInt16LE(i * STRIDE + c * 2);
        min[c] = Math.min(min[c] ?? 0, value);
        max[c] = Math.max(max[c] ?? 0, value);
      }
    if (count > 65535) throw new Error(`${name} is too large`);
    const bufferView = view(corners, STRIDE, 'ATTRIBUTES');
    const small = new Uint16Array(index);
    const order = view(new Uint8Array(small.buffer), 2, 'TRIANGLES');
    const attributes = {
      POSITION: add({ bufferView, componentType: 5122, type: 'VEC3', count, min, max }),
      NORMAL: add({
        ...{ bufferView, byteOffset: 8, componentType: 5120, type: 'VEC3', count },
        normalized: true,
      }),
      COLOR_0: add({
        ...{ bufferView, byteOffset: 12, componentType: 5121, type: 'VEC4', count },
        normalized: true,
      }),
    };
    const indices = add({
      bufferView: order,
      componentType: 5123,
      type: 'SCALAR',
      count: index.length,
    });
    return { name, primitives: [{ attributes, indices }] };
  });
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: [extension, 'KHR_mesh_quantization'],
    extensionsRequired: [extension, 'KHR_mesh_quantization'],
    scene: 0,
    scenes: [{ nodes: parts.map((_, i) => i) }],
    nodes: parts.map(({ name, step }, mesh) => ({ name, mesh, scale: [step, step, step] })),
    ...{ meshes, accessors, bufferViews },
    buffers: [
      { byteLength: at },
      { byteLength: plain, extensions: { [extension]: { fallback: true } } },
    ],
  };
  const header = Buffer.alloc(12);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  const glb = Buffer.concat([
    header,
    chunk(0x4e4f534a, Buffer.from(JSON.stringify(json)), 32),
    chunk(0x004e4942, Buffer.concat(body), 0),
  ]);
  glb.writeUInt32LE(glb.length, 8);
  return glb;
}

/** Reads back what `pack` wrote, for the tools and the tests. */
export async function unpack(glb: Buffer): Promise<Packed[]> {
  await MeshoptDecoder.ready;
  const long = glb.readUInt32LE(12);
  interface View {
    readonly extensions: Record<
      string,
      { byteOffset: number; byteLength: number; byteStride: number; count: number; mode: string }
    >;
  }
  const json = JSON.parse(glb.toString('utf8', 20, 20 + long)) as {
    readonly nodes: readonly { readonly name: string; readonly scale: readonly number[] }[];
    readonly bufferViews: readonly View[];
  };
  const start = 20 + long + 8;
  const read = (view: number): Uint8Array => {
    const packed = json.bufferViews[view]?.extensions[extension];
    if (!packed) throw new Error('Not one of these files');
    const { byteOffset, byteLength, byteStride, count, mode } = packed;
    const into = new Uint8Array(count * byteStride);
    const from = glb.subarray(start + byteOffset, start + byteOffset + byteLength);
    MeshoptDecoder.decodeGltfBuffer(into, count, byteStride, from, mode);
    return into;
  };
  return json.nodes.map(({ name, scale }, i) => ({
    name,
    step: scale[0] ?? 1,
    corners: read(i * 2),
    index: new Uint32Array(new Uint16Array(read(i * 2 + 1).buffer)),
  }));
}
/** The corners of a shape in metres. */
export function cornersOf({ corners, step }: Packed): Float32Array {
  const read = Buffer.from(corners.buffer, corners.byteOffset, corners.length);
  const count = corners.length / STRIDE;
  const at = new Float32Array(count * 3);
  for (let i = 0; i < count; i++)
    for (let c = 0; c < 3; c++) at[i * 3 + c] = read.readInt16LE(i * STRIDE + c * 2) * step;
  return at;
}
