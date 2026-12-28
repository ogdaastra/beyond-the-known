import { SphereGeometry, type BufferGeometry } from 'three';
import type { SuitLook } from '../contracts';
import { bareFace } from './bare-face';
import { Forge } from './forge';

const glass = 0x0b3a46;
const light = 0x67ffde;

/** A camera closer to their eyes than this many metres would be inside their mask. */
export const FACE = 0.75;

/**
 * What the explorer has on their head when somebody sees them from outside: a hood, and before their
 * face a mask with one wide window, if they wear it. Drawn from between the eyes, in metres.
 */
export function headgear({ rubber, neoprene, pipe }: SuitLook, bare: boolean): BufferGeometry {
  if (bare) return bareFace(neoprene);
  const f = new Forge();
  f.part(new SphereGeometry(0.118, 18, 14), neoprene, {
    ...{ at: [0, 0.01, 0.075], grain: 0, scale: [0.88, 1.12, 1.04] },
  });
  f.panel(rubber, [0.178, 0.19, 0.1], { at: [0, -0.012, -0.012], grain: 0 }, 0.045);
  f.panel(pipe, [0.168, 0.118, 0.04], { at: [0, 0.014, -0.05], grain: 0 }, 0.02);
  f.panel(glass, [0.15, 0.1, 0.05], { at: [0, 0.014, -0.054], tip: 0x2f7f8c, grain: 0 }, 0.022);
  f.tube(rubber, 0.032, 0.036, 0.045, 12, { at: [0, -0.08, -0.05], turn: [1.4, 0, 0], grain: 0 });
  // The strap of the mask, and what it is drawn tight with.
  f.tube(rubber, 0.115, 0.118, 0.036, 20, {
    ...{ at: [0, 0.02, 0.075], scale: [0.92, 1, 1.08], grain: 0 },
  });
  f.panel(pipe, [0.05, 0.026, 0.014], { at: [0, 0.02, 0.2], grain: 0 }, 0.005);
  f.box(light, [0.012, 0.012, 0.03], { at: [0.098, 0.055, 0.0], grain: 0 });
  return f.buildSmooth(0, 0.7);
}
