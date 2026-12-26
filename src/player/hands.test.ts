import { MeshBasicMaterial, Object3D, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Body } from './body';
import { Hands, type Scene } from './hands';

const [WIDE, HIGH] = [
  [-0.28, -0.1, 0, 0.12, 0.24],
  [-0.21, 0, 0.2],
] as const;

/** Both hands, some time after they have begun to work on something with that tool. */
function working(name: string, at: Vector3, spread = 1) {
  const paint = new MeshBasicMaterial();
  const hands = new Hands(paint, paint);
  const tool = new Object3D();
  tool.name = name;
  const scene: Scene = {
    ...{ dt: 1 / 60, real: 1 / 60, now: 0, still: false, mode: 'walking', spread, pitch: 0 },
    ...{ body: new Body().motion, using: false, ready: false, tool, kept: false, drive: null },
    ...{ work: 0.28, style: 'steady', gliding: false, bracing: false, wall: 1, ledge: null },
    ...{ thing: at, controls: null, look: 0, level: 0 },
  };
  for (let i = 0; i < 120; i++) hands.update({ ...scene, now: i / 60 });
  const [left, right] = hands.arms.map(({ root, model }) => {
    root.updateMatrixWorld(true);
    return model.palm.getWorldPosition(new Vector3());
  });
  if (!left || !right) throw new Error('No hands');
  const muzzle = hands.toolPoint(new Vector3(0, 0.07, -0.3));
  const back = hands.toolPoint(new Vector3(0, 0.07, 0));
  hands.dispose();
  return { left, right, muzzle, aim: muzzle.clone().sub(back).normalize() };
}

it.each(['arc-cutter', 'sample-kit', 'long-tongs'])(
  'keeps both hands on the %s wherever the work is, and never crosses the arms',
  (name) => {
    const apart = working(name, new Vector3(0, 0, -0.56));
    const between = apart.left.distanceTo(apart.right);
    for (const spread of [1, 0.55])
      for (const x of WIDE)
        for (const y of HIGH) {
          const { left, right } = working(name, new Vector3(x, y, -0.6), spread);
          expect(left.x).toBeLessThan(right.x);
          expect(left.distanceTo(right)).toBeCloseTo(between, 2);
        }
  },
);

it('points the cutter to the side that the work is on', () => {
  const [far, near] = [0.24, -0.28].map((x) => working('arc-cutter', new Vector3(x, 0, -0.6)));
  expect(far?.muzzle.x).toBeGreaterThan(0.2);
  expect(near?.muzzle.x).toBeLessThan(-0.2);
  expect(far?.aim.x).toBeGreaterThan((near?.aim.x ?? 0) + 0.5);
});

/** Both hands every tenth of a second while the bracelet is read. */
function reading(seconds: number, still = false) {
  const paint = new MeshBasicMaterial();
  const hands = new Hands(paint, paint);
  const tool = new Object3D();
  const scene: Scene = {
    ...{ dt: 1 / 60, real: 1 / 60, now: 0, still, mode: 'walking', spread: 1, pitch: 0 },
    ...{ body: new Body().motion, using: false, ready: false, tool, kept: false, drive: null },
    ...{ work: null, style: 'steady', gliding: false, bracing: false, wall: 1, ledge: null },
    ...{ thing: null, controls: null, look: 1, level: 1 },
  };
  const seen: { palms: Vector3[]; curls: number[] }[] = [];
  // They have had time to bring both arms up.
  for (let i = 0; i < (seconds + 2) * 60; i++) {
    hands.update({ ...scene, now: i / 60 });
    if (i < 120 || i % 6) continue;
    const palms = hands.arms.map(({ root, model }) => {
      root.updateMatrixWorld(true);
      return model.palm.getWorldPosition(new Vector3());
    });
    const curls = hands.arms.map(
      ({ model }) => 2 * Math.asin(Math.abs(model.bones[8]?.quaternion.y ?? 0)),
    );
    seen.push({ palms, curls });
  }
  hands.dispose();
  return seen;
}

it('rests both hands while they read, stretches them rarely, and holds the picture still', () => {
  const seen = reading(180);
  const [first] = seen;
  for (const { palms } of seen)
    expect(palms[0]?.distanceTo(first?.palms[0] ?? new Vector3())).toBeLessThan(0.001);
  for (const i of [0, 1] as const) {
    const curls = seen.map((one) => one.curls[i] ?? 0);
    const usual = curls.toSorted((a, b) => a - b)[curls.length >> 1] ?? 0;
    const far = curls.map((curl) => Math.abs(curl - usual) > 0.3);
    // Nearly all of the time is quiet, and all of the first ten seconds.
    expect(far.filter(Boolean).length / far.length).toBeLessThan(0.08);
    expect(far.slice(0, 100)).not.toContain(true);
    const times = far.filter((is, n) => is && !far.slice(Math.max(0, n - 40), n).includes(true));
    expect(times.length).toBeGreaterThan(0);
    expect(times.length).toBeLessThan(7);
    // And yet they never look frozen.
    for (let from = 0; from + 80 < curls.length; from += 40) {
      const part = curls.slice(from, from + 80);
      expect(Math.max(...part) - Math.min(...part)).toBeGreaterThan(0.015);
    }
  }
});

it('leaves both hands at rest for somebody who wants less movement', () => {
  const seen = reading(6, true);
  for (const i of [0, 1] as const)
    expect(new Set(seen.map(({ curls }) => curls[i]?.toFixed(4))).size).toBe(1);
});
