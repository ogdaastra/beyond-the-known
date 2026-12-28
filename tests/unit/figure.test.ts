import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { CHEST, HEAD, HIPS, suitLook } from '../../src/contracts';
import { Body } from '../../src/player/body';
import { Bearing, type Given } from '../../src/player/figure/bearing';
import { Joints, makePosture } from '../../src/player/figure/joints';
import { armOf, figureShape, JOINTS, legOf } from '../../src/player/figure/shape';

const TALL = 1.62;
const STEP = 1 / 60;
interface Ask {
  readonly speed?: number;
  readonly yaw?: number;
}

/** Somebody on level ground who does as they are told, and all of their joints in every frame. */
function goes(seconds: number, asks: (t: number) => Ask) {
  const [joints, body] = [new Joints(), new Body()];
  const bearing = new Bearing(joints);
  const eyes = new PerspectiveCamera();
  eyes.rotation.order = 'YXZ';
  const idle = (): Given => ({ hand: makePosture().hands[0], doing: 0, carries: 0 });
  const given = [idle(), idle()] as const;
  const [at, going, want] = [new Vector3(), new Vector3(), new Vector3()];
  let turned = 0;
  return Array.from({ length: Math.round(seconds / STEP) }, (_, frame) => {
    const now = frame * STEP;
    const { speed = 0, yaw = 0 } = asks(now);
    turned += (yaw - turned) * 0.14;
    want.set(-Math.sin(turned), 0, -Math.cos(turned)).multiplyScalar(speed);
    going.lerp(want, 1 - Math.exp(-STEP * (speed ? 13 : 16)));
    at.addScaledVector(going, STEP);
    eyes.position.set(at.x, TALL, at.z);
    eyes.rotation.set(0, turned, 0);
    eyes.updateMatrixWorld(true);
    body.update({
      ...{ dt: STEP, still: false, mode: 'walking', at: [at.x, TALL, at.z], foot: 0 },
      ...{ yaw: turned, pitch: 0, labour: 0, towed: 0, own: null, lungs: null },
    } as unknown as Parameters<Body['update']>[0]);
    bearing.update({
      ...{ dt: STEP, now, still: false, body: body.motion, ground: 0, chair: null, given },
      ...{ eyes: eyes.position, gaze: eyes.quaternion.clone() },
    });
    joints.root.updateMatrixWorld(true);
    const bones = Array.from({ length: JOINTS }, (_, i) => {
      const [place, turn] = [new Vector3(), new Quaternion()];
      joints.bone(i).matrixWorld.decompose(place, turn, new Vector3());
      return { place, turn };
    });
    return { bones, eyes: eyes.position.clone(), going: going.length() };
  });
}
type Frames = ReturnType<typeof goes>;
const bone = (frame: Frames[number] | undefined, i: number) => {
  const found = frame?.bones[i];
  if (!found) throw new Error('No such joint');
  return found;
};
/** The most that any joint does from one frame to the next, in radians and in metres. */
function jolts(frames: Frames) {
  let [turn, place] = [0, 0];
  frames.slice(1).forEach((frame, n) => {
    for (let i = 0; i < JOINTS; i++) {
      const [now, before] = [bone(frame, i), bone(frames[n], i)];
      turn = Math.max(turn, now.turn.angleTo(before.turn));
      place = Math.max(place, now.place.distanceTo(before.place));
    }
  });
  return { turn, place };
}
/** The balls of both feet hardly move while they are on the ground. */
function slides(frames: Frames) {
  let most = 0;
  for (const i of [0, 1] as const)
    frames.slice(1).forEach((frame, n) => {
      const [now, before] = [bone(frame, legOf(i) + 3), bone(frames[n], legOf(i) + 3)];
      if (now.place.y < 0.004 && before.place.y < 0.004)
        most = Math.max(most, now.place.distanceTo(before.place) / STEP);
    });
  return most;
}

it('walks and stops without a jolt, on feet that stay where they are put', () => {
  const frames = goes(6, (t) => ({ speed: t > 0.5 && t < 4 ? 3.4 : 0 }));
  const { turn, place } = jolts(frames.slice(30));
  expect(turn).toBeLessThan(0.45);
  expect(place).toBeLessThan(0.2);
  expect(slides(frames.slice(30))).toBeLessThan(0.35);
  // One foot goes past the other again and again, and the arms swing against them.
  const ahead = frames
    .slice(60, 230)
    .map((f) => bone(f, legOf(1) + 2).place.z - bone(f, legOf(0) + 2).place.z);
  expect(Math.max(...ahead)).toBeGreaterThan(0.35);
  expect(Math.min(...ahead)).toBeLessThan(-0.35);
  const arms = frames
    .slice(60, 230)
    .map((f) => bone(f, armOf(1) + 2).place.z - bone(f, armOf(0) + 2).place.z);
  const together = ahead.reduce((sum, n, i) => sum + Math.sign(n) * (arms[i] ?? 0), 0);
  expect(together).toBeLessThan(0);
  // At the end both feet are next to each other.
  const last = frames.at(-1);
  expect(
    Math.abs(bone(last, legOf(1) + 2).place.z - bone(last, legOf(0) + 2).place.z),
  ).toBeLessThan(0.2);
});

it('turns the head first, then the chest and the hips, and steps after them', () => {
  const frames = goes(5, (t) => ({ yaw: t > 1 ? 1.4 : 0 }));
  const yaw = (frame: Frames[number] | undefined, i: number) => {
    const way = new Vector3(0, 0, -1).applyQuaternion(bone(frame, i).turn);
    return Math.atan2(-way.x, -way.z);
  };
  const soon = frames[Math.round(1.25 / STEP)];
  expect(yaw(soon, HEAD)).toBeGreaterThan(yaw(soon, CHEST) + 0.1);
  expect(yaw(soon, CHEST)).toBeGreaterThan(yaw(soon, HIPS));
  // In the end all of them has come round, feet and all.
  const last = frames.at(-1);
  for (const i of [CHEST, HIPS, legOf(0) + 2, legOf(1) + 2])
    expect(Math.abs(yaw(last, i) - 1.4)).toBeLessThan(0.75);
  expect(jolts(frames).turn).toBeLessThan(0.45);
  expect(slides(frames.slice(30))).toBeLessThan(0.35);
});

it('breathes and shifts its weight while it stands, with its head where the eyes are', () => {
  const frames = goes(12, () => ({}));
  const hips = frames.slice(60).map((f) => bone(f, HIPS).place.x);
  expect(Math.max(...hips) - Math.min(...hips)).toBeGreaterThan(0.01);
  for (const frame of frames)
    expect(bone(frame, HEAD).place.distanceTo(frame.eyes)).toBeLessThan(1e-6);
});

it('is one skin on all of the joints, and light enough to stand in several panes', () => {
  for (const suit of [null, 'itm_pressure_suit'])
    for (const bare of [true, false]) {
      const shape = figureShape(suitLook(suit), null, bare);
      const place = shape.getAttribute('position');
      const [bones, shares] = [shape.getAttribute('skinIndex'), shape.getAttribute('skinWeight')];
      expect((shape.index?.count ?? 0) / 3).toBeLessThan(30000);
      expect(place.array.every(Number.isFinite)).toBe(true);
      const used = new Set<number>();
      let worst = 0;
      for (let n = 0; n < place.count; n++) {
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          sum += shares.getComponent(n, k);
          if (shares.getComponent(n, k) > 0) used.add(bones.getComponent(n, k));
        }
        worst = Math.max(worst, Math.abs(sum - 1));
      }
      expect(worst).toBeLessThan(1e-3);
      expect(Math.max(...used)).toBeLessThan(JOINTS);
      shape.dispose();
    }
});
