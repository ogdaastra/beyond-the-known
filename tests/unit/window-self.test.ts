import { BoxGeometry, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { expect, it } from 'vitest';
import { pilotFigure } from '../../src/expedition/pilot-figure';
import { facing, NEAR, panesOf, windowBefore } from '../../src/expedition/window-panes';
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
const look = (yaw: number) => new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));

it('takes the triangles of one pane together', () => {
  const panes = bay();
  expect(panes).toHaveLength(4);
  expect(panes[1]?.middle.distanceTo(new Vector3(0, 1.4, -2))).toBeLessThan(1e-6);
  expect(panes[1]?.area).toBeCloseTo(1.4);
  expect(panesOf(new BoxGeometry(1, 1, 1).toNonIndexed())).toHaveLength(6);
});

it('shows them in the pane before them, and in none that is behind them or far off', () => {
  const panes = bay();
  expect(windowBefore(panes, eye, look(0), null)).toBe(panes[1]);
  expect(windowBefore(panes, eye, look(0.7), null)).toBe(panes[0]);
  expect(windowBefore(panes, eye, look(-0.7), null)).toBe(panes[2]);
  expect(windowBefore(panes, eye, look(Math.PI), null)).toBeNull();
  expect(NEAR).toBeLessThan(6);
  expect(windowBefore(panes, eye, look(-1.9), null)).toBeNull();
  // Between two of them it stays with the one that it is in.
  const between = [0.2, 0.22, 0.24, 0.26, 0.28, 0.3].map((yaw) =>
    [panes[0], panes[1]].map((last) => windowBefore(panes, eye, look(yaw), last ?? null) === last),
  );
  expect(between.some(([left, middle]) => left && middle)).toBe(true);
});

it('turns a pane to them a little, and never far', () => {
  const [pane] = bay();
  if (!pane) throw new Error('No pane');
  const out = facing(pane, eye, new Vector3());
  const to = eye.clone().sub(pane.middle).setY(0);
  expect(out.length()).toBeCloseTo(1);
  expect(out.dot(to)).toBeGreaterThan(0);
  expect(out.angleTo(to)).toBeLessThan(pane.normal.angleTo(to));
  expect(facing(pane, new Vector3(3, 1.4, -1.2), out).angleTo(pane.normal)).toBeLessThan(0.21);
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
