import type { BufferGeometry } from 'three';
import { shellOf } from '../core/shell';
import type { DepositModel } from './deposit-models';

/** How low something can be stepped over, in metres. */
const KNEE = 0.45;

/** The hard parts of a stone that somebody could walk into. The great ones are solid as drawn. */
export function shellFor(model: DepositModel, shape: BufferGeometry): Float32Array[] {
  const rock = model.material === 'stone' || model.material === 'crystal';
  // Anybody steps over a crust, and pushes through what gives way.
  if (!rock || model.great || model.seam || model.sway) return [];
  if (!shape.boundingBox) shape.computeBoundingBox();
  return (shape.boundingBox?.max.y ?? 0) > KNEE ? shellOf(shape, { pieces: 14 }) : [];
}
