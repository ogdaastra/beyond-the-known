import { Vector3 } from 'three';
import { it, expect, vi } from 'vitest';
import { landmarkGeometry, landmarkKeys } from './landmarks';
import { landmarkReview } from './landmark-review';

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
