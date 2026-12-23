import {
  Euler,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';

// The colours of the player's own suit.
const seal = 0x17222d;
const cloth = 0x345368;
const shell = 0xe7dec3;
const stripe = 0xf47736;
const glass = 0x0b3a46;
const light = 0x67ffde;
const steel = 0x8b9aa2;

/** How somebody sits, in metres from between their eyes. They face -Z, with +X to their right. */
export interface Posture {
  /** Where the right hand closes, and the left one. The left mirrors the right if left out. */
  readonly right: Vec3;
  readonly left?: Vec3;
  /** Where the sole of the right boot rests. The left one mirrors it. */
  readonly foot?: Vec3;
}

const FOOT: Vec3 = [0.15, -1.14, -0.5];
const SHOULDER: Vec3 = [0.225, -0.33, 0.1];
const HIP: Vec3 = [0.11, -0.8, 0.12];
/** A camera closer to their eyes than this many metres would be inside their helmet. */
export const FACE = 0.75;
/** Metres from shoulder to elbow and on to the wrist, and from hip to knee and on to the ankle. */
const ARM = [0.29, 0.3] as const;
const LEG = [0.43, 0.42] as const;

const Y = new Vector3(0, 1, 0);

/** Sits a figure at `eyes`, leaning from the hips: to its left, and forward, in radians. */
export function leanPilot(figure: Object3D, eyes: Vec3, left: number, forward: number): void {
  figure.rotation.set(-forward, 0, left);
  hips.set(0, HIP[1], HIP[2]);
  figure.position.copy(hips).applyQuaternion(figure.quaternion).sub(hips).negate();
  figure.position.x += eyes[0];
  figure.position.y += eyes[1];
  figure.position.z += eyes[2];
}
const hips = new Vector3();

/**
 * Somebody in a seat, for a craft that is seen from outside. They are drawn in one go, and simply:
 * nobody comes closer to them than the glass that they sit behind.
 */
export function pilotFigure({ right, left, foot = FOOT }: Posture): BufferGeometry {
  const f = new Forge();
  const bar = (
    tint: number,
    from: Vector3,
    to: Vector3,
    [thick, thin]: readonly [number, number],
    sides = 8,
  ) => {
    const way = to.clone().sub(from);
    const turn = new Euler().setFromQuaternion(
      new Quaternion().setFromUnitVectors(Y, way.clone().normalize()),
    );
    const { x, y, z } = from.clone().add(to).multiplyScalar(0.5);
    f.tube(tint, thin, thick, way.length(), sides, {
      at: [x, y, z],
      turn: [turn.x, turn.y, turn.z],
    });
  };
  /** The joint between two bones that reach from one place to another, bent towards `out`. */
  const joint = (from: Vector3, to: Vector3, [a, b]: readonly [number, number], out: Vector3) => {
    const way = to.clone().sub(from);
    const span = Math.min(way.length(), a + b - 0.01);
    way.normalize();
    const along = (a * a - b * b + span * span) / (2 * span);
    const bend = Math.sqrt(Math.max(0, a * a - along * along));
    const aside = out.clone().addScaledVector(way, -out.dot(way)).normalize();
    return from.clone().addScaledVector(way, along).addScaledVector(aside, bend);
  };

  // Helmet: a shell with a stripe over the top, and a dark visor in a rim of its own.
  const skull = { at: [0, 0.015, 0.065], grain: 0 } as const;
  f.part(new SphereGeometry(0.178, 18, 12), shell, { ...skull, scale: [0.96, 1.02, 1.08] });
  f.hoop(stripe, 0.176, 0.014, 26, {
    ...skull,
    turn: [0, Math.PI / 2, 0],
    scale: [1.08, 1.02, 1.7],
  });
  f.panel(seal, [0.29, 0.21, 0.13], { at: [0, 0.005, -0.068], grain: 0 }, 0.055);
  f.panel(glass, [0.255, 0.165, 0.13], { at: [0, 0.01, -0.084], tip: 0x2f7f8c, grain: 0 }, 0.055);
  for (const side of [-1, 1]) {
    f.tube(steel, 0.05, 0.06, 0.03, 12, {
      at: [side * 0.175, 0, 0.09],
      turn: [0, 0, side * -1.57],
      grain: 0,
    });
    f.box(light, [0.014, 0.02, 0.05], { at: [side * 0.128, 0.1, -0.078], grain: 0 });
  }
  f.tube(steel, 0.125, 0.15, 0.07, 16, { at: [0, -0.185, 0.075], grain: 0 });

  // Body: the padded suit, a hard plate over the chest, and the pack that it breathes from.
  const lean: Vec3 = [0.1, 0, 0];
  f.panel(cloth, [0.4, 0.5, 0.25], { at: [0, -0.455, 0.11], turn: lean, grain: 0.04 }, 0.1);
  f.panel(cloth, [0.35, 0.22, 0.27], { at: [0, -0.74, 0.13], grain: 0.04 }, 0.08);
  f.panel(shell, [0.33, 0.26, 0.09], { at: [0, -0.38, -0.02], turn: lean, grain: 0.03 }, 0.04);
  f.box(stripe, [0.33, 0.028, 0.012], { at: [0, -0.46, -0.066], turn: lean, grain: 0 });
  f.box(light, [0.05, 0.03, 0.012], { at: [0.08, -0.36, -0.066], turn: lean, grain: 0 });
  f.hoop(seal, 0.165, 0.024, 12, {
    at: [0, -0.67, 0.12],
    turn: [Math.PI / 2, 0, 0],
    scale: [1.12, 0.82, 1],
    grain: 0,
  });
  f.panel(shell, [0.31, 0.42, 0.13], { at: [0, -0.44, 0.285], grain: 0.03 }, 0.05);
  for (const side of [-1, 1])
    f.box(seal, [0.045, 0.42, 0.262], { at: [side * 0.12, -0.41, 0.105], turn: lean, grain: 0 });

  for (const side of [-1, 1]) {
    const mirrored = (point: Vec3) => new Vector3(point[0] * side, point[1], point[2]);
    const shoulder = mirrored(SHOULDER);
    const hand = side < 0 && left ? new Vector3(...left) : mirrored(right);
    const elbow = joint(shoulder, hand, ARM, new Vector3(side * 0.8, -1, 0.25));
    f.panel(
      shell,
      [0.15, 0.16, 0.18],
      { at: shoulder.toArray(), turn: [0, 0, side * -0.35] },
      0.06,
    );
    bar(cloth, shoulder, elbow, [0.06, 0.052]);
    f.rock(seal, 0.058, { at: elbow.toArray(), grain: 0 }, 1);
    const wrist = elbow.clone().lerp(hand, 0.82);
    bar(cloth, elbow, wrist, [0.052, 0.042]);
    bar(shell, elbow.clone().lerp(hand, 0.28), elbow.clone().lerp(hand, 0.72), [0.06, 0.05]);
    bar(stripe, elbow.clone().lerp(hand, 0.73), elbow.clone().lerp(hand, 0.8), [0.052, 0.052]);
    f.panel(seal, [0.085, 0.1, 0.115], { at: hand.toArray(), grain: 0 }, 0.035);

    const hip = mirrored(HIP);
    const sole = mirrored(foot);
    const ankle = sole.clone().add(new Vector3(0, 0.1, 0.06));
    const knee = joint(hip, ankle, LEG, new Vector3(side * 0.25, 1, -0.6));
    bar(cloth, hip, knee, [0.088, 0.066]);
    f.panel(shell, [0.125, 0.125, 0.12], { at: knee.toArray(), turn: [-0.5, 0, 0] }, 0.045);
    bar(cloth, knee, ankle, [0.066, 0.052]);
    f.panel(seal, [0.115, 0.12, 0.28], { at: [sole.x, sole.y + 0.06, sole.z], grain: 0 }, 0.04);
  }
  return f.buildSmooth(0, 0.7);
}
