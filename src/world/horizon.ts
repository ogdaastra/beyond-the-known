import { Mesh, MeshLambertMaterial, type BufferGeometry } from 'three';
import type { RenderService } from '../contracts';

// D-020. Keep the foreground survey clear of these distant profiles. Each
// presents its broad side to the upper rim, leaving the northern arc empty.
export const horizon = [
  { key: 'fins', position: [-204, -2, -156], yaw: 1.05, scale: [1.2, 1.75, 1.2] },
  { key: 'cleft', position: [212, -2, -86], yaw: -1.32, scale: [1.08, 2.85, 1.08] },
] as const;

/** Own the two low meshes for the scene lifetime, independently of tile LOD. */
export function placeHorizon(
  render: Pick<RenderService, 'add' | 'remove'>,
  makeGeometry: (key: (typeof horizon)[number]['key'], level: 1) => BufferGeometry,
) {
  const material = new MeshLambertMaterial({ vertexColors: true });
  const profiles: Mesh<BufferGeometry>[] = [];
  function release() {
    for (const profile of profiles) {
      render.remove(profile);
      profile.geometry.dispose();
    }
    material.dispose();
  }
  try {
    for (const site of horizon) {
      const mesh = new Mesh(makeGeometry(site.key, 1), material);
      mesh.name = 'basin-horizon-' + site.key;
      mesh.position.fromArray(site.position);
      mesh.rotation.y = site.yaw;
      mesh.scale.fromArray(site.scale);
      profiles.push(mesh);
      render.add(mesh);
    }
    return release;
  } catch (error) {
    release();
    throw error;
  }
}
