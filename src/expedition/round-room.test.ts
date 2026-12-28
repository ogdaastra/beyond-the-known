import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import * as fittings from './cabin-fittings';
import * as pieces from './cabin-pieces';
import { shapeOf } from './habitat-shapes';
import { pane, roomCabin, roomCover } from './round-room';

const [a, b, c, facing] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
/** Each triangle with the way it is drawn, and the way its corners say they look. */
function* triangles(shape: BufferGeometry) {
  const [position, normal] = [shape.getAttribute('position'), shape.getAttribute('normal')];
  for (let i = 0; i < position.count; i += 3) {
    [a, b, c].forEach((corner, n) => corner.fromBufferAttribute(position, i + n));
    const drawn = b.clone().sub(a).cross(c.clone().sub(a));
    const said = new Vector3();
    for (let n = 0; n < 3; n++) said.add(facing.fromBufferAttribute(normal, i + n));
    yield { corners: [a, b, c] as const, drawn, said };
  }
}

const { bunk, locker, shelf, planter, battery, cradle, tank, vitrine } = fittings;
const { armchair, chartTable, floorLamp, hearth, pot, rug, tapePlayer } = pieces;
const furniture = {
  ...{ bunk, locker, shelf, planter, battery, cradle, tank, vitrine },
  ...{ armchair, chart: chartTable, lamp: floorLamp, hearth, pot, rug, tape: tapePlayer },
};
const { lampShade, houseplant, blossom, weave } = pieces;
const loose = { lampShade, houseplant, blossom, weave, sprout: fittings.sprout };
const made: readonly (readonly [string, () => BufferGeometry | undefined])[] = [
  ['room', roomCabin],
  ['cover', roomCover],
  ...Object.entries(furniture).map(([name, make]) => [name, () => make().cabin] as const),
  ...Object.entries(loose),
];

describe('the round room and what stands in it', () => {
  it.each(made)('has no side of %s that is drawn inside out, or without a colour', (_, make) => {
    const shape = make();
    if (!shape) throw new Error('Nothing was made');
    let wrong = 0;
    // A sliver in the bend of a cord may be off by a right angle, but never the wrong way round.
    for (const { drawn, said } of triangles(shape))
      if (drawn.length() > 1e-9 && drawn.normalize().dot(said.normalize()) < -0.35) wrong++;
    expect(wrong).toBe(0);
    for (const name of ['position', 'normal', 'color', 'skin'])
      expect(shape.getAttribute(name).array.every((n) => Number.isFinite(n))).toBe(true);
  });

  it('keeps its walls where the plain ones were, so that what hangs on them still does', () => {
    const position = roomCabin().getAttribute('position');
    let nearest = Infinity;
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [Math.abs(position.getX(i)), position.getY(i), Math.abs(position.getZ(i))];
      if (y < 0.1 || y > 2.15) continue;
      nearest = Math.min(nearest, Math.max(x - 2.72, z - 2.72, (x + z - 2.72 - 1.55) / Math.SQRT2));
    }
    // Only the frames of the doors, the plates of the switches and heads of screws stand out.
    expect(nearest).toBeGreaterThan(-0.05);
  });

  it('leaves its windows clear', () => {
    for (const { corners } of triangles(roomCover()))
      for (const corner of corners)
        for (const next of corners) {
          const middle = corner.clone().add(next).multiplyScalar(0.5);
          expect(Math.hypot(middle.z, middle.y - pane.middle)).toBeGreaterThan(pane.radius - 0.02);
        }
  });

  it('stays within what an ordinary computer can draw', () => {
    const count = (shape: BufferGeometry | undefined) =>
      (shape?.getAttribute('position').count ?? 0) / 3;
    expect(count(roomCabin())).toBeLessThan(21000);
    expect(count(roomCover())).toBeLessThan(4000);
    for (const make of Object.values(furniture)) expect(count(make().cabin)).toBeLessThan(11500);
  });

  it('keeps furniture on the floor it takes up', () => {
    for (const [name, make] of Object.entries(furniture)) {
      const { foot } = shapeOf(name);
      const { cabin } = make();
      cabin?.computeBoundingBox();
      const { min, max } = cabin?.boundingBox ?? { min: a, max: b };
      expect(min.y, name).toBeGreaterThan(-0.01);
      expect(min.x, name).toBeGreaterThan(foot.x0 - 0.1);
      expect(max.x, name).toBeLessThan(foot.x1 + 0.08);
      expect(min.z, name).toBeGreaterThan(foot.z0 - 0.08);
      expect(max.z, name).toBeLessThan(foot.z1 + 0.08);
    }
  });
});
