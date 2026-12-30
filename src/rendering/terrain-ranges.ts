import {
  Box3,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  SkinnedMesh,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import type { RenderService } from '../contracts';

// Consecutive triangles of a static tile are spatially local. Trim only
// contiguous ends, preserving the original index order and a single draw.
const BLOCK = 128 * 3;
type Ground = Mesh<BufferGeometry, Material>;
type TerrainView = Pick<RenderService, 'quality' | 'add' | 'remove' | 'setSeaGlows'>;

function prepare(mesh: Ground) {
  const geometry = mesh.geometry;
  const index = geometry.index;
  const position = geometry.attributes['position'];
  if (
    !index ||
    !position ||
    index.count < BLOCK * 4 ||
    geometry.groups.length ||
    geometry.morphAttributes.position ||
    geometry.drawRange.start !== 0 ||
    geometry.drawRange.count !== Infinity ||
    mesh.onBeforeRender !== Mesh.prototype.onBeforeRender ||
    mesh.onAfterRender !== Mesh.prototype.onAfterRender
  )
    return;

  const boxes: Box3[] = [];
  const point = new Vector3();
  for (let start = 0; start < index.count; start += BLOCK) {
    const box = new Box3();
    const end = Math.min(start + BLOCK, index.count);
    for (let i = start; i < end; i++)
      box.expandByPoint(point.fromBufferAttribute(position, index.getX(i)));
    boxes.push(box.expandByScalar(0.001));
  }
  const clip = new Matrix4();
  const frustum = new Frustum();
  function visible(i: number) {
    const bounds = boxes[i];
    return bounds && frustum.intersectsBox(bounds);
  }
  const before: Ground['onBeforeRender'] = (_renderer, _scene, camera) => {
    clip
      .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      .multiply(mesh.matrixWorld);
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth);
    let begin = 0,
      end = boxes.length;
    while (begin < end && !visible(begin)) begin++;
    while (end > begin && !visible(end - 1)) end--;
    // Drawn out of view on purpose, to have its shader ready before somebody turns round to it.
    if (begin === end && !mesh.frustumCulled) [begin, end] = [0, 1];
    geometry.setDrawRange(begin * BLOCK, (end - begin) * BLOCK);
  };
  const after = () => {
    geometry.setDrawRange(0, Infinity);
  };
  mesh.onBeforeRender = before;
  mesh.onAfterRender = after;
  // Both callbacks originally came from Mesh.prototype. Drop all tile data
  // when the owner removes the mesh, including on a failed installation.
  return () => {
    geometry.setDrawRange(0, Infinity);
    if (mesh.onBeforeRender === before) Reflect.deleteProperty(mesh, 'onBeforeRender');
    if (mesh.onAfterRender === after) Reflect.deleteProperty(mesh, 'onAfterRender');
  };
}

/** Rigid terrain and stonework only. Never rewrite shared asset or physics data. */
export function cullTerrain(view: TerrainView): TerrainView {
  const release = new WeakMap<Object3D, () => void>();
  return {
    get quality() {
      return view.quality;
    },
    add(object, layer) {
      view.add(object, layer);
      if (
        (layer !== undefined && layer !== 'world') ||
        !(object instanceof Mesh) ||
        object instanceof InstancedMesh ||
        object instanceof SkinnedMesh ||
        Array.isArray(object.material)
      )
        return;
      const reset = prepare(object as Ground);
      if (reset) release.set(object, reset);
    },
    remove(object) {
      release.get(object)?.();
      release.delete(object);
      view.remove(object);
    },
    setSeaGlows(glows, pulse) {
      view.setSeaGlows?.(glows, pulse);
    },
  };
}
