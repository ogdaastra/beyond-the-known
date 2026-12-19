import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { fieldKitModel } from './field';

it('rebuilds the six rigid parts with wrist and hip pivots retained', async () => {
  const { glb, triangles, min, max } = await fieldKitModel();
  expect(glb.equals(readFileSync('assets/models/field-kit.glb'))).toBe(true);
  expect(triangles).toBeLessThan(5000);
  expect(min[1]).toBeCloseTo(-0.81, 4);
  expect(max[1]).toBeCloseTo(0.269, 4);
  const document = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))) as {
    nodes: { name: string }[];
  };
  expect(document.nodes.map((n) => n.name)).toEqual([
    'open-glove',
    'grip',
    'held-scanner',
    'held-receiver',
    'suit',
    'leg',
  ]);
});
