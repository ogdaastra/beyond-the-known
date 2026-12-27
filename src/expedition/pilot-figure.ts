import {
  BufferAttribute,
  Euler,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { suitLook, type SuitLook, type Vec3 } from '../contracts';
import { Forge } from './forge';

const glass = 0x0b3a46;
const light = 0x67ffde;

/** Metres from between their eyes, who face -Z with +X to their right. Mirrored on the left. */
export const SHOULDER: Vec3 = [0.195, -0.3, 0.12];
export const HIP: Vec3 = [0.11, -0.8, 0.12];
/** Where the head turns on the neck. */
export const NECK: Vec3 = [0, -0.12, 0.085];
/** A camera closer to their eyes than this many metres would be inside their mask. */
export const FACE = 0.75;
/** Metres from shoulder to elbow and on to the wrist, and from hip to knee and on to the ankle. */
export const ARM = [0.29, 0.262] as const;
export const LEG = [0.43, 0.42] as const;
/** The wrist of a right hand, from the middle of what it holds, and an ankle from its sole. */
export const WRIST: Vec3 = [0.034, -0.012, 0.092];
export const ANKLE: Vec3 = [0, 0.1, 0.06];

/**
 * The parts of a figure that move by themselves. Limbs run along +Y of their own bone, a hand is
 * drawn round +Y of what it holds, and a foot stands on its sole. The left side comes first.
 */
export const BONES = ['body', 'head', 'upper', 'fore', 'hand', 'thigh', 'shin', 'foot'] as const;
type Part = (typeof BONES)[number];
const SIDED = BONES.length - 2;
export const boneOf = (part: Part, side: -1 | 1 = -1): number =>
  BONES.indexOf(part) + (side > 0 && part !== 'body' && part !== 'head' ? SIDED : 0);
export const BONE_COUNT = BONES.length + SIDED;

/** How many hard pieces there are along a bone, which is all of them that shows from out there. */
const PIECES = { plates: 1, ribs: 5, stones: 2, spars: 5, lames: 4, scales: 3 } as const;

const Y = new Vector3(0, 1, 0);

/**
 * What the hood leaves free once the mask is off. It is only ever seen in a dark window, lit from over
 * their head, so it is mostly brow, nose and cheeks, with the eyes in the shade.
 */
function face(f: Forge, { pipe }: SuitLook): void {
  const [skin, shade] = [0x8f7466, 0x4c3a34];
  const ball = (tint: number, r: number, at: Vec3, scale: Vec3) => {
    f.part(new SphereGeometry(r, 14, 10), tint, { at, scale, grain: 0 });
  };
  ball(pipe, 0.1, [0, 0.0, 0.0], [0.82, 1.06, 0.36]);
  ball(skin, 0.094, [0, -0.004, -0.004], [0.8, 1.04, 0.56]);
  for (const side of [-1, 1]) {
    ball(shade, 0.0135, [side * 0.03, 0.014, -0.0475], [1.25, 0.62, 0.5]);
    ball(skin, 0.022, [side * 0.031, 0.036, -0.042], [1.3, 0.42, 0.7]);
    ball(skin, 0.024, [side * 0.036, -0.02, -0.036], [1, 0.8, 0.7]);
  }
  ball(skin, 0.014, [0, -0.012, -0.062], [0.9, 1.0, 1.1]);
  ball(skin, 0.011, [0, 0.012, -0.053], [0.8, 2.2, 0.8]);
  ball(shade, 0.02, [0, -0.046, -0.047], [1.1, 0.22, 0.4]);
  ball(skin, 0.026, [0, -0.074, -0.03], [1.2, 0.8, 0.8]);
}

/**
 * Somebody in a seat, for a craft that is seen from outside. They are drawn in one go, and simply:
 * nobody comes closer to them than the glass that they sit behind. `Pilot` gives them a posture.
 */
export function pilotFigure(look: SuitLook = suitLook(null), bare = false): BufferGeometry {
  const { rubber, neoprene, panel: side, pipe, metal: steel, armour, shell, edge } = look;
  const f = new Forge();
  const skin: number[] = [];
  /** Everything drawn since the last call belongs to this bone. */
  const hang = (bone: number) => {
    while (skin.length < f.corners) skin.push(bone);
  };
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
  if (bare) face(f, look);
  else {
    f.panel(rubber, [0.178, 0.19, 0.1], { at: [0, -0.012, -0.012], grain: 0 }, 0.045);
    f.panel(pipe, [0.168, 0.118, 0.04], { at: [0, 0.014, -0.05], grain: 0 }, 0.02);
    f.panel(glass, [0.15, 0.1, 0.05], { at: [0, 0.014, -0.054], tip: 0x2f7f8c, grain: 0 }, 0.022);
    f.tube(rubber, 0.032, 0.036, 0.045, 12, { at: [0, -0.08, -0.05], turn: [1.4, 0, 0], grain: 0 });
    // The strap of the mask, and what it is drawn tight with.
    f.tube(rubber, 0.115, 0.118, 0.036, 20, {
      at: [0, 0.02, 0.075],
      scale: [0.92, 1, 1.08],
      grain: 0,
    });
    f.panel(pipe, [0.05, 0.026, 0.014], { at: [0, 0.02, 0.2], grain: 0 }, 0.005);
    f.box(light, [0.012, 0.012, 0.03], { at: [0.098, 0.055, 0.0], grain: 0 });
  }

  hang(boneOf('head'));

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
    [-0.252, 0.152],
    [-0.212, 0.104],
    [-0.165, 0.08],
    [-0.05, 0.068],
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

  hang(boneOf('body'));

  const root = new Vector3();
  for (const way of [-1, 1] as const) {
    const [elbow, wrist] = ARM.map((long) => new Vector3(0, long, 0)) as [Vector3, Vector3];
    limb(neoprene, root, elbow, [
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
    guard(root, elbow, [0.24, 0.86], [0.057, 0.046]);
    hang(boneOf('upper', way));

    limb(neoprene, root, wrist, [
      [-0.1, 0.02],
      [0, 0.041],
      [0.25, 0.043],
      [0.6, 0.035],
      [0.97, 0.028],
      [1.05, 0.012],
    ]);
    guard(root, wrist, [0.14, 0.64], [0.044, 0.037]);
    limb(pipe, root, wrist, [
      [0.7, 0.026],
      [0.7, 0.036],
      [0.735, 0.036],
      [0.735, 0.026],
    ]);
    hang(boneOf('fore', way));

    fist(f, rubber, side, way);
    hang(boneOf('hand', way));

    const [knee, ankle] = LEG.map((long) => new Vector3(0, long, 0)) as [Vector3, Vector3];
    limb(neoprene, root, knee, [
      [-0.17, 0.004],
      [-0.13, 0.05],
      [0, 0.084],
      [0.3, 0.08],
      [0.7, 0.064],
      [1, 0.056],
      [1.09, 0.044],
      [1.13, 0.004],
    ]);
    guard(root, knee, [0.22, 0.86], [0.083, 0.062]);
    hang(boneOf('thigh', way));

    limb(neoprene, root, ankle, [
      [-0.05, 0.03],
      [0.04, 0.053],
      [0.28, 0.06],
      [0.6, 0.049],
      [0.85, 0.038],
      [1, 0.037],
      [1.08, 0.02],
    ]);
    limb(pipe, root, ankle, [
      [0.83, 0.036],
      [0.83, 0.043],
      [0.845, 0.043],
      [0.845, 0.036],
    ]);
    guard(root, ankle, [0.1, 0.78], [0.06, 0.043]);
    hang(boneOf('shin', way));

    f.panel(rubber, [0.092, 0.034, 0.28], { at: [0, 0.017, 0], grain: 0 }, 0.015);
    f.panel(rubber, [0.08, 0.07, 0.22], { at: [0, 0.055, 0.015], grain: 0 }, 0.032);
    f.panel(rubber, [0.078, 0.07, 0.09], { at: [0, 0.095, 0.06], grain: 0 }, 0.032);
    hang(boneOf('foot', way));
  }
  const geometry = f.buildSmooth(0, 0.7);
  const bones = new Uint16Array(skin.length * 4);
  const weights = new Float32Array(skin.length * 4);
  for (const [i, bone] of skin.entries()) {
    bones[i * 4] = bone;
    weights[i * 4] = 1;
  }
  geometry.setAttribute('skinIndex', new BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4));
  return geometry;
}

/** A glove closed round a rail along +Y: palm behind it and to the outside, fingers in front. */
function fist(f: Forge, glove: number, back: number, way: -1 | 1): void {
  f.panel(
    glove,
    [0.036, 0.09, 0.082],
    { at: [way * 0.034, 0, 0.014], turn: [0, way * 0.2, 0], grain: 0 },
    0.016,
  );
  f.panel(back, [0.008, 0.055, 0.05], { at: [way * 0.054, 0, 0.012], grain: 0 }, 0.003);
  f.panel(glove, [0.046, 0.066, 0.075], { at: [way * 0.034, -0.008, 0.062], grain: 0 }, 0.02);
  for (let i = 0; i < 4; i++) {
    const y = 0.034 - i * 0.0225;
    const long = i === 3 ? 0.8 : 1;
    f.panel(
      glove,
      [0.062 * long, 0.021, 0.022],
      { at: [way * 0.016, y, -0.031], turn: [0, way * -0.2, 0], grain: 0 },
      0.009,
    );
    f.panel(glove, [0.02, 0.02, 0.04 * long], { at: [way * -0.027, y, -0.012], grain: 0 }, 0.009);
  }
  f.panel(
    glove,
    [0.062, 0.023, 0.024],
    { at: [way * -0.002, 0.03, 0.031], turn: [0, way * 0.35, way * 0.3], grain: 0 },
    0.01,
  );
}

/** Whoever has the controls, in whatever they wear. Made when somebody first looks from outside. */
export class PilotShape {
  private made: BufferGeometry | null = null;
  private look: SuitLook | null = null;

  constructor(
    private readonly wears: () => string | undefined = () => undefined,
    /** Without their mask. */
    private readonly bare = false,
  ) {}

  get geometry(): BufferGeometry {
    const look = suitLook(this.wears());
    if (this.made && look === this.look) return this.made;
    this.dispose();
    this.look = look;
    return (this.made = pilotFigure(look, this.bare));
  }
  dispose(): void {
    this.made?.dispose();
    this.made = null;
  }
}
