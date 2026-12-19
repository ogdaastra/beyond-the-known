import { mkdtempSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Mesh } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { model } from './model';
import { budget, build, checkTexture } from './pipeline';

const block = {
  outline: [
    [-1, 0],
    [1, 0],
    [1, 1],
    [-1, 1],
  ],
  depth: 1,
  tint: '#ff8000',
};
const sample = { name: 'block', parts: [block] };

it('round trips the same compressed bytes through the browser loader', async () => {
  const a = await model(sample);
  expect(a.glb.equals((await model(sample)).glb)).toBe(true);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(Uint8Array.from(a.glb).buffer, '');
  const mesh = scene.children[0];
  if (!(mesh instanceof Mesh)) throw new Error('Expected one mesh');
  expect(scene.children).toHaveLength(1);
  expect((mesh as Mesh).geometry.getAttribute('position').count).toBe(36);
  expect((mesh as Mesh).geometry.getAttribute('color').getY(0)).toBeCloseTo(0.216, 2);
  expect(a.min).toEqual([-1, 0, -0.5]);
  expect(a.max).toEqual([1, 1, 0.5]);
});
it('rejects unsafe names, floating pieces and excess triangles', async () => {
  await expect(model({ ...sample, name: '../file' })).rejects.toThrow();
  await expect(
    model({
      ...sample,
      parts: [
        {
          ...block,
          outline: [
            [0, 1],
            [1, 1],
            [1, 2],
          ],
        },
      ],
    }),
  ).rejects.toThrow(/base/);
  await expect(
    model({ ...sample, parts: Array.from({ length: 417 }, () => block) }),
  ).rejects.toThrow(/5000/);
});
it('counts replacements once and rejects conflicting batches before writing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'budget-'));
  const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);
  try {
    const source = join(root, 'batch.json');
    writeFileSync(source, JSON.stringify([sample, sample]));
    await expect(build(root, [source])).rejects.toThrow(/Duplicate/);
    expect(existsSync(join(root, 'models'))).toBe(false);
    const data = Buffer.alloc(8 * 1024 * 1024);
    const pending = new Map([[source, data]]);
    expect(budget(root, pending)).toBe(data.length);
    for (let i = 0; i < 18; i++) pending.set(String(i), data);
    expect(() => budget(root, pending)).toThrow(/150 MiB/);
    expect(() => budget(root, new Map([[source, Buffer.alloc(data.length + 1)]]))).toThrow(/8 MiB/);
  } finally {
    log.mockRestore();
    rmSync(root, { recursive: true, force: true });
  }
});
it('requires BasisLZ, power-of-two extents and all mip levels', () => {
  const header = Buffer.alloc(80);
  expect(() => checkTexture(header)).toThrow(/BasisLZ/);
  header.write('ab4b5458203230bb0d0a1a0a', 'hex');
  header.writeUInt32LE(1, 44);
  header.writeUInt32LE(64, 20);
  header.writeUInt32LE(3, 24);
  expect(() => checkTexture(header)).toThrow(/power/);
  header.writeUInt32LE(32, 24);
  expect(() => checkTexture(header)).toThrow(/mip/);
  header.writeUInt32LE(7, 40);
  expect(checkTexture(header)).toEqual({ width: 64, height: 32 });
});
