import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { GameServices } from '../contracts';
import { sheetAt } from './fabricator-shape';
import type { Frame } from './moving-room';
import type { Sheet } from './standing-sheet';
import { fabricatorSite, WallProjector } from './wall-projector';

const still: Frame = { position: new Vector3(), turn: new Quaternion() };

/** The hologram for somebody close before a machine, who has turned that many degrees from it. */
function seen(degrees: number): Sheet | null {
  const camera = new PerspectiveCamera(70, 16 / 9, 0.05, 100);
  camera.position.set(sheetAt[0] + 0.75, sheetAt[1], 0);
  camera.rotation.set(0, Math.PI / 2 - (degrees * Math.PI) / 180, 0);
  camera.updateMatrixWorld();
  const projector = new WallProjector(() => true);
  projector.init({ render: { camera, add: () => undefined } } as unknown as GameServices);
  let sheet: Sheet | null = null;
  projector.show(fabricatorSite(still, [0, 0, 0], 0), (now) => {
    sheet = now;
  });
  projector.update(0.016);
  return sheet;
}
/** How far before the eye its corners are, on its left and on its right. */
const depths = ({ width, clip }: Sheet) =>
  [0, width].map((x) => (clip[3] ?? 0) * x + (clip[15] ?? 0));

describe('the hologram of a fabricator', () => {
  it('stays in the machine while a part of it is already behind whoever turns away', () => {
    const sheet = seen(65);
    if (!sheet) throw new Error('It is gone');
    const [left = 0, right = 0] = depths(sheet);
    expect(Math.min(left, right)).toBeLessThan(0);
    expect(Math.max(left, right)).toBeGreaterThan(0);
  });

  it('is nowhere once all of it is behind them', () => {
    expect(seen(0)).not.toBeNull();
    expect(seen(180)).toBeNull();
  });
});
