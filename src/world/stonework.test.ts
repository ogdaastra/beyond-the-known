import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Stonework } from './stonework';

it('sets the flutes outside the surveyed profile and never adds them to collision', () => {
  const builder = new Stonework();
  builder.add([0, 0, 0], 0, [
    [0, 0, 1, 1, 0x304860],
    [1, 0, 1, 1, 0xb88050],
  ]);
  for (let i = 0; i < 2; i++) {
    const piece = builder.build('column');
    if (!piece) throw new Error('Missing column');
    expect(piece.shape.vertices.length).toBe(16 * 3);
    expect(piece.shape.indices.length).toBe(28 * 3);
    const g = piece.mesh.geometry;
    const pos = g.getAttribute('position');
    const out = new Vector3(Math.cos(Math.PI / 8), 0, Math.sin(Math.PI / 8));
    const point = new Vector3();
    const outside = Array.from({ length: 65 }, (_, i) =>
      point.fromBufferAttribute(pos, 16 + i).dot(out),
    );
    expect(Math.max(...outside)).toBeGreaterThan(Math.cos(Math.PI / 8) + 0.04);
    expect(Math.min(...outside)).toBeLessThan(Math.cos(Math.PI / 8));
    expect(Array.from(pos.array.slice(0, 16 * 3))).toEqual(Array.from(piece.shape.vertices));
    piece.dispose();
  }
});
