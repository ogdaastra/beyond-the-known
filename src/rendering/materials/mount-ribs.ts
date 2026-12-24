import { Group, LOD, Mesh, MeshLambertMaterial } from 'three';
import url from '../../../assets/models/shelf-rock.glb?url';
import type { GameServices, StructureDefinition } from '../../contracts';
import type { Finish } from './coast';
import { inlay, bayLight } from './bay-light';
import { ribGeometry } from './ribs';

/** Each pair leaves the floor and overhead opening unobstructed. The scan
 * supplies the undercut outboard of each foot. It is deliberately off axis. */
export function attachRibs(
  render: Pick<GameServices['render'], 'add' | 'remove' | 'assets'>,
  sites: readonly StructureDefinition[],
  finish?: Finish,
  /** Told about every pair of ribs once it stands, with the structure that it belongs to. */
  stood?: (site: StructureDefinition, ribs: Mesh) => void,
) {
  const material = new MeshLambertMaterial({ vertexColors: true, emissive: 0x113239 });
  material.color.setRGB(1.1, 3.5, 3.4);
  finish?.(material, 'cliff');
  const stone = new MeshLambertMaterial({ vertexColors: true, emissive: 0x0a2130 });
  stone.color.setRGB(1, 1.8, 2.2);
  finish?.(stone, 'rock');
  const light = bayLight(material);
  const seam = inlay();
  const pair = [ribGeometry(false), ribGeometry(true)];
  const root = new Group();
  root.name = 'shelf-ribs';
  const feet: Group[] = [];
  const far: [StructureDefinition, Mesh][] = [];
  for (const site of sites) {
    if (site.deprecated || !site.position || site.region !== 'submerged_ruins') continue;
    const [x, y, z] = site.position;
    const upper = z === -176;
    const bay = new Group();
    bay.position.set(x, y, z);
    // Keep the east-facing assembly clear of the cross passage.
    if (x !== 0) bay.rotation.y = Math.PI / 2;
    root.add(bay);
    for (const offset of upper ? [0, -5] : [0]) {
      const lod = new LOD();
      lod.position.z = offset;
      if (offset) lod.position.y = -1.24;
      lod.rotation.y = offset === 0 ? 0 : Math.PI;
      if (!upper) lod.scale.set(x === 0 ? 1.16 : 1.26, y < -20 ? 1.93 : 1.16, 1.5);
      for (const [i, geometry] of pair.entries()) {
        const mesh = new Mesh(geometry, material);
        mesh.name = i ? 'bay-rib-far' : 'bay-rib';

        const trim = new Mesh(seam, light.line);
        trim.name = 'bay-trim';
        const shell = new Group();
        shell.add(mesh, trim);
        if (i) far.push([site, mesh]);
        mesh.visible = true;
        shell.visible = false;
        lod.addLevel(shell, i ? 18 : 0, 0.12);
      }
      lod.addLevel(new Group(), 54, 0.12);
      bay.add(lod);
    }
    for (const sign of [-1, 1]) {
      const foot = new Group();
      foot.position.set(sign * (upper ? 4.14 : x === 0 ? 4.76 : 5.4), -1.03, upper ? -2.5 : 0);
      foot.rotation.y = Math.PI * sign * 0.5;
      foot.scale.set(upper ? 1.14 : 0.93, y < -20 ? 2 : 1.46, 0.82);
      bay.add(foot);
      feet.push(foot);
    }
  }
  render.add(root);
  for (const [site, mesh] of far) stood?.(site, mesh);
  let active = true;
  let release: (() => void) | undefined;
  if (render.assets && feet.length)
    void render.assets
      .loadModel(url)
      .then((lease) => {
        if (!active) {
          lease.release();
          return;
        }
        release = () => {
          lease.release();
        };
        const levels = [0, 1].map((i) => {
          const node = lease.asset.scene.getObjectByName('foot-' + String(i));
          if (!(node instanceof Mesh)) throw new Error('Incomplete shelf model');
          return (node as Mesh).geometry;
        });
        for (const foot of feet) {
          const lod = new LOD();
          for (const [index, geometry] of levels.entries()) {
            const solid = new Mesh(geometry, stone);
            solid.visible = false;
            solid.name = 'bay-foot-' + String(index);
            lod.addLevel(solid, index ? 13 : 0, 0.1);
          }
          lod.addLevel(new Group(), 38, 0.12);
          foot.add(lod);
        }
        // Route the new materials through the render service fog hooks.
        render.remove(root);
        render.add(root);
      })
      .catch((error: unknown) => {
        if (active) console.warn('Missing shelf detail', error);
      });
  return {
    light,
    dispose() {
      seam.dispose();
      light.line.dispose();
      active = false;
      render.remove(root);
      material.dispose();
      stone.dispose();
      for (const geo of pair) geo.dispose();
      release?.();
    },
  };
}
