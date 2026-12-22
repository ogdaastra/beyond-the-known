import { LOD, Mesh, PerspectiveCamera, Vector3 } from 'three';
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
    const group = piece.mesh.children[0];
    const cuts = group?.children[0];
    if (!(group instanceof LOD) || !(cuts instanceof Mesh)) throw new Error('Missing detail group');
    const camera = new PerspectiveCamera();
    const update = (z: number) => {
      camera.position.z = z;
      camera.updateMatrixWorld();
      group.update(camera);
    };
    update(130);
    const relief = (cuts as Mesh).geometry;
    expect(cuts.visible).toBe(false);
    expect(relief.index).toBe(null);
    update(3);
    expect(cuts.visible).toBe(true);
    const original = relief.index;
    expect(original?.count).toBe(8 * 96 * 3);
    update(50);
    expect(cuts.visible).toBe(true);
    update(65);
    expect(cuts.visible).toBe(false);
    update(3);
    expect(relief.index).toBe(original);
    const pos = relief.getAttribute('position');
    const out = new Vector3(Math.cos(Math.PI / 8), 0, Math.sin(Math.PI / 8));
    const point = new Vector3();
    const outside = Array.from({ length: 65 }, (_, i) =>
      point.fromBufferAttribute(pos, i).dot(out),
    );
    expect(Math.max(...outside)).toBeGreaterThan(Math.cos(Math.PI / 8) + 0.04);
    expect(Math.min(...outside)).toBeLessThan(Math.cos(Math.PI / 8));
    expect(Array.from(g.getAttribute('position').array)).toEqual(Array.from(piece.shape.vertices));
    piece.dispose();
  }
});
