import { InstancedMesh, Matrix4, Scene } from 'three';
import { createMantle } from '../../src/rendering/materials/mantle';
import { PodView } from '../../src/wildlife/pod-view';
import { expect, it } from 'vitest';
import { Walls } from '../../src/core/walls';
import { Pod } from '../../src/wildlife/pod';
import { nobody } from '../../src/wildlife/neighbours';
import { apart, type Sea } from '../../src/wildlife/sea';
import { readLand } from '../../tools/terrain/scatter/survey';
import siteList from '../../content/discoveries/submerged_ruins.json';
import species from '../../content/creatures/ruins_phase_drifter.json';

it('keeps the whole circuit in open water on the shelf, within reach of the channel', async () => {
  const site = siteList.find(({ id }) => id === species.scanDiscovery)?.location;
  if (!site) throw new Error('Missing swimming ground');
  const [x = 0, y = 0, z = 0] = site.position;
  const land = await readLand([x, z], 32);
  function heightAt(px: number, pz: number) {
    const bed = land.heightAt(px, pz);
    if (bed === null) throw new Error('Off the shelf');
    return bed;
  }
  const pod = new Pod('test_pod', [x, y, z], site.radius);
  const sea: Sea = {
    visitor: {
      position: [x, y + 2, z + 5],
      velocity: [0, 0, 0],
      speed: 2,
      near: true,
      under: true,
      craft: false,
      noise: 0,
      cover: 0,
      quiet: 1,
    },
    around: nobody,
    lamps: [],
    dark: 0,
    night: 0,
    time: 0,
    still: false,
    walls: new Walls(),
    floor: heightAt,
    stir: () => undefined,
    halo: () => undefined,
  };
  let low = Infinity,
    high = -Infinity,
    reach = 0,
    nearest = 0;
  // More than one circuit, including both turns between the flanking ridges.
  for (let i = 0; i <= 3600; i++) {
    pod.update(sea, i / 30, sea.visitor.position);
    let closest = Infinity;
    for (const { rover, position } of pod.members) {
      const [px, py, pz] = rover.position;
      if (!pod.awake || !Number.isFinite(position[0])) throw new Error('Lost swimmer');
      low = Math.min(low, py - heightAt(px, pz));
      high = Math.max(high, py - y);
      reach = Math.max(reach, Math.abs(pz - z));
      closest = Math.min(closest, apart(rover.position, sea.visitor.position));
    }
    nearest = Math.max(nearest, closest);
  }
  expect(low).toBeGreaterThanOrEqual(1 - 1e-6);
  expect(high).toBeLessThan(5.5);
  expect(reach).toBeGreaterThan(8.5);
  expect(reach).toBeLessThan(9.5);
  expect(nearest).toBeLessThan(site.radius);
});

it('draws all three from two meshes, keeps the band attached, and releases both levels', () => {
  const scene = new Scene();
  const pod = new Pod('test_pod', [0, -20, 0], 8);
  const art = createMantle();
  const view = new PodView(
    {
      add: (o) => scene.add(o),
      remove: (o) => scene.remove(o),
    },
    art,
    pod,
  );
  const group = scene.getObjectByName(pod.site);
  expect(group?.visible).toBe(false);
  pod.awake = true;
  pod.members.forEach(({ rover }, i) => {
    rover.place([3 * i, -18, -6 + i]);
    rover.roll = 0.4;
  });
  for (const distance of [6, 24, 5]) {
    view.update(2.6, distance, true, 4);
    scene.updateMatrixWorld();
    const active = group?.children.filter((level) => level.visible) ?? [];
    expect(active).toHaveLength(1);
    const pair = active[0]?.children ?? [];
    expect(pair).toHaveLength(2);
    for (const mesh of pair) {
      if (!(mesh instanceof InstancedMesh)) throw new Error('Missing instances');
      expect(mesh.count).toBe(3);
      expect(mesh.material).toBe(mesh.name === 'mantle-band' ? art.glow : art.skin);
      pod.members.forEach(({ rover }, i) => {
        const matrix = new Matrix4();
        mesh.getMatrixAt(i, matrix);
        // With reduced motion and the default forward direction there is no roll.
        expect(matrix.premultiply(mesh.matrixWorld)).toEqual(
          new Matrix4().makeTranslation(...rover.position),
        );
      });
    }
  }
  pod.sleep();
  view.update(2.6, Infinity, false, 5);
  expect(group?.visible).toBe(false);
  view.dispose();
  expect(scene.children).toHaveLength(0);
});
