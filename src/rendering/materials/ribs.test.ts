import { Box3, Triangle, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { ribGeometry } from './ribs';

it('keeps a four by five metre opening and the split above it at both distances', () => {
  const counts = [];
  const clear = new Box3(new Vector3(-2, 0, -1), new Vector3(2, 5, 1));
  const slot = new Box3(new Vector3(-0.49, 5, -1), new Vector3(0.49, 8, 1));
  const tri = new Triangle();
  for (const far of [false, true]) {
    const g = ribGeometry(far);
    g.computeBoundingBox();
    expect(g.boundingBox?.max.toArray()).toEqual([4, 8, 0.5]);
    expect(g.boundingBox?.min.toArray()).toEqual([-4, 0, -0.5]);
    const pos = g.getAttribute('position');
    counts.push(pos.count);
    expect(g.getAttribute('uv').count).toBe(pos.count);
    for (let i = 0; i < pos.count; i += 3) {
      tri.a.fromBufferAttribute(pos, i);
      tri.b.fromBufferAttribute(pos, i + 1);
      tri.c.fromBufferAttribute(pos, i + 2);
      if (tri.getArea() <= 1e-7 || clear.intersectsTriangle(tri) || slot.intersectsTriangle(tri))
        throw new Error('Collapsed or obstructed rib');
    }
    g.dispose();
  }
  expect(counts[0]).toBeGreaterThan(counts[1] ?? 0);
});
