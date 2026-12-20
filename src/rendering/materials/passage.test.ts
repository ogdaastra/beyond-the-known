import {
  BoxGeometry,
  BufferGeometry,
  InstancedMesh,
  LOD,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three';
import { expect, it, vi } from 'vitest';
import { dressPassage } from './passage';

it('keeps wall triangles in place, unwraps the ceiling and changes plant detail outside the swim lane', () => {
  const geo = new BufferGeometry().copy(new BoxGeometry(8, 4, 10));
  const original = geo.toNonIndexed();
  const wall = new Mesh<BufferGeometry, MeshLambertMaterial>(geo, new MeshLambertMaterial());
  wall.position.y = -19;
  const finish = vi.fn();
  const release = dressPassage(wall, finish);
  expect(geo.getAttribute('position').array).toEqual(original.getAttribute('position').array);
  expect(geo.getAttribute('uv').array.every(Number.isFinite)).toBe(true);
  expect(finish).toHaveBeenCalledTimes(2);
  const lod = wall.getObjectByName('passage-growth') as LOD;
  wall.updateMatrixWorld(true);
  const camera = new PerspectiveCamera();
  const triangles = [];
  for (const [i, z] of [1, 20, 43].entries()) {
    camera.position.set(0, -19, z);
    camera.updateMatrixWorld();
    lod.update(camera);
    expect(lod.getCurrentLevel()).toBe(i);
    if (i === 2) break;
    const mesh = lod.levels[i]?.object as InstancedMesh<BufferGeometry>;
    const positions = mesh.geometry.getAttribute('position');
    const matrix = new Matrix4();
    const vertex = new Vector3();
    expect(mesh.count).toBe(12);
    triangles.push(mesh.geometry.index?.count);
    for (let j = 0; j < mesh.count; j++) {
      mesh.getMatrixAt(j, matrix);
      for (let k = 0; k < positions.count; k++) {
        vertex.fromBufferAttribute(positions, k).applyMatrix4(matrix);
        if (Math.abs(vertex.x) < 1.2) throw new Error('Blocked swim');
      }
    }
  }
  expect(triangles).toEqual([594, 162]);
  const dispose = vi.fn();
  wall.material.addEventListener('dispose', dispose);
  release();
  expect(dispose).toHaveBeenCalledOnce();
  expect(wall.children).toHaveLength(0);
  geo.dispose();
  original.dispose();
});
