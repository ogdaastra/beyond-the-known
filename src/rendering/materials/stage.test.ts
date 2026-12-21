import { Box3, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { stageCuts } from './stage';

it('leaves the moving panel, controls and lower swim clear at both levels', () => {
  const clear = [
    new Box3(new Vector3(-1.17, -3.5, -1), new Vector3(1.17, 3.06, 1)),
    new Box3(new Vector3(-4, -28, -16), new Vector3(4, 1, -2)),
    ...[-1, 1].map((side) =>
      new Box3().setFromCenterAndSize(
        new Vector3(1.62 * side, 1.55, 0.46),
        new Vector3(0.72, 0.83, 0.25),
      ),
    ),
  ];
  const face = new Triangle();
  const counts = [];
  for (const far of [false, true]) {
    const { stone, seams } = stageCuts(far);
    counts.push(stone.getAttribute('position').count);
    for (const g of [stone, seams]) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i += 3) {
        face.a.fromBufferAttribute(p, i);
        face.b.fromBufferAttribute(p, i + 1);
        face.c.fromBufferAttribute(p, i + 2);
        if (clear.some((box) => box.intersectsTriangle(face)))
          throw new Error('Obstructed gallery');
      }
      g.dispose();
    }
  }
  expect(counts[0]).toBeGreaterThan(counts[1] ?? 0);
});
