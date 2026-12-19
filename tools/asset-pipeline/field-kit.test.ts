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
    nodes: { name: string; mesh: number }[];
    meshes: { primitives: { attributes: { POSITION: number } }[] }[];
    accessors: { min: number[]; max: number[] }[];
  };
  const scanner = document.nodes.find((node) => node.name === 'held-scanner');
  if (!scanner) throw new Error('Missing scanner');
  const points = document.meshes[scanner.mesh]?.primitives[0]?.attributes.POSITION;
  if (points === undefined) throw new Error('Missing body');
  const bounds = document.accessors[points];
  // The readout sits ahead of the palm, with the grip at its original height.
  expect(bounds?.max[2]).toBeLessThan(-0.009);
  expect(bounds?.min[1]).toBeCloseTo(-0.064, 4);
  expect(document.nodes.map((n) => n.name)).toEqual([
    'open-glove',
    'grip',
    'held-scanner',
    'held-receiver',
    'suit',
    'leg',
  ]);
});
