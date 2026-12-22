import { expect, it, vi } from 'vitest';
import { Box3, Vector3, type BufferAttribute, type BufferGeometry } from 'three';
import { createMantle } from './mantle';

const position = (from: BufferGeometry) => from.getAttribute('position') as BufferAttribute;

it('retains the open tube at every level, inside its budget, and frees every buffer', () => {
  const art = createMantle();
  const release = vi.fn();
  expect(art.levels).toHaveLength(3);
  // The first is for arm's length. The three together stay inside the 15,000 for one species.
  const most = [4000, 1500, 400];
  for (const [i, { body, band }] of art.levels.entries()) {
    const size = new Box3();
    let triangles = 0;
    for (const piece of [body, band]) {
      const pos = position(piece);
      size.union(new Box3().setFromBufferAttribute(pos));
      for (let j = 0; j < pos.count; j++)
        if (Math.hypot(pos.getX(j), pos.getY(j)) < 0.06) throw new Error('Blocked');
      triangles += (piece.index?.count ?? 0) / 3;
      piece.addEventListener('dispose', release);
    }
    const { x, y, z } = size.getSize(new Vector3());
    expect(z).toBeCloseTo(1.4, 1);
    expect(x).toBeCloseTo(0.65, 1);
    expect(y).toBeCloseTo(0.85, 1);
    expect(triangles).toBeGreaterThan(200);
    expect(triangles).toBeLessThanOrEqual(most[i] ?? 0);
  }
  art.dispose();
  art.dispose();
  expect(release).toHaveBeenCalledTimes(6);
});
