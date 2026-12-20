import { Group, LOD, Mesh, MeshLambertMaterial } from 'three';
import type { GameServices, StructureDefinition } from '../../contracts';
import type { Finish } from './coast';
import { ribGeometry } from './ribs';

/** Use the existing content locations, leaving all collision and navigation to
 * the world. Show the nearer folds only when the camera reaches the same bay. */
export function attachRibs(
  render: Pick<GameServices['render'], 'add' | 'remove'>,
  sites: readonly StructureDefinition[],
  finish?: Finish,
) {
  const material = new MeshLambertMaterial({ vertexColors: true, emissive: 0x113239 });
  material.color.setRGB(1.1, 3.5, 3.4);
  finish?.(material, 'cliff');
  const pair = [ribGeometry(false), ribGeometry(true)];
  const root = new Group();
  root.name = 'shelf-ribs';
  for (const site of sites) {
    if (site.deprecated || !site.position || site.region !== 'submerged_ruins') continue;
    const [x, y, z] = site.position;
    if (x !== 0 || z !== -176) continue;
    for (const offset of [0, -5]) {
      const lod = new LOD();
      lod.position.set(x, y + (offset === 0 ? 0 : -1.24), z + offset);
      lod.rotation.y = offset === 0 ? 0 : Math.PI;
      for (const [i, geometry] of pair.entries()) {
        const mesh = new Mesh(geometry, material);
        mesh.name = i ? 'bay-rib-far' : 'bay-rib';
        mesh.visible = false;
        lod.addLevel(mesh, i ? 18 : 0, 0.12);
      }
      lod.addLevel(new Group(), 54, 0.12);
      root.add(lod);
    }
  }
  render.add(root);
  return () => {
    render.remove(root);
    material.dispose();
    for (const geo of pair) geo.dispose();
  };
}
