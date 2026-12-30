import { Triangle, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { holoTable, lab } from './cabin-benches';
import * as fittings from './cabin-fittings';
import { galley, garden, greens } from './cabin-kitchen';
import { charger, fabricator } from './cabin-machines';
import { warmNest } from './cabin-nest';
import { bathPlug } from './cabin-plug';
import * as pieces from './cabin-pieces';
import { doorLeaf } from './cabin-door';
import { ModelShop } from './habitat-models';
import { shapeOf } from './habitat-shapes';
import { solidsOf } from './habitat-solids';
import { holdOf } from './home-grasps';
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
  ...{ galley, garden, lab, holo: holoTable, fabricator, charger },
  ...{ armchair, chart: chartTable, lamp: floorLamp, hearth, pot, rug, tape: tapePlayer },
  ...{ plug: bathPlug, nest: warmNest },
};
const { lampShade, houseplant, blossom, weave } = pieces;
const loose = { lampShade, houseplant, blossom, weave, greens, sprout: fittings.sprout };
/** Every other room, with the most triangles that its inside may have. */
const rooms = {
  ...{ corridor: 12000, slope: 14500, stairs: 15500, airlock: 11000, dock: 15500, pod: 23500 },
  ...{ bell: 23500, junction: 12500, shaft: 35000, dome: 20000, window: 13500 },
};
const shop = new ModelShop();
const made: readonly (readonly [string, () => BufferGeometry | undefined])[] = [
  ['room', roomCabin],
  ['cover', roomCover],
  ['door', doorLeaf],
  ...Object.keys(rooms).map((name) => [name, () => shop.get(name).cabin] as const),
  ...Object.entries(furniture).map(([name, make]) => [name, () => make().cabin] as const),
  ...Object.entries(loose),
];

describe('the rooms of a home and what stands in them', () => {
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

  it('keeps the walls of the other rooms there as well', () => {
    /** How far a point is out of the wall, and more than nothing if it is behind it. */
    const passage = (_x: number, z: number) => z - 1;
    const drum = (wall: number, side: number) => (x: number, z: number) =>
      Math.max(x - wall, z - wall, (x + z - wall - side) / Math.SQRT2);
    for (const [name, out, stands] of [
      ['corridor', passage, 0.1],
      ['airlock', passage, 0.13],
      ['junction', drum(1.3, 0.95), 0.08],
      ['dome', drum(2.72, 1.55), 0.08],
    ] as const) {
      const position = shop.get(name).cabin?.getAttribute('position');
      if (!position) throw new Error('No walls');
      let nearest = Infinity;
      for (let i = 0; i < position.count; i++) {
        const [x, y, z] = [
          Math.abs(position.getX(i)),
          position.getY(i),
          Math.abs(position.getZ(i)),
        ];
        // Between the floor and the pipes, and not in the doorways.
        if (y < 0.1 || y > 1.05 || (name !== 'dome' && name !== 'junction' && x > 1.2)) continue;
        nearest = Math.min(nearest, out(x, z));
      }
      expect(nearest, name).toBeGreaterThan(-stands);
    }
  });

  it('fits the light switches on to walls that are there', () => {
    for (const name of ['room', 'junction', 'shaft', 'dome']) {
      const position = shop.get(name).cabin?.getAttribute('position');
      if (!position) throw new Error('No walls');
      const plates = solidsOf(name).filter(({ lights }) => lights);
      expect(plates.length, name).toBe(name === 'shaft' ? 8 : 4);
      for (const { at } of plates) {
        let near = Infinity;
        for (let i = 0; i < position.count; i++)
          near = Math.min(near, c.fromBufferAttribute(position, i).distanceTo(a.set(...at)));
        expect(near, name).toBeLessThan(0.14);
      }
    }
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
    for (const make of Object.values(furniture)) expect(count(make().cabin)).toBeLessThan(14000);
    for (const [name, most] of Object.entries(rooms))
      expect(count(shop.get(name).cabin), name).toBeLessThan(most);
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

  it('keeps what a hand takes hold of where the hand goes', () => {
    for (const [name, eye] of [
      ['galley', [1.2, 1.6, 0.4]],
      ['lab', [1.2, 1.6, 0.5]],
      ['lab', [1.2, 1.6, -0.5]],
      ['holo', [0.9, 1.6, 0.5]],
      ['locker', [1.2, 1.6, 0]],
    ] as const) {
      const hold = holdOf(name, [0, 1, 0], eye, false);
      if (!hold) throw new Error('Nothing to hold');
      const to = new Vector3(...hold.to);
      let gap = Infinity;
      for (const { corners } of triangles(furniture[name]().cabin))
        gap = Math.min(
          gap,
          new Triangle(...corners).closestPointToPoint(to, facing).distanceTo(to),
        );
      expect(gap, name).toBeLessThan(0.02);
    }
  });
});
