import { Color, DodecahedronGeometry, InstancedMesh, MeshLambertMaterial, Object3D } from 'three';
import type { CityServices } from '../city/mason';
import { hitbox } from '../../core/hitbox';
import { swellAt } from '../glow';
import { heart } from '../hollow/plan';
import { level } from './plan';

const roll = (n: number) => {
  const s = Math.sin(n * 91.17 + 3.1) * 43758.5453;
  return s - Math.floor(s);
};
/** Rings of stones, as far from each other as the waves that hold them: how far out, and the largest. */
const rings = [
  [0.5, 0.3],
  [2.5, 0.24],
  [4.6, 0.2],
  [6.8, 0.17],
  [9, 0.14],
  [11.2, 0.11],
] as const;

/** Gravel that hangs in the water where two waves cancel, all of it at one level. */
export function mountGravel({ physics, render }: CityServices) {
  const stones: { r: number; a: number; size: number }[] = [];
  for (const [r, largest] of rings) {
    const n = Math.round(4 + r * 7.5);
    for (let i = 0; i < n; i++) {
      const k = stones.length;
      stones.push({
        // They crowd to the middle of each ring, and thin out to either side.
        r: r + (roll(k) + roll(k + 500) - 1) * 0.55,
        a: ((i + 0.7 * roll(k + 900)) / n) * Math.PI * 2 + r,
        size: largest * (0.35 + 0.65 * roll(k + 1300) ** 1.6),
      });
    }
  }
  const shape = new DodecahedronGeometry(1, 0);
  const skin = new MeshLambertMaterial({ flatShading: true });
  const mesh = new InstancedMesh(shape, skin, stones.length);
  const body = new Object3D();
  const colour = new Color();
  stones.forEach(({ r, a, size }, i) => {
    body.position.set(r * Math.cos(a), 0, r * Math.sin(a));
    body.rotation.set(roll(i) * 6, roll(i + 70) * 6, 0);
    body.scale.set(size, size * (0.55 + 0.3 * roll(i + 31)), size * (0.7 + 0.3 * roll(i + 47)));
    body.updateMatrix();
    mesh.setMatrixAt(i, body.matrix);
    mesh.setColorAt(
      i,
      colour.setHex(i % 3 ? 0x9a5a44 : 0x7a4a3c).multiplyScalar(0.8 + 0.4 * roll(i + 11)),
    );
  });
  mesh.name = 'level-gravel';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.fromArray(level.at);
  render.add(mesh, 'world');
  // All of the layer that they lie in, because a stone the size of a fist is hard to point at.
  const forget = hitbox(physics, 'fracture_level_gravel', level.at, [level.r, 0.3, level.r]);
  const away = Math.hypot(level.at[0] - heart[0], level.at[1] - heart[1], level.at[2] - heart[2]);
  return {
    parts: [mesh],
    /** All of them give a little with each beat, and come back. */
    update(seconds: number, still: boolean) {
      mesh.position.y = level.at[1] + (still ? 0 : 0.14 * swellAt(seconds, away));
    },
    dispose() {
      forget();
      render.remove(mesh);
      mesh.dispose();
      shape.dispose();
      skin.dispose();
    },
  };
}
