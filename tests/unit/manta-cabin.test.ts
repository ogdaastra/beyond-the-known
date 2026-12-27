import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { afterAll, expect, it } from 'vitest';
import { ACROSS, FOOT, headingOf, hudShape, TOP } from '../../src/expedition/manta-hud';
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

it('throws the light on the glass where nothing in the cabin stands in front of it', () => {
  const shape = hudShape();
  const cabin = new Mesh(mantaParts().tub, new MeshBasicMaterial({ side: DoubleSide }));
  const [position, degrees] = [shape.getAttribute('position'), shape.getAttribute('degrees')];
  const eye = new Vector3(...SEAT);
  const ray = new Raycaster();
  const at = new Vector3();
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i);
    // Under the glass, and close to it.
    const room = cabinHalf(-at.z, at.y) - Math.abs(at.x);
    expect(room).toBeGreaterThan(0);
    at.sub(eye);
    const far = at.length();
    expect(far).toBeGreaterThan(0.6);
    const [x, y] = [degrees.getX(i), degrees.getY(i)];
    expect((Math.atan2(at.x, -at.z) * 180) / Math.PI).toBeCloseTo(x, 1);
    if (Math.abs(x) === ACROSS || y === FOOT || y === TOP) continue;
    ray.set(eye, at.normalize());
    ray.far = far;
    expect(ray.intersectObject(cabin)).toHaveLength(0);
  }
  shape.dispose();
});

it('names the way that the nose points', () => {
  expect([0, -Math.PI / 2, Math.PI / 4, 0.001].map(headingOf)).toEqual([
    'N 000',
    'E 090',
    'NW 315',
    'N 000',
  ]);
});
