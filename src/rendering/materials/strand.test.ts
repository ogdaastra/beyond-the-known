import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three';
import { expect, it, vi } from 'vitest';
import { createStrand } from './strand';

function slope(x: number, y: number) {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, -1, 2, 2, 0, 0, 2, -1, 2], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  const tile = new Mesh(g, new MeshBasicMaterial());
  tile.position.set(x, y, 0);
  return tile;
}
it('ignores dry and deep terrain, follows indexed heights and meets the next tile', () => {
  const edge = createStrand();
  for (const y of [2, -4]) {
    const tile = slope(0, y);
    edge.add(tile);
    expect(tile.children).toHaveLength(0);
  }
  const left = slope(-2, 0.25),
    right = slope(0, 0.25);
  edge.add(left);
  edge.add(left);
  edge.add(right);
  expect(left.children).toHaveLength(1);
  const a = left.children[0] as Mesh<BufferGeometry, MeshBasicMaterial>,
    b = right.children[0] as Mesh<BufferGeometry, MeshBasicMaterial>;
  if (!(a instanceof Mesh) || !(b instanceof Mesh)) throw new Error('Missing wash');
  expect(a.material).toBe(b.material);
  expect(a.geometry.getAttribute('position').getY(1) + left.position.y).toBeCloseTo(0.008);
  const uv = a.geometry.getAttribute('uv');
  expect(uv.getX(2)).toBe(b.geometry.getAttribute('uv').getX(0));
  expect(uv.getY(0)).toBeLessThan(0);
  expect(uv.getY(1)).toBeGreaterThan(1);
  expect(left.geometry.getAttribute('position').getY(1)).toBe(-1);
  const released = vi.fn(),
    removed = vi.fn();
  a.material.map?.addEventListener('dispose', released);
  a.geometry.addEventListener('dispose', removed);
  edge.remove(left);
  edge.remove(left);
  expect(removed).toHaveBeenCalledOnce();
  expect(left.children).toHaveLength(0);
  expect(released).not.toHaveBeenCalled();
  edge.remove(right);
  expect(released).toHaveBeenCalledOnce();
});
