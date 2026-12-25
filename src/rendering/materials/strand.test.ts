import { Mesh, Object3D, type BufferGeometry, type MeshBasicMaterial } from 'three';
import { expect, it, vi } from 'vitest';
import { createStrand, froth } from './strand';

function slope(x: number, y: number) {
  const root = new Object3D();
  root.position.set(x, 0, 0);
  return {
    root,
    tile: {
      positions: new Float32Array([0, y, 0, 0, y - 1, 2, 2, y, 0, 2, y - 1, 2]),
      colours: new Uint16Array(16).fill(65535),
      solid: new Uint32Array([0, 1, 2, 1, 3, 2]),
    },
  };
}
it('ignores dry and deep terrain, follows indexed heights and meets the next tile', () => {
  const edge = createStrand();
  for (const y of [2, -4]) {
    const shore = slope(0, y);
    edge.add(shore);
    expect(shore.root.children).toHaveLength(0);
  }
  const left = slope(-2, 0.25),
    right = slope(0, 0.25);
  edge.add(left);
  edge.add(left);
  edge.add(right);
  expect(left.root.children).toHaveLength(1);
  const a = left.root.children[0] as Mesh<BufferGeometry, MeshBasicMaterial>,
    b = right.root.children[0] as Mesh<BufferGeometry, MeshBasicMaterial>;
  if (!(a instanceof Mesh) || !(b instanceof Mesh)) throw new Error('Missing wash');
  expect(a.material).toBe(b.material);
  expect(a.geometry.getAttribute('position').getY(1)).toBeCloseTo(0.008);
  const uv = a.geometry.getAttribute('uv');
  expect(uv.getX(2)).toBe(b.geometry.getAttribute('uv').getX(0));
  // The froth lies flat and keeps its shape, however the ground slopes.
  expect(uv.getX(2) - uv.getX(0)).toBeCloseTo(uv.getY(1) - uv.getY(0));
  const down = a.geometry.getAttribute('down');
  expect(down.getX(0)).toBeLessThan(0);
  expect(down.getX(1)).toBeGreaterThan(1);
  expect(left.tile.positions[4]).toBe(-0.75);
  const released = vi.fn(),
    removed = vi.fn();
  a.material.map?.addEventListener('dispose', released);
  a.geometry.addEventListener('dispose', removed);
  edge.remove(left.root);
  edge.remove(left.root);
  expect(removed).toHaveBeenCalledOnce();
  expect(left.root.children).toHaveLength(0);
  expect(released).not.toHaveBeenCalled();
  edge.remove(right.root);
  expect(released).toHaveBeenCalledOnce();
});

it('draws froth whose opposite edges meet', () => {
  const { width, data } = froth().image as { width: number; data: Uint8Array };
  const jump = (x: number, along: number) => {
    let sum = 0;
    for (let i = 0; i < width; i++) {
      const [a, b] = along
        ? [x * width + i, ((x + 1) % width) * width + i]
        : [i * width + x, i * width + ((x + 1) % width)];
      sum += Math.abs((data[4 * a] ?? 0) - (data[4 * b] ?? 0));
    }
    return sum / width;
  };
  for (const along of [0, 1]) {
    const inside = Math.max(...Array.from({ length: width - 1 }, (_, x) => jump(x, along)));
    expect(inside).toBeGreaterThan(0);
    expect(jump(width - 1, along)).toBeLessThanOrEqual(inside);
  }
});
