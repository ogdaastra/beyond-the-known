import { Color, Group, Mesh, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { FaceLight, GameServices, OwnEyes } from '../../src/contracts';
import { MaskEyes } from '../../src/expedition/mask-eyes';
import { readFace } from '../../src/rendering/face-light';

const [ACROSS, DOWN] = [16, 9];
const blank = (): FaceLight => ({ level: 0, way: new Vector3(0, 0, -1), colour: new Color() });
/** What they see: everything as bright as `dim`, and some cells that glare. */
function sight(dim: number, glares: readonly (readonly [number, number])[] = []): Uint8Array {
  const cells = new Uint8Array(ACROSS * DOWN * 4);
  for (let i = 0; i < ACROSS * DOWN; i++) cells[4 * i + 3] = dim * 255;
  for (const [column, row] of glares) cells.set([255, 230, 190, 255], 4 * (row * ACROSS + column));
  return cells;
}
const read = (cells: Uint8Array) => {
  const light = blank();
  readFace(cells, 0.55, 16 / 9, light);
  return light;
};

it('lights their face from the side that the lamp is on, in its colour', () => {
  const light = read(sight(0.1, [[2, 6]]));
  expect(light.level).toBeGreaterThan(0.9);
  expect(light.way.x).toBeLessThan(-0.3);
  expect(light.way.y).toBeGreaterThan(0);
  expect(light.colour.r).toBe(1);
  expect(light.colour.b).toBeLessThan(0.8);
});

it('shows nothing in the dark without a lamp, by day, or for the screens in their hands', () => {
  expect(read(sight(0.08)).level).toBe(0);
  expect(read(sight(0.5, [[2, 6]])).level).toBe(0);
  expect(read(sight(0.1, [[2, 0]])).level).toBe(0);
});

it('draws nothing of them while no light falls into their face', () => {
  const lens = new Mesh();
  new Group().add(lens);
  let worn = 1;
  let shown: OwnEyes | null = null;
  const eyes = new MaskEyes(
    () => ({ mesh: lens, worn }),
    () => 0,
  );
  const render = { setOwnEyes: (next: OwnEyes | null) => void (shown = next) };
  eyes.init({ render, clock: { paused: false } } as unknown as GameServices);
  eyes.update(0.1);
  // Their face has not been loaded yet.
  expect(shown).toBeNull();
  expect(lens.parent?.getObjectByName('mask-eyes')?.visible).toBe(false);
  worn = 0;
  eyes.dispose();
  expect(lens.parent?.getObjectByName('mask-eyes')).toBeUndefined();
});
