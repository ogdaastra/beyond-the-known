import { readFileSync } from 'node:fs';
import { Mesh, Vector3 } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { it, expect } from 'vitest';

it('keeps the scanned footing grounded and outside the swimming clearance after reduction', async () => {
  const data = readFileSync('assets/models/shelf-rock.glb');
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(Uint8Array.from(data).buffer, '');
  const counts = [];
  for (const level of [0, 1]) {
    const mesh = scene.getObjectByName('foot-' + String(level));
    if (!(mesh instanceof Mesh)) throw new Error('Missing level');
    const geometry = (mesh as Mesh).geometry;
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (!box) throw new Error('Missing box');
    const span = box.getSize(new Vector3());
    expect(box.min.y).toBeCloseTo(0, 5);
    expect(span.x).toBeCloseTo(8, 4);
    expect(span.y).toBeCloseTo(1.5, 4);
    expect(span.z).toBeCloseTo(5, 4);
    expect(4.14 - (0.82 * span.z) / 2).toBeGreaterThan(2);
    const points = geometry.getAttribute('position').count;
    expect(geometry.getAttribute('uv').count).toBe(points);
    expect(points).toBeLessThanOrEqual(level ? 960 : 5400);
    counts.push(points);
  }
  expect(counts[0]).toBeGreaterThan(counts[1] ?? 0);
});
