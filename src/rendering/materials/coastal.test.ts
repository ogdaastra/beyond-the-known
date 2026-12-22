import { Group, InstancedMesh, Matrix4, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { createCoastalPlants, type PlantSite } from './coastal';

const sites: PlantSite[] = [
  { form: 'cup', foot: [-5, 1, 3], height: 0.6, yaw: 1.2 },
  { form: 'cup', foot: [0, 0, 0], height: 0.24, yaw: 0 },
  { form: 'sail', foot: [5, 0.5, 4], height: 0.51, yaw: 0.6 },
  { form: 'fan', foot: [4, 0, 2], height: 0.35, yaw: 0.5 },
];
function visible(group: Group) {
  const result: InstancedMesh[] = [];
  group.traverseVisible((child) => {
    if (child instanceof InstancedMesh) result.push(child as InstancedMesh);
  });
  return result;
}

it('holds individual edge colours across LODs and lifts cool channels at depth', () => {
  const sites: PlantSite[] = [0, -10, -20, -35].map((y) => ({
    form: 'fan',
    foot: [0, y, 0],
    yaw: 0.4,
    height: 1,
  }));
  const plants = createCoastalPlants(sites);
  const near = visible(plants.group)[0]?.instanceColor;
  if (!near) throw new Error('Missing colour');
  expect(near.getX(0)).toBe(near.getX(2));
  expect(near.getY(1)).toBeGreaterThan(near.getY(0));
  expect(near.getZ(2)).toBeGreaterThan(near.getZ(1));
  expect(near.getZ(2)).toBe(near.getZ(3));
  plants.setLevel(1);
  expect(visible(plants.group)[0]?.instanceColor?.array).toEqual(near.array);
  plants.dispose();
});

it('batches by form, preserving pivots, tips and scale through detail swaps', () => {
  const plants = createCoastalPlants(sites);
  const near = visible(plants.group);
  const m = new Matrix4();
  expect(near.map((batch) => batch.count)).toEqual([2, 1, 1]);
  near[0]?.getMatrixAt(0, m);
  expect(new Vector3().setFromMatrixPosition(m).toArray()).toEqual([-5, 1, 3]);
  expect(new Vector3().setFromMatrixScale(m).y).toBeCloseTo(0.6);
  plants.setLevel(1);
  const far = visible(plants.group);
  expect(far).toHaveLength(3);
  expect(new Set([...near, ...far].map((b) => b.material)).size).toBe(1);
  for (const [i, batch] of near.entries()) {
    const other = far[i];
    if (!other) throw new Error('missing batch');
    expect(other.instanceMatrix.array).toEqual(batch.instanceMatrix.array);
    expect(batch.geometry.index?.count).toBe(2322 * 3);
    expect(other.geometry.index?.count).toBe(54 * 3);
    const tips = (mesh: InstancedMesh) => {
      const pos = mesh.geometry.getAttribute('position');
      const result: number[][] = [];
      for (let j = 0; j < pos.count; j++) {
        const point = new Vector3().fromBufferAttribute(pos, j);
        if (
          point.y === 0 ||
          point.y === 1 ||
          Math.abs(point.y - 0.91) < 1e-6 ||
          Math.abs(point.y - 0.76) < 1e-6
        )
          result.push(point.toArray());
      }
      return result;
    };
    expect(tips(other)).toEqual(tips(batch));
  }
  plants.dispose();
});

it('omits empty forms and releases both levels and the shared surface exactly once', () => {
  const plants = createCoastalPlants(sites.slice(0, 2));
  const scene = new Group();
  scene.add(plants.group);
  const batches = visible(plants.group);
  plants.setLevel(1);
  batches.push(...visible(plants.group));
  expect(batches).toHaveLength(2);
  const release = vi.fn();
  for (const batch of batches) {
    batch.addEventListener('dispose', release);
    batch.geometry.addEventListener('dispose', release);
  }
  const material = batches[0]?.material;
  if (!material || Array.isArray(material)) throw new Error('missing shared surface');
  material.addEventListener('dispose', release);
  plants.dispose();
  plants.dispose();
  expect(scene.children).toHaveLength(0);
  expect(release).toHaveBeenCalledTimes(5);
});

it('keeps feet fixed, pauses uploads, matches levels and restores the authored still pose', () => {
  const plants = createCoastalPlants(sites);
  const matrix = new Matrix4();
  const near = visible(plants.group)[0];
  if (!near) throw new Error('Missing near form');
  const original = near.instanceMatrix.array.slice();
  plants.pose(1, false);
  const bent = near.instanceMatrix.array.slice();
  expect(bent).not.toEqual(original);
  near.getMatrixAt(0, matrix);
  expect(new Vector3().setFromMatrixPosition(matrix).toArray()).toEqual([-5, 1, 3]);
  const uploads = near.instanceMatrix.version;
  plants.pose(1, false);
  expect(near.instanceMatrix.version).toBe(uploads);
  plants.setLevel(1);
  const far = visible(plants.group)[0];
  plants.pose(1, false);
  expect(far?.instanceMatrix.array).toEqual(bent);
  plants.pose(2, false);
  expect(near.instanceMatrix.version).toBe(uploads);
  plants.setLevel(0);
  plants.pose(3, true);
  expect(near.instanceMatrix.array).toEqual(original);
  plants.pose(5, true);
  expect(near.instanceMatrix.version).toBe(uploads + 1);
  plants.dispose();
  plants.pose(7, false);
  expect(near.instanceMatrix.version).toBe(uploads + 1);
});

it('reverses the underwater stroke without drifting the root or accumulating tilt', () => {
  const plants = createCoastalPlants([{ form: 'sail', foot: [0, -8, 0], yaw: 0, height: 2 }]);
  const batch = visible(plants.group)[0];
  if (!batch) throw new Error('Missing sail');
  const quarter = Math.PI / 2 / 1.28;
  plants.pose(quarter, false);
  const peak = batch.instanceMatrix.array.slice();
  plants.pose(quarter * 3, false);
  expect(batch.instanceMatrix.array[4]).toBeCloseTo(-(peak[4] ?? 0), 6);
  expect(batch.instanceMatrix.array[13]).toBe(-8);
  plants.pose(quarter, false);
  expect(batch.instanceMatrix.array).toEqual(peak);
  plants.dispose();
});

it('warms dry plants and carries the high pale margins into the far batch', () => {
  const slope: PlantSite[] = [2, 12].map((y) => ({
    form: 'fan',
    foot: [0, y, 0],
    height: 1,
    yaw: 1,
  }));
  const plants = createCoastalPlants(slope);
  const near = visible(plants.group)[0]?.instanceColor;
  if (!near) throw new Error('Missing tint');
  expect(near.getY(1)).toBeGreaterThan(near.getY(0) + 1);
  plants.setLevel(1);
  expect(visible(plants.group)[0]?.instanceColor?.array).toEqual(near.array);
  plants.dispose();
});
