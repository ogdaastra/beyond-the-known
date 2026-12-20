import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { encodeMesh } from './model';

// Poly Haven supplies one geometry buffer for all map sizes. The glTF
// accessors in coast_land_rocks_03_1k.gltf describe one Y-up primitive.
// Pin the exact export before relying on its offsets. No source maps ship.
const url =
  'https://dl.polyhaven.org/file/ph-assets/Models/gltf/8k/coast_land_rocks_03/coast_land_rocks_03.bin';
const local = process.argv[2];
const source = local
  ? readFileSync(local)
  : execFileSync('curl', ['-fsSL', url], { maxBuffer: 34 * 1024 * 1024 });
if (
  createHash('sha256').update(source).digest('hex') !==
  '69692370dbf2f19ee39eea284397663ce99373c153bb477fea3cbe087f9fec38'
)
  throw new Error('Unreviewed coast scan. Verify credit and accessor layout.');
const vertices = new Float32Array(source.buffer, source.byteOffset, 563830 * 3);
const indices = new Uint32Array(source.buffer, source.byteOffset + 18042560, 3289965);

function cluster(target: number) {
  const [reduced] = MeshoptSimplifier.simplify(indices, vertices, 3, 3 * target, 1, [
    'Permissive',
    'Prune',
  ]);
  const xyz: number[] = [],
    uv: number[] = [];
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    n = new Vector3(),
    edge = new Vector3();
  for (let i = 0; i < reduced.length; i += 3) {
    a.fromArray(vertices, (reduced[i] ?? 0) * 3);
    b.fromArray(vertices, (reduced[i + 1] ?? 0) * 3);
    c.fromArray(vertices, (reduced[i + 2] ?? 0) * 3);
    n.subVectors(b, a).cross(edge.subVectors(c, a));
    if (n.lengthSq() < 1e-11) continue;
    const x = Math.abs(n.x),
      y = Math.abs(n.y),
      z = Math.abs(n.z);
    for (const p of [a, b, c]) {
      xyz.push(p.x, p.y, p.z);
      uv.push((x > Math.max(y, z) ? p.z : p.x) / 3, (y >= Math.max(x, z) ? p.z : p.y) / 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  g.computeBoundingBox();
  const box = g.boundingBox;
  if (!box) throw new Error('Missing bounds');
  g.translate(-(box.max.x + box.min.x) / 2, -box.min.y, -(box.max.z + box.min.z) / 2);
  g.scale(8 / (box.max.x - box.min.x), 1.5 / (box.max.y - box.min.y), 5 / (box.max.z - box.min.z));
  return g;
}
await MeshoptSimplifier.ready;
const { glb, triangles } = await encodeMesh(
  'shelf-rock',
  [1800, 320].map((count, i) => ({
    geometry: cluster(count),
    node: 'foot-' + String(i),
    tint: '#95b8ae',
  })),
);
console.info('Two levels', triangles, 'triangles', glb.length, 'bytes');
writeFileSync('assets/models/shelf-rock.glb', glb);
