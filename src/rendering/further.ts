import { LOD, type Object3D } from 'three';
import type { QualityPreset } from '../contracts';

const isLod = (object: Object3D): object is LOD => object instanceof LOD;

/** How much further off detail is kept than where it was drawn to change, by preset. */
const FURTHER: Readonly<Record<QualityPreset, number>> = { low: 1, medium: 3, high: 6 };

/**
 * Everything in the world names the distance at which it can do with a simpler shape, or with none.
 * Somebody moving fast sees each of those changes happen, so the better presets push them out to
 * where a change is smaller than a pixel or lost in the haze.
 *
 * A thing that decides for itself reads `userData.further`, and `userData.furthest` is the most any
 * group is worth stretching to, in metres.
 */
export function createFurther(preset: QualityPreset) {
  const known = new Map<LOD, readonly number[]>();
  let factor = FURTHER[preset];
  function apply(group: LOD, distances: readonly number[]) {
    const furthest = group.userData['furthest'] as number | undefined;
    group.levels.forEach((level, i) => {
      const distance = distances[i] ?? level.distance;
      level.distance = Math.max(distance, Math.min(distance * factor, furthest ?? Infinity));
    });
    group.userData['further'] = factor;
  }
  return {
    register(object: Object3D) {
      if (!isLod(object) || known.has(object)) return;
      const distances = object.levels.map(({ distance }) => distance);
      known.set(object, distances);
      apply(object, distances);
    },
    forget(object: Object3D) {
      if (!isLod(object)) return;
      const distances = known.get(object);
      if (!distances) return;
      known.delete(object);
      // Something put back later starts again from what it asked for.
      object.levels.forEach((level, i) => (level.distance = distances[i] ?? level.distance));
      delete object.userData['further'];
    },
    setQuality(next: QualityPreset) {
      if (factor === FURTHER[next]) return;
      factor = FURTHER[next];
      for (const [group, distances] of known) apply(group, distances);
    },
    clear() {
      known.clear();
    },
  };
}
