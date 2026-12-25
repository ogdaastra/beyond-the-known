import {
  Euler,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { suitLook, type SuitLook, type Vec3 } from '../contracts';
import { Forge } from './forge';

const glass = 0x0b3a46;
const light = 0x67ffde;

/** How somebody sits, in metres from between their eyes. They face -Z, with +X to their right. */
export interface Posture {
  /** Where the right hand closes, and the left one. The left mirrors the right if left out. */
  readonly right: Vec3;
  readonly left?: Vec3;
  /** Where the sole of the right boot rests. The left one mirrors it. */
  readonly foot?: Vec3;
}

const FOOT: Vec3 = [0.15, -1.14, -0.5];
const SHOULDER: Vec3 = [0.195, -0.3, 0.12];
const HIP: Vec3 = [0.11, -0.8, 0.12];
/** A camera closer to their eyes than this many metres would be inside their mask. */
export const FACE = 0.75;
/** Metres from shoulder to elbow and on to the wrist, and from hip to knee and on to the ankle. */
const ARM = [0.29, 0.3] as const;
const LEG = [0.43, 0.42] as const;

/** How many hard pieces there are along a bone, which is all of them that shows from out there. */
const PIECES = { plates: 1, ribs: 5, stones: 2, spars: 5, lames: 4, scales: 3 } as const;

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
export function pilotFigure(
  { right, left, foot = FOOT }: Posture,
  look: SuitLook = suitLook(null),
): BufferGeometry {
  const { rubber, neoprene, panel: side, pipe, metal: steel, armour, shell, edge } = look;
  const f = new Forge();
  /** A limb between two joints, round like a real one: its radius at each share of the way. */
  const limb = (
    tint: number,
    from: Vector3,
    to: Vector3,
    shape: readonly (readonly [along: number, radius: number])[],
    sides = 10,
  ) => {
    const way = to.clone().sub(from);
    const turn = new Euler().setFromQuaternion(
      new Quaternion().setFromUnitVectors(Y, way.clone().normalize()),
    );
    const long = way.length();
    const points = shape.map(([along, radius]) => new Vector2(radius, along * long));
    f.part(new LatheGeometry(points, sides), tint, {
      at: from.toArray(),
      turn: [turn.x, turn.y, turn.z],
      grain: 0,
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

  /** The hard pieces of a better suit, one after the other round a limb with that radius. */
  const guard = (
    from: Vector3,
    to: Vector3,
    [start, end]: readonly [number, number],
    [wide, narrow]: readonly [number, number],
  ) => {
    if (!armour) return;
    const many = PIECES[armour];
    const step = (end - start) / many;
    for (let i = 0; i < many; i++) {
      const at = start + step * i;
      const r = wide + ((narrow - wide) * i) / many;
      limb(i % 2 && armour === 'ribs' ? side : shell, from, to, [
        [at, r - 0.004],
        [at + step * 0.05, r + 0.003],
        [at + step * 0.8, r + (armour === 'lames' ? 0.007 : 0.003)],
        [at + step * 0.92, r - 0.006],
      ]);
    }
  };

  // A hood, and a mask over the whole face with one wide window.
  const skull = { at: [0, 0.01, 0.075], grain: 0 } as const;
  f.part(new SphereGeometry(0.118, 18, 14), neoprene, { ...skull, scale: [0.88, 1.12, 1.04] });
  f.panel(rubber, [0.178, 0.19, 0.1], { at: [0, -0.012, -0.012], grain: 0 }, 0.045);
  f.panel(pipe, [0.168, 0.118, 0.04], { at: [0, 0.014, -0.05], grain: 0 }, 0.02);
  f.panel(glass, [0.15, 0.1, 0.05], { at: [0, 0.014, -0.054], tip: 0x2f7f8c, grain: 0 }, 0.022);
  f.tube(rubber, 0.032, 0.036, 0.045, 12, { at: [0, -0.08, -0.05], turn: [1.4, 0, 0], grain: 0 });
  f.hoop(rubber, 0.112, 0.009, 18, { at: [0, 0.02, 0.07], turn: [1.5, 0, 0], grain: 0 });
  f.box(light, [0.012, 0.012, 0.03], { at: [0.098, 0.055, 0.0], grain: 0 });

  if (armour) {
    f.hoop(shell, 0.09, 0.011, 18, { at: [0, -0.2, 0.115], turn: [1.5, 0, 0], grain: 0 });
    for (const way of [-1, 1]) {
      const cap = { at: [way * 0.186, -0.285, 0.125] as Vec3, scale: [0.9, 0.8, 1] as Vec3 };
      f.part(new SphereGeometry(0.061, 14, 8), shell, { ...cap, grain: 0 });
      f.panel(shell, [0.095, 0.13, 0.03], { at: [way * 0.085, -0.4, 0.03], tip: edge, grain: 0 });
    }
  }

  // Body: a close suit from the neck to the hips, and two slim cylinders to breathe from.
  const lean: Vec3 = [0.06, 0, 0];
  const trunk = (
    tint: number,
    shape: readonly (readonly [number, number])[],
    from = 0,
    round = Math.PI * 2,
  ) => {
    const points = shape.map(([y, radius]) => new Vector2(radius, y));
    f.part(new LatheGeometry(points, round > 3 ? 20 : 5, from, round), tint, {
      at: [0, 0, 0.13],
      turn: lean,
      scale: [1, 1, 0.62],
      grain: 0,
    });
  };
  const shape = [
    [-0.86, 0.01],
    [-0.84, 0.12],
    [-0.79, 0.165],
    [-0.73, 0.17],
    [-0.65, 0.155],
    [-0.58, 0.148],
    [-0.5, 0.16],
    [-0.42, 0.178],
    [-0.35, 0.188],
    [-0.3, 0.18],
    [-0.258, 0.15],
    [-0.222, 0.09],
    [-0.17, 0.068],
    [-0.05, 0.062],
  ] as const;
  trunk(neoprene, shape);
  // Panels down both sides, and a belt.
  for (const way of [-1, 1])
    trunk(
      side,
      shape.slice(3, 9).map(([y, radius]) => [y, radius + 0.003] as const),
      (way * Math.PI) / 2 - 0.5,
      1,
    );
  trunk(rubber, [
    [-0.735, 0.169],
    [-0.735, 0.178],
    [-0.695, 0.174],
    [-0.695, 0.16],
  ]);
  f.panel(steel, [0.05, 0.034, 0.014], { at: [0, -0.712, 0.064], grain: 0 }, 0.006);
  f.box(rubber, [0.012, 0.36, 0.01], { at: [0, -0.47, 0.043], turn: lean, grain: 0 });
  f.box(pipe, [0.014, 0.03, 0.012], { at: [0, -0.3, 0.046], grain: 0 });
  for (const way of [-1, 1]) {
    const [low, high] = [
      new Vector3(way * 0.078, -0.7, 0.3),
      new Vector3(way * 0.078, -0.27, 0.285),
    ];
    limb(
      side,
      low,
      high,
      [
        [0, 0.01],
        [0.02, 0.045],
        [0.08, 0.062],
        [0.88, 0.062],
        [0.96, 0.045],
        [1, 0.018],
        [1.07, 0.016],
      ],
      14,
    );
    f.hoop(rubber, 0.063, 0.006, 14, {
      at: [way * 0.078, -0.4, 0.29],
      turn: [1.6, 0, 0],
      grain: 0,
    });
    f.hoop(rubber, 0.063, 0.006, 14, {
      at: [way * 0.078, -0.6, 0.296],
      turn: [1.6, 0, 0],
      grain: 0,
    });
    // The harness, over the shoulder.
    f.box(rubber, [0.036, 0.35, 0.226], { at: [way * 0.1, -0.475, 0.125], turn: lean, grain: 0 });
  }

  for (const way of [-1, 1]) {
    const mirrored = (point: Vec3) => new Vector3(point[0] * way, point[1], point[2]);
    const shoulder = mirrored(SHOULDER);
    const hand = way < 0 && left ? new Vector3(...left) : mirrored(right);
    const elbow = joint(shoulder, hand, ARM, new Vector3(way * 0.8, -1, 0.25));
    limb(neoprene, shoulder, elbow, [
      [-0.2, 0.004],
      [-0.17, 0.035],
      [-0.08, 0.053],
      [0.08, 0.057],
      [0.45, 0.05],
      [0.8, 0.042],
      [1, 0.042],
      [1.1, 0.034],
      [1.14, 0.004],
    ]);
    guard(shoulder, elbow, [0.24, 0.86], [0.057, 0.046]);
    const wrist = elbow.clone().lerp(hand, 0.9);
    guard(elbow, wrist, [0.14, 0.64], [0.044, 0.037]);
    limb(neoprene, elbow, wrist, [
      [-0.1, 0.02],
      [0, 0.041],
      [0.25, 0.043],
      [0.6, 0.035],
      [1, 0.028],
    ]);
    limb(pipe, elbow.clone().lerp(hand, 0.6), elbow.clone().lerp(hand, 0.63), [
      [0, 0.03],
      [0, 0.036],
      [1, 0.036],
      [1, 0.03],
    ]);
    f.panel(rubber, [0.07, 0.085, 0.1], { at: hand.toArray(), grain: 0 }, 0.032);

    const hip = mirrored(HIP);
    const sole = mirrored(foot);
    const ankle = sole.clone().add(new Vector3(0, 0.1, 0.06));
    const knee = joint(hip, ankle, LEG, new Vector3(way * 0.25, 1, -0.6));
    limb(neoprene, hip, knee, [
      [-0.12, 0.05],
      [0, 0.084],
      [0.3, 0.08],
      [0.7, 0.064],
      [1, 0.056],
      [1.09, 0.044],
      [1.13, 0.004],
    ]);
    limb(neoprene, knee, ankle, [
      [-0.05, 0.03],
      [0.04, 0.053],
      [0.28, 0.06],
      [0.6, 0.049],
      [0.85, 0.038],
      [1, 0.037],
    ]);
    limb(pipe, knee.clone().lerp(ankle, 0.83), knee.clone().lerp(ankle, 0.845), [
      [0, 0.036],
      [0, 0.043],
      [1, 0.043],
      [1, 0.036],
    ]);
    guard(hip, knee, [0.22, 0.86], [0.083, 0.062]);
    guard(knee, ankle, [0.1, 0.78], [0.06, 0.043]);
    f.panel(rubber, [0.09, 0.085, 0.27], { at: [sole.x, sole.y + 0.045, sole.z], grain: 0 }, 0.038);
  }
  return f.buildSmooth(0, 0.7);
}

/** Whoever has the controls, in whatever they wear. Made when somebody first looks from outside. */
export class PilotShape {
  private made: BufferGeometry | null = null;
  private look: SuitLook | null = null;

  constructor(
    private readonly posture: Posture,
    private readonly wears: () => string | undefined = () => undefined,
  ) {}

  get geometry(): BufferGeometry {
    const look = suitLook(this.wears());
    if (this.made && look === this.look) return this.made;
    this.dispose();
    this.look = look;
    return (this.made = pilotFigure(this.posture, look));
  }
  dispose(): void {
    this.made?.dispose();
    this.made = null;
  }
}
