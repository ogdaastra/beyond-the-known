import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import { expect, it } from 'vitest';
import type { Part, Run } from '../contracts';
import { inParts } from './in-parts';

/** A plate with a bolt over it. */
function plate(): BufferGeometry {
  const at = [
    new BoxGeometry(0.5, 0.1, 0.5, 4, 1, 4),
    new BoxGeometry(0.02, 0.02, 0.02).translate(0, 0.2, 0),
  ].flatMap((shape) => [...shape.toNonIndexed().getAttribute('position').array]);
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3));
}
const partsOf = (shape: BufferGeometry) => shape.userData['parts'] as readonly Part[];
const corners = (shape: BufferGeometry, { start, count }: Run) => [
  ...(shape.index?.array.slice(start, start + count) ?? []),
];

it('draws every triangle once, each in a piece that it lies within', () => {
  const shape = plate();
  const cut = inParts(shape, { cuts: 2, leaves: [{ size: 0.1, error: 0.01 }] });
  const position = shape.getAttribute('position');
  const drawn = partsOf(cut).flatMap(({ finest }) => corners(cut, finest));
  expect(drawn.sort((a, b) => a - b)).toEqual(Array.from({ length: position.count }, (_, i) => i));
  expect(cut.drawRange).toMatchObject({ start: 0, count: position.count });
  for (const { center, radius, finest } of partsOf(cut))
    for (const i of corners(cut, finest))
      expect(
        Math.hypot(
          position.getX(i) - center[0],
          position.getY(i) - center[1],
          position.getZ(i) - center[2],
        ),
      ).toBeLessThan(radius + 1e-6);
});

it('leaves only whole small things out of the simpler ones', () => {
  const shape = plate();
  const cut = inParts(shape, { cuts: 1, leaves: [{ size: 0.1, error: 0.01 }] });
  const position = shape.getAttribute('position');
  const left = partsOf(cut).flatMap(({ simpler }) => simpler.flatMap((run) => corners(cut, run)));
  expect(left).toHaveLength(position.count - 36);
  for (const i of left) expect(position.getY(i)).toBeLessThan(0.1);
});

it('leaves out what faces away from all of the room it is seen from', () => {
  const shape = plate();
  const above = inParts(shape, {
    cuts: 0,
    from: [
      [-0.1, 1, -0.1],
      [0.1, 2, 0.1],
    ],
  });
  const drawn = partsOf(above).flatMap(({ finest }) => corners(above, finest));
  // The tops of both, and none of the sides of the wide one or of what is below.
  expect(drawn.length / 3).toBeGreaterThanOrEqual(34);
  expect(drawn.every((i) => shape.getAttribute('position').getY(i) > 0.04)).toBe(false);
  expect(drawn.length).toBeLessThan(shape.getAttribute('position').count / 2);
});
