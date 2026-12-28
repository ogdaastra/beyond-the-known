import { BoxGeometry, Matrix4, PlaneGeometry, Quaternion, Sphere, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { expect, it } from 'vitest';
import { pilotFigure } from '../../src/expedition/pilot-figure';
import { ModelShop } from '../../src/expedition/habitat-models';
import { Cells } from '../../src/expedition/window-cells';
import { clarity, mirrorIn, panesOf, shows, type Pane } from '../../src/expedition/window-panes';
import { blank, gripped, railIn } from '../../src/player/pose';
import { narrowed } from '../../src/sight';

/** A bay of three upright panes to the north, and one window far to the east. */
const bay = () => {
  const pane = (x: number, z: number, turn: number, width = 1) =>
    new PlaneGeometry(width, 1.4).rotateY(turn).translate(x, 1.4, z);
  const all = mergeGeometries([
    pane(-0.95, -1.8, 0.45),
    pane(0, -2, 0),
    pane(0.95, -1.8, -0.45),
    pane(6, 0, -Math.PI / 2, 1.6),
  ]);
  return panesOf(all.toNonIndexed());
};
const eye = new Vector3(0, 1.6, 0);
/** In which panes somebody meets their own eyes. */
const meets = (panes: readonly Pane[], at: Vector3) =>
  panes.map((pane) => {
    const image = at.clone().applyMatrix4(mirrorIn(pane, new Matrix4()));
    return shows(pane, image, new Sphere(at, 0.02));
  });

it('takes the triangles of one pane together', () => {
  const panes = bay();
  expect(panes).toHaveLength(4);
  expect(panes[1]?.middle.distanceTo(new Vector3(0, 1.4, -2))).toBeLessThan(1e-6);
  expect(panes[1]?.area).toBeCloseTo(1.4);
  expect(panes[1]?.size[0]).toBeCloseTo(0.5);
  expect(panes[1]?.size[1]).toBeCloseTo(0.7);
  expect(panesOf(new BoxGeometry(1, 1, 1).toNonIndexed())).toHaveLength(6);
});

it('shows somebody to themselves where a flat mirror would, and nowhere else', () => {
  const panes = bay();
  // Every pane of a bay faces its middle, so from there they see themselves in each.
  expect(meets(panes, eye)).toEqual([true, true, true, true]);
  expect(meets(panes, new Vector3(0.4, 1.6, -1))).toEqual([false, true, true, false]);
  // What stands on the other side of the glass is not in it.
  const [, middle] = panes;
  if (!middle) throw new Error('No pane');
  const image = eye.clone().applyMatrix4(mirrorIn(middle, new Matrix4()));
  expect(image.distanceTo(new Vector3(0, 1.6, -4))).toBeLessThan(1e-6);
  expect(shows(middle, image, new Sphere(new Vector3(0, 1.6, -4), 0.5))).toBe(false);
});

it('fades a pane with the distance, and shows nothing from outside', () => {
  const [, middle] = bay();
  if (!middle) throw new Error('No pane');
  const from = (z: number) => clarity(middle, new Vector3(0, 1.5, z));
  expect(from(0)).toBe(1);
  expect(from(20)).toBe(0);
  expect(from(-3)).toBe(0);
  const steps = Array.from({ length: 60 }, (_, i) => from(i * 0.2));
  steps.forEach((step, i) => {
    expect(Math.abs(step - (steps[i + 1] ?? 0))).toBeLessThan(0.12);
  });
});

it('has every window of a home face the room that it is in', () => {
  const shop = new ModelShop();
  for (const shape of ['window', 'dome', 'corridor', 'dock', 'pod', 'cover']) {
    const { glass } = shop.get(shape);
    if (!glass) throw new Error(`No glass in ${shape}`);
    // A cover stands in the wall of a room that lies the other way from its middle.
    const inside = new Vector3(shape === 'cover' ? -2 : 0, 1.4, 0);
    for (const { middle, normal } of panesOf(glass))
      expect(inside.clone().sub(middle).dot(normal)).toBeGreaterThan(0);
  }
  shop.dispose();
});

it('draws only the corners of a home that are asked for, and all of it when all are', () => {
  const room = (x: number) => new BoxGeometry(1, 1, 1, 12, 12, 12).translate(x, 0.5, 0.5);
  const rooms = mergeGeometries([room(0.5), room(20.5), room(40.5)]).toNonIndexed();
  const cells = new Cells(rooms);
  const part = cells.lend();
  const drawn = () => part.groups.reduce((sum, { count }) => sum + count, 0);
  const all = rooms.getAttribute('position').count;
  expect(cells.choose(part, () => true)).toBe(true);
  expect(drawn()).toBe(all);
  expect(cells.choose(part, ({ center }) => center.x > 30)).toBe(true);
  expect(drawn()).toBe(all / 3);
  expect(cells.choose(part, () => false)).toBe(false);
  // The corners stay with the home.
  cells.dispose();
  expect(rooms.getAttribute('position').count).toBe(all);
});

it('finds the rail again that a hand has closed on', () => {
  const rail = new Matrix4().compose(
    new Vector3(0.2, -0.3, -0.5),
    new Quaternion(0.1, 0.4, -0.2, 0.8).normalize(),
    new Vector3(1, 1, 1),
  );
  for (const side of [-1, 1] as const) {
    const pose = blank();
    gripped(rail, side, pose, 0.017);
    // A right hand is kept as if it were a left one.
    const [x = 0, y = 0, z = 0, a = 0, b = 0, c = 0, d = 1] = pose;
    const palm = new Matrix4().compose(
      new Vector3(-side * x, y, z),
      side > 0 ? new Quaternion(a, -b, -c, d) : new Quaternion(a, b, c, d),
      new Vector3(1, 1, 1),
    );
    const back = railIn(palm, side);
    rail.elements.forEach((n, i) => {
      expect(back.elements[i]).toBeCloseTo(n, 5);
    });
  }
});

it('has a face where the mask was', () => {
  const [masked, bare] = [pilotFigure(), pilotFigure(undefined, true)];
  expect(bare.getAttribute('position').count).not.toBe(masked.getAttribute('position').count);
  bare.computeBoundingBox();
  expect(bare.boundingBox?.min.z).toBeGreaterThan(-0.6);
  // It is as even as a face, and every bit of it hangs on a bone and has a side that it faces.
  const count = bare.getAttribute('position').count;
  for (const name of ['normal', 'color', 'skinIndex', 'skinWeight'])
    expect(bare.getAttribute(name).count).toBe(count);
  for (const name of ['position', 'normal', 'color'])
    expect(bare.getAttribute(name).array.every(Number.isFinite)).toBe(true);
});

it('closes in only when somebody is really afraid', () => {
  expect(narrowed(0.2)).toBe(0);
  expect(narrowed(0.5)).toBeGreaterThan(0.1);
  expect(narrowed(0.5)).toBeLessThan(0.5);
  expect(narrowed(1)).toBe(1);
});
