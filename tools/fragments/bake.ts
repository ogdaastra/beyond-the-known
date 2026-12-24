/**
 * Breaks every model and writes the pieces to `assets/models/fragments.glb`:
 *
 *   npx tsx tools/fragments/bake.ts [name…]
 *
 * With names, only those are made again and the rest is kept as it is in the file. Run
 * `place.ts` afterwards, because the pieces are laid on the ground by their shape.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { BufferGeometry } from 'three';
import { pack, unpack, type Packed } from './glb';
import { shapes } from './shapes';
import { ready } from './soup';

const file = new URL('../../assets/models/fragments.glb', import.meta.url);
const only = new Set(process.argv.slice(2));
await ready;
const kept = new Map<string, Packed>();
if (only.size && existsSync(file))
  for (const one of await unpack(readFileSync(file))) kept.set(one.name, one);

const made: { name: string; shape: BufferGeometry | Packed }[] = [];
let triangles = 0;
for (const { name, make } of shapes) {
  const before = kept.get(name);
  if (before && ![...only].some((word) => name.startsWith(word))) {
    made.push({ name, shape: before });
    triangles += before.index.length / 3;
    continue;
  }
  const shape = make();
  const count = (shape.index?.count ?? 0) / 3;
  const box = shape.boundingBox ?? (shape.computeBoundingBox(), shape.boundingBox);
  const size = box ? box.max.clone().sub(box.min).toArray() : [];
  if (!count || !size.every((side) => Number.isFinite(side) && side > 0.02))
    throw new Error(`Nothing is left of ${name}`);
  console.log(name.padEnd(24), count, size.map((side) => side.toFixed(2)).join(' × '));
  made.push({ name, shape });
  triangles += count;
}
const glb = await pack(made);
writeFileSync(file, glb);
console.log(
  `${String(made.length)} pieces, ${String(triangles)} triangles, ${(glb.length / 1024).toFixed(0)} KB`,
);
