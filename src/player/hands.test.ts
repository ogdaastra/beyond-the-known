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
