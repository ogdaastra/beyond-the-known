import { BufferAttribute, MeshStandardMaterial, PerspectiveCamera, SphereGeometry } from 'three';
import { expect, it, vi } from 'vitest';
import { fewer } from '../core/fewer';
import * as later from '../core/fewer-later';
import { Herd, type Look } from './herd';

const body = () => {
  const ball = new SphereGeometry(1, 40, 30);
  ball.setAttribute('limb', new BufferAttribute(new Float32Array(2 * 41 * 31), 2));
  return ball;
};
const look = {
  name: 'ball',
  body,
  hide: { name: 'ball', frame: { head: '', normal: '', position: '' } },
  material: () => new MeshStandardMaterial(),
} as unknown as Look;

it('draws a kind from no more triangles than its nearest needs, and whole again close by', async () => {
  vi.spyOn(later, 'fewerLater').mockImplementation((shape, errors) =>
    Promise.resolve(fewer(shape, errors)),
  );
  const camera = new PerspectiveCamera(70, 1, 0.1, 1000);
  camera.updateMatrixWorld();
  const herd = new Herd({ add: () => undefined, camera, lines: 1200 }, look, 4, { value: 0 });
  const at = (...metres: number[]) => {
    metres.forEach((z, i) => {
      herd.put(i, { position: [0, 0, -z], nose: [0, 0, 1], roll: 0, beat: 0 }, 1);
    });
    herd.show(metres.length);
    return (herd.mesh.geometry.index?.count ?? 0) / 3;
  };
  const whole = at(300, 200);
  await Promise.resolve();
  const far = at(300, 200);
  expect(far).toBeLessThan(whole / 10);
  const nearer = at(300, 40);
  expect(nearer).toBeGreaterThan(far);
  expect(nearer).toBeLessThan(whole);
  expect(at(300, 3)).toBe(whole);
  // However it is drawn, each has its own place in the beat.
  expect(herd.mesh.geometry.getAttribute('live')).toBe(herd.live);
  herd.dispose({ remove: () => undefined });
});
