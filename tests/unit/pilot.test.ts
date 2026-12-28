import {
  Matrix4,
  Mesh,
  Quaternion,
  Ray,
  Vector3,
  type BufferGeometry,
  type Object3D,
  type SkinnedMesh,
} from 'three';
import { afterAll, expect, it } from 'vitest';
import { HEAD } from '../../src/contracts';
import { FACE, headgear } from '../../src/expedition/headgear';
import { mantaParts, releaseManta, SEAT } from '../../src/expedition/manta-model';
import { MantaPaint, MantaView, type HullFrame } from '../../src/expedition/manta-view';
import { castFrom } from '../../src/player/figure/rider';
import { armOf, legOf, SHIN, THIGH } from '../../src/player/figure/shape';
import { Wardrobe } from '../../src/player/figure/wardrobe';
import { railIn } from '../../src/player/pose';
import { FORE, FOREARM, HAND, PALM, UPPER, UPPER_ARM } from '../../src/player/arm-model';

afterAll(releaseManta);

const frame: HullFrame = {
  ...{ lit: true, load: 1, forward: 0, right: 0, rise: 0, turning: 0, lifting: 0, speed: 7 },
  ...{ beat: 0, carried: 0, pilot: true, still: false, lamps: null },
};
const paint = new MantaPaint(castFrom(new Wardrobe(headgear, () => undefined)));
function flown() {
  const view = new MantaView({ add: () => undefined, remove: () => undefined }, paint);
  // Somewhere out at sea, on another course and with a list.
  view.root.position.set(-90, -9, -150);
  view.root.rotation.set(0.2, 1.1, -0.3, 'YXZ');
  const pilot = view.root.getObjectByName('pilot') as SkinnedMesh;
  const steer = (change: Partial<HullFrame>) => {
    for (let i = 0; i < 90; i++) view.update(1 / 60, { ...frame, ...change });
    view.root.updateMatrixWorld(true);
  };
  const bone = (i: number) => pilot.skeleton.bones[i] as Object3D;
  return { view, pilot, steer, bone };
}
const at = (object: Object3D, point: Vector3 = new Vector3()) => object.localToWorld(point.clone());

it('keeps both hands of whoever flies a Manta on its columns, wherever those are', () => {
  const { view, steer, bone } = flown();
  const columns = view.root.children.filter(
    (child) => child instanceof Mesh && child.geometry === mantaParts().column,
  );
  expect(columns).toHaveLength(2);
  const places: Vector3[] = [];
  for (const asked of [{}, { forward: 1, right: 1 }, { forward: -1, right: -1, rise: 1 }]) {
    steer(asked);
    for (const side of [-1, 1] as const) {
      const column = columns.find(({ position }) => Math.sign(position.x) === side);
      if (!column) throw new Error('No column');
      // The middle of the handle, and of what the hand is closed round.
      const handle = at(column, new Vector3(0, 0.142, 0.005));
      const palm = bone(armOf(side < 0 ? 0 : 1) + HAND).matrixWorld.clone();
      palm.multiply(new Matrix4().makeTranslation(0, 0, -PALM));
      const held = new Vector3().setFromMatrixPosition(railIn(palm, side));
      expect(held.distanceTo(handle)).toBeLessThan(1e-3);
      // No limb is drawn out to get there: both halves of it are as long as they are.
      const i = side < 0 ? 0 : 1;
      const [arm, leg] = [armOf(i), legOf(i)];
      const far = (a: number, b: number) => at(bone(a)).distanceTo(at(bone(b)));
      expect(far(arm + UPPER_ARM, arm + FOREARM)).toBeLessThan(UPPER * 1.02);
      expect(far(arm + FOREARM, arm + HAND)).toBeLessThan(FORE * 1.02);
      expect(far(leg, leg + 1)).toBeCloseTo(THIGH, 3);
      expect(far(leg + 1, leg + 2)).toBeCloseTo(SHIN, 3);
    }
    places.push(view.root.worldToLocal(at(bone(armOf(1) + HAND))));
  }
  expect(places[1]?.distanceTo(places[0] ?? new Vector3())).toBeGreaterThan(0.02);
  view.dispose();
});

it('turns their head to where they look, and no further than a neck goes', () => {
  const { view, steer, bone } = flown();
  const ahead = () => new Vector3(0, 0, -1).applyQuaternion(bone(HEAD).quaternion);
  const gaze = (yaw: number) =>
    view.root.quaternion
      .clone()
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw));
  steer({ gaze: gaze(0) });
  expect(ahead().z).toBeLessThan(-0.99);
  steer({ gaze: gaze(0.6) });
  expect(Math.atan2(-ahead().x, -ahead().z)).toBeCloseTo(0.6, 1);
  steer({ gaze: gaze(3) });
  expect(Math.atan2(-ahead().x, -ahead().z)).toBeLessThan(1.2);
  // Their mask stays where the pilot's own eyes are.
  const eyes = bone(HEAD).localToWorld(new Vector3());
  expect(eyes.distanceTo(at(view.root, new Vector3(...SEAT)))).toBeLessThan(FACE / 2);
  view.dispose();
});

it('shows nobody in a Manta that nobody flies, or that is seen from its seat', () => {
  const { view, pilot, steer } = flown();
  steer({});
  expect(pilot.visible).toBe(true);
  steer({ pilot: false });
  expect(pilot.visible).toBe(false);
  view.dispose();
});

it('leaves the line from the camera behind it to the head and shoulders free', () => {
  const { body, tub } = mantaParts();
  // As the outside view stands: `back` and `up` from its middle.
  const camera = new Vector3(0, 2.1, 6.7);
  const faces: [Vector3, Vector3, Vector3][] = [];
  const cornersOf = (geometry: BufferGeometry) => {
    const position = geometry.getAttribute('position');
    const corner = (i: number) => new Vector3().fromBufferAttribute(position, i);
    for (let i = 0; i < position.count; i += 3)
      faces.push([corner(i), corner(i + 1), corner(i + 2)]);
  };
  cornersOf(body);
  cornersOf(tub);
  const blocked = ([x, y, z]: readonly [number, number, number]) => {
    const to = new Vector3(SEAT[0] + x, SEAT[1] + y, SEAT[2] + z);
    const ray = new Ray(camera, to.clone().sub(camera).normalize());
    const far = camera.distanceTo(to) - 0.15;
    const hit = new Vector3();
    return faces.some(
      ([a, b, c]) => ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(camera) < far,
    );
  };
  for (const [x, y] of [
    [0.05, 0.1],
    [-0.05, 0],
    [0.17, -0.28],
    [-0.17, -0.28],
  ] as const)
    expect(blocked([x, y, 0.1]), `${String(x)}, ${String(y)}`).toBe(false);
});
