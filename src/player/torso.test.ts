import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { suitLook } from '../contracts';
import { torso } from './torso';

it('has no hole at the neck for somebody who looks down', () => {
  const trunk = new Mesh(torso(suitLook(null)), new MeshBasicMaterial());
  const eyes = new Vector3();
  const ray = new Raycaster();
  // All over the neck, which is 6 cm wide to each side and 15 cm behind the eyes.
  for (let x = -0.05; x < 0.055; x += 0.01)
    for (let z = 0.1; z < 0.205; z += 0.01) {
      if (Math.hypot(x, z - 0.15) > 0.055) continue;
      ray.set(eyes, new Vector3(x, -0.2, z).normalize());
      const [first] = ray.intersectObject(trunk);
      expect(first?.point.y, `${x.toFixed(2)} ${z.toFixed(2)}`).toBeGreaterThan(-0.21);
    }
});
