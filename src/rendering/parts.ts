import type { Mesh } from 'three';
import { Sphere, type Material } from 'three';
import type { Part, Run } from '../contracts';

export interface PartRun {
  start: number;
  count: number;
  /** Metres from the eye. */
  far: number;
  /** Which of the parts it belongs to. */
  part: number;
}

/** Closer than this in metres, one part of a shape hides a good deal of another. */
const CLOSE = 60;

/** Put them in order, the nearest first. There are never more than a few. */
function arrange(runs: PartRun[], shown: number) {
  for (let i = 1; i < shown; i++) {
    const run = runs[i];
    if (!run) continue;
    let j = i - 1;
    for (let other = runs[j]; other && other.far > run.far; other = runs[--j]) runs[j + 1] = other;
    runs[j + 1] = run;
  }
  return shown;
}

/** Make one run of those that follow straight on from each other. Returns how many are left. */
function join(runs: PartRun[], shown: number) {
  let last = 0;
  for (let i = 1; i < shown; i++) {
    const run = runs[i],
      before = runs[last];
    if (!run || !before) continue;
    if (before.start + before.count === run.start) before.count += run.count;
    else {
      const next = runs[++last];
      if (next) Object.assign(next, run);
    }
  }
  return last + 1;
}

/**
 * Draws a chosen few runs of a shape's indices as one object. Setting an object up for the graphics
 * card costs far more than drawing it, so three does that once, for the nearest run, and the others
 * follow while everything is still in place.
 */
export function drawInParts(mesh: Mesh) {
  const { geometry } = mesh;
  const all: Run = { ...geometry.drawRange };
  const middle = new Sphere();
  // Three takes this for where the object is when it puts them all in order.
  Object.assign(mesh, { boundingSphere: middle });
  let runs: PartRun[] = [];
  let count = 0;
  function whole() {
    count = 0;
    geometry.setDrawRange(all.start, all.count);
    if (geometry.boundingSphere) middle.copy(geometry.boundingSphere);
  }
  const before: Mesh['onBeforeRender'] = (_renderer, _scene, _camera, _geometry, material) => {
    // Lines are numbered differently.
    if (
      count &&
      'wireframe' in material &&
      (material as Material & { wireframe: boolean }).wireframe
    )
      whole();
  };
  const after: Mesh['onAfterRender'] = (renderer) => {
    const { index } = geometry;
    if (count < 2 || !index) return;
    const { info } = renderer;
    const gl = renderer.getContext();
    const { BYTES_PER_ELEMENT: bytes } = index.array;
    const type = bytes === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
    for (let i = 1; i < count; i++) {
      const run = runs[i];
      if (!run) continue;
      gl.drawElements(gl.TRIANGLES, run.count, type, run.start * bytes);
      info.update(run.count, gl.TRIANGLES, 1);
    }
  };
  mesh.onBeforeRender = before;
  mesh.onAfterRender = after;
  whole();
  return {
    /** Draw only the first `shown` of these, until `whole` is called. Puts them in order. */
    show(chosen: PartRun[], shown: number, parts: readonly Part[]) {
      runs = chosen;
      let nearest = chosen[0];
      for (let i = 1; i < shown; i++) {
        const run = runs[i];
        if (run && nearest && run.far < nearest.far) nearest = run;
      }
      const part = nearest && parts[nearest.part];
      if (!nearest || !part) return;
      middle.center.set(part.center[0], part.center[1], part.center[2]);
      count = nearest.far < CLOSE ? arrange(runs, shown) : join(runs, shown);
      const [first] = runs;
      if (first) geometry.setDrawRange(first.start, first.count);
    },
    whole,
    release() {
      whole();
      Reflect.deleteProperty(mesh, 'onBeforeRender');
      Reflect.deleteProperty(mesh, 'onAfterRender');
      Reflect.deleteProperty(mesh, 'boundingSphere');
    },
  };
}
