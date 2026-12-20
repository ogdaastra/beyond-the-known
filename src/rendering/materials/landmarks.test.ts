import { Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { it, expect, vi } from 'vitest';
import { landmarkGeometry, landmarkKeys } from './landmarks';
import { landmarkReview } from './landmark-review';
import { horizonView } from './stone';

it('keeps both levels grounded, opaque, finite and within a single batch per placement', () => {
  expect(new Set(landmarkKeys).size).toBe(15);
  for (const key of landmarkKeys) {
    const levels = ([0, 1] as const).map((level) => {
      const g = landmarkGeometry(key, level);
      const n = g.getAttribute('normal');
      expect(g.groups).toHaveLength(0);
      expect(g.boundingBox?.min.y).toBe(0);
      expect(g.getAttribute('color').count).toBe(n.count);
      expect(n.count / 3).toBeLessThan(1000);
      const v = new Vector3();
      for (let i = 0; i < n.count; i += 3) {
        if (Math.abs(v.fromBufferAttribute(n, i).length() - 1) < 0.001) continue;
        throw new Error('Invalid normal ' + key);
      }
      const result = { vertices: n.count, height: g.boundingBox?.max.y };
      g.dispose();
      return result;
    });
    expect(levels[0]?.height).toBe(levels[1]?.height);
    expect(levels[0]?.vertices).toBeGreaterThan(levels[1]?.vertices ?? 0);
  }
});

it('cycles every study, keeps the camera target and releases previous geometry', () => {
  const review = landmarkReview();
  const first = review.next();
  const dispose = vi.fn();
  review.mesh.geometry.addEventListener('dispose', dispose);
  review.detail(1);
  expect(dispose).toHaveBeenCalledTimes(1);
  const labels = new Set([first]);
  for (let i = 1; i < landmarkKeys.length; i++) labels.add(review.next());
  expect(labels.size).toBe(landmarkKeys.length);
  expect(review.next()).toBe(first);
  review.dispose();
});

it('keeps a walkable cut and projects every stone face without collapsed UVs', () => {
  for (const level of [0, 1] as const) {
    for (const key of landmarkKeys) {
      const geometry = landmarkGeometry(key, level);
      const uv = geometry.getAttribute('uv'),
        position = geometry.getAttribute('position');
      expect(uv.count).toBe(position.count);
      for (let i = 0; i < uv.count; i += 3) {
        const u = uv.getX(i),
          v = uv.getY(i);
        const area =
          (uv.getX(i + 1) - u) * (uv.getY(i + 2) - v) - (uv.getX(i + 2) - u) * (uv.getY(i + 1) - v);
        if (!(Math.abs(area) > 1e-9)) throw new Error('Invalid projection ' + key);
        if (key !== 'arc') continue;
        const vertices = [i, i + 1, i + 2];
        if (vertices.every((j) => position.getY(j) > 3)) continue;
        expect(
          vertices.every((j) => position.getX(j) > 1.5) ||
            vertices.every((j) => position.getX(j) < -1.5),
        ).toBe(true);
      }
      geometry.dispose();
    }
  }
});

it('retains several sloping cuts across both distant profiles at either detail', () => {
  for (const level of [0, 1] as const) {
    for (const key of ['fins', 'cleft'] as const) {
      const geometry = landmarkGeometry(key, level);
      const position = geometry.getAttribute('position');
      const height = key === 'fins' ? 58 : 48;
      expect(geometry.boundingBox?.max.y).toBe(height);
      const cuts = new Set<number>();
      for (let i = 0; i < position.count; i += 3) {
        const y = [position.getY(i), position.getY(i + 1), position.getY(i + 2)];
        if (Math.min(...y) < 0.65 * height) continue;
        // Every high cap slopes. A tower with a level roof breaks the profile.
        expect(Math.max(...y) - Math.min(...y)).toBeGreaterThan(0.01);
        cuts.add(Math.round(Math.max(...y)));
      }
      expect(cuts.size).toBeGreaterThanOrEqual(4);
      geometry.dispose();
    }
  }
});

it('shares the cliff finish across the skyline without moving the silhouette', () => {
  const finish = vi.fn();
  const render = { add: vi.fn(), remove: vi.fn() };
  const view = horizonView(render, finish);
  const material = new MeshLambertMaterial({ vertexColors: true });
  for (const key of ['cleft', 'fins'] as const) {
    const g = landmarkGeometry(key, 1);
    const pos = g.getAttribute('position').array.slice();
    const uv = g.getAttribute('uv');
    const u = uv.getX(0);
    const mesh = new Mesh(g, material);
    view.add(mesh);
    expect(g.getAttribute('position').array).toEqual(pos);
    expect(uv.getX(0)).toBeCloseTo(u * 0.15);
    expect(uv.array.every(Number.isFinite)).toBe(true);
    view.remove(mesh);
    g.dispose();
  }
  expect(finish).toHaveBeenCalledExactlyOnceWith(material, 'cliff');
  expect(render.remove).toHaveBeenCalledTimes(2);
  material.dispose();
});

it('retains a high split and contrasting heights on the ridge, the outer turn and the shore', () => {
  for (const level of [0, 1] as const) {
    const top = [];
    for (const key of ['datum', 'overlook', 'cluster'] as const) {
      const g = landmarkGeometry(key, level);
      top.push(g.boundingBox?.max.y);
      if (key === 'datum') {
        const points = g.getAttribute('position');
        const signs = new Set<number>();
        for (let i = 0; i < points.count; i++) {
          if (points.getY(i) < 6) continue;
          const x = points.getX(i);
          if (x > -0.5 && x < 0.48) throw new Error('Closed skyline gap');
          signs.add(Math.sign(x));
        }
        expect(signs.size).toBe(2);
      }
      g.dispose();
    }
    expect(top[0]).toBeCloseTo(9.1);
    expect(top[1]).toBeCloseTo(5.24);
    expect(top[2]).toBeCloseTo(3.55);
  }
});
