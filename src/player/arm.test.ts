import { MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { Arm, SHOULDER } from './arm';
import { FORE, FOREARM, HAND, PALM, UPPER, UPPER_ARM } from './arm-model';
import { habits, sundown } from './habits';
import { armed, gestures, idle, reading, running, swinging, walking } from './moves';
import { unpack, type Pose } from './pose';

const material = new MeshBasicMaterial();
const poses: Pose[] = [
  idle,
  ...Object.values(armed),
  reading,
  ...[...walking, ...running, ...swinging].map(([, pose]) => pose),
  ...Object.values(gestures).flatMap((one) =>
    'left' in one ? one.left.keys.flatMap(({ pose }) => pose ?? []) : [],
  ),
  ...[
    ...Object.values(habits),
    sundown(new Vector3(0, 0.1, -1), new Vector3(0, -0.02, -1)),
  ].flatMap((one) =>
    [one?.gesture.left, one?.gesture.right].flatMap(
      (track) => track?.keys.flatMap(({ pose }) => pose ?? []) ?? [],
    ),
  ),
];

it.each([-1, 1] as const)('has a whole arm behind the hand in every pose (side %s)', (side) => {
  const arm = new Arm(side, material);
  const stance = {
    at: new Vector3(),
    turn: new Quaternion(),
    curl: new Float64Array(4),
    thumb: 0,
    spread: 0,
    elbow: 0,
    straight: 0,
  };
  const point = (i: number) => {
    const bone = arm.model.bones[i];
    if (!bone) throw new Error('No bone');
    return bone.position;
  };
  for (const pose of poses) {
    unpack(pose, side, stance);
    arm.pose(stance);
    arm.root.updateMatrixWorld(true);
    // The palm is where it was asked to be, and no bone is longer or shorter than it is.
    expect(arm.model.palm.getWorldPosition(new Vector3()).distanceTo(stance.at)).toBeLessThan(1e-6);
    // They lean after it no further than anybody would.
    const wrist = new Vector3(0, 0, PALM).applyQuaternion(stance.turn).add(stance.at);
    wrist.x *= -side;
    expect(wrist.distanceTo(SHOULDER)).toBeLessThan(UPPER + FORE + 0.2);
    expect(point(HAND).distanceTo(point(FOREARM))).toBeCloseTo(FORE, 6);
    expect(point(FOREARM).distanceTo(point(UPPER_ARM))).toBeCloseTo(UPPER, 6);
    for (const { quaternion } of arm.model.bones) expect(quaternion.length()).toBeCloseTo(1, 6);
  }
  arm.dispose();
});
