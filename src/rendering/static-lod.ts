import { LOD, type Object3D } from 'three';
import { QUALITY_PRESETS, type GameServices, type QualityPreset } from '../contracts';

interface Level {
  readonly object: Object3D;
  /** Switch distance in metres at full drawing resolution. Start with zero. */
  readonly distance: number;
}

/**
 * One placement, with an aligned local origin across all levels. The caller owns
 * the detached clones and their leases. Three updates visibility during traversal.
 */
export function createStaticLod(
  { render, bus }: Pick<GameServices, 'render' | 'bus'>,
  levels: readonly Level[],
) {
  if (levels.length < 2 || levels[0]?.distance !== 0) {
    throw new RangeError('Expected at least two levels starting at zero');
  }
  // Validate everything before parenting the first clone.
  const seen = new Set<Object3D>();
  let previous = -1;
  for (const { object, distance } of levels) {
    if (object.parent || seen.has(object)) throw new Error('Provide distinct detached clones');
    if (!Number.isFinite(distance) || distance <= previous)
      throw new RangeError('Expected increasing finite distances');
    previous = distance;
    seen.add(object);
  }

  const root = new LOD();
  const distances = levels.map(({ object, distance }) => {
    object.visible = distance === 0;
    root.addLevel(object, distance, 0.1);
    return distance;
  });
  function apply(preset: QualityPreset) {
    const factor = QUALITY_PRESETS[preset].resolutionScale;
    root.levels.forEach((level, i) => {
      const distance = distances[i];
      if (distance !== undefined) level.distance = distance * factor;
    });
  }
  apply(render.quality.preset);
  const off = bus.on('engine:quality-changed', ({ preset }) => {
    apply(preset);
  });
  return {
    root,
    dispose() {
      off();
      root.removeFromParent();
      root.clear();
      root.levels.length = 0;
    },
  };
}
