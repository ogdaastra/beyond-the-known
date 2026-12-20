import { expect, it, vi } from 'vitest';
import { Box3, Mesh, MeshStandardMaterial } from 'three';
import { createMantle } from './mantle';

it('shares the band and shell while retaining the open tube in both levels', () => {
  const light = new MeshStandardMaterial();
  const art = createMantle(light);
  const first = art.make(),
    second = art.make();
  const release = vi.fn();
  for (const [i, level] of first.levels.entries()) {
    const box = new Box3().setFromObject(level.object);
    expect(box.max.z - box.min.z).toBeCloseTo(1.4, 1);
    expect(box.max.x - box.min.x).toBeCloseTo(0.65, 1);
    expect(box.max.y - box.min.y).toBeCloseTo(0.85, 1);
    let triangles = 0;
    for (const piece of level.object.children) {
      if (!(piece instanceof Mesh)) throw new Error('Missing shell');
      const mesh = piece as Mesh;
      const other = second.levels[i]?.object.getObjectByName(mesh.name);
      if (!(other instanceof Mesh)) throw new Error('Missing shared level');
      expect(mesh.geometry).toBe((other as Mesh).geometry);
      mesh.geometry.addEventListener('dispose', release);
      if (mesh.name === 'mantle-band') expect(mesh.material).toBe(light);
      const pos = mesh.geometry.getAttribute('position');
      for (let j = 0; j < pos.count; j++)
        if (Math.hypot(pos.getX(j), pos.getY(j)) < 0.06) throw new Error('Blocked');
      triangles += (mesh.geometry.index?.count ?? 0) / 3;
    }
    expect(triangles).toBeGreaterThan(200);
    expect(triangles).toBeLessThanOrEqual(i ? 400 : 1500);
  }
  art.dispose();
  expect(release).toHaveBeenCalledTimes(4);
  light.dispose();
});
