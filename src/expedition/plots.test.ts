import type { Object3D } from 'three';
import { Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { GROUNDWORK, type BodyWork, type GameServices } from '../contracts';
import { depositModel } from './deposit-models';
import { Plots, type Place } from './plots';

const STEP = 1 / 60;
const shapes: Readonly<Record<BodyWork, string>> = {
  scoop: 'sand_drift',
  smash: 'salt_plates',
  stomp: 'clay_pan',
};
const jobs = Object.keys(shapes) as BodyWork[];

function dig(by: BodyWork, wet = false) {
  const drawn = new Set<Object3D>();
  const render = {
    add: (thing: Object3D) => drawn.add(thing),
    remove: (thing: Object3D) => drawn.delete(thing),
  } as unknown as GameServices['render'];
  const plots = new Plots(render);
  const pose = new Matrix4().compose(
    new Vector3(4, wet ? -9 : 3, 2),
    new Quaternion(),
    new Vector3(1, 1, 1),
  );
  const place: Place = {
    ...{ key: 'there', by, pose, wet, sunk: 0.045 },
    ...{ shape: depositModel(shapes[by]).geometry(), material: new MeshStandardMaterial() },
  };
  const eye = new Vector3(4, place.wet ? -8 : 4, 2.6);
  const begin = () => {
    plots.begin(place, eye, new Vector3(0, -0.8, -0.6));
  };
  /** Work at it up to that share, and list the beats that landed. */
  const work = (until: number) => {
    const landed: number[] = [];
    for (let share = 0; share < until; share += 0.02) {
      plots.go(share, STEP, ({ at }) => landed.push(at));
      plots.update(STEP);
    }
    return landed;
  };
  const points = () => {
    const now = plots.shapeOf('there')?.getAttribute('position');
    return now && Float32Array.from(now.array);
  };
  return { plots, place, begin, work, points, drawn };
}

it.each(jobs)('takes the ground apart with every beat of a %s, dry and wet', (by) => {
  for (const wet of [false, true]) {
    const { plots, begin, work, points } = dig(by, wet);
    begin();
    expect(plots.now).toMatchObject({ by, wet });
    expect(work(0.2)).toEqual([]);
    const before = points();
    expect(work(1.02)).toEqual(GROUNDWORK[by].beats.map(({ at }) => at));
    plots.leave();
    for (let i = 0; i < 40; i++) plots.update(STEP);
    const after = points();
    expect(after?.every(Number.isFinite)).toBe(true);
    // Most of it is still where it was, and what is under them is not.
    const moved = after?.filter((n, i) => Math.abs(n - (before?.[i] ?? 0)) > 0.01).length ?? 0;
    expect(moved).toBeGreaterThan(20);
    plots.dispose();
  }
});

it('keeps the mark that was left there until the place is as it was', () => {
  const { plots, begin, work, drawn } = dig('scoop');
  begin();
  work(0.5);
  plots.leave();
  expect(plots.now).toBeNull();
  expect(plots.has('there')).toBe(true);
  // A second go starts from what the first one left.
  begin();
  work(1.02);
  expect([...drawn].filter(({ name }) => name === 'worked-scoop')).toHaveLength(1);
  plots.forget('there');
  expect(plots.has('there')).toBe(false);
  expect([...drawn].filter(({ name }) => name === 'worked-scoop')).toHaveLength(0);
  plots.dispose();
});

it('does not wait for ever for somebody who can not get there', () => {
  const { plots, begin } = dig('smash');
  begin();
  const { now } = plots;
  if (!now) throw new Error('Nobody is at it');
  now.waits = true;
  for (let t = 0; t < 2; t += STEP) plots.go(0.1, STEP, () => undefined);
  expect(now.waits).toBe(true);
  for (let t = 0; t < 1; t += STEP) plots.go(0.1, STEP, () => undefined);
  expect(now.waits).toBe(false);
  plots.dispose();
});
