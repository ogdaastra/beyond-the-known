import {
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
  type Material,
  type WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Run } from '../contracts';
import { lengthOf } from '../core/length';

/** One shape at one level of detail, as a run of the indices of all of them. */
export interface Level extends Run {
  /** How far its surface strays from the finest, in local units. 0 for the finest. */
  readonly error: number;
}

/** Metres to walk before the members are put in order again. More for what is further away. */
const STEP = 1.5;
const STEP_FAR = 0.15;
/** A run that saves fewer triangles than this is drawn with the one before it. */
const SAVING = 600;
/**
 * How much further than is allowed they may all stray, where the shape is chosen for the largest and
 * nearest of them. Most then stray far less.
 */
const TOGETHER = 2.5;
/** One that has its shape chosen for itself may stray only this much of what is allowed. */
const ALONE = 0.5;

/** Put a shape and its simpler copies, the finest first, into one that can be drawn as any of them. */
export function inLevels(
  shapes: readonly { readonly geometry: BufferGeometry; readonly error: number }[],
): BufferGeometry {
  const [finest] = shapes;
  const all = mergeGeometries(shapes.map(({ geometry }) => geometry));
  let start = 0;
  const levels = shapes.map(({ geometry, error }): Level => {
    const level = { start, count: geometry.index?.count ?? 0, error };
    start += level.count;
    return level;
  });
  all.userData['levels'] = levels;
  all.setDrawRange(0, levels[0]?.count ?? 0);
  finest?.geometry.computeBoundingSphere();
  all.boundingSphere = finest?.geometry.boundingSphere?.clone() ?? null;
  for (const { geometry } of shapes) geometry.dispose();
  return all;
}

export const levelsIn = (geometry: BufferGeometry) =>
  (geometry.userData['levels'] ?? []) as readonly Level[];

/** From where, and how finely, something is looked at. */
export interface Look {
  readonly eye: Vector3;
  /** Height of one metre at one metre, in pixels. */
  readonly pixels: number;
  /** Pixels that a shape may stray. */
  readonly stray: number;
}

/** What one draw call is for: some of the members, at one level. */
interface Stretch {
  level: number;
  first: number;
  count: number;
}

let scratch = new Float32Array(0);

/**
 * Draws many small things that lie close together, each as simply as its own size and distance
 * allow. They are kept in order of the level they need, so that every level is one run of the same
 * list, and that order holds until somebody has walked a step or two. The mesh itself may be neither
 * turned nor stretched.
 */
export function drawStrewn(mesh: InstancedMesh) {
  const { geometry, instanceMatrix, instanceColor } = mesh;
  const levels = levelsIn(geometry);
  const total = mesh.count;
  const lists = instanceColor ? [instanceMatrix, instanceColor] : [instanceMatrix];
  const unit = geometry.boundingSphere?.radius ?? 1;
  /** Where each member is, and how large, from the largest to the smallest. */
  const places = new Float32Array(4 * total);
  /** Where in the lists each of them is now. */
  const slots = Uint16Array.from({ length: total }, (_, i) => i);
  const needs = new Uint8Array(total);
  /** The first of each level, and the end of the last. */
  const starts = new Uint16Array(levels.length + 1);
  const from = new Vector3(Infinity, 0, 0);
  const local = new Vector3();
  let good = 0;
  let pixels = 0;
  let stray = 0;
  /** What is drawn now, and nothing while nobody has asked. */
  const shown: Stretch[] = [];

  {
    const { array } = instanceMatrix;
    const size = (i: number) =>
      Math.sqrt(
        Math.max(
          ...[0, 4, 8].map(
            (k) =>
              (array[16 * i + k] ?? 0) ** 2 +
              (array[16 * i + k + 1] ?? 0) ** 2 +
              (array[16 * i + k + 2] ?? 0) ** 2,
          ),
        ),
      );
    Array.from(slots, (slot) => [slot, size(slot)] as const)
      .sort((a, b) => b[1] - a[1])
      .forEach(([slot, wide], i) => {
        slots[i] = slot;
        places.set(array.subarray(16 * slot + 12, 16 * slot + 15), 4 * i);
        places[4 * i + 3] = wide;
      });
  }

  /** The simplest level that strays no further than this, in local units. */
  function pick(allowed: number): number {
    let chosen = 0;
    while (chosen + 1 < levels.length && (levels[chosen + 1]?.error ?? Infinity) <= allowed)
      chosen++;
    return chosen;
  }

  /** Work out what each member needs from here, and move it to where the others of its kind are. */
  function arrange(near: number): void {
    from.copy(local);
    good = Math.max(STEP, STEP_FAR * near);
    const least = pick(
      (TOGETHER * stray * Math.max(0, near - good)) / (pixels * Math.max(1e-6, places[3] ?? 0)),
    );
    starts.fill(0);
    for (let i = 0; i < total; i++) {
      const size = places[4 * i + 3] ?? 0;
      const away =
        lengthOf(
          (places[4 * i] ?? 0) - from.x,
          (places[4 * i + 1] ?? 0) - from.y,
          (places[4 * i + 2] ?? 0) - from.z,
        ) -
        size * unit -
        good;
      const level =
        away > 0
          ? Math.max(least, pick((ALONE * stray * away) / (pixels * Math.max(1e-6, size))))
          : least;
      needs[i] = level;
      starts[level + 1] = (starts[level + 1] ?? 0) + 1;
    }
    for (let i = 1; i <= levels.length; i++) starts[i] = (starts[i] ?? 0) + (starts[i - 1] ?? 0);
    const next = starts.slice();
    const before = slots.slice();
    let [low, high] = [total, 0];
    for (let i = 0; i < total; i++) {
      const level = needs[i] ?? 0;
      const to = next[level] ?? 0;
      next[level] = to + 1;
      if (to === slots[i]) continue;
      slots[i] = to;
      low = Math.min(low, to);
      high = Math.max(high, to + 1);
    }
    if (high <= low) return;
    for (const list of lists) {
      const { array, itemSize } = list;
      if (scratch.length < array.length) scratch = new Float32Array(array.length);
      scratch.set(array);
      for (let i = 0; i < total; i++) {
        const [was, is] = [before[i] ?? 0, slots[i] ?? 0];
        if (was === is) continue;
        for (let j = 0; j < itemSize; j++)
          array[is * itemSize + j] = scratch[was * itemSize + j] ?? 0;
      }
      list.clearUpdateRanges();
      list.addUpdateRange(low * itemSize, (high - low) * itemSize);
      list.needsUpdate = true;
    }
  }

  /** How many are at least this large. */
  function larger(size: number): number {
    let [low, high] = [0, total];
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((places[4 * middle + 3] ?? 0) < size) high = middle;
      else low = middle + 1;
    }
    return low;
  }

  mesh.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => {
    // Lines are numbered differently, so all of it is drawn as one.
    if ((material as Material & { wireframe?: boolean }).wireframe) shown.length = 0;
    const [first] = shown;
    const level = first && levels[first.level];
    if (!level) return;
    geometry.setDrawRange(level.start, level.count);
    mesh.count = first.count;
  };
  mesh.onAfterRender = (renderer, _scene, _camera, _geometry, material) => {
    if (!shown.length) return;
    if (shown.length > 1) drawRest(renderer, material);
    geometry.setDrawRange(0, levels[0]?.count ?? 0);
    mesh.count = total;
  };

  /**
   * Three has everything in place for the first run. The others only need the lists read from further
   * on, which costs far less than an object for each.
   */
  function drawRest(renderer: WebGLRenderer, material: Material): void {
    const { index } = geometry;
    const { currentProgram } = renderer.properties.get(material) as {
      currentProgram?: { getAttributes(): Record<string, { location: number } | undefined> };
    };
    if (!index || !currentProgram) return;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const { BYTES_PER_ELEMENT: bytes } = index.array;
    const type = bytes === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
    const { instanceMatrix: rows, instanceColor: paint } = currentProgram.getAttributes();
    const buffers = [rows, paint].map(
      (list) =>
        list &&
        (gl.getVertexAttrib(
          list.location,
          gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING,
        ) as WebGLBuffer | null),
    );
    const read = (first: number) => {
      const [places = null, tints = null] = buffers;
      if (rows) {
        gl.bindBuffer(gl.ARRAY_BUFFER, places);
        for (let i = 0; i < 4; i++)
          gl.vertexAttribPointer(rows.location + i, 4, gl.FLOAT, false, 64, first * 64 + i * 16);
      }
      if (paint) {
        gl.bindBuffer(gl.ARRAY_BUFFER, tints);
        gl.vertexAttribPointer(paint.location, 3, gl.FLOAT, false, 12, first * 12);
      }
    };
    for (let i = 1; i < shown.length; i++) {
      const run = shown[i];
      const level = run && levels[run.level];
      if (!level) continue;
      read(run.first);
      gl.drawElementsInstanced(gl.TRIANGLES, level.count, type, level.start * bytes, run.count);
      renderer.info.update(level.count, gl.TRIANGLES, run.count);
    }
    // Three believes that they are read from the start.
    read(0);
  }

  return {
    /**
     * Choose what to draw, leaving out whatever is smaller than `speck` pixels. `near` is how far
     * the nearest of them can be, in metres, and `spare` whether there is time to put them in order.
     * Returns whether that time was used.
     */
    show(look: Look, near: number, speck: number, spare: boolean): boolean {
      const e = mesh.matrixWorld.elements;
      local.set(look.eye.x - e[12], look.eye.y - e[13], look.eye.z - e[14]);
      const moved = local.distanceTo(from);
      const same = stray === look.stray && look.pixels <= pixels * 1.01;
      const fits = same && moved <= good;
      let used = false;
      if (spare && (!fits || moved > good / 2 || look.pixels < pixels * 0.8)) {
        ({ pixels, stray } = look);
        arrange(near);
        used = true;
      }
      shown.length = 0;
      if (!fits && !used) {
        // All alike until their turn comes.
        const level = pick(
          (TOGETHER * look.stray * near) / (look.pixels * Math.max(1e-6, places[3] ?? 0)),
        );
        shown.push({ level, first: 0, count: total });
        return false;
      }
      const smallest = larger((speck * near) / (look.pixels * unit));
      let last: Stretch | undefined;
      for (let level = 0; level < levels.length; level++) {
        const first = starts[level] ?? 0;
        // Within a level they are still the largest first, and whatever is too small is in the last.
        const end =
          level < levels.length - 1 ? (starts[level + 1] ?? 0) : Math.max(first, smallest);
        const count = end - first;
        if (count <= 0) continue;
        const saved =
          last && (((levels[last.level]?.count ?? 0) - (levels[level]?.count ?? 0)) / 3) * count;
        if (last && saved !== undefined && saved < SAVING) last.count += count;
        else shown.push((last = { level, first, count }));
      }
      return used;
    },
    /** Whether anything was left to draw by the last `show`. */
    any: () => shown.length > 0,
    /** Between drawings it is whole. */
    whole() {
      shown.length = 0;
    },
    release() {
      shown.length = 0;
      Reflect.deleteProperty(mesh, 'onBeforeRender');
      Reflect.deleteProperty(mesh, 'onAfterRender');
    },
  };
}
