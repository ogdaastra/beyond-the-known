import type { BufferGeometry } from 'three';
import { MeshoptEncoder } from 'meshoptimizer';
import { Box3, Color, ExtrudeGeometry, Shape, Vector3 } from 'three';
import { z } from 'zod';

const part = z.strictObject({
  outline: z.array(z.tuple([z.number(), z.number()])).min(3),
  depth: z.number().positive(),
  centre: z.number().default(0),
  side: z.boolean().default(false),
  tint: z.string().regex(/^#[0-9a-f]{6}$/i),
});
export const recipe = z.strictObject({
  name: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  parts: z.array(part).min(1),
});

// One flat-shaded triangle stream. Positions and normals are floats, tint is linear RGBA8.

const extension = 'EXT_meshopt_compression';

function extrude(p: z.output<typeof part>) {
  const shape = new Shape();
  const [first, ...rest] = p.outline;
  if (!first) throw new Error('Empty profile');
  shape.moveTo(...first);
  for (const point of rest) shape.lineTo(...point);
  const geometry = new ExtrudeGeometry(shape, { depth: p.depth, bevelEnabled: false });
  geometry.translate(0, 0, p.centre - p.depth / 2);
  // Side elevations use horizontal distance along -Z, extruded across X.
  if (p.side) geometry.rotateY(Math.PI / 2);
  return geometry;
}

function chunk(type: number, bytes: Buffer, padding: number) {
  const length = Math.ceil(bytes.length / 4) * 4;
  const block = Buffer.alloc(8 + length, padding);
  block.writeUInt32LE(length);
  block.writeUInt32LE(type, 4);
  bytes.copy(block, 8);
  return block;
}

export async function model(input: unknown) {
  const { name, parts } = recipe.parse(input);
  return encodeMesh(
    name,
    parts.map((part) => ({ geometry: extrude(part), tint: part.tint })),
  );
}

// Takes ownership of non-indexed, flat-shaded triangle batches.
export async function encodeMesh(
  name: string,
  batches: { geometry: BufferGeometry; tint: string; node?: string }[],
  origin: 'base' | 'joint' = 'base',
  triangleLimit = 5000,
) {
  const bounds = new Box3();
  // Only complete, named model libraries opt in. Profile extrusions keep
  // the original position, normal and colour layout and their exact bytes.
  const textured = batches.every(({ node, geometry }) => node && geometry.hasAttribute('uv'));
  const stride = textured ? 36 : 28;
  const fields = textured ? 4 : 3;
  const streams: Buffer[] = [];
  let count = 0;
  const v = new Vector3();
  const parts = [];
  for (const { geometry, tint, node } of batches) {
    if (node) {
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      if (!box) throw new Error('Missing bounds');
      parts.push({
        name: node,
        first: count,
        count: geometry.getAttribute('position').count,
        min: box.min.toArray(),
        max: box.max.toArray(),
      });
    }
    const colors = geometry.hasAttribute('color') ? geometry.getAttribute('color') : undefined;
    const pos = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const uv = textured ? geometry.getAttribute('uv') : undefined;
    const color = new Color(tint);
    count += pos.count;
    if (!pos.count || count > 3 * triangleLimit)
      throw new Error(`Empty geometry or over ${triangleLimit} triangles`);
    const stream = Buffer.alloc(pos.count * stride);
    for (let i = 0; i < pos.count; i++) {
      const start = i * stride;
      v.fromBufferAttribute(pos, i);
      bounds.expandByPoint(v);
      stream.writeFloatLE(v.x, start);
      stream.writeFloatLE(v.y, start + 4);
      stream.writeFloatLE(v.z, start + 8);
      v.fromBufferAttribute(normal, i);
      if (Math.abs(v.lengthSq() - 1) > 0.001) throw new Error('Degenerate face');
      stream.writeFloatLE(v.x, start + 12);
      stream.writeFloatLE(v.y, start + 16);
      stream.writeFloatLE(v.z, start + 20);
      if (uv) {
        const u = uv.getX(i),
          t = uv.getY(i);
        if (!Number.isFinite(u) || !Number.isFinite(t))
          throw new Error('Invalid surface coordinates');
        stream.writeFloatLE(u, start + 28);
        stream.writeFloatLE(t, start + 32);
      }
      if (colors) color.fromBufferAttribute(colors, i);
      stream.set(
        [Math.round(color.r * 255), Math.round(color.g * 255), Math.round(color.b * 255), 255],
        start + 24,
      );
    }
    streams.push(stream);
    geometry.dispose();
  }
  const min = bounds.min.toArray(),
    max = bounds.max.toArray();
  if (
    (origin === 'base' && Math.abs(bounds.min.y) > 1e-5) ||
    ![...min, ...max].every(Number.isFinite)
  )
    throw new Error('Expected finite geometry with base at Y=0 or a joint pivot');
  await MeshoptEncoder.ready;
  const raw = Buffer.concat(streams);
  const encoded = Buffer.from(MeshoptEncoder.encodeGltfBuffer(raw, count, stride, 'ATTRIBUTES'));
  // An unbacked fallback buffer describes the layout after decompression.
  if (!parts.length) parts.push({ name, first: 0, count, min, max });
  else if (parts.length !== batches.length) throw new Error('Name every node or none');
  const json = {
    asset: { version: '2.0' },
    extensionsUsed: [extension],
    extensionsRequired: [extension],
    scene: 0,
    scenes: [{ nodes: parts.map((_, i) => i) }],
    nodes: parts.map(({ name }, mesh) => ({ mesh, name })),
    meshes: parts.map((_, i) => ({
      primitives: [
        {
          attributes: {
            POSITION: i * fields,
            NORMAL: i * fields + 1,
            COLOR_0: i * fields + 2,
            ...(textured ? { TEXCOORD_0: i * fields + 3 } : {}),
          },
          material: 0,
        },
      ],
    })),
    materials: [
      { name: 'mineral', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.82 } },
    ],
    accessors: parts.flatMap(({ first, count, min, max }) => [
      {
        bufferView: 0,
        byteOffset: first * stride,
        componentType: 5126,
        type: 'VEC3',
        count,
        min,
        max,
      },
      { bufferView: 0, byteOffset: first * stride + 12, componentType: 5126, type: 'VEC3', count },
      {
        bufferView: 0,
        byteOffset: first * stride + 24,
        componentType: 5121,
        type: 'VEC4',
        count,
        normalized: true,
      },
      ...(textured
        ? [
            {
              bufferView: 0,
              byteOffset: first * stride + 28,
              componentType: 5126,
              type: 'VEC2',
              count,
            },
          ]
        : []),
    ]),
    bufferViews: [
      {
        buffer: 1,
        byteLength: raw.length,
        byteStride: stride,
        target: 34962,
        extensions: {
          [extension]: {
            buffer: 0,
            byteOffset: 0,
            byteLength: encoded.length,
            byteStride: stride,
            count,
            mode: 'ATTRIBUTES',
          },
        },
      },
    ],
    buffers: [
      { byteLength: encoded.length },
      { byteLength: raw.length, extensions: { [extension]: { fallback: true } } },
    ],
  };
  const header = Buffer.alloc(12);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  const glb = Buffer.concat([
    header,
    chunk(0x4e4f534a, Buffer.from(JSON.stringify(json)), 32),
    chunk(0x004e4942, encoded, 0),
  ]);
  glb.writeUInt32LE(glb.length, 8);
  return { name, glb, triangles: count / 3, vertexBytes: raw.length, min, max };
}
