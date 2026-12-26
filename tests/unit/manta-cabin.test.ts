import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { afterAll, expect, it } from 'vitest';
import { cabinHalf, mantaParts, releaseManta, SEAT } from '../../src/expedition/manta-model';

afterAll(releaseManta);

it('leaves the pilot a clear view of the sea ahead, over everything in the cabin', () => {
  const cabin = new Mesh(mantaParts().tub, new MeshBasicMaterial({ side: DoubleSide }));
  const ray = new Raycaster();
  const rad = Math.PI / 180;
  for (let turn = -60; turn <= 60; turn += 4)
    for (let up = -12; up <= 40; up += 4) {
      const flat = Math.cos(up * rad);
      const way = new Vector3(
        Math.sin(turn * rad) * flat,
        Math.sin(up * rad),
        -Math.cos(turn * rad) * flat,
      );
      ray.set(new Vector3(...SEAT), way);
      expect(ray.intersectObject(cabin), `${String(turn)}, ${String(up)}`).toHaveLength(0);
    }
});

it('keeps everything in the cabin under its glass', () => {
  const position = mantaParts().tub.getAttribute('position');
  let far = 0;
  for (let i = 0; i < position.count; i++) {
    const [x, y, along] = [position.getX(i), position.getY(i), -position.getZ(i)];
    if (along > 1.2 || along < -0.58 || y < 0.4) continue;
    far = Math.max(far, Math.abs(x) - cabinHalf(along, y));
  }
  expect(far).toBeLessThan(0.02);
});

it('stays light enough to be drawn as a crowd of small things', () => {
  expect(mantaParts().tub.getAttribute('position').count / 3).toBeLessThan(24_000);
});
