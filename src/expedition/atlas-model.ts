import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Euler,
  Float32BufferAttribute,
  Matrix4,
  Quaternion,
  ShapeUtils,
  Skeleton,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EYE, FRAME } from './atlas';
import { Forge, type Lamp } from './forge';
import { grip } from './manta-model';

type Triple = readonly [number, number, number];
type Move = (point: Triple) => Triple;

const ivory = 0xe7dec3;
const pale = 0xf3ecd8;
const accent = 0xf47736;
const ember = 0xc9531f;
const slate = 0x39505c;
const deep = 0x26363f;
const seal = 0x17222d;
const steel = 0x8b9aa2;
const bright = 0xc3ced2;
const cloth = 0x345368;
const cream = 0xd8d0ba;
const timber = 0x8d8468;
const brass = 0xc9a24a;

const TAU = Math.PI * 2;
const rad = (degrees: number) => (degrees * Math.PI) / 180;
const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

/** Turns a place on the plan (+X forward, +Z right) into the suit's own frame (-Z forward). */
export const place = ([x, y, z]: Triple): Triple => [z, y, -x];

// ------------------------------------------------------------------------------------ Skeleton

/** The middle of the pressure sphere, and its radius outside. */
const BALL: Triple = [0.12, 3.2, 0];
const R = 1.04;
/** Where the canopy hangs, and how far it swings up. */
const HINGE: Triple = [-0.42, 4.1, 0];
export const OPENING = 1.28;

/** One flat stretch of the desk, with +X to the right along it and +Z out of it. */
interface Facet {
  readonly wide: number;
  readonly matrix: Matrix4;
  readonly move: Move;
}
/** The desk runs round under the sill in flat facets: degrees where one ends and the next begins. */
const CORNERS = [-64, -47, -31, -13.5, 13.5, 31, 47, 64];
/** Across the desk from the wall to its foot: metres from the middle of the sphere, and height. */
const TOP = [0.83, 2.93] as const;
const FOOT = [0.665, 2.685] as const;
const round = (az: number, r: number, y: number): Triple => [
  BALL[0] + r * Math.cos(rad(az)),
  y,
  r * Math.sin(rad(az)),
];
function facet(i: number): Facet {
  const [a = 0, b = 0] = [CORNERS[i], CORNERS[i + 1]];
  const [p, q] = [round(a, ...TOP), round(b, ...TOP)].map((corner) => new Vector3(...corner)) as [
    Vector3,
    Vector3,
  ];
  const head = p.clone().lerp(q, 0.5);
  const foot = new Vector3(...round((a + b) / 2, Math.cos(rad((b - a) / 2)) * FOOT[0], FOOT[1]));
  const [right, up] = [q.clone().sub(p).normalize(), head.clone().sub(foot).normalize()];
  const matrix = new Matrix4()
    .makeBasis(right, up, right.clone().cross(up))
    .setPosition(head.lerp(foot, 0.5));
  return {
    wide: p.distanceTo(q),
    matrix,
    move: (at) => new Vector3(...at).applyMatrix4(matrix).toArray(),
  };
}
/** The switches with a guard round them, on either side of the screen, are the ones that are used. */
const [GUARDED, ROW] = [1, -0.055];
const column = (i: number) => -0.075 + i * 0.05;
/** Where they stand, in the suit's own frame: `side` is -1 for the lamps and 1 for the canopy. */
export const toggleAt = (side: -1 | 1): Matrix4 =>
  new Matrix4()
    .makeRotationY(Math.PI / 2)
    .multiply(facet(side < 0 ? 2 : 4).matrix)
    .multiply(new Matrix4().makeTranslation(column(GUARDED), ROW, 0.006));

/** The middle of the desk is a screen, this wide and this high. */
const SCREEN = [0.335, 0.222] as const;
/** What the three needles turn about, on facets to the left and right of the screen. */
const DIALS: readonly (readonly [facet: number, x: number, y: number, radius: number])[] = [
  [2, -0.005, 0.05, 0.062],
  [4, 0.005, 0.05, 0.062],
  [1, 0.0, 0.055, 0.048],
];
const dial = (i: number): Move => {
  const [on = 0, x = 0, y = 0] = DIALS[i] ?? [];
  const { move } = facet(on);
  return ([a, b, c]) => move([a + x, b + y, c + 0.012]);
};
/** How a needle lies: the way that its dial looks, with zero down to the left. */
export const dials = DIALS.map((_, i): Quaternion => {
  const move = dial(i);
  const [o, a, b, c] = [move([0, 0, 0]), move([1, 0, 0]), move([0, 1, 0]), move([0, 0, 1])].map(
    (p) => new Vector3(...place(p)),
  ) as [Vector3, Vector3, Vector3, Vector3];
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(a.sub(o), b.sub(o), c.sub(o)),
  );
});
/** Where the whale hangs from the frame of the window, and where the fan is clipped to it. */
const CHARM: Triple = [0.715, 3.69, 0.357];
const FAN: Triple = [0.64, 3.2, -0.6];
/** The fan blows at the pilot's cheek. */
const airflow = new Vector3(0.7, 0.25, 1).normalize();

const { hip, hips, thigh, shin, ankle, ball, shoulder, shoulders, upper, fore } = FRAME;
const [kneeY, ankleY] = [hip - thigh, hip - thigh - shin];
const [elbowY, wristY] = [shoulder - upper, shoulder - upper - fore];
/** The hinge of the toes, over the ground and ahead of the ankle. */
const TOE = 0.14;
const FINGERS = [0.25, 0.2, 0.17] as const;
/** Where the fingers and the guards of the cutter are held, round the line of the hand. */
const KNUCKLES: readonly Triple[] = [
  [0.13, -0.3, 0.13],
  [0.13, -0.3, -0.13],
  [-0.15, -0.27, 0],
];
const PETALS = 4;

/**
 * Every piece that moves by itself, and where its joint is while the suit hangs straight down:
 * on the plan, for the right side of what there are two of. The left is its mirror image.
 */
const joints: Readonly<Record<string, Triple>> = {
  torso: [0, 0, 0],
  pelvis: [0, hip, 0],
  canopy: HINGE,
  mast: [-1.4, 4.0, -0.4],
  basket: [-1.06, 2.56, 0],
  pigs: [0, 0, 0],
  crown: [0, wristY - 0.3, shoulders],
  charm: CHARM,
  fan: FAN,
  needle0: dial(0)([0, 0, 0]),
  needle1: dial(1)([0, 0, 0]),
  needle2: dial(2)([0, 0, 0]),
};
const paired: Readonly<Record<string, Triple>> = {
  thigh: [0, hip, hips],
  shin: [0, kneeY, hips],
  knee: [0, kneeY, hips],
  foot: [0, ankleY, hips],
  toeIn: [ball, ankleY - ankle + TOE, hips - 0.27],
  toeMid: [ball, ankleY - ankle + TOE, hips],
  toeOut: [ball, ankleY - ankle + TOE, hips + 0.27],
  tasset: [0, hip + 0.1, hips],
  hipCase: [0, 0, 0],
  hipRod: [0, 0, 0],
  kneeCase: [0, 0, 0],
  kneeRod: [0, 0, 0],
  calfCase: [0, 0, 0],
  calfRod: [0, 0, 0],
  upper: [0, shoulder, shoulders],
  pauldron: [0, shoulder, shoulders],
  fore: [0, elbowY, shoulders],
  hand: [0, wristY, shoulders],
  armCase: [0, 0, 0],
  armRod: [0, 0, 0],
  nacelle: [-1.04, 3.98, 0.86],
  flap: [-1.2, 4.03, 0.27],
  lamp: [0.4, 3.9, 1.1],
  strutCase: [0, 0, 0],
  strutRod: [0, 0, 0],
  yoke: [0.56, 2.86, 0.4],
  pedal: [0.66, 2.36, 0.17],
};
const single = Object.keys(joints);
const sided = Object.keys(paired);
/** Fingers and guards sit round a hand, and petals round a nozzle. */
const listed: [name: string, at: Triple][] = [];
for (const name of single) listed.push([name, joints[name] ?? [0, 0, 0]]);
for (const name of sided) {
  const [x, y, z] = paired[name] ?? [0, 0, 0];
  listed.push([`${name}L`, [x, y, -z]], [`${name}R`, [x, y, z]]);
}
for (const [i, [x, y, z]] of KNUCKLES.entries()) {
  let along = y;
  for (const [n, length] of FINGERS.entries()) {
    listed.push([`finger${i}${n}`, [x, wristY + along, z - shoulders]]);
    along -= length;
  }
  const a = (i / 3) * TAU;
  listed.push([`guard${i}`, [0.24 * Math.cos(a), wristY - 0.3, shoulders + 0.24 * Math.sin(a)]]);
}
for (const side of [-1, 1])
  for (let i = 0; i < PETALS; i++) {
    const a = ((i + 0.5) / PETALS) * TAU;
    const [x, y, z] = paired['nacelle'] ?? [0, 0, 0];
    listed.push([
      `petal${side < 0 ? 'L' : 'R'}${i}`,
      [x + 0.21 * Math.cos(a), y - 0.36, side * z + 0.21 * Math.sin(a)],
    ]);
  }
const order = new Map(listed.map(([name], i) => [name, i]));
const rests = new Map(listed.map(([name, at]) => [name, new Vector3(...place(at))]));

/** One leg of a suit that stands somehow, all in the suit's own frame. */
export interface Leg {
  readonly side: number;
  readonly ankle: Vector3;
  /** How the sole lies, and how the ground under the toes does. */
  readonly sole: Quaternion;
  readonly tread: Quaternion;
  readonly toes: [number, number, number];
  /** How far the skirt over the hip swings out. */
  skirt: number;
}
export interface Arm {
  readonly side: number;
  readonly wrist: Vector3;
  readonly hand: Quaternion;
  /** Which way the elbow points. */
  readonly elbow: Vector3;
  /** How far the shell on the shoulder is thrown up. */
  shell: number;
}
/** How one suit stands at one moment, in its own frame. It is made standing easy, and shut. */
export class Stance {
  readonly hip = new Vector3(0, FRAME.hip, 0);
  readonly pelvis = new Quaternion();
  readonly legs = [-1, 1].map((side): Leg => {
    const sole = new Quaternion().setFromAxisAngle(Y, side * -0.1);
    return {
      side,
      ankle: new Vector3(side * 0.8, ankle, side * 0.12),
      sole,
      tread: sole.clone(),
      toes: [0, 0, 0],
      skirt: 0.08,
    };
  });
  readonly arms = [-1, 1].map((side): Arm => ({
    side,
    wrist: new Vector3(side * 1.66, 1.55, side > 0 ? -0.62 : -0.45),
    hand: new Quaternion().setFromAxisAngle(X, 0.45),
    elbow: new Vector3(side * 0.45, -0.25, 1),
    shell: 0,
  }));
  /** 0 is shut and 1 is wide open. */
  canopy = 0;
  guards = 0.12;
  spin = 0;
  /** How far each finger is shut, joint by joint. */
  readonly fingers = KNUCKLES.map((): [number, number, number] => [0.1, 0.5, 0.5]);
  readonly nacelles = [-1, 1].map((side) =>
    new Quaternion().setFromAxisAngle(X, -0.35 + side * 0.04),
  );
  petals = 0.05;
  flaps = 0;
  readonly lamps = [new Quaternion(), new Quaternion()];
  readonly mast = new Quaternion();
  readonly basket = new Quaternion();
  /** The ballast, until it is let go. */
  ballast = true;
  readonly charm = new Quaternion();
  readonly yokes = [new Quaternion(), new Quaternion()];
  readonly pedals = [0, 0];
  /** How far round the little fan is, and what each needle shows from 0 to 1. */
  fan = 0;
  readonly needles = [0, 0, 0];
}

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const ONE = new Vector3(1, 1, 1);
const NONE = new Vector3(0, 0, 0);
const [u, v, w, t] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [q, r] = [new Quaternion(), new Quaternion()];
const m = new Matrix4();

/** The bones of one suit. They are laid out in the suit's own frame, and never join the scene. */
export class Rig {
  readonly bones = listed.map(() => {
    const bone = new Bone();
    bone.matrixAutoUpdate = bone.matrixWorldAutoUpdate = false;
    return bone;
  });
  readonly skeleton = new Skeleton(
    this.bones,
    listed.map(([, at]) => {
      const [x, y, z] = place(at);
      return new Matrix4().makeTranslation(-x, -y, -z);
    }),
  );
  matrix(name: string): Matrix4 {
    const bone = this.bones[order.get(name) ?? -1];
    if (!bone) throw new Error(`No bone called ${name}`);
    return bone.matrixWorld;
  }

  /** Hangs one bone on another, turned about its own joint. */
  private hang(name: string, on: string, turn: Quaternion | null, shown = true): void {
    const offset = rest(name, u).sub(rest(on, v));
    m.compose(offset, turn ?? r.identity(), shown ? ONE : NONE);
    this.matrix(name).multiplyMatrices(this.matrix(on), m);
  }
  /** A bone that hangs along -Y from `from` to `to`, turned so that `across` stays its own X. */
  private stretch(name: string, from: Vector3, to: Vector3, across: Vector3): void {
    const up = w.subVectors(from, to).normalize();
    const side = t.copy(across).addScaledVector(up, -across.dot(up)).normalize();
    this.matrix(name).makeBasis(side, up, e.crossVectors(side, up)).setPosition(from);
  }
  /** Two bones of a limb, from its root to its end, with the joint out towards `pole`. */
  private limb(
    names: readonly [string, string],
    root: Vector3,
    end: Vector3,
    lengths: readonly [number, number],
    pole: Vector3,
    bends: 1 | -1,
  ): Vector3 {
    const [a, b] = lengths;
    const way = f.subVectors(end, root);
    const far = clamp(way.length(), Math.abs(a - b) + 0.05, a + b - 0.002);
    way.normalize();
    const along = (a * a - b * b + far * far) / (2 * far);
    const out = g.copy(pole).addScaledVector(way, -pole.dot(way)).normalize();
    const across = h.crossVectors(way, out).multiplyScalar(bends);
    const joint = k
      .copy(root)
      .addScaledVector(way, along)
      .addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along)));
    this.stretch(names[0], root, joint, across);
    this.stretch(names[1], joint, end, across);
    return joint;
  }

  /** Puts every bone where this stance wants it. */
  pose(now: Stance): void {
    this.matrix('torso').identity();
    this.matrix('pelvis').compose(now.hip, now.pelvis, ONE);
    this.hang('canopy', 'torso', q.setFromAxisAngle(X, OPENING * now.canopy));
    this.hang('mast', 'torso', now.mast);
    this.hang('basket', 'torso', now.basket);
    this.hang('charm', 'canopy', now.charm);
    this.hang('pigs', 'torso', null, now.ballast);
    this.hang('fan', 'canopy', q.setFromAxisAngle(airflow, now.fan));
    for (const [i, turn] of dials.entries())
      // A needle sweeps from low on the left over the top to low on the right.
      this.hang(
        `needle${i}`,
        'torso',
        q.setFromAxisAngle(
          w.set(0, 0, 1).applyQuaternion(turn),
          rad(135 - 270 * clamp(now.needles[i] ?? 0, 0, 1)),
        ),
      );

    for (const [i, leg] of now.legs.entries()) {
      const end = i ? 'R' : 'L';
      const hips_ = this.matrix('pelvis');
      const root = c
        .copy(X)
        .multiplyScalar(leg.side * hips)
        .applyMatrix4(hips_);
      // The knee goes out over the toes.
      const pole = d.set(leg.side * 0.1, 0.18, -1).applyQuaternion(now.pelvis);
      pole.add(u.set(0, 0, -0.9).applyQuaternion(leg.sole));
      const joint = this.limb(
        [`thigh${end}`, `shin${end}`],
        root,
        leg.ankle,
        [thigh, shin],
        pole,
        1,
      );
      const [above, below] = [this.matrix(`thigh${end}`), this.matrix(`shin${end}`)];
      q.setFromRotationMatrix(above).slerp(r.setFromRotationMatrix(below), 0.5);
      this.matrix(`knee${end}`).compose(joint, q, ONE);
      this.matrix(`foot${end}`).compose(leg.ankle, leg.sole, ONE);
      for (const [n, toe_] of (['toeIn', 'toeMid', 'toeOut'] as const).entries()) {
        const name = toe_ + end;
        const at = rest(name, u)
          .sub(rest(`foot${end}`, v))
          .applyMatrix4(this.matrix(`foot${end}`));
        q.copy(leg.tread).multiply(r.setFromAxisAngle(X, leg.toes[n] ?? 0));
        this.matrix(name).compose(at, q, ONE);
      }
      // The skirt goes part of the way with the thigh.
      const down = u
        .set(0, -1, 0)
        .transformDirection(above)
        .applyQuaternion(r.copy(now.pelvis).invert());
      const raised = Math.atan2(-down.z, -down.y);
      const spread = Math.atan2(down.x * leg.side, -down.y);
      q.setFromAxisAngle(X, clamp(raised * 0.62, -0.5, 1));
      q.premultiply(
        r.setFromAxisAngle(w.set(0, 0, 1), leg.side * (leg.skirt + clamp(spread, 0, 0.6) * 0.8)),
      );
      this.hang(`tasset${end}`, 'pelvis', q);
    }

    for (const [i, arm] of now.arms.entries()) {
      const end = i ? 'R' : 'L';
      const root = rest(`upper${end}`, c);
      this.limb([`upper${end}`, `fore${end}`], root, arm.wrist, [upper, fore], arm.elbow, -1);
      this.matrix(`hand${end}`).compose(arm.wrist, arm.hand, ONE);
      // The shell on the shoulder follows the arm out and up, but not all the way.
      const down = u.set(0, -1, 0).transformDirection(this.matrix(`upper${end}`));
      q.setFromUnitVectors(v.set(0, -1, 0), down);
      q.slerp(r.identity(), 0.55);
      q.premultiply(r.setFromAxisAngle(w.set(0, 0, 1), arm.side * (arm.shell + 0.06)));
      this.matrix(`pauldron${end}`).compose(root, q, ONE);
      this.hang(`lamp${end}`, 'torso', now.lamps[i] ?? null);
      this.hang(`flap${end}`, 'torso', q.setFromAxisAngle(X, -1.1 * now.flaps));
      this.hang(`yoke${end}`, 'torso', now.yokes[i] ?? null);
      this.hang(`pedal${end}`, 'torso', q.setFromAxisAngle(X, now.pedals[i] ?? 0));
      this.hang(`nacelle${end}`, 'torso', now.nacelles[i] ?? null);
      for (let n = 0; n < PETALS; n++)
        this.hang(
          `petal${end}${n}`,
          `nacelle${end}`,
          spread(((n + 0.5) / PETALS) * TAU, now.petals),
        );
    }

    this.hang('crown', 'handR', q.setFromAxisAngle(Y, now.spin));
    for (const [i, bends] of now.fingers.entries()) {
      this.hang(`guard${i}`, 'handR', spread((i / 3) * TAU, now.guards));
      for (const [n, bend] of bends.entries()) {
        const on = n ? `finger${i}${n - 1}` : 'handL';
        this.hang(`finger${i}${n}`, on, q.setFromAxisAngle(X, i === 2 ? bend : -bend));
      }
    }
    for (const ram of rams)
      for (const side of [-1, 1]) {
        const end = side > 0 ? 'R' : 'L';
        const on = (name: string) => this.matrix(order.has(name) ? name : name + end);
        const from = pin(ram.at, order.has(ram.from) ? side : side, c).applyMatrix4(on(ram.from));
        const to = pin(ram.end, side, d).applyMatrix4(on(ram.to));
        const across = f.set(1, 0, 0).transformDirection(on(ram.from));
        this.stretch(`${ram.name}Case${end}`, from, to, across);
        this.matrix(`${ram.name}Rod${end}`)
          .copy(this.matrix(`${ram.name}Case${end}`))
          .setPosition(to);
      }
  }
}
const [c, d, e, f, g, h, k] = Array.from({ length: 7 }, () => new Vector3()) as [
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
  Vector3,
];
/** Where a joint is while everything hangs straight. */
function rest(name: string, into: Vector3): Vector3 {
  const at = rests.get(name);
  if (!at) throw new Error(`No bone called ${name}`);
  return into.copy(at);
}
/** Turns what hangs at an angle round a ring outward, away from its middle. */
function spread(angle: number, open: number): Quaternion {
  return q.setFromAxisAngle(w.set(Math.sin(angle), 0, -Math.cos(angle)).cross(Y), open);
}

// --------------------------------------------------------------------------------------- Tools

const point = new Vector3();
/** Turned about its own origin, and then put somewhere. */
function moved(at: Triple, turn: Triple = [0, 0, 0], scale: number | Triple = 1): Move {
  const size = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
  const matrix = new Matrix4().compose(
    new Vector3(...at),
    new Quaternion().setFromEuler(new Euler(...turn)),
    size,
  );
  return (p) =>
    point
      .set(...p)
      .applyMatrix4(matrix)
      .toArray();
}
const same: Move = (p) => p;

const [shadeA, shadeB] = [new Color(), new Color()];
const blend = (from: number, to: number, t: number) =>
  shadeA.set(from).lerp(shadeB.set(to), t).getHex();
/** Paint goes first along the edges. Under it is a paler coat, and here and there bare metal. */
function worn(f: Forge, tint: number): number {
  const luck = f.random();
  const dark = shadeA.set(tint).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;
  if (luck > 0.86) return dark ? steel : 0x9b9483;
  return blend(tint, dark ? 0x7f929b : 0xfffaf0, dark ? 0.3 + 0.2 * luck : 0.45 + 0.35 * luck);
}

/**
 * Turned on a lathe about the Y axis: pairs of radius and height from the foot up, each with the
 * tint of the band above it.
 */
function turned(
  f: Forge,
  rings: readonly (readonly [radius: number, height: number, tint: number])[],
  sides: number,
  move: Move = same,
  from = 0,
  to = TAU,
): void {
  for (let i = 0; i + 1 < rings.length; i++) {
    const [low, high] = [rings[i], rings[i + 1]];
    if (!low || !high) continue;
    for (let side = 0; side < sides; side++) {
      const at = (ring: typeof low, n: number): Triple => {
        const angle = lerp(from, to, n / sides);
        return move([ring[0] * Math.cos(angle), ring[1], ring[0] * Math.sin(angle)]);
      };
      f.quad(at(low, side), at(high, side), at(high, side + 1), at(low, side + 1), [low[2]]);
    }
  }
}
/** A drum on an axle that runs across the suit, with a cap at each end. Only big ones show bolts. */
function drum(
  f: Forge,
  at: Triple,
  radius: number,
  wide: number,
  tints: { readonly body: number; readonly cap: number; readonly ring?: number },
): void {
  const half = wide / 2;
  const { body, cap, ring = steel } = tints;
  const bevel = radius * 0.14;
  const big = radius > 0.12;
  const sides = big ? Math.round(12 + radius * 30) : 10;
  const across = moved(at, [Math.PI / 2, 0, 0]);
  if (!big) {
    const knob = half + radius * 0.1;
    turned(
      f,
      [
        [0, -knob, cap],
        [radius * 0.56, -knob, ring],
        [radius, -half + bevel, body],
        [radius, half - bevel, ring],
        [radius * 0.56, knob, cap],
        [0, knob, cap],
      ],
      sides,
      across,
    );
    return;
  }
  const end = (way: number): [number, number, number][] => [
    [0, way * (half + radius * 0.1), cap],
    [radius * 0.54, way * (half + radius * 0.1), way > 0 ? cap : ring],
    [radius * 0.6, way * half, ring],
  ];
  turned(
    f,
    [
      ...end(-1),
      [radius - bevel, -half, ring],
      [radius, -half + bevel, body],
      [radius, half - bevel, ring],
      [radius - bevel, half, ring],
      ...end(1)
        .reverse()
        .map(([r, y]): [number, number, number] => [r, y, cap]),
    ],
    sides,
    across,
  );
  for (const way of [-1, 1])
    studs(
      f,
      6,
      radius * 0.76,
      radius * 0.07,
      moved([at[0], at[1], at[2] + way * half], [(way * Math.PI) / 2, 0, 0]),
    );
}
/** A ring of bolt heads lying in the XZ plane, standing up out of it. */
function studs(
  f: Forge,
  count: number,
  radius: number,
  size: number,
  move: Move,
  tint = seal,
): void {
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * TAU;
    stud(f, moveBoth(move, [radius * Math.cos(a), 0, radius * Math.sin(a)]), size, tint);
  }
}
const moveBoth =
  (move: Move, at: Triple): Move =>
  ([x, y, z]) =>
    move([x + at[0], y + at[1], z + at[2]]);
function stud(f: Forge, move: Move, size: number, tint = seal): void {
  turned(
    f,
    [
      [size, -0.004, tint],
      [size * 0.9, size * 0.7, steel],
      [0, size * 0.75, steel],
    ],
    6,
    move,
  );
}
/** Points a thing that was made along +Y from `a` towards `b`. */
function towards(a: Triple, b: Triple): Move {
  const way = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), way);
  return (p) =>
    point
      .set(...p)
      .applyQuaternion(turn)
      .add(shift.set(...a))
      .toArray();
}
const shift = new Vector3();
const apart = (a: Triple, b: Triple) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
function rod(f: Forge, tint: number, a: Triple, b: Triple, radius: number, sides = 10): void {
  const long = apart(a, b);
  turned(
    f,
    [
      [0, 0, tint],
      [radius, 0, tint],
      [radius, long, tint],
      [0, long, tint],
    ],
    sides,
    towards(a, b),
  );
}
/** A bent rod: rails, rungs and handles. */
function rail(f: Forge, tint: number, points: readonly Triple[], radius: number, sides = 6): void {
  hose(f, points, radius, () => tint, { sides, rows: Math.max(6, (points.length - 1) * 3) });
}

/** A round thing that bends through some points. Every other row of a ribbed one stands proud. */
function hose(
  f: Forge,
  points: readonly Triple[],
  radius: number,
  tint: (row: number) => number,
  { sides = 7, rows = 20, rib = 0, closed = false } = {},
  move: Move = same,
): void {
  const curve = new CatmullRomCurve3(
    points.map((p) => new Vector3(...p)),
    closed,
    'centripetal',
  );
  const { normals, binormals } = curve.computeFrenetFrames(rows, closed);
  const middles = curve.getSpacedPoints(rows);
  const p = new Vector3();
  const at = (row: number, side: number): Triple => {
    const i = Math.min(row, rows);
    p.copy(middles[i] ?? shift);
    const [n, b] = [normals[i] ?? shift, binormals[i] ?? shift];
    const r = radius + (row % 2 ? rib : 0);
    const a = (side / sides) * TAU;
    p.addScaledVector(n, r * Math.cos(a)).addScaledVector(b, r * Math.sin(a));
    return move(p.toArray());
  };
  for (let row = 0; row < rows; row++)
    for (let side = 0; side < sides; side++)
      f.quad(at(row, side), at(row, side + 1), at(row + 1, side + 1), at(row + 1, side), [
        tint(row),
      ]);
}

interface Plating {
  /** Metres of armour, and how round its edges are. */
  readonly thick?: number;
  readonly bevel?: number;
  /** Seams across it, as shares of its width and of its length. */
  readonly seams?: { readonly u?: readonly number[]; readonly v?: readonly number[] };
  readonly seam?: number;
  readonly back?: number;
  readonly grain?: number;
  /** Paint wears off its edges. Cloth does not. */
  readonly wear?: boolean;
  readonly move?: Move;
}
/**
 * One curved plate of armour. `map` bends a flat sheet, 0 to 1 both ways, into the shape of its
 * outside. `core` is a point inside the plate at that place, which tells its front from its back.
 */
function plate(
  f: Forge,
  map: (u: number, v: number) => Triple,
  core: Triple | ((u: number, v: number) => Triple),
  cells: readonly [across: number, along: number],
  tint: (u: number, v: number) => number,
  options: Plating = {},
): void {
  const {
    thick = 0.05,
    bevel = 0.014,
    seams = {},
    seam = seal,
    back = deep,
    grain = 0.03,
    wear = true,
    move = same,
  } = options;
  const [u, v, w, n] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const at = (a: number, b: number, into: Vector3) =>
    into.set(...map(clamp(a, 0, 1), clamp(b, 0, 1)));
  const run = (along: boolean) => {
    let sum = 0;
    for (let i = 0; i < 6; i++) {
      at(along ? 0.5 : i / 6, along ? i / 6 : 0.5, u);
      at(along ? 0.5 : (i + 1) / 6, along ? (i + 1) / 6 : 0.5, v);
      sum += u.distanceTo(v);
    }
    return Math.max(0.05, sum);
  };
  // Lines go at even steps, close to every edge, and at both sides of a seam.
  const lines = (count: number, long: number, cuts: readonly number[] = []) => {
    const edge = Math.min(0.2, bevel / long);
    const half = 0.006 / long;
    const list = [0, edge, 1 - edge, 1];
    for (let i = 1; i < count; i++) {
      const t = i / count;
      if (t > edge * 1.6 && t < 1 - edge * 1.6 && cuts.every((cut) => Math.abs(cut - t) > half * 5))
        list.push(t);
    }
    for (const cut of cuts) list.push(cut - half * 2.2, cut - half, cut + half, cut + half * 2.2);
    return list.sort((a, b) => a - b);
  };
  const [us, vs] = [lines(cells[0], run(false), seams.u), lines(cells[1], run(true), seams.v)];
  const cut = (t: number, cuts: readonly number[] | undefined, long: number) =>
    !!cuts?.some((c) => Math.abs(c - t) < 0.0075 / long);
  const [wide, long] = [run(false), run(true)];
  const inside = typeof core === 'function' ? core : () => core;
  // Out along `n`, away from the core. Tells whether the sheet itself lies the other way round.
  const facing = (a: number, b: number, p: Vector3) => {
    const e = 0.004;
    at(a + e, b, u).sub(at(a - e, b, w));
    at(a, b + e, v).sub(at(a, b - e, w));
    n.crossVectors(u, v).normalize();
    const way = n.dot(w.copy(p).sub(point.set(...inside(a, b)))) < 0 ? -1 : 1;
    n.multiplyScalar(way);
    return way;
  };
  let flip = 0;
  const sheet = (
    across: readonly number[],
    along: readonly number[],
    lift: (i: number, j: number) => number,
  ) =>
    across.map((a) =>
      along.map((b) => {
        const p = at(a, b, new Vector3());
        flip += facing(a, b, p);
        return p.addScaledVector(n, lift(a, b));
      }),
    );
  const outer = sheet(us, vs, (a, b) =>
    a === 0 || b === 0 || a === 1 || b === 1
      ? -bevel
      : cut(a, seams.u, wide) || cut(b, seams.v, long)
        ? -0.012
        : 0,
  );
  const turn = flip < 0;
  const face = (a?: Vector3, b?: Vector3, c?: Vector3, d?: Vector3, colour = back) => {
    if (!a || !b || !c || !d) return;
    const [p, q, r, s] = [a, b, c, d].map((corner) => move(corner.toArray())) as [
      Triple,
      Triple,
      Triple,
      Triple,
    ];
    if (turn) f.quad(p, s, r, q, [colour]);
    else f.quad(p, q, r, s, [colour]);
  };
  const last = [us.length - 1, vs.length - 1] as const;
  for (let i = 0; i < last[0]; i++)
    for (let j = 0; j < last[1]; j++) {
      const [mu, mv] = [
        ((us[i] ?? 0) + (us[i + 1] ?? 0)) / 2,
        ((vs[j] ?? 0) + (vs[j + 1] ?? 0)) / 2,
      ];
      const edge = i === 0 || j === 0 || i === last[0] - 1 || j === last[1] - 1;
      const groove = cut(mu, seams.u, wide * 1.2) || cut(mv, seams.v, long * 1.2);
      const base = tint(mu, mv);
      const vary = 1 - grain + 2 * grain * f.random();
      const colour =
        edge && wear
          ? worn(f, base)
          : groove
            ? seam
            : shadeA.set(base).multiplyScalar(vary).getHex();
      face(outer[i]?.[j], outer[i + 1]?.[j], outer[i + 1]?.[j + 1], outer[i]?.[j + 1], colour);
    }
  // Nobody looks at the inside for long, so it is plainer. Then the thickness of it, all round.
  const plain = (count: number) =>
    Array.from({ length: Math.ceil(count / 2) + 1 }, (_, i) => i / Math.ceil(count / 2));
  const [uu, vv] = [plain(cells[0]), plain(cells[1])];
  const inner = sheet(uu, vv, () => -thick);
  for (let i = 0; i + 1 < uu.length; i++)
    for (let j = 0; j + 1 < vv.length; j++)
      face(inner[i]?.[j], inner[i]?.[j + 1], inner[i + 1]?.[j + 1], inner[i + 1]?.[j]);
  const pick = (grid: Vector3[][], along: boolean, end: boolean, k: number) =>
    along ? (end ? grid.at(-1) : grid[0])?.[k] : end ? grid[k]?.at(-1) : grid[k]?.[0];
  const mid = (row: readonly number[], t: number) =>
    row.reduce((best, x, i) => (Math.abs(x - t) < Math.abs((row[best] ?? 9) - t) ? i : best), 0);
  for (const along of [true, false])
    for (const end of [true, false]) {
      const [fine, coarse] = along ? [vs, vv] : [us, uu];
      for (let k = 0; k + 1 < fine.length; k++) {
        const [a, b] = [pick(outer, along, end, k), pick(outer, along, end, k + 1)];
        const [c, d] = [
          pick(inner, along, end, mid(coarse, fine[k] ?? 0)),
          pick(inner, along, end, mid(coarse, fine[k + 1] ?? 0)),
        ];
        if (along === end) face(a, c, d, b);
        else face(a, b, d, c);
      }
    }
}

/** One cross-section of a limb's armour: how far it stands out from the bone on each side. */
interface Girth {
  readonly y: number;
  readonly front: number;
  readonly back: number;
  readonly out: number;
  readonly in: number;
  readonly x?: number;
  readonly z?: number;
  /** 2 is round, and 5 almost a box. */
  readonly square?: number;
}
/** Armour round a limb that hangs down: 0 degrees is its front and 90 its outer side. */
function sleeve(
  f: Forge,
  girths: readonly Girth[],
  from: number | ((v: number) => number),
  to: number | ((v: number) => number),
  cells: readonly [number, number],
  tint: (u: number, v: number) => number,
  options: Plating = {},
): void {
  const list = girths.map(
    (girth) =>
      [
        girth.y,
        girth.front,
        girth.back,
        girth.out,
        girth.in,
        girth.x ?? 0,
        girth.z ?? 0,
        girth.square ?? 2.4,
      ] as const,
  );
  const lines = Array.from(
    { length: 8 },
    (_, k) =>
      new CatmullRomCurve3(
        list.map((row, i) => new Vector3(i, row[k] ?? 0, 0)),
        false,
        'catmullrom',
        0.5,
      ),
  );
  const known = new Map<number, readonly number[]>();
  const at = (v: number, k: number) => {
    let row = known.get(v);
    if (!row) known.set(v, (row = lines.map((line) => line.getPoint(v).y)));
    return row[k] ?? 0;
  };
  const angle = (end: number | ((v: number) => number), v: number) =>
    rad(typeof end === 'number' ? end : end(v));
  plate(
    f,
    (u, v) => {
      const a = lerp(angle(from, v), angle(to, v), u);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const power = 2 / at(v, 7);
      const x = Math.sign(c) * Math.abs(c) ** power * at(v, c > 0 ? 1 : 2);
      const z = Math.sign(s) * Math.abs(s) ** power * at(v, s > 0 ? 3 : 4);
      return [at(v, 5) + x, at(v, 0), at(v, 6) + z];
    },
    (_u, v) => [at(v, 5), at(v, 0), at(v, 6)],
    cells,
    tint,
    options,
  );
}

/** A flat shape cut out of plate, with its edges taken off. The outline runs round in the XY plane. */
function slab(
  f: Forge,
  tint: number,
  outline: readonly (readonly [number, number])[],
  thick: number,
  move: Move = same,
  { bevel = 0.018, side = tint, wear = true } = {},
): void {
  const flat = outline.map(([x, y]) => new Vector2(x, y));
  if (ShapeUtils.area(flat) < 0) flat.reverse();
  const count = flat.length;
  const small = flat.map((p, i) => {
    const [before, after] = [flat[(i + count - 1) % count] ?? p, flat[(i + 1) % count] ?? p];
    const [a, b] = [p.clone().sub(before).normalize(), after.clone().sub(p).normalize()];
    const [na, nb] = [new Vector2(-a.y, a.x), new Vector2(-b.y, b.x)];
    const half = na.clone().add(nb);
    return p.clone().addScaledVector(half, bevel / Math.max(0.4, half.dot(na)));
  });
  const faces = ShapeUtils.triangulateShape(small, []);
  const half = thick / 2;
  const at = (p: Vector2 | undefined, z: number): Triple => move([p?.x ?? 0, p?.y ?? 0, z]);
  for (const end of [-1, 1])
    for (const [a = 0, b = 0, c = 0] of faces) {
      const [p, q, r] = [
        at(small[a], end * half),
        at(small[b], end * half),
        at(small[c], end * half),
      ];
      const colour = tint;
      if (end > 0) f.quad(p, q, r, r, [colour]);
      else f.quad(p, r, q, q, [colour]);
    }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const rim = half - bevel;
    f.quad(at(flat[i], -rim), at(flat[j], -rim), at(flat[j], rim), at(flat[i], rim), [side]);
    const edge = () => (wear ? worn(f, tint) : tint);
    f.quad(at(flat[i], rim), at(flat[j], rim), at(small[j], half), at(small[i], half), [edge()]);
    f.quad(at(flat[j], -rim), at(flat[i], -rim), at(small[i], -half), at(small[j], -half), [
      edge(),
    ]);
  }
}
/** A box with worn edges, turned and put somewhere. */
function block(
  f: Forge,
  tint: number,
  [x, y, z]: Triple,
  at: Triple,
  turn: Triple = [0, 0, 0],
  bevel = 0.02,
): void {
  const [a, b] = [x / 2, y / 2];
  slab(
    f,
    tint,
    [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ],
    z,
    moved(at, turn),
    { bevel: Math.min(bevel, a * 0.6, b * 0.6, z * 0.3) },
  );
}

/** A small box that lies square on some panel, `on` being the way from the panel to the suit. */
function key(
  f: Forge,
  tint: number,
  [x, y, z]: Triple,
  on: Move,
  [cx, cy, cz]: Triple,
  bevel = 0.003,
): void {
  const [a, b] = [x / 2, y / 2];
  slab(
    f,
    tint,
    [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ],
    z,
    ([px, py, pz]) => on([px + cx, py + cy, pz + cz]),
    { bevel: Math.min(bevel, z * 0.3), wear: false },
  );
}

/** Follows a line with a cross-section: window frames, hems and gaskets. `up` stands out of it. */
function sweep(
  f: Forge,
  path: readonly { readonly at: Triple; readonly up: Triple }[],
  profile: readonly (readonly [across: number, up: number, tint: number])[],
  closed: boolean,
): void {
  const count = path.length;
  const [t, n, s] = [new Vector3(), new Vector3(), new Vector3()];
  const rows = path.map(({ at, up }, i) => {
    const next = path[closed ? (i + 1) % count : Math.min(i + 1, count - 1)]?.at ?? at;
    const last = path[closed ? (i + count - 1) % count : Math.max(i - 1, 0)]?.at ?? at;
    t.set(next[0] - last[0], next[1] - last[1], next[2] - last[2]).normalize();
    n.set(...up)
      .addScaledVector(t, -t.dot(point.set(...up)))
      .normalize();
    s.crossVectors(t, n);
    return profile.map(([a, h]): Triple => [
      at[0] + s.x * a + n.x * h,
      at[1] + s.y * a + n.y * h,
      at[2] + s.z * a + n.z * h,
    ]);
  });
  for (let i = 0; i < (closed ? count : count - 1); i++)
    for (let k = 0; k + 1 < profile.length; k++) {
      const [here, there] = [rows[i], rows[(i + 1) % count]];
      const [a, b, c, d] = [here?.[k], here?.[k + 1], there?.[k + 1], there?.[k]];
      if (a && b && c && d) f.quad(a, d, c, b, [profile[k]?.[2] ?? seal]);
    }
}

/**
 * The marks that were put on through a stencil. Each stroke is a bar from one place to another,
 * in a box from -1 to 1 both ways, and each is a piece on its own because a stencil has bridges.
 */
type Stroke = readonly [x0: number, y0: number, x1: number, y1: number];
const [HEAD, WAIST, SOLE]: readonly Stroke[] = [
  [-1, 0.83, 1, 0.83],
  [-1, 0, 1, 0],
  [-1, -0.83, 1, -0.83],
] as const;
const upright = (x: number, low: number, high: number): Stroke => [x * 0.68, low, x * 0.68, high];
const strokes: Readonly<Record<string, readonly (Stroke | undefined)[]>> = {
  '0': [
    upright(-1, -0.66, 0.66),
    upright(1, -0.66, 0.66),
    [-1, 0.83, 0.1, 0.83],
    [0.24, 0.83, 1, 0.83],
    [-1, -0.83, -0.24, -0.83],
    [-0.1, -0.83, 1, -0.83],
  ],
  '2': [HEAD, WAIST, SOLE, upright(1, 0.17, 0.66), upright(-1, -0.66, -0.17)],
  '3': [HEAD, [-0.5, 0, 1, 0], SOLE, upright(1, 0.17, 0.66), upright(1, -0.66, -0.17)],
  '7': [HEAD, [0.62, 0.6, -0.2, -1]],
  A: [
    [-0.7, -1, -0.34, 1],
    [0.7, -1, 0.34, 1],
    [-0.14, -0.34, 0.14, -0.34],
  ],
  T: [HEAD, [0, 0.6, 0, -1]],
  L: [upright(-1, -0.62, 1), SOLE],
  S: [HEAD, WAIST, SOLE, upright(-1, 0.17, 0.66), upright(1, -0.66, -0.17)],
};
/** Letters and numbers out of short bars, standing in the XY plane and read from +Z, or from behind. */
function stencil(
  f: Forge,
  words: string,
  high: number,
  tint: number,
  move: Move,
  behind = false,
): void {
  const [wide, way] = [high * 0.29, behind ? -1 : 1];
  for (let i = 0; i < words.length; i++) {
    const letter = words.charAt(i);
    const middle = (i - (words.length - 1) / 2) * high * 0.74;
    const at = (x: number, y: number) => move([(middle + x * wide) * way, (y * high) / 2, 0]);
    for (const stroke of strokes[letter] ?? []) {
      if (!stroke) continue;
      const [x0, y0, x1, y1] = stroke;
      const flat = y0 === y1;
      // Cut in short pieces, so that it lies on whatever it was painted on.
      const pieces = flat ? 3 : Math.ceil(Math.abs(y1 - y0) * 2);
      const edge = (t: number, side: number) =>
        flat
          ? at(lerp(x0, x1, t), y0 - side * 0.17)
          : at(lerp(x0, x1, t) + side * 0.32 * Math.sign(y1 - y0), lerp(y0, y1, t));
      for (let k = 0; k < pieces; k++) {
        const [t, u] = [k / pieces, (k + 1) / pieces];
        const ring = [edge(t, 1), edge(u, 1), edge(u, -1), edge(t, -1)] as const;
        if (behind) f.quad(ring[3], ring[2], ring[1], ring[0], [tint]);
        else f.quad(...ring, [tint]);
      }
    }
  }
}
/** Slanting warning stripes along a strip of any surface: `map` takes 0 to 1 along it and across it. */
function hazard(f: Forge, count: number, map: (along: number, across: number) => Triple): void {
  const at = (x: number, y: number) => map(clamp(x / count, 0, 1), y);
  for (let i = -1; i < count; i++)
    for (const [half, tint] of [
      [0, accent],
      [0.5, seal],
    ] as const) {
      const x = i + half;
      f.quad(at(x, 0), at(x + 0.5, 0), at(x + 1.3, 1), at(x + 0.8, 1), [tint]);
    }
}

// ------------------------------------------------------------------------------------ Assembly

/** Things that shade what is close to them: under the shoulders, behind the plates, at the hips. */
const shades: readonly (readonly [at: Triple, radius: number, dark: number])[] = [
  [[0.1, 2.1, 0], 0.62, 0.62],
  [[-0.4, 2.3, 0], 0.5, 0.5],
  [[-0.05, 3.3, 1.2], 0.34, 0.6],
  [[-0.05, 3.2, 1.55], 0.3, 0.5],
  [[0, 2.32, 0.85], 0.34, 0.5],
  [[-0.75, 3.1, 0.5], 0.42, 0.5],
  [[0, 1.17, 0.85], 0.2, 0.4],
  [[0, 2.27, 1.55], 0.2, 0.4],
  [[0, 0.05, 0.85], 0.3, 0.45],
  [[0, 1.07, 1.55], 0.2, 0.4],
];

/** Which module a piece belongs to, and which one takes its place. */
interface Fitting {
  readonly crease?: number;
  readonly module?: string;
  readonly without?: string;
}
interface Range {
  readonly start: number;
  readonly count: number;
  readonly module: string | null;
  readonly without: string | null;
}

/** Gathers pieces that hang on bones into one skin. */
class Assembly {
  private readonly pieces: { readonly geometry: BufferGeometry; readonly fitting: Fitting }[] = [];
  constructor(private readonly baked: boolean) {}

  /** A stiff piece on one bone, authored round its joint. */
  add(bone: string, f: Forge, fitting: Fitting = {}, mirror = false): this {
    const index = order.get(bone);
    if (index === undefined) throw new Error(`No bone called ${bone}`);
    const geometry = f.buildSmooth(0, fitting.crease ?? 0.62);
    if (mirror) reflect(geometry);
    const [, at] = listed[index] ?? ['', [0, 0, 0] as const];
    return this.push(geometry.translate(...at), () => [index, index, 1], fitting);
  }
  /** The same on both sides. */
  pair(bone: string, make: () => Forge, fitting: Fitting = {}): this {
    const own = order.has(bone);
    return this.add(own ? bone : `${bone}R`, make(), fitting).add(
      own ? bone : `${bone}L`,
      make(),
      fitting,
      true,
    );
  }
  /** A piece that was authored, and lit, where it stands. */
  fixed(bone: string, geometry: BufferGeometry, mirror = false): this {
    const index = order.get(bone);
    if (index === undefined) throw new Error(`No bone called ${bone}`);
    if (mirror) reflect(geometry);
    return this.push(geometry, () => [index, index, 1], {});
  }
  /** Rubber between two bones, authored where they hang straight. `share` is how much is the second's. */
  soft(
    from: string,
    to: string,
    make: () => Forge,
    share: (p: Triple) => number,
    fitting: Fitting = {},
  ): this {
    for (const side of ['R', 'L']) {
      const [a, b] = [from, to].map((name) => order.get(name) ?? order.get(name + side) ?? 0) as [
        number,
        number,
      ];
      const geometry = make().buildSmooth(0, 1.1);
      if (side === 'L') reflect(geometry);
      const sign = side === 'L' ? -1 : 1;
      this.push(geometry, (x, y, z) => [a, b, 1 - clamp(share([x, y, z * sign]), 0, 1)], fitting);
    }
    return this;
  }
  private push(
    geometry: BufferGeometry,
    hold: (
      x: number,
      y: number,
      z: number,
    ) => readonly [first: number, second: number, share: number],
    fitting: Fitting,
  ): this {
    geometry = slim(geometry);
    const position = geometry.getAttribute('position');
    const count = position.count;
    const [indices, weights] = [new Uint8Array(count * 4), new Uint8Array(count * 4)];
    for (let i = 0; i < count; i++) {
      const [a, b, share] = hold(position.getX(i), position.getY(i), position.getZ(i));
      const first = Math.round(share * 255);
      indices.set([a, b, 0, 0], i * 4);
      weights.set([first, 255 - first, 0, 0], i * 4);
    }
    if (!this.baked) shadeIn(geometry);
    geometry.setAttribute('skinIndex', new BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new BufferAttribute(weights, 4, true));
    geometry.rotateY(Math.PI / 2);
    this.pieces.push({ geometry, fitting });
    return this;
  }
  build(): Skin {
    const rank = ({ fitting }: (typeof this.pieces)[number]) =>
      `${fitting.module ?? ''}/${fitting.without ?? ''}`;
    this.pieces.sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0));
    const ranges: Range[] = [];
    let start = 0;
    for (const { geometry, fitting } of this.pieces) {
      const count = geometry.getAttribute('position').count;
      const [module, without] = [fitting.module ?? null, fitting.without ?? null];
      const last = ranges.at(-1);
      if (last?.module === module && last.without === without)
        ranges[ranges.length - 1] = { ...last, count: last.count + count };
      else ranges.push({ start, count, module, without });
      start += count;
    }
    const geometry = mergeGeometries(this.pieces.map((piece) => piece.geometry));
    for (const piece of this.pieces) piece.geometry.dispose();
    geometry.computeBoundingSphere();
    return { geometry, ranges };
  }
}
/** Drops the faces that came to nothing at the tip of a cone or the corner of a sheet. */
function slim(geometry: BufferGeometry): BufferGeometry {
  const [position, normal, colour] = ['position', 'normal', 'color'].map((name) =>
    geometry.getAttribute(name),
  );
  if (!position || !normal || !colour) return geometry;
  let next = 0;
  for (let i = 0; i < position.count; i += 3) {
    u.fromBufferAttribute(position, i);
    v.fromBufferAttribute(position, i + 1).sub(u);
    w.fromBufferAttribute(position, i + 2).sub(u);
    if (v.cross(w).lengthSq() < 1e-14) continue;
    for (const attribute of [position, normal, colour])
      (attribute.array as Float32Array).copyWithin(next * 3, i * 3, i * 3 + 9);
    next += 3;
  }
  const slimmer = new BufferGeometry();
  for (const [name, attribute] of Object.entries({ position, normal, color: colour }))
    slimmer.setAttribute(
      name,
      new BufferAttribute((attribute.array as Float32Array).slice(0, next * 3), 3),
    );
  geometry.dispose();
  return slimmer;
}
/** The other side of the suit. Its faces are turned round so that they still look outward. */
function reflect(geometry: BufferGeometry): void {
  for (const name of ['position', 'normal', 'color']) {
    const attribute = geometry.getAttribute(name);
    const sign = name === 'color' ? 1 : -1;
    for (let i = 0; i < attribute.count; i++) attribute.setZ(i, attribute.getZ(i) * sign);
    for (let i = 0; i < attribute.count; i += 3) {
      const [x, y, z] = [attribute.getX(i + 1), attribute.getY(i + 1), attribute.getZ(i + 1)];
      attribute.setXYZ(i + 1, attribute.getX(i + 2), attribute.getY(i + 2), attribute.getZ(i + 2));
      attribute.setXYZ(i + 2, x, y, z);
    }
  }
}
/** Light that does not get in between the parts, and the dust that gets on the legs. */
function shadeIn(geometry: BufferGeometry): void {
  const [position, normal, colour] = ['position', 'normal', 'color'].map((name) =>
    geometry.getAttribute(name),
  );
  if (!position || !normal || !colour) return;
  const dust = new Color(0x9b8a6c);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    let light = 1;
    for (const [at, radius, dark] of shades) {
      const [dx, dy, dz] = [at[0] - x, at[1] - y, at[2] * Math.sign(z || 1) - z];
      const far = Math.hypot(dx, dy, dz) || 1;
      if (far > radius * 2.4) continue;
      const facing = 0.55 + 0.45 * ((dx * nx + dy * ny + dz * nz) / far);
      light *= 1 - dark * facing * Math.exp(-((far / radius) ** 2) * 0.9);
    }
    light *= 0.9 + 0.1 * ny;
    const low = clamp(1 - (y + 0.4) / 1.1, 0, 1);
    const speckle = Math.abs(Math.sin(x * 91.7 + y * 57.3 + z * 73.1));
    const silt = low * low * 0.42 * (0.45 + 0.55 * speckle);
    colour.setXYZ(
      i,
      lerp(colour.getX(i), dust.r, silt) * light,
      lerp(colour.getY(i), dust.g, silt) * light,
      lerp(colour.getZ(i), dust.b, silt) * light,
    );
  }
}

export interface Skin {
  readonly geometry: BufferGeometry;
  /** Which stretches of it belong to which module. */
  readonly ranges: readonly Range[];
}
/** The same skin with only what is fitted in it. Shares everything but the order of its corners. */
function outfit({ geometry, ranges }: Skin, has: (item: string) => boolean): BufferGeometry {
  const worn_ = ranges.filter(
    ({ module, without }) => (!module || has(module)) && (!without || !has(without)),
  );
  const index = new Uint32Array(worn_.reduce((sum, { count }) => sum + count, 0));
  let next = 0;
  for (const { start, count } of worn_) for (let i = 0; i < count; i++) index[next++] = start + i;
  const made_ = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes))
    made_.setAttribute(name, attribute);
  made_.setIndex(new BufferAttribute(index, 1));
  return made_;
}

// ---------------------------------------------------------------------------------- The sphere

/** A place on the pressure sphere: degrees to the right, degrees up, and metres from its middle. */
const globe = (az: number, el: number, r = R): Triple => {
  const [a, e] = [rad(az), rad(el)];
  return [
    BALL[0] + r * Math.cos(e) * Math.cos(a),
    BALL[1] + r * Math.sin(e),
    r * Math.cos(e) * Math.sin(a),
  ];
};
/** A rounded opening in it: its middle, and half its size both ways, in degrees. */
interface Port {
  readonly el: number;
  readonly half: number;
  readonly wide: number;
  readonly square: number;
}
const WINDOW: Port = { el: 19, half: 34, wide: 62, square: 4.4 };
const CANOPY: Port = { el: 21, half: 47, wide: 78, square: 5 };
const LOWER: Port = { el: -56, half: 21, wide: 54, square: 3.4 };
/** Its outline, with what stands out of the sphere there. */
function outline(port: Port, count: number, r: number, grow = 0): { at: Triple; up: Triple }[] {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const power = 2 / port.square;
    const az = (port.wide + grow / Math.cos(rad(port.el))) * Math.sign(c) * Math.abs(c) ** power;
    const el = port.el + (port.half + grow) * Math.sign(s) * Math.abs(s) ** power;
    const at = globe(az, el, r);
    return { at, up: [at[0] - BALL[0], at[1] - BALL[1], at[2] - BALL[2]] as const };
  });
}
type Bearing = readonly [az: number, el: number];
/** Below nothing inside a port, and above it outside. */
const beyond = ({ el, half, wide, square }: Port, [az, e]: Bearing) =>
  Math.abs(az / wide) ** square + Math.abs((e - el) / half) ** square - 1;
/** Cuts one tile along the edge of a port, and keeps the part inside it or the part outside. */
function trim(tile: readonly Bearing[], port: Port, inside: boolean): Bearing[] {
  const sign = inside ? -1 : 1;
  const kept = (at: Bearing) => sign * beyond(port, at) > 0;
  return tile.flatMap((at, i) => {
    const next = tile[(i + 1) % tile.length] ?? at;
    if (kept(at) === kept(next)) return kept(at) ? [at] : [];
    let [low, high] = [0, 1];
    const between = (share: number): Bearing => [
      lerp(at[0], next[0], share),
      lerp(at[1], next[1], share),
    ];
    for (let step = 0; step < 14; step++) {
      const middle = (low + high) / 2;
      if (kept(between(middle)) === kept(at)) low = middle;
      else high = middle;
    }
    return kept(at) ? [at, between(low)] : [between(high)];
  });
}
/** Skins the sphere, less the ports that are open and only as far as the ports that it fills. */
function skin(
  f: Forge,
  r: number,
  ports: { readonly without?: readonly Port[]; readonly only?: Port },
  tint: (az: number, el: number) => number,
  inward = false,
  by = 7.5,
): void {
  for (let az = -180; az < 180; az += by)
    for (let el = -90; el < 90; el += by) {
      let tile: readonly Bearing[] = [
        [az, el],
        [az, el + by],
        [az + by, el + by],
        [az + by, el],
      ];
      if (ports.only) tile = trim(tile, ports.only, true);
      for (const port of ports.without ?? []) tile = trim(tile, port, false);
      const colour = tint(az + by / 2, el + by / 2);
      const corners = tile.map((at) => globe(...at, r));
      if (inward) corners.reverse();
      const [first] = corners;
      for (let i = 1; i + 1 < corners.length; i++) {
        const [p, q] = [corners[i], corners[i + 1]];
        if (first && p && q) f.quad(first, p, q, q, [colour]);
      }
    }
}

function sphere(): Forge {
  const f = new Forge(0);
  skin(f, R, { without: [CANOPY, LOWER] }, (az, el) =>
    el < -78 ? deep : Math.abs(az) > 112 ? slate : el < -30 && Math.abs(az) > 62 ? slate : ivory,
  );
  // Plates bolted over the pressure hull: cheeks, a chin and a collar behind.
  for (const side of [-1, 1]) {
    plate(
      f,
      (u, v) => globe(side * lerp(84, 128, u), lerp(-34, 50, v) - 8 * (u - 0.5) ** 2, R + 0.05),
      BALL,
      [5, 8],
      (_u, v) => (v < 0.16 ? accent : ivory),
      { thick: 0.045, seams: { v: [0.2, 0.62] } },
    );
    plate(
      f,
      (u, v) => globe(side * lerp(61, 92, u), lerp(-66, -33, v), R + 0.045),
      BALL,
      [5, 5],
      () => ivory,
      { thick: 0.04, seams: { u: [0.72] } },
    );
  }
  // The band between the two windows carries a lamp to see the feet by.
  plate(
    f,
    (u, v) => globe(lerp(-44, 44, u), lerp(-37, -28, v), R + 0.06),
    BALL,
    [9, 2],
    (u) => (Math.abs(u - 0.5) < 0.13 ? seal : slate),
    { thick: 0.05 },
  );
  // The lower window, set deep in its own ring.
  const ring = outline(LOWER, 44, R);
  sweep(
    f,
    ring,
    [
      [0.085, -0.02, ivory],
      [0.075, 0.05, pale],
      [0.045, 0.066, seal],
      [0.0, 0.066, seal],
      [-0.02, 0.05, slate],
      [-0.035, -0.09, slate],
    ],
    true,
  );
  for (const [i, { at, up }] of outline(LOWER, 18, R + 0.064, 1.5).entries())
    if (i % 1 === 0) stud(f, towards(at, [at[0] + up[0], at[1] + up[1], at[2] + up[2]]), 0.016);
  // The seat that the canopy shuts against, with a rubber lip.
  sweep(
    f,
    outline(CANOPY, 64, R),
    [
      [0.1, -0.02, slate],
      [0.085, 0.035, steel],
      [0.03, 0.035, seal],
      [0.012, 0.05, seal],
      [-0.014, 0.02, seal],
      [-0.014, -0.1, deep],
    ],
    true,
  );
  return f;
}

function canopy(): Forge {
  const f = new Forge(0);
  skin(f, R + 0.012, { only: CANOPY, without: [WINDOW] }, (_az, el) => (el < -12 ? slate : ivory));
  // A deep frame round the glass: a pale rounded lip, a dark throat, and its bolts.
  sweep(
    f,
    outline(WINDOW, 72, R),
    [
      [0.105, 0, ivory],
      [0.098, 0.07, pale],
      [0.066, 0.094, ivory],
      [0.034, 0.094, seal],
      [0.002, 0.084, seal],
      [-0.03, 0.03, slate],
      [-0.034, -0.11, slate],
    ],
    true,
  );
  for (const { at, up } of outline(WINDOW, 30, R + 0.09, 1.1))
    stud(f, towards(at, [at[0] + up[0], at[1] + up[1], at[2] + up[2]]), 0.017);
  // Two ribs in front of the glass.
  for (const side of [-1, 1]) {
    const line = Array.from({ length: 13 }, (_, i) => {
      const el = lerp(-12, 50, i / 12);
      const at = globe(side * (31 - 0.06 * (el - 19)), el, R + 0.02);
      return { at, up: [at[0] - BALL[0], at[1] - BALL[1], at[2]] as const };
    });
    sweep(
      f,
      line,
      [
        [0.03, -0.03, seal],
        [0.026, 0.03, slate],
        [0.012, 0.05, slate],
        [-0.012, 0.05, slate],
        [-0.026, 0.03, seal],
        [-0.03, -0.03, seal],
      ],
      false,
    );
  }
  // A heavy brow over it, like the peak of a cap, in two layers.
  plate(
    f,
    (u, v) => {
      const az = lerp(-66, 66, u);
      const reach = Math.cos(rad(az * 0.9)) * 0.27 * v ** 1.5;
      const [x, y, z] = globe(az, lerp(74, 47 + 2 * Math.cos(rad(az)), v), R + 0.09 + 0.05 * v);
      return [x + reach, y + 0.03 * v, z];
    },
    BALL,
    [14, 7],
    (u, v) => (v > 0.88 ? accent : Math.abs(u - 0.5) > 0.4 && v < 0.5 ? slate : ivory),
    { thick: 0.06, bevel: 0.018, seams: { u: [0.2, 0.8], v: [0.3] } },
  );
  plate(
    f,
    (u, v) => {
      const [x, y, z] = globe(lerp(-24, 24, u), lerp(88, 58, v), R + 0.15 + 0.02 * v);
      return [x + 0.1 * v ** 2, y, z];
    },
    BALL,
    [6, 5],
    (_u, v) => (v < 0.24 ? slate : pale),
    { thick: 0.05, seams: { v: [0.28] } },
  );
  // Handles beside the frame, to pull it open by.
  for (const side of [-1, 1]) {
    const [a, b] = [globe(side * 72, 34, R + 0.04), globe(side * 73, 6, R + 0.04)];
    const [c, d] = [globe(side * 73, 31, R + 0.13), globe(side * 74, 9, R + 0.13)];
    rail(f, accent, [a, c, d, b], 0.018);
    // The two arms that it swings by, bent over the top of the dome and back to the hinge.
    const over = (x: number, lift: number): [number, number] => [
      x,
      BALL[1] + lift + Math.sqrt((R + 0.02) ** 2 - (x - BALL[0]) ** 2 - 0.42 ** 2),
    ];
    const [upper_, lower_] = [0.09, -0.02].map((lift) =>
      [0.62, 0.45, 0.25, 0.05, -0.18].map((x) => over(x, lift)),
    );
    slab(
      f,
      slate,
      [
        ...(upper_ ?? []),
        [-0.4, HINGE[1] + 0.09],
        [-0.5, HINGE[1] + 0.04],
        [-0.5, HINGE[1] - 0.05],
        [-0.36, HINGE[1] - 0.07],
        ...(lower_ ?? []).reverse(),
      ],
      0.09,
      moved([0, 0, side * 0.42]),
      { bevel: 0.014 },
    );
    for (const x of [0.5, 0.1])
      stud(f, moved([x, over(x, 0.088)[1], side * 0.42], [0, 0, -(x - BALL[0]) * 0.9]), 0.02);
  }
  for (const z of [-0.78, 0.78])
    block(f, slate, [0.12, 0.16, 0.1], [0.4, 3.88, z], [Math.sign(z) * 0.7, 0, -0.2], 0.014);
  // Warning stripes along the edge that shuts, where fingers might be.
  hazard(f, 14, (u, v) => globe(lerp(-34, 34, u), lerp(-22.5, -19, v), R + 0.02));
  return new Forge(0).graft(f, ([x, y, z]) => [x - HINGE[0], y - HINGE[1], z - HINGE[2]]);
}

/** Panes of one port as a smooth dome, a little inside the frame. */
function dome(port: Port, r: number, away: Triple): BufferGeometry {
  const [rows, columns] = [18, 28];
  const positions: number[] = [];
  const normals: number[] = [];
  const at = (i: number, j: number): Triple => {
    const [u, v] = [(i / columns) * 2 - 1, (j / rows) * 2 - 1];
    // A square sheet drawn in to the rounded outline.
    const grow = (Math.abs(u) ** port.square + Math.abs(v) ** port.square) ** (1 / port.square);
    const far = Math.max(Math.abs(u), Math.abs(v)) / (grow || 1);
    return globe(u * far * port.wide, port.el + v * far * port.half, r);
  };
  const put = (p: Triple) => {
    positions.push(p[0] - away[0], p[1] - away[1], p[2] - away[2]);
    const n = new Vector3(p[0] - BALL[0], p[1] - BALL[1], p[2] - BALL[2]).normalize();
    normals.push(n.x, n.y, n.z);
  };
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const [a, b, c, d] = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)];
      for (const p of [a, b, c, a, c, d]) put(p);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  return geometry;
}

// ---------------------------------------------------------------------------- Body and shoulders

/** The dark frame that holds the sphere from behind, and the shoulders out to its sides. */
function carriage(): Forge {
  const f = new Forge(0);
  // A keel down the back and under the sphere to the waist.
  for (const z of [-0.3, 0.3])
    slab(
      f,
      deep,
      [
        [-1.28, 3.86],
        [-0.86, 3.96],
        [-0.78, 3.4],
        [-0.72, 2.72],
        [-0.5, 2.36],
        [0.1, 2.14],
        [0.06, 2.02],
        [-0.72, 2.02],
        [-1.12, 2.44],
        [-1.3, 3.0],
      ],
      0.13,
      moved([0, 0, z]),
    );
  block(f, slate, [0.2, 1.3, 0.5], [-1.0, 3.2, 0]);
  // The yoke across the shoulders, seen from above it reaches round the sphere on both sides.
  for (const [y, tall] of [
    [3.5, 0.16],
    [3.18, 0.14],
  ] as const)
    for (const side of [-1, 1])
      slab(
        f,
        deep,
        [
          [-1.24, 0.0],
          [-1.24, 0.62],
          [-0.82, 1.18],
          [-0.3, 1.36],
          [0.3, 1.34],
          [0.36, 1.18],
          [0.02, 1.13],
          [-0.5, 0.96],
          [-0.86, 0.6],
          [-0.96, 0.0],
        ],
        tall,
        ([x, z, t]) => [x, y + t, z * side],
      );
  for (const side of [-1, 1]) {
    // Between the two halves of the yoke: struts, and the bearing that carries the arm.
    for (const x of [-0.62, -0.2, 0.2]) {
      const z = x < -0.5 ? 1.02 : 1.24;
      rod(f, steel, [x, 3.2, side * z], [x + 0.12, 3.5, side * z], 0.035);
    }
    drum(f, [-0.02, FRAME.shoulder, side * 1.3], 0.3, 0.2, { body: slate, cap: deep, ring: steel });
    // Ivory covers over the top of it.
    plate(
      f,
      (u, v) => {
        const a = lerp(0, 1, u);
        const z = lerp(0.62, 1.3, a ** 0.8);
        return [
          lerp(-1.2, -0.2, u) + 0.44 * v + 0.12 * u * v,
          3.62 + 0.13 * Math.sin(Math.PI * clamp(v * 0.9 + 0.08, 0, 1)) + 0.05 * u,
          side * (z - 0.22 * v * (1 - u)),
        ];
      },
      [-0.4, 3.2, side * 0.9],
      [6, 6],
      (u, v) => (v > 0.86 && u > 0.3 ? accent : ivory),
      { thick: 0.045, seams: { u: [0.62] } },
    );
  }
  // The waist: half of the slewing ring that the hips turn in.
  turned(
    f,
    [
      [0, 2.0, seal],
      [0.46, 2.0, seal],
      [0.5, 2.03, steel],
      [0.5, 2.12, deep],
      [0.44, 2.18, deep],
      [0, 2.18, deep],
    ],
    30,
    moved([-0.26, 0, 0]),
  );
  // Hoses that go in under the collar.
  for (const side of [-1, 1]) {
    hose(
      f,
      [
        [-0.9, 2.66, side * 0.38],
        [-0.95, 2.4, side * 0.6],
        [-0.6, 2.3, side * 0.72],
        [-0.44, 2.6, side * 0.72],
        [-0.5, 3.12, side * 0.94],
      ],
      0.045,
      (row) => (row % 2 ? seal : deep),
      { rows: 28, rib: 0.008 },
    );
    hose(
      f,
      [
        [-1.02, 3.7, side * 0.36],
        [-0.86, 3.92, side * 0.62],
        [-0.4, 3.86, side * 1.0],
        [-0.1, 3.72, side * 1.26],
      ],
      0.032,
      () => accent,
      { rows: 20 },
    );
  }
  // A lamp cluster under the window, and a hook to be lifted by.
  for (const side of [-1, 1]) {
    const at = globe(side * 9, -32.5, R + 0.05);
    turned(
      f,
      [
        [0.07, 0, seal],
        [0.078, 0.06, steel],
        [0.066, 0.075, seal],
        [0.05, 0.05, seal],
      ],
      12,
      towards(at, globe(side * 9, -36, R + 0.4)),
    );
  }
  hose(
    f,
    [
      [-0.72, 4.14, 0.1],
      [-0.72, 4.3, 0.09],
      [-0.72, 4.36, 0],
      [-0.72, 4.3, -0.09],
      [-0.72, 4.14, -0.1],
    ],
    0.032,
    () => accent,
    { rows: 14, sides: 8 },
  );
  block(f, slate, [0.4, 0.2, 0.7], [-0.76, 4.06, 0], [0, 0, 0.1]);
  // The hinge of the canopy.
  for (const z of [-0.42, 0.42])
    drum(f, [HINGE[0], HINGE[1], z], 0.1, 0.16, { body: steel, cap: accent });
  // What the two gas springs of the canopy push against.
  for (const z of [-0.78, 0.78])
    block(f, slate, [0.13, 0.2, 0.1], [-0.3, 3.86, z], [Math.sign(z) * 0.7, 0, 0.3], 0.014);
  for (const z of [-0.42, 0.42])
    block(
      f,
      deep,
      [0.34, 0.12, 0.09],
      [HINGE[0] - 0.16, HINGE[1] - 0.06, z + 0.13 * Math.sign(z)],
      [0, 0, 0.3],
    );
  return f;
}

/** Everything it wears on its back. */
function pack(): Forge {
  const f = new Forge(0);
  // The cell stands in the middle, in a case with fins to cool it.
  slab(
    f,
    deep,
    [
      [-1.0, 2.86],
      [-1.0, 4.0],
      [-1.42, 4.0],
      [-1.6, 3.8],
      [-1.6, 3.0],
      [-1.46, 2.86],
    ],
    0.86,
    same,
    { bevel: 0.03 },
  );
  for (let i = 0; i < 9; i++)
    block(
      f,
      i % 2 ? steel : slate,
      [0.13, 0.54, 0.016],
      [-1.61, 3.44, (i - 4) * 0.036],
      [0, 0, 0],
      0.004,
    );
  for (const y of [3.12, 3.76])
    block(f, slate, [0.16, 0.07, 0.42], [-1.61, y, 0], [0, 0, 0], 0.012);
  block(f, ivory, [0.1, 0.2, 0.4], [-1.615, 2.97, 0], [0, 0, 0], 0.02);
  block(f, slate, [0.5, 0.05, 0.76], [-1.3, 3.995, 0], [0, 0, 0], 0.02);
  for (const z of [-0.27, 0.27])
    block(f, seal, [0.27, 0.03, 0.21], [-1.33, 4.015, z], [0, 0, 0], 0.01);
  // A mark so that whoever walks behind knows which one it is.
  stencil(f, '07', 0.12, slate, moved([-1.67, 2.97, 0], [0, -Math.PI / 2, 0]));
  for (const side of [-1, 1]) {
    // A rounded shell wraps each side of it, from the shoulder to the fins.
    const line = new CatmullRomCurve3(
      (
        [
          [-1.0, 0.5],
          [-1.34, 0.56],
          [-1.6, 0.48],
          [-1.7, 0.32],
          [-1.7, 0.21],
        ] as const
      ).map(([x, z]) => new Vector3(x, 0, z)),
    );
    plate(
      f,
      (u, v) => {
        const { x, z } = line.getPoint(u);
        const draw =
          1 - 0.2 * clamp((v - 0.8) / 0.2, 0, 1) ** 2 - 0.1 * clamp((0.2 - v) / 0.2, 0, 1) ** 2;
        return [-1.0 + (x + 1.0) * draw, lerp(2.82, 4.05, v), side * z * (0.4 + 0.6 * draw)];
      },
      [-1.2, 3.4, side * 0.2],
      [9, 9],
      (u, v) => (v < 0.13 ? accent : u > 0.86 ? slate : ivory),
      { thick: 0.045, bevel: 0.018, seams: { v: [0.16, 0.74], u: [0.42] } },
    );
    for (const y of [3.3, 3.62])
      block(f, seal, [0.16, 0.02, 0.02], [-1.3, y, side * 0.565], [0, 0, 0], 0.004);
    // A stub wing with a trunnion for each nacelle.
    slab(
      f,
      slate,
      [
        [-1.2, 3.8],
        [-1.2, 4.0],
        [-1.04, 4.1],
        [-0.88, 4.02],
        [-0.86, 3.84],
      ],
      0.16,
      moved([0, 0, side * 0.52]),
      { bevel: 0.03 },
    );
    drum(f, [-1.04, 3.98, side * 0.58], 0.13, 0.12, { body: steel, cap: accent });
    // The ladder on the left goes up to the hatch, and the right side has a rail to hold on to.
    const [top, foot] = side < 0 ? [3.36, 2.42] : [3.3, 2.94];
    for (const x of [-0.86, -1.12])
      rail(
        f,
        slate,
        [
          [x, foot, side * 0.6],
          [x, foot + 0.04, side * 0.9],
          [x, top, side * 0.92],
          [x, top + 0.05, side * 0.6],
        ],
        0.018,
        6,
      );
    if (side < 0)
      for (let i = 0; i < 4; i++)
        rod(f, accent, [-0.86, 2.52 + i * 0.26, -0.91], [-1.12, 2.52 + i * 0.26, -0.91], 0.017, 7);
    // The cradle that the ballast hangs in.
    block(f, deep, [0.3, 0.76, 0.05], [-1.16, 2.86, side * 0.56], [0, 0, 0], 0.012);
    for (const y of [2.5, 3.22])
      block(f, slate, [0.3, 0.05, 0.24], [-1.16, y, side * 0.66], [0, 0, 0], 0.012);
  }
  // Two bottles of air lie across it, above the basket.
  for (const [i, y] of [2.7, 2.7].entries())
    turned(
      f,
      [
        [0, -0.4, steel],
        [0.05, -0.4, cloth],
        [0.09, -0.33, cloth],
        [0.09, 0.05, accent],
        [0.09, 0.12, cloth],
        [0.09, 0.3, cloth],
        [0.045, 0.37, steel],
        [0.03, 0.42, steel],
        [0, 0.42, steel],
      ],
      14,
      moved([-1.28 - i * 0.2, y, 0], [(i ? -1 : 1) * (Math.PI / 2), 0, 0]),
    );
  for (const z of [-0.24, 0.24])
    block(f, seal, [0.44, 0.215, 0.05], [-1.38, 2.71, z], [0, 0, 0], 0.03);
  return f;
}
/** Four pigs of lead on each side, under a strap that lets go of them all at once. */
function pigs(): Forge {
  const f = new Forge(0);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++)
      block(
        f,
        i % 2 ? 0x5d696f : 0x525d63,
        [0.25, 0.145, 0.17],
        [-1.16, 2.61 + i * 0.16, side * 0.675],
        [0, 0, 0],
        0.03,
      );
    block(f, accent, [0.05, 0.7, 0.025], [-1.16, 2.86, side * 0.77], [0, 0, 0], 0.008);
    block(f, steel, [0.09, 0.09, 0.03], [-1.16, 2.92, side * 0.78], [0, 0, 0], 0.01);
  }
  return f;
}

function mast(): Forge {
  const f = new Forge(0);
  turned(
    f,
    [
      [0.05, -0.16, seal],
      [0.045, 0, steel],
      [0.03, 0.08, seal],
      [0.012, 0.12, steel],
      [0.006, 1.0, steel],
      [0.016, 1.0, accent],
      [0.016, 1.05, accent],
      [0, 1.06, accent],
    ],
    8,
  );
  return f;
}

/** The lamps either side of the sphere, on arms, looking wherever the pilot does. */
function lampPod(): Forge {
  const f = new Forge(0);
  const face = moved([0, 0, 0], [0, 0, -Math.PI / 2]);
  turned(
    f,
    [
      [0, -0.2, deep],
      [0.08, -0.2, deep],
      [0.13, -0.13, ivory],
      [0.175, -0.02, ivory],
      [0.185, 0.08, pale],
      [0.195, 0.09, accent],
      [0.195, 0.13, accent],
      [0.172, 0.14, seal],
      [0.15, 0.07, seal],
      [0, 0.05, seal],
    ],
    19,
    face,
  );
  for (let i = 0; i < 5; i++)
    block(f, seal, [0.012, 0.22, 0.03], [-0.15 - i * 0.022, 0, 0], [0, 0, 0], 0.004);
  // A little cage over the glass.
  for (const z of [-0.06, 0.06])
    rail(
      f,
      steel,
      [
        [0.13, 0.17, z],
        [0.19, 0.08, z],
        [0.19, -0.08, z],
        [0.13, -0.17, z],
      ],
      0.008,
      6,
    );
  return f;
}
function lampArms(): Forge {
  const f = new Forge(0);
  for (const z of [-0.2, 0.2]) block(f, slate, [0.09, 0.2, 0.035], [0, 0, z], [0, 0, 0], 0.01);
  block(f, slate, [0.1, 0.05, 0.44], [0, -0.21, 0], [0, 0, 0], 0.012);
  drum(f, [0, 0, 0], 0.05, 0.5, { body: steel, cap: accent });
  rod(f, deep, [0, -0.21, 0], [-0.16, -0.4, 0.08], 0.045, 10);
  return f;
}

// ------------------------------------------------------------------------------------- Legs

function pelvis(): Forge {
  const f = new Forge(0);
  // The lower half of the ring, with teeth that the waist motor runs on.
  const ring = moved([-0.26, -0.32, 0]);
  turned(
    f,
    [
      [0, -0.2, seal],
      [0.36, -0.2, deep],
      [0.47, -0.12, slate],
      [0.47, -0.05, steel],
      [0.43, -0.03, seal],
      [0.43, 0, seal],
      [0, 0, seal],
    ],
    24,
    ring,
  );
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU;
    block(
      f,
      steel,
      [0.03, 0.05, 0.045],
      ring([0.475 * Math.cos(a), -0.085, 0.475 * Math.sin(a)]),
      [0, -a, 0],
      0.006,
    );
  }
  slab(
    f,
    deep,
    [
      [-0.62, -0.42],
      [-0.5, -0.6],
      [0.06, -0.62],
      [0.2, -0.5],
      [0.16, -0.38],
      [-0.62, -0.36],
    ],
    0.78,
  );
  for (const side of [-1, 1]) {
    // Out and up to the hips on both sides.
    slab(
      f,
      slate,
      [
        [0.2, -0.6],
        [0.5, -0.46],
        [0.68, -0.18],
        [0.66, 0.16],
        [0.5, 0.16],
        [0.42, -0.16],
        [0.2, -0.36],
      ],
      0.34,
      moved([-0.08, 0, 0], side > 0 ? [0, -Math.PI / 2, 0] : [0, Math.PI / 2, 0]),
      { bevel: 0.03 },
    );
    rod(f, steel, [0, 0, side * 0.46], [0, 0, side * 0.72], 0.14, 18);
    drum(f, [0, 0, side * 0.56], 0.22, 0.14, { body: deep, cap: slate });
    // Where the rams of the hips are pinned.
    block(f, slate, [0.14, 0.14, 0.12], [-0.42, -0.3, side * 0.62], [0, 0, 0.3]);
    drum(f, [-0.46, -0.3, side * 0.64], 0.055, 0.2, { body: steel, cap: accent });
  }
  // A guard in front, and a bull ring to be towed by.
  plate(
    f,
    (u, v) => [
      0.24 + 0.07 * Math.cos((u - 0.5) * 2.4) - 0.12 * v,
      lerp(-0.3, -0.68, v),
      lerp(-0.27, 0.27, u) * (1 - 0.35 * v),
    ],
    [-0.2, -0.5, 0],
    [6, 5],
    (_u, v) => (v > 0.8 ? accent : ivory),
    { thick: 0.04, seams: { v: [0.74] } },
  );
  hose(
    f,
    [
      [0.2, -0.62, 0.07],
      [0.3, -0.68, 0.06],
      [0.33, -0.74, 0],
      [0.3, -0.68, -0.06],
      [0.2, -0.62, -0.07],
    ],
    0.022,
    () => steel,
    { rows: 12, sides: 7 },
  );
  // Behind: a tail plate over the pumps.
  plate(
    f,
    (u, v) => [
      -0.66 - 0.1 * Math.sin(Math.PI * u) - 0.05 * v,
      lerp(-0.12, -0.62, v),
      lerp(-0.4, 0.4, u) * (1 - 0.22 * v),
    ],
    [-0.2, -0.4, 0],
    [6, 5],
    (_u, v) => (v < 0.2 ? slate : ivory),
    { thick: 0.045, seams: { u: [0.3, 0.7] } },
  );
  for (const side of [-1, 1])
    turned(
      f,
      [
        [0, 0, seal],
        [0.055, 0, slate],
        [0.055, 0.13, steel],
        [0.04, 0.14, seal],
        [0, 0.1, seal],
      ],
      12,
      moved([-0.7, -0.6, side * 0.2], [0, 0, 1.9]),
    );
  return f;
}

/** A thigh, from the hip at its origin down to the knee. */
function thighPart(): Forge {
  const f = new Forge(0);
  drum(f, [0, 0, 0], 0.27, 0.34, { body: slate, cap: deep, ring: steel });
  slab(
    f,
    deep,
    [
      [-0.2, 0.08],
      [0.2, 0.08],
      [0.25, -0.3],
      [0.16, -1.0],
      [0.12, -1.2],
      [-0.12, -1.2],
      [-0.16, -0.95],
      [-0.25, -0.35],
    ],
    0.24,
  );
  for (const [y, r] of [
    [-0.42, 0.1],
    [-0.66, 0.075],
  ] as const)
    for (const side of [-1, 1])
      turned(
        f,
        [
          [r, 0, steel],
          [r * 0.86, 0.012, seal],
          [0, 0.004, seal],
        ],
        12,
        moved([-0.02, y, side * 0.121], [(side * Math.PI) / 2, 0, 0]),
      );
  // Its armour: a great curved guard in front and outside, over a darker one behind.
  sleeve(
    f,
    [
      { y: 0.03, front: 0.3, back: 0.24, out: 0.3, in: 0.2, square: 2.6 },
      { y: -0.2, front: 0.42, back: 0.3, out: 0.38, in: 0.24, square: 2.8 },
      { y: -0.58, front: 0.39, back: 0.28, out: 0.36, in: 0.23, square: 2.8 },
      { y: -0.92, front: 0.27, back: 0.22, out: 0.28, in: 0.19, square: 2.6 },
    ],
    // It is cut away at the top inside, where the sphere sits when the knee comes up.
    (v) => lerp(4, -46, clamp(v * 1.7, 0, 1) ** 0.7),
    (v) => 118 - 26 * v,
    [11, 10],
    (u, v) => (v > 0.9 ? accent : u > 0.86 ? slate : ivory),
    { thick: 0.05, bevel: 0.018, seams: { u: [0.5], v: [0.17, 0.86] } },
  );
  sleeve(
    f,
    [
      { y: -0.22, front: 0.3, back: 0.3, out: 0.32, in: 0.22 },
      { y: -0.6, front: 0.3, back: 0.29, out: 0.32, in: 0.21 },
      { y: -0.84, front: 0.24, back: 0.24, out: 0.26, in: 0.18 },
    ],
    112,
    168,
    [4, 6],
    () => slate,
    { thick: 0.035 },
  );
  // A tread along the top of it: with one knee down, this is the step up to the canopy.
  for (let i = 0; i < 5; i++)
    block(
      f,
      seal,
      [0.035, 0.05, 0.3],
      [0.418 - 0.012 * Math.abs(i - 1.5) ** 1.6, -0.3 - i * 0.095, 0.05],
      [0, 0, 0.05 - i * 0.05],
      0.01,
    );
  for (const z of [-0.13, 0.23])
    block(f, accent, [0.03, 0.47, 0.025], [0.41, -0.49, z], [0, 0, -0.07], 0.008);
  // The pins of the rams.
  drum(f, [-0.2, -0.72, 0], 0.06, 0.34, { body: steel, cap: accent });
  drum(f, [-0.22, -0.3, 0], 0.055, 0.32, { body: steel, cap: seal });
  // A clip of tools on the outside.
  block(f, seal, [0.1, 0.26, 0.05], [-0.12, -0.45, 0.32], [0, 0, 0.06], 0.012);
  rod(f, steel, [-0.13, -0.3, 0.355], [-0.11, -0.62, 0.355], 0.014, 7);
  rod(f, accent, [-0.13, -0.26, 0.355], [-0.128, -0.36, 0.355], 0.022, 8);
  return f;
}

/** The cap of the knee. It turns half as far as the shin does, so it always covers the joint. */
function kneePart(): Forge {
  const f = new Forge(0);
  const dish = (u: number, v: number, r: number): Triple => {
    const [a, e] = [lerp(-62, 62, u), lerp(56, -58, v)];
    return [
      r * Math.cos(rad(e)) * Math.cos(rad(a)),
      r * Math.sin(rad(e)) * 1.06,
      r * Math.cos(rad(e)) * Math.sin(rad(a)) * 0.95,
    ];
  };
  plate(
    f,
    (u, v) => dish(u, v, 0.37 + 0.02 * Math.sin(Math.PI * u)),
    [0, 0, 0],
    [8, 8],
    (_u, v) => (v < 0.17 || v > 0.9 ? accent : ivory),
    { thick: 0.05, bevel: 0.018, seams: { v: [0.24] } },
  );
  // What it kneels on.
  plate(
    f,
    (u, v) => dish(lerp(0.2, 0.8, u), lerp(0.44, 0.94, v), 0.405),
    [0, 0, 0],
    [5, 5],
    () => seal,
    { thick: 0.04, bevel: 0.02, seams: { v: [0.33, 0.66] }, seam: deep },
  );
  for (const side of [-1, 1])
    slab(
      f,
      slate,
      [
        [-0.09, -0.05],
        [-0.05, -0.09],
        [0.05, -0.09],
        [0.2, -0.13],
        [0.27, -0.08],
        [0.27, 0.08],
        [0.2, 0.13],
        [0.05, 0.09],
        [-0.05, 0.09],
        [-0.09, 0.05],
      ],
      0.035,
      moved([0, 0, side * 0.3]),
      { bevel: 0.01 },
    );
  return f;
}

function shinPart(): Forge {
  const f = new Forge(0);
  drum(f, [0, 0, 0], 0.22, 0.52, { body: steel, cap: accent, ring: deep });
  slab(
    f,
    deep,
    [
      [-0.16, 0.06],
      [0.14, 0.06],
      [0.2, -0.3],
      [0.17, -0.9],
      [0.09, -1.18],
      [-0.12, -1.18],
      [-0.2, -0.8],
      [-0.24, -0.28],
    ],
    0.24,
  );
  // A shell that widens to the ankle like the leg of a diver's boot.
  const bell: readonly Girth[] = [
    { y: -0.2, front: 0.24, back: 0.2, out: 0.27, in: 0.23, square: 2.5 },
    { y: -0.42, front: 0.37, back: 0.27, out: 0.36, in: 0.31, square: 2.6 },
    { y: -0.7, front: 0.4, back: 0.32, out: 0.39, in: 0.33, square: 2.7 },
    { y: -0.94, front: 0.39, back: 0.36, out: 0.42, in: 0.36, square: 2.8 },
    { y: -1.06, front: 0.4, back: 0.38, out: 0.44, in: 0.38, square: 2.8 },
  ];
  sleeve(
    f,
    bell,
    (v) => -112 - 14 * v,
    (v) => 112 + 14 * v,
    [20, 12],
    (u, v) => (v > 0.91 ? accent : v > 0.72 ? slate : Math.abs(u - 0.5) < 0.065 ? pale : ivory),
    { thick: 0.05, bevel: 0.018, seams: { u: [0.22, 0.435, 0.565, 0.78], v: [0.7] } },
  );
  // The calf: a darker plate that ends above the rams, with slots to breathe by.
  sleeve(
    f,
    bell.slice(0, 4).map((girth) => ({
      ...girth,
      back: girth.back - 0.03,
      out: girth.out - 0.04,
      in: girth.in - 0.04,
    })),
    132,
    228,
    [6, 7],
    () => slate,
    { thick: 0.03 },
  );
  for (let i = 0; i < 4; i++)
    block(
      f,
      seal,
      [0.05, 0.022, 0.2],
      [-0.27 - i * 0.012, -0.42 - i * 0.06, 0],
      [0, 0, 0.5],
      0.006,
    );
  // Louvres let into its outer side.
  block(f, seal, [0.26, 0.2, 0.03], [0.02, -0.55, 0.365], [0, 0.0, 0], 0.01);
  for (let i = 0; i < 4; i++)
    block(
      f,
      i === 3 ? accent : slate,
      [0.22, 0.022, 0.03],
      [0.02, -0.49 - i * 0.042, 0.385],
      [0.6, 0, 0],
      0.005,
    );
  // Rungs to climb up by, and a rubbing strake along the bottom.
  for (const y of [-0.34, -0.78])
    rail(
      f,
      accent,
      [
        [-0.12, y, 0.33],
        [-0.12, y, 0.47],
        [0.12, y, 0.47],
        [0.12, y, 0.33],
      ],
      0.015,
    );
  drum(f, [-0.22, -0.3, 0], 0.055, 0.36, { body: steel, cap: seal });
  drum(f, [-0.3, -0.46, 0], 0.05, 0.42, { body: steel, cap: accent });
  drum(f, [0, -1.15, 0], 0.13, 0.3, { body: steel, cap: slate });
  return f;
}

/** The boot, round the ankle at its origin. Its sole lies `ankle` below. */
function footPart(): Forge {
  const f = new Forge(0);
  const floor = -ankle;
  drum(f, [0, 0, 0], 0.16, 0.42, { body: steel, cap: accent, ring: deep });
  slab(
    f,
    deep,
    [
      [-0.44, floor + 0.09],
      [-0.46, floor + 0.24],
      [-0.24, -0.04],
      [-0.06, 0.05],
      [0.12, 0.04],
      [0.5, floor + 0.22],
      [0.54, floor + 0.09],
    ],
    0.5,
    same,
    { bevel: 0.03 },
  );
  for (const side of [-1, 1])
    slab(
      f,
      slate,
      [
        [-0.2, -0.12],
        [-0.12, 0.12],
        [0.1, 0.12],
        [0.26, -0.14],
      ],
      0.07,
      moved([0, 0, side * 0.24]),
      { bevel: 0.02 },
    );
  // A thick rubber sole with a tread, cut away in the middle.
  for (const [x, long, wide] of [
    [-0.26, 0.38, 0.62],
    [0.27, 0.46, 0.78],
  ] as const) {
    block(f, seal, [long, 0.1, wide], [x, floor + 0.05, 0], [0, 0, 0], 0.035);
    for (let i = 0; i < 4; i++)
      block(
        f,
        deep,
        [0.05, 0.035, wide + 0.02],
        [x - long / 2 + ((i + 0.5) * long) / 4, floor + 0.045, 0],
        [0, 0, 0],
        0.012,
      );
  }
  // Over the instep.
  plate(
    f,
    (u, v) => {
      const a = lerp(-1, 1, u);
      const [x, y] = [lerp(0.08, 0.56, v), lerp(0.02, floor + 0.27, v ** 0.8)];
      return [
        x + 0.05 * (1 - a * a),
        y - (0.12 + 0.05 * v) * Math.abs(a) ** 2.6,
        a * lerp(0.3, 0.42, v),
      ];
    },
    [0.2, floor, 0],
    [10, 7],
    (u, v) => (v > 0.86 ? accent : Math.abs(u - 0.5) < 0.1 && v < 0.72 ? slate : ivory),
    { thick: 0.05, bevel: 0.018, seams: { v: [0.8] } },
  );
  // Round the heel, and a spur under it to stop it slipping back.
  plate(
    f,
    (u, v) => {
      const a = lerp(-100, 100, u);
      return [
        -0.2 - 0.3 * Math.cos(rad(a)) - 0.05 * v,
        lerp(-0.1, floor + 0.12, v),
        (0.32 + 0.03 * v) * Math.sin(rad(a)),
      ];
    },
    (_u, v) => [-0.2, lerp(-0.1, floor + 0.12, v), 0],
    [10, 5],
    (_u, v) => (v > 0.76 ? slate : ivory),
    { thick: 0.045, bevel: 0.016, seams: { v: [0.72] } },
  );
  for (const z of [-0.17, 0.17])
    slab(
      f,
      steel,
      [
        [-0.44, floor + 0.16],
        [-0.62, floor + 0.05],
        [-0.66, floor],
        [-0.5, floor + 0.02],
        [-0.42, floor + 0.06],
      ],
      0.08,
      moved([0, 0, z]),
    );
  // The bar that the toes turn on, and the pins of the calf's rams.
  drum(f, [ball, floor + TOE, 0], 0.075, 0.9, { body: steel, cap: accent });
  drum(f, [-0.36, floor + 0.26, 0], 0.05, 0.4, { body: steel, cap: accent });
  return f;
}
/** One toe, from its hinge forward. */
function toe(splay: number, long: number): Forge {
  const f = new Forge(0);
  const move = moved([0, 0, 0], [0, -splay, 0]);
  const floor = -TOE;
  slab(
    f,
    deep,
    [
      [-0.09, 0.06],
      [0.1, 0.09],
      [long * 0.72, 0.03],
      [long, floor + 0.05],
      [long, floor + 0.02],
      [-0.06, floor + 0.05],
    ],
    0.2,
    move,
    { bevel: 0.02 },
  );
  slab(
    f,
    seal,
    [
      [-0.08, floor],
      [long * 0.9, floor],
      [long * 0.96, floor + 0.05],
      [-0.09, floor + 0.05],
    ],
    0.24,
    move,
    { bevel: 0.015 },
  );
  // Its nail, of bare steel.
  slab(
    f,
    bright,
    [
      [long * 0.72, 0.045],
      [long * 0.98, -0.02],
      [long + 0.12, floor + 0.01],
      [long * 0.98, floor + 0.0],
      [long * 0.8, floor + 0.05],
    ],
    0.13,
    move,
    { bevel: 0.02 },
  );
  plate(
    f,
    (u, v) =>
      move([
        lerp(-0.05, long * 0.74, v),
        0.115 - 0.075 * v ** 2 - 0.05 * Math.abs(2 * u - 1) ** 2.4,
        lerp(-0.125, 0.125, u),
      ]),
    move([0.1, -0.2, 0]),
    [5, 5],
    (_u, v) => (v > 0.8 ? accent : ivory),
    { thick: 0.035, bevel: 0.012 },
  );
  return f;
}
/** A skirt of armour that hangs over the hip, and knocks against the thigh. */
function tassetPart(): Forge {
  const f = new Forge(0);
  sleeve(
    f,
    [
      { y: 0.12, front: 0.3, back: 0.3, out: 0.36, in: 0.2, square: 2.4 },
      { y: -0.1, front: 0.38, back: 0.36, out: 0.44, in: 0.2, square: 2.6 },
      { y: -0.36, front: 0.44, back: 0.42, out: 0.5, in: 0.2, square: 2.8 },
    ],
    (v) => 30 - 8 * v,
    (v) => 146 + 6 * v,
    [11, 6],
    (_u, v) => (v > 0.86 ? accent : v < 0.2 ? slate : ivory),
    { thick: 0.045, bevel: 0.018, seams: { v: [0.24, 0.82], u: [0.5] } },
  );
  drum(f, [0, 0.02, 0.36], 0.09, 0.09, { body: steel, cap: accent });
  return f;
}

// ------------------------------------------------------------------------------------- Arms

function upperPart(): Forge {
  const f = new Forge(0);
  // A ball in a socket.
  turned(
    f,
    [
      [0, -0.26, slate],
      [0.11, -0.25, slate],
      [0.2, -0.17, slate],
      [0.255, -0.05, steel],
      [0.255, 0.05, slate],
      [0.2, 0.17, slate],
      [0.11, 0.24, slate],
      [0, 0.255, slate],
    ],
    17,
  );
  slab(
    f,
    deep,
    [
      [-0.13, -0.12],
      [0.13, -0.12],
      [0.15, -0.5],
      [0.1, -1.2],
      [-0.1, -1.2],
      [-0.15, -0.5],
    ],
    0.2,
  );
  sleeve(
    f,
    [
      { y: -0.24, front: 0.22, back: 0.22, out: 0.24, in: 0.2, square: 2.4 },
      { y: -0.5, front: 0.27, back: 0.26, out: 0.28, in: 0.22, square: 2.7 },
      { y: -0.86, front: 0.22, back: 0.22, out: 0.23, in: 0.19, square: 2.6 },
    ],
    (v) => 28 - 6 * v,
    (v) => 196 + 10 * v,
    [12, 8],
    (_u, v) => (v > 0.88 ? accent : v < 0.14 ? slate : ivory),
    { thick: 0.04, bevel: 0.016, seams: { u: [0.5], v: [0.18, 0.84] } },
  );
  drum(f, [0.17, -0.3, 0], 0.05, 0.3, { body: steel, cap: seal });
  rod(f, steel, [-0.05, -0.24, -0.16], [-0.04, -0.98, -0.15], 0.022, 8);
  return f;
}
/** The curve of the shell on a shoulder: from front to back, and from its crown to its hem. */
function shell(u: number, v: number, r: number): Triple {
  const [a, e] = [rad(lerp(-28, 208, u)), rad(lerp(80, -14, v))];
  return [
    r * 1.22 * Math.cos(e) * Math.cos(a),
    r * 1.02 * Math.sin(e) - 0.02,
    r * 0.84 * Math.cos(e) * Math.sin(a) + 0.02,
  ];
}
/** The great round shell over a shoulder, and the plate that hangs from it. */
function pauldron(): Forge {
  const f = new Forge(0);
  plate(
    f,
    (u, v) => shell(u, v, 0.5),
    [0, -0.05, 0],
    [16, 9],
    (u, v) =>
      v > 0.88 ? accent : v < 0.16 ? slate : u > 0.44 && u < 0.56 && v > 0.3 ? pale : ivory,
    { thick: 0.055, bevel: 0.02, seams: { v: [0.2, 0.62], u: [0.43, 0.57] } },
  );
  plate(
    f,
    (u, v) => {
      const a = rad(lerp(12, 168, u));
      return [
        (0.52 - 0.05 * v) * 1.08 * Math.cos(a),
        lerp(-0.1, -0.4, v),
        (0.4 - 0.03 * v) * Math.sin(a) + 0.03,
      ];
    },
    (_u, v) => [0, lerp(-0.1, -0.4, v), 0],
    [11, 5],
    (_u, v) => (v > 0.8 ? accent : ivory),
    { thick: 0.04, bevel: 0.016, seams: { u: [0.25, 0.75] } },
  );
  // A boss closes the top of it, with an eye to lift the whole arm off by.
  turned(
    f,
    [
      [0.15, -0.04, slate],
      [0.15, 0.012, steel],
      [0.13, 0.03, slate],
      [0, 0.034, slate],
    ],
    12,
    moved([0, 0.47, 0.02]),
  );
  studs(f, 6, 0.105, 0.016, moved([0, 0.5, 0.02]));
  hose(
    f,
    [
      [-0.06, 0.49, 0.02],
      [-0.05, 0.56, 0.02],
      [0, 0.59, 0.02],
      [0.05, 0.56, 0.02],
      [0.06, 0.49, 0.02],
    ],
    0.017,
    () => accent,
    { rows: 10, sides: 6 },
  );
  return f;
}
/** What both forearms have: the elbow, the frame, and a heavy gauntlet over it. */
function forePart(): Forge {
  const f = new Forge(0);
  drum(f, [0, 0, 0], 0.19, 0.46, { body: steel, cap: accent, ring: deep });
  slab(
    f,
    deep,
    [
      [-0.14, 0.06],
      [0.12, 0.06],
      [0.18, -0.3],
      [0.16, -1.1],
      [-0.16, -1.1],
      [-0.2, -0.3],
    ],
    0.22,
  );
  sleeve(
    f,
    [
      { y: -0.14, front: 0.2, back: 0.25, out: 0.24, in: 0.2, square: 2.4 },
      { y: -0.36, front: 0.28, back: 0.34, out: 0.31, in: 0.26, square: 2.8 },
      { y: -0.72, front: 0.31, back: 0.35, out: 0.34, in: 0.28, square: 3 },
      { y: -1.02, front: 0.29, back: 0.3, out: 0.31, in: 0.26, square: 2.8 },
    ],
    (v) => 34 - 10 * v,
    (v) => 268 + 14 * v,
    [18, 11],
    (u, v) =>
      v > 0.9 ? accent : v < 0.12 ? slate : u > 0.42 && u < 0.62 && v < 0.72 ? pale : ivory,
    { thick: 0.045, bevel: 0.018, seams: { v: [0.16, 0.7, 0.86], u: [0.4, 0.64] } },
  );
  // The elbow guard behind.
  plate(
    f,
    (u, v) => {
      const a = rad(lerp(118, 242, u));
      const e = rad(lerp(-30, 62, v));
      return [
        0.3 * Math.cos(a) * Math.cos(e) - 0.03,
        0.3 * Math.sin(e),
        0.3 * Math.sin(a) * Math.cos(e),
      ];
    },
    [0, 0, 0],
    [7, 6],
    (_u, v) => (v > 0.84 ? accent : slate),
    { thick: 0.04 },
  );
  // Fittings let into its open side: pipes, a valve and a gauge.
  for (const z of [-0.08, 0.02, 0.12])
    rod(f, z ? steel : brass, [0.2, -0.24, z], [0.21, -1.0, z], 0.02, 8);
  block(f, slate, [0.12, 0.2, 0.3], [0.2, -0.5, 0.0], [0, 0, 0], 0.02);
  turned(
    f,
    [
      [0.05, 0, seal],
      [0.05, 0.03, steel],
      [0.035, 0.034, cream],
      [0, 0.03, cream],
    ],
    11,
    moved([0.255, -0.48, 0.07], [0, 0, -Math.PI / 2]),
  );
  drum(f, [0.2, -0.34, 0], 0.05, 0.3, { body: steel, cap: seal });
  // The cuff.
  turned(
    f,
    [
      [0.16, -1.22, seal],
      [0.25, -1.2, slate],
      [0.27, -1.12, steel],
      [0.27, -1.08, seal],
      [0.22, -1.03, seal],
    ],
    19,
  );
  return f;
}
/** Only on the left: the drum of a winch. */
function winch(): Forge {
  const f = new Forge(0);
  const at: Triple = [-0.1, -0.62, 0.4];
  const axle = moved(at, [Math.PI / 2, 0, 0]);
  turned(
    f,
    [
      [0, -0.08, slate],
      [0.17, -0.08, slate],
      [0.17, -0.05, accent],
      [0.12, -0.045, timber],
      [0.12, 0.045, timber],
      [0.17, 0.05, accent],
      [0.17, 0.075, slate],
      [0.15, 0.085, steel],
      [0.13, 0.085, seal],
      [0.13, 0.07, seal],
      [0.05, 0.07, slate],
      [0.05, 0.1, accent],
      [0, 0.105, accent],
    ],
    17,
    axle,
  );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    block(
      f,
      slate,
      [0.1, 0.02, 0.026],
      axle([0.09 * Math.cos(a), 0.076, 0.09 * Math.sin(a)]),
      [0, 0, a],
      0.006,
    );
  }
  for (let i = 0; i < 5; i++)
    hose(
      f,
      Array.from({ length: 12 }, (_, k): Triple =>
        axle([
          0.128 * Math.cos((k / 12) * TAU),
          -0.036 + i * 0.018,
          0.128 * Math.sin((k / 12) * TAU),
        ]),
      ),
      0.01,
      () => 0xb7a37a,
      { sides: 5, rows: 16, closed: true },
    );
  block(f, seal, [0.12, 0.12, 0.2], [-0.1, -0.42, 0.37], [0, 0, 0], 0.02);
  rail(
    f,
    steel,
    [
      [-0.1, -0.75, 0.42],
      [-0.08, -0.95, 0.4],
      [-0.03, -1.14, 0.3],
    ],
    0.011,
    6,
  );
  return f;
}
/** Only on the right: the motor of the cutter, and a bottle of what its nozzle blows. */
function motor(): Forge {
  const f = new Forge(0);
  turned(
    f,
    [
      [0, -0.98, seal],
      [0.11, -0.96, slate],
      [0.12, -0.6, accent],
      [0.12, -0.55, slate],
      [0.12, -0.36, steel],
      [0.09, -0.3, steel],
      [0, -0.28, steel],
    ],
    14,
    moved([-0.06, 0, 0.42]),
  );
  for (let i = 0; i < 7; i++)
    turned(
      f,
      [
        [0.12, 0, deep],
        [0.134, 0.006, deep],
        [0.134, 0.018, deep],
        [0.12, 0.024, deep],
      ],
      14,
      moved([-0.06, -0.9 + i * 0.036, 0.42]),
    );
  for (const y of [-0.42, -0.82])
    block(f, seal, [0.28, 0.045, 0.16], [-0.06, y, 0.35], [0, 0, 0], 0.01);
  hose(
    f,
    [
      [-0.06, -0.96, 0.42],
      [-0.05, -1.1, 0.46],
      [0.02, -1.22, 0.42],
      [0.06, -1.32, 0.26],
    ],
    0.03,
    (row) => (row % 2 ? seal : deep),
    { rows: 18, rib: 0.006 },
  );
  return f;
}

function palm(): Forge {
  const f = new Forge(0);
  turned(
    f,
    [
      [0, -0.02, steel],
      [0.15, -0.02, steel],
      [0.17, 0.03, seal],
      [0.15, 0.07, seal],
    ],
    16,
  );
  drum(f, [0, -0.06, 0], 0.09, 0.24, { body: steel, cap: accent });
  slab(
    f,
    deep,
    [
      [-0.17, -0.08],
      [0.15, -0.08],
      [0.19, -0.2],
      [0.17, -0.32],
      [-0.17, -0.3],
      [-0.2, -0.2],
    ],
    0.32,
    same,
    { bevel: 0.03 },
  );
  plate(
    f,
    (u, v) => [
      0.2 + 0.03 * Math.sin(Math.PI * v) - 0.02 * Math.abs(2 * u - 1) ** 2,
      lerp(-0.07, -0.29, v),
      lerp(-0.19, 0.19, u),
    ],
    [0, -0.18, 0],
    [6, 4],
    (_u, v) => (v > 0.78 ? accent : ivory),
    { thick: 0.04, seams: { u: [0.33, 0.67] } },
  );
  // A rubber heel to the hand.
  block(f, seal, [0.12, 0.16, 0.24], [-0.02, -0.3, 0], [0, 0, 0], 0.03);
  for (const [x, y, z] of KNUCKLES) drum(f, [x, y, z], 0.062, 0.14, { body: steel, cap: accent });
  return f;
}
/** One bone of a finger, hanging from its knuckle. It bends towards -X. */
function phalanx(n: number): Forge {
  const f = new Forge(0);
  const long = FINGERS[n] ?? 0.2;
  const r = 0.062 - n * 0.009;
  const last = n === FINGERS.length - 1;
  slab(
    f,
    deep,
    [
      [-r * 0.7, 0.01],
      [r * 0.7, 0.01],
      [r * 0.9, -long * 0.5],
      [r * 0.5, -long],
      [-r * 0.6, -long],
    ],
    r * 1.5,
    same,
    { bevel: 0.01 },
  );
  if (last)
    slab(
      f,
      bright,
      [
        [r * 0.9, -long * 0.35],
        [r * 0.8, -long * 0.8],
        [-r * 0.6, -long - 0.075],
        [-r * 0.9, -long * 0.8],
        [-r * 0.2, -long * 0.6],
      ],
      r * 1.7,
      same,
      { bevel: 0.014 },
    );
  else drum(f, [0, -long, 0], r * 0.92, r * 2.1, { body: steel, cap: accent });
  // Ivory on its back, and a ribbed pad where it grips.
  plate(
    f,
    (u, v) => {
      const a = rad(lerp(-74, 74, u));
      return [
        r * 1.35 * Math.cos(a),
        lerp(-0.03, -long * (last ? 0.5 : 0.86), v),
        r * 1.3 * Math.sin(a),
      ];
    },
    (_u, v) => [0, lerp(-0.03, -long * 0.86, v), 0],
    [6, 3],
    (_u, v) => (v < 0.22 ? accent : ivory),
    { thick: 0.022, bevel: 0.008 },
  );
  for (let i = 0; i < 3; i++)
    block(
      f,
      seal,
      [0.035, long * 0.2, r * 1.5],
      [-r * 0.95, -long * (0.27 + i * 0.23), 0],
      [0, 0, 0],
      0.01,
    );
  return f;
}

/** The gearbox at the end of the right arm, with its nozzle and its own small lamp. */
function cutter(): Forge {
  const f = new Forge(0);
  turned(
    f,
    [
      [0, -0.31, seal],
      [0.2, -0.31, steel],
      [0.225, -0.27, accent],
      [0.225, -0.24, slate],
      [0.24, -0.12, slate],
      [0.19, -0.05, steel],
      [0.17, 0.03, seal],
      [0.15, 0.07, seal],
    ],
    20,
  );
  studs(f, 8, 0.2, 0.02, moved([0, -0.31, 0], [Math.PI, 0, 0]));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    const [x, z] = [0.24 * Math.cos(a), 0.24 * Math.sin(a)];
    block(f, slate, [0.08, 0.16, 0.12], [x, -0.24, z], [0, -a, 0], 0.016);
  }
  rod(f, steel, [0.2, -0.05, 0.16], [0.27, -0.42, 0.19], 0.032, 10);
  turned(
    f,
    [
      [0.03, 0, accent],
      [0.045, 0.03, brass],
      [0.03, 0.13, brass],
      [0.016, 0.13, seal],
    ],
    10,
    towards([0.27, -0.42, 0.19], [0.2, -0.68, 0.12]),
  );
  turned(
    f,
    [
      [0.04, 0, seal],
      [0.062, 0.04, steel],
      [0.062, 0.09, steel],
      [0.05, 0.095, seal],
      [0.045, 0.06, seal],
    ],
    11,
    towards([0.22, -0.12, -0.16], [0.2, -0.6, -0.1]),
  );
  return f;
}
/** A cone of steel with cutters set round it in rising rings. */
function crownPart(big: boolean): Forge {
  const f = new Forge(0);
  const [wide, long] = big ? [0.27, 0.52] : [0.19, 0.42];
  turned(
    f,
    [
      [0, 0.01, seal],
      [wide * 0.8, 0.01, seal],
      [wide * 0.86, -0.03, steel],
    ].reverse() as [number, number, number][],
    22,
  );
  turned(
    f,
    [
      [0, -long, bright],
      [wide * 0.16, -long + 0.03, slate],
      [wide * 0.5, -long * 0.62, slate],
      [wide * 0.86, -long * 0.24, slate],
      [wide * 0.92, -0.06, steel],
      [wide * 0.8, -0.03, steel],
      [0, -0.03, steel],
    ],
    17,
  );
  const rings = big ? 6 : 5;
  for (let ring = 0; ring < rings; ring++) {
    const t = ring / (rings - 1);
    const [y, r] = [lerp(-0.09, -long * 0.86, t), wide * lerp(0.97, 0.26, t ** 1.1)];
    const teeth = Math.max(3, Math.round(lerp(big ? 11 : 9, 3, t)));
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * TAU + ring * 0.42;
      const move = moved([r * Math.cos(a), y, r * Math.sin(a)], [0, -a, -0.75 + 0.25 * t]);
      slab(
        f,
        i % 3 ? bright : brass,
        [
          [-0.03, -0.02],
          [0.075, -0.012],
          [0.03, 0.045],
          [-0.03, 0.03],
        ],
        0.05,
        move,
        { bevel: 0.008 },
      );
    }
  }
  return f;
}
/** One of three guards that close round the crown and fold back when it works. */
function guard(turn: number): Forge {
  const f = new Forge(0);
  const move = moved([0, 0, 0], [0, -turn, 0]);
  drum(f, [0, 0, 0], 0.03, 0.03, { body: steel, cap: accent });
  plate(
    f,
    (u, v) => {
      const a = rad(lerp(-46, 46, u) * (1 - 0.3 * v));
      const r = 0.28 - 0.1 * v ** 2;
      return move([r * Math.cos(a) - 0.24, lerp(0.02, -0.34, v), r * Math.sin(a)]);
    },
    (_u, v) => move([-0.3, lerp(0.02, -0.34, v), 0]),
    [7, 6],
    (_u, v) => (v > 0.84 ? accent : v > 0.7 ? seal : ivory),
    { thick: 0.022, bevel: 0.01, seams: { v: [0.7, 0.84] } },
  );
  return f;
}

// ------------------------------------------------------------------------------- Jets and load

/** One nacelle, blowing down along -Y. */
function nacelle(big: boolean): Forge {
  const f = new Forge(0);
  const s = big ? 1.22 : 1;
  const body: readonly (readonly [number, number, number])[] = [
    [0.15, -0.44, seal],
    [0.2, -0.36, deep],
    [0.215, -0.3, steel],
    [0.235, -0.28, slate],
    [0.265, -0.12, ivory],
    [0.29, 0.1, ivory],
    [0.29, 0.2, accent],
    [0.29, 0.25, ivory],
    [0.275, 0.4, pale],
    [0.24, 0.45, pale],
    [0.21, 0.42, seal],
    [0.19, 0.3, seal],
    [0, 0.3, seal],
  ];
  turned(
    f,
    body.map(([r, y, tint]) => [r * s, y, tint] as const),
    22,
  );
  // The mouth: a spinner, fixed blades and a grille.
  turned(
    f,
    [
      [0.075, 0.3, accent],
      [0.06, 0.38, accent],
      [0.03, 0.42, accent],
      [0, 0.435, accent],
    ],
    12,
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    block(
      f,
      steel,
      [0.14 * s, 0.05, 0.012],
      [0.135 * s * Math.cos(a), 0.35, 0.135 * s * Math.sin(a)],
      [0.7, -a, 0],
      0.003,
    );
  }
  for (const r of [0.12, 0.19])
    turned(
      f,
      [
        [r * s, 0.44, steel],
        [(r + 0.012) * s, 0.45, steel],
        [(r + 0.012) * s, 0.46, steel],
        [r * s, 0.465, steel],
      ],
      14,
    );
  // Strakes along it, and a box of valves.
  for (const a of [0.7, 2.4, 3.9, 5.5])
    block(
      f,
      slate,
      [0.05, 0.34, 0.03],
      [0.285 * s * Math.cos(a), 0.0, 0.285 * s * Math.sin(a)],
      [0, -a, 0.1],
      0.008,
    );
  block(f, deep, [0.16, 0.24, 0.1], [-0.27 * s, 0.08, 0.0], [0, 0, 0], 0.02);
  drum(f, [0, 0, -0.27 * s], 0.13, 0.08, { body: steel, cap: accent });
  return f;
}
function petal(turn: number): Forge {
  const f = new Forge(0);
  const move = moved([0, 0, 0], [0, -turn, 0]);
  plate(
    f,
    (u, v) => {
      const a = rad(lerp(-43, 43, u));
      const r = 0.215 - 0.055 * v;
      return move([r * Math.cos(a) - 0.21, lerp(0.02, -0.2, v), r * Math.sin(a)]);
    },
    (_u, v) => move([-0.3, lerp(0, -0.2, v), 0]),
    [5, 3],
    (_u, v) => (v > 0.7 ? ember : slate),
    { thick: 0.018, bevel: 0.006 },
  );
  return f;
}
/** The lids over the vents beside the cell. */
function flap(): Forge {
  const f = new Forge(0);
  block(f, ivory, [0.26, 0.03, 0.2], [-0.13, 0, 0], [0, 0, 0], 0.01);
  block(f, accent, [0.03, 0.035, 0.2], [-0.255, 0, 0], [0, 0, 0], 0.008);
  return f;
}

/** A basket for what it finds, low on its back, with some of its own things in it already. */
function basket(big: boolean): Forge {
  const f = new Forge(0);
  const [deepness, wide, high] = big ? [0.66, 0.92, 0.66] : [0.46, 0.74, 0.42];
  const rim = (y: number, grow: number, radius: number, tint: number) => {
    const [a, b] = [deepness + grow, wide / 2 + grow];
    rail(
      f,
      tint,
      [
        [0, y, -b],
        [-a * 0.94, y, -b],
        [-a, y, -b * 0.94],
        [-a, y, b * 0.94],
        [-a * 0.94, y, b],
        [0, y, b],
      ],
      radius,
    );
  };
  rim(0, 0.03, 0.022, accent);
  rim(-high * 0.45, 0.01, 0.012, steel);
  rim(-high, -0.03, 0.016, steel);
  const bars = big ? 7 : 6;
  for (let i = 0; i < bars; i++) {
    const z = lerp(-wide / 2, wide / 2, i / (bars - 1));
    rail(
      f,
      steel,
      [
        [-deepness - 0.02, 0, z],
        [-deepness + 0.01, -high * 0.6, z],
        [-deepness + 0.05, -high, z],
        [-0.02, -high, z],
      ],
      0.009,
      5,
    );
  }
  for (const side of [-1, 1])
    for (const x of [-0.14, -0.32])
      rod(
        f,
        steel,
        [x * (deepness / 0.46), 0, (side * wide) / 2],
        [x * (deepness / 0.46), -high, side * (wide / 2 - 0.03)],
        0.009,
        5,
      );
  block(f, deep, [deepness, 0.02, wide - 0.06], [-deepness / 2, -high + 0.01, 0], [0, 0, 0], 0.006);
  // A crate, a coil of rope and a rolled sheet.
  block(f, 0x3f6076, [0.3, 0.24, 0.3], [-0.2, -high + 0.14, -0.14], [0, 0.15, 0], 0.02);
  block(f, seal, [0.31, 0.03, 0.31], [-0.2, -high + 0.2, -0.14], [0, 0.15, 0], 0.006);
  for (let i = 0; i < 4; i++)
    hose(
      f,
      Array.from({ length: 10 }, (_, k): Triple => [
        -0.24 + 0.11 * Math.cos((k / 10) * TAU),
        -high + 0.05 + i * 0.035,
        0.18 + 0.11 * Math.sin((k / 10) * TAU),
      ]),
      0.019,
      () => 0xb7a37a,
      { sides: 6, rows: 16, closed: true },
    );
  rod(f, 0x7d6a4a, [-0.08, 0.02, -wide * 0.42], [-0.08, 0.02, wide * 0.42], 0.06, 12);
  if (big) {
    block(f, 0xa9a894, [0.34, 0.26, 0.36], [-0.44, -high + 0.16, -0.2], [0, -0.1, 0], 0.03);
    block(f, accent, [0.2, 0.3, 0.24], [-0.46, -high + 0.18, 0.24], [0, 0.2, 0], 0.03);
  }
  return f;
}

/** The outer half of a ram, from its pin at the origin along -Y, and the bright rod that comes out. */
function ramCase(long: number, radius: number): Forge {
  const f = new Forge(0);
  turned(
    f,
    [
      [0, -long, seal],
      [radius * 0.62, -long, steel],
      [radius * 1.12, -long + 0.012, accent],
      [radius * 1.12, -long + 0.05, slate],
      [radius, -long + 0.06, slate],
      [radius, -0.08, slate],
      [radius * 0.7, -0.03, steel],
      [radius * 0.7, 0.02, steel],
      [0, 0.02, steel],
    ],
    11,
  );
  rod(f, brass, [radius * 1.15, -long + 0.09, 0], [radius * 1.15, -0.1, 0], radius * 0.2, 6);
  return f;
}
function ramRod(long: number, radius: number): Forge {
  const f = new Forge(0);
  turned(
    f,
    [
      [0, -0.03, steel],
      [radius * 1.5, -0.03, steel],
      [radius * 1.5, 0.05, seal],
      [radius, 0.07, bright],
      [radius, long, bright],
      [0, long, bright],
    ],
    12,
  );
  return f;
}

/** Where each ram is pinned: which two bones, and where on them, for the right side. */
export interface Ram {
  readonly name: 'hip' | 'knee' | 'calf' | 'arm' | 'strut';
  readonly from: string;
  readonly at: Triple;
  readonly to: string;
  readonly end: Triple;
  readonly long: number;
  readonly radius: number;
}
export const rams: readonly Ram[] = [
  {
    name: 'hip',
    from: 'pelvis',
    at: [-0.46, -0.3, 0.64],
    to: 'thigh',
    end: [-0.2, -0.72, 0.0],
    long: 0.42,
    radius: 0.066,
  },
  {
    name: 'knee',
    from: 'thigh',
    at: [-0.22, -0.3, 0.0],
    to: 'shin',
    end: [-0.22, -0.3, 0.0],
    long: 0.62,
    radius: 0.062,
  },
  {
    name: 'calf',
    from: 'shin',
    at: [-0.3, -0.46, 0.0],
    to: 'foot',
    end: [-0.36, -ankle + 0.26, 0.0],
    long: 0.4,
    radius: 0.05,
  },
  {
    name: 'arm',
    from: 'upper',
    at: [0.17, -0.3, 0.0],
    to: 'fore',
    end: [0.2, -0.34, 0.0],
    long: 0.52,
    radius: 0.056,
  },
  {
    name: 'strut',
    from: 'torso',
    at: [-0.3, 3.94, 0.78],
    to: 'canopy',
    end: [0.82, -0.14, 0.78],
    long: 0.6,
    radius: 0.036,
  },
];
/** Two of some of them, side by side. */
const twins: Readonly<Partial<Record<Ram['name'], number>>> = { knee: 0.15, calf: 0.15 };
/** The same place on a ram's bone, in the suit's own frame, for one side of it. */
export const pin = ([x, y, z]: Triple, side: number, into: Vector3): Vector3 =>
  into.set(z * side, y, -x);

/** Ribbed rubber over a joint: `radii` at the top, the middle and the foot. */
function boot(at: Triple, high: number, low: number, radii: Triple, ribs: number): Forge {
  const f = new Forge(0);
  const rings: [number, number, number][] = [];
  for (let i = 0; i <= ribs * 2; i++) {
    const t = i / (ribs * 2);
    const r = t < 0.5 ? lerp(radii[2], radii[1], t * 2) : lerp(radii[1], radii[0], t * 2 - 1);
    rings.push([r * (i % 2 ? 1.1 : 0.94), lerp(low, high, t), i % 2 ? 0x24323b : seal]);
  }
  turned(f, rings, 16, moved(at));
  return f;
}
const between = (y: number, high: number, low: number) => clamp((high - y) / (high - low), 0, 1);

/** Everything on the outside, hung on its bones. */
function outside(): Skin {
  const suit = new Assembly(false);
  suit
    .add('torso', sphere(), { crease: 0.5 })
    .add('torso', carriage())
    .add('torso', pack())
    .add('pigs', pigs());
  suit.add('canopy', canopy()).add('mast', mast());
  suit.pair('torso', () =>
    new Forge(0).graft(lampArms(), moveBoth(same, paired['lamp'] ?? [0, 0, 0])),
  );
  suit.pair('lamp', lampPod);
  suit
    .add('pelvis', pelvis())
    .pair('thigh', thighPart)
    .pair('knee', kneePart)
    .pair('shin', shinPart);
  suit.pair('foot', footPart).pair('tasset', tassetPart);
  suit
    .pair('toeIn', () => toe(-0.2, 0.5))
    .pair('toeMid', () => toe(0.02, 0.56))
    .pair('toeOut', () => toe(0.24, 0.48));
  suit.pair('upper', upperPart).pair('pauldron', pauldron).pair('fore', forePart);
  // Marks on the shoulders, laid on the curve of the shell so that they read the right way round.
  for (const side of [-1, 1]) {
    const mark = new Forge(0);
    const [words, high] = side > 0 ? (['ATLAS', 0.125] as const) : (['07', 0.17] as const);
    stencil(
      mark,
      words,
      high,
      slate,
      ([x, y]) => shell(0.5 - (x * 1.92) / 4.1, (80 - (y + 0.09) * 118) / 94, 0.511),
      side < 0,
    );
    suit.add(side > 0 ? 'pauldronR' : 'pauldronL', mark, {}, side < 0);
  }
  suit.add('foreL', winch(), {}, true).add('foreR', motor());
  suit.add('handL', palm(), {}, true).add('handR', cutter());
  suit.add('crown', crownPart(false), { without: 'itm_heavy_cutter' });
  suit.add('crown', crownPart(true), { module: 'itm_heavy_cutter' });
  for (let i = 0; i < 3; i++) {
    suit.add(`guard${i}`, guard((i / 3) * TAU));
    for (let n = 0; n < 3; n++) {
      const bone = new Forge(0);
      // The thumb faces the other two.
      bone.graft(phalanx(n), i === 2 ? moved([0, 0, 0], [0, Math.PI, 0]) : same);
      suit.add(`finger${i}${n}`, bone);
    }
  }
  suit.pair('nacelle', () => nacelle(false), { without: 'itm_twin_jets' });
  suit.pair('nacelle', () => nacelle(true), { module: 'itm_twin_jets' });
  for (let i = 0; i < PETALS; i++) {
    const a = ((i + 0.5) / PETALS) * TAU;
    suit.add(`petalR${i}`, petal(a)).add(`petalL${i}`, petal(a));
  }
  suit.pair('flap', flap);
  suit
    .add('basket', basket(false), { without: 'itm_second_basket' })
    .add('basket', basket(true), { module: 'itm_second_basket' });
  for (const { name, long, radius } of rams) {
    const spread = twins[name] ?? 0;
    const both = (make: () => Forge) => () => {
      const f = new Forge(0);
      for (const z of spread ? [-spread, spread] : [0])
        f.graft(make(), ([x, y, pz]) => [x, y, pz + z]);
      return f;
    };
    suit
      .pair(
        `${name}Case`,
        both(() => ramCase(long, radius)),
      )
      .pair(
        `${name}Rod`,
        both(() => ramRod(long * 0.94, radius * 0.56)),
      );
  }
  soften(suit);
  deepFrame(suit);
  return suit.build();
}

/** Rubber boots over the joints, and the hoses that hang between them. */
function soften(suit: Assembly): void {
  const [knee, foot] = [paired['shin'], paired['foot']] as [Triple, Triple];
  const [arm, elbow, wrist] = [paired['upper'], paired['fore'], paired['hand']] as [
    Triple,
    Triple,
    Triple,
  ];
  suit.soft(
    'thigh',
    'shin',
    () => boot(knee, 0.24, -0.24, [0.17, 0.2, 0.17], 7),
    ([, y]) => between(y - knee[1], 0.2, -0.2),
  );
  suit.soft(
    'shin',
    'foot',
    () => boot(foot, 0.2, -0.06, [0.3, 0.27, 0.22], 5),
    ([, y]) => between(y - foot[1], 0.16, -0.04),
  );
  suit.soft(
    'upper',
    'fore',
    () => boot(elbow, 0.22, -0.2, [0.13, 0.165, 0.14], 7),
    ([, y]) => between(y - elbow[1], 0.18, -0.18),
  );
  const ribbed = (row: number) => (row % 2 ? 0x24323b : seal);
  const run =
    (
      points: readonly Triple[],
      at: Triple,
      radius: number,
      tint: (row: number) => number,
      rows = 26,
    ) =>
    () => {
      const f = new Forge(0);
      hose(
        f,
        points.map(([x, y, z]): Triple => [x + at[0], y + at[1], z + at[2]]),
        radius,
        tint,
        { rows, rib: radius * 0.14, sides: 6 },
      );
      return f;
    };
  // Down the back of the knee, and round the front of the elbow, with some slack in them.
  suit.soft(
    'thigh',
    'shin',
    run(
      [
        [-0.1, 0.62, -0.2],
        [-0.24, 0.3, -0.28],
        [-0.3, 0, -0.27],
        [-0.26, -0.24, -0.25],
        [-0.12, -0.4, -0.2],
      ],
      knee,
      0.034,
      ribbed,
    ),
    ([, y]) => between(y - knee[1], 0.36, -0.3),
  );
  suit.soft(
    'thigh',
    'shin',
    run(
      [
        [-0.12, 0.6, 0.18],
        [-0.26, 0.28, 0.27],
        [-0.28, 0, 0.28],
        [-0.22, -0.26, 0.24],
      ],
      knee,
      0.024,
      () => accent,
      22,
    ),
    ([, y]) => between(y - knee[1], 0.36, -0.26),
  );
  suit.soft(
    'upper',
    'fore',
    run(
      [
        [0.1, 0.6, -0.14],
        [0.26, 0.3, -0.18],
        [0.32, 0.02, -0.17],
        [0.28, -0.22, -0.15],
        [0.18, -0.36, -0.1],
      ],
      elbow,
      0.03,
      ribbed,
    ),
    ([, y]) => between(y - elbow[1], 0.36, -0.3),
  );
  suit.soft(
    'torso',
    'upper',
    run(
      [
        [-0.3, 0.02, -0.36],
        [-0.42, -0.2, -0.22],
        [-0.34, -0.42, -0.06],
        [-0.18, -0.55, -0.02],
      ],
      arm,
      0.04,
      ribbed,
    ),
    ([x, y]) => clamp(((arm[1] - y) * 1.3 + (x + 0.3) * 0.8) / 0.75, 0, 1),
  );
  suit.soft(
    'torso',
    'upper',
    run(
      [
        [0.14, -0.06, -0.38],
        [0.3, -0.24, -0.28],
        [0.26, -0.44, -0.16],
        [0.14, -0.56, -0.12],
      ],
      arm,
      0.028,
      () => accent,
      22,
    ),
    ([, y]) => between(y - arm[1], -0.08, -0.5),
  );
  suit.soft(
    'fore',
    'hand',
    run(
      [
        [0.24, 0.2, -0.12],
        [0.36, 0.02, -0.15],
        [0.3, -0.12, -0.12],
        [0.16, -0.16, -0.08],
      ],
      wrist,
      0.024,
      ribbed,
      20,
    ),
    ([, y]) => between(y - wrist[1], 0.16, -0.1),
  );
  suit.soft(
    'pelvis',
    'thigh',
    run(
      [
        [-0.36, -0.46, -0.45],
        [-0.5, -0.6, -0.36],
        [-0.42, -0.74, -0.24],
        [-0.2, -0.78, -0.14],
      ],
      paired['thigh'] ?? [0, 0, 0],
      0.036,
      ribbed,
    ),
    ([, , z]) => between(-z, -0.42, -0.68),
  );
}

/** Extra ribs round the sphere and rings at the joints, for the deepest places. */
function deepFrame(suit: Assembly): void {
  const fitting = { module: 'itm_deep_frame' };
  const ribs = new Forge(0);
  for (const az of [100, 126, 152]) {
    for (const side of [-1, 1]) {
      const line = Array.from({ length: 16 }, (_, i) => {
        const at = globe(side * az, lerp(-62, 74, i / 15), R + 0.09);
        return { at, up: [at[0] - BALL[0], at[1] - BALL[1], at[2]] as const };
      });
      sweep(
        ribs,
        line,
        [
          [0.045, -0.08, steel],
          [0.04, 0.02, slate],
          [0.02, 0.04, accent],
          [-0.02, 0.04, slate],
          [-0.04, 0.02, steel],
          [-0.045, -0.08, steel],
        ],
        false,
      );
    }
  }
  suit.add('torso', ribs, fitting);
  const hoop = (radius: number, at: Triple, high: number) => () => {
    const f = new Forge(0);
    turned(
      f,
      [
        [radius, -high, steel],
        [radius * 1.14, -high * 0.8, slate],
        [radius * 1.18, 0, accent],
        [radius * 1.14, high * 0.8, slate],
        [radius, high, steel],
      ],
      17,
      moved(at),
    );
    studs(f, 8, radius * 1.1, 0.02, moved([at[0], at[1] + high * 0.84, at[2]]));
    return f;
  };
  suit
    .pair('thigh', hoop(0.3, [0, -0.98, 0], 0.05), fitting)
    .pair('shin', hoop(0.3, [0, -0.2, 0], 0.05), fitting);
  suit
    .pair('upper', hoop(0.22, [0, -0.95, 0], 0.045), fitting)
    .pair('fore', hoop(0.22, [0, -0.18, 0], 0.045), fitting);
  const lid = new Forge(0);
  for (const side of [-1, 1]) {
    const line = Array.from({ length: 14 }, (_, i) => {
      const at = globe(side * 69, lerp(-16, 60, i / 13), R + 0.06);
      return {
        at: [at[0] - HINGE[0], at[1] - HINGE[1], at[2]] as Triple,
        up: [at[0] - BALL[0], at[1] - BALL[1], at[2]] as const,
      };
    });
    sweep(
      lid,
      line,
      [
        [0.05, -0.06, steel],
        [0.045, 0.03, slate],
        [0.02, 0.05, accent],
        [-0.02, 0.05, slate],
        [-0.045, 0.03, steel],
        [-0.05, -0.06, steel],
      ],
      false,
    );
  }
  suit.add('canopy', lid, fitting);
  const bar = new Forge(0);
  hose(
    bar,
    [-0.84, -0.5, 0, 0.5, 0.84].map((z): Triple => [
      crownLamp(z)[0] - 0.16,
      crownLamp(z)[1] - 0.1,
      z,
    ]),
    0.034,
    () => slate,
    { rows: 18, sides: 8 },
  );
  for (const z of [-0.78, -0.42, 0.42, 0.78])
    rod(
      bar,
      accent,
      [crownLamp(z)[0] - 0.16, crownLamp(z)[1] - 0.1, z],
      [crownLamp(z)[0] - 0.24, -0.06, z * 0.92],
      0.024,
      8,
    );
  for (const z of CROWN_LAMPS) {
    turned(
      bar,
      [
        [0, -0.12, slate],
        [0.07, -0.11, slate],
        [0.115, -0.02, slate],
        [0.125, 0.05, accent],
        [0.115, 0.06, seal],
        [0.09, 0.02, seal],
      ],
      14,
      moved(crownLamp(z), [0, 0, -Math.PI / 2]),
    );
    rod(
      bar,
      steel,
      [crownLamp(z)[0] - 0.05, crownLamp(z)[1], z],
      [crownLamp(z)[0] - 0.16, crownLamp(z)[1] - 0.1, z],
      0.02,
      7,
    );
  }
  suit.add('canopy', bar, { module: 'itm_lamp_crown' });
}
const CROWN_LAMPS = [-0.64, -0.32, 0, 0.32, 0.64];
const crownLamp = (z: number): Triple => [1.14 - 0.45 * z * z, 0.36 - 0.3 * z * z, z];

/** What shines when the lamps are on. */
function shining(): Skin {
  const suit = new Assembly(true);
  const disc = (radius: number, move: Move, tint = 0xfff4dc) => {
    const f = new Forge(0);
    turned(
      f,
      [
        [radius, 0, tint],
        [radius * 0.7, 0.012, tint],
        [0, 0.018, tint],
      ],
      16,
      move,
    );
    return f;
  };
  suit.pair('lamp', () => disc(0.155, moved([0.085, 0, 0], [0, 0, -Math.PI / 2])));
  for (const side of [-1, 1])
    suit.add(
      'torso',
      disc(0.052, towards(globe(side * 9, -32.5, R + 0.11), globe(side * 9, -36, R + 0.4))),
    );
  suit.add('handR', disc(0.046, towards([0.216, -0.19, -0.15], [0.2, -0.6, -0.1])));
  // Small ones, to be seen by: orange behind, and one colour on each shoulder.
  for (const side of [-1, 1]) {
    const f = new Forge(0);
    const tint = side > 0 ? 0x7dffd0 : 0xff8a5c;
    plate(
      f,
      (u, v) => shell(lerp(0.2, 0.27, u), lerp(0.74, 0.79, v), 0.508),
      [0, 0, 0],
      [2, 1],
      () => tint,
      { thick: 0.02, bevel: 0.004, back: tint, grain: 0 },
    );
    suit.add(side > 0 ? 'pauldronR' : 'pauldronL', f, {}, side < 0);
    const tail = new Forge(0);
    for (let i = 0; i < 4; i++)
      tail.box(i ? 0x6fe8d2 : 0xffb35c, [0.02, 0.06, 0.035], {
        at: [-1.712, 3.24 + i * 0.1, side * 0.27],
        grain: 0,
      });
    tail.box(0xff6a4a, [0.03, 0.09, 0.13], { at: [-1.708, 3.74, side * 0.27], grain: 0 });
    suit.add('torso', tail);
  }
  suit.add('mast', new Forge(0).rock(0xff6a4a, 0.03, { at: [0, 1.09, 0], grain: 0 }, 1));
  const crown = new Forge(0);
  for (const z of CROWN_LAMPS)
    crown.graft(disc(0.098, moved(crownLamp(z), [0, 0, -Math.PI / 2])), ([x, y, pz]) => [
      x + 0.03,
      y,
      pz,
    ]);
  suit.add('canopy', crown, { module: 'itm_lamp_crown' });
  return suit.build();
}

// ------------------------------------------------------------------------------------- Cockpit

/** The inside of the sphere, and the pilot's eye in it, on the plan. */
const WITHIN = 0.93;
const SEEN: Triple = [-EYE.z, EYE.y, EYE.x];

/** Stands a thing at a place so that its +Z looks at the pilot, with +X to their right. */
function facing(at: Triple, to: Triple = SEEN): Move {
  const n = new Vector3(to[0] - at[0], to[1] - at[1], to[2] - at[2]).normalize();
  const right = new Vector3(0, 1, 0).cross(n).normalize();
  const matrix = new Matrix4().makeBasis(right, n.clone().cross(right), n).setPosition(...at);
  return (p) =>
    point
      .set(...p)
      .applyMatrix4(matrix)
      .toArray();
}

/** What the shell looks like from the seat: pads below, painted steel above. */
const lining = (az: number, el: number) =>
  el < -52 ? seal : el < -8 ? cloth : Math.abs(az) > 128 ? slate : el > 44 ? cream : pale;

/** What was drawn from the wall to the opening goes the other way round when it is seen from inside. */
function turnedIn(
  profile: readonly (readonly [number, number, number])[],
): [number, number, number][] {
  return profile.map((_, i) => {
    const [here, before] = [profile[profile.length - 1 - i], profile[profile.length - 2 - i]];
    return [here?.[0] ?? 0, here?.[1] ?? 0, before?.[2] ?? 0];
  });
}
/** A frame round a port, seen from inside. */
function reveal(f: Forge, port: Port, count: number, tint: number, wide = 0.09): void {
  const line = outline(port, count, WITHIN + 0.012).map(({ at, up: [x, y, z] }) => ({
    at,
    up: [-x, -y, -z] as const,
  }));
  sweep(
    f,
    line,
    turnedIn([
      [-wide - 0.01, -0.01, slate],
      [-wide, 0.03, tint],
      [-0.05, 0.048, tint],
      [-0.018, 0.044, seal],
      [0.004, 0.02, seal],
      [0.01, -0.1, seal],
    ]),
    true,
  );
  for (const { at, up } of outline(port, Math.round(count / 2.4), WITHIN - 0.026, 3.4))
    stud(f, towards(at, [at[0] - up[0], at[1] - up[1], at[2] - up[2]]), 0.0085);
}
/** A pad on the wall, stitched into upright rolls. */
function pad(f: Forge, tint: number, from: Bearing, to: Bearing, rolls: number): void {
  const plump = (u: number) => Math.abs(Math.sin(u * Math.PI * rolls)) ** 0.55;
  const at = (u: number, v: number, r: number) =>
    globe(lerp(from[0], to[0], u), lerp(from[1], to[1], v), r);
  plate(
    f,
    (u, v) =>
      at(u, v, WITHIN - 0.02 - 0.034 * plump(u) * Math.min(1, 9 * Math.min(v, 1 - v) + 0.35)),
    (u, v) => at(u, v, 1.6),
    [rolls * 5, 4],
    (u) => blend(blend(tint, seal, 0.55), tint, plump(u) ** 2),
    { thick: 0.03, bevel: 0.008, grain: 0.01, wear: false, back: seal },
  );
}

/** Everything in the cockpit that is fixed to the frame. */
function cockpit(): Forge {
  const f = new Forge(0);
  skin(f, WITHIN, { without: [CANOPY, LOWER] }, lining, true);
  reveal(f, LOWER, 46, slate, 0.07);
  // The gasket that the canopy shuts on.
  sweep(
    f,
    outline(CANOPY, 56, WITHIN + 0.01).map(({ at, up: [x, y, z] }) => ({
      at,
      up: [-x, -y, -z] as const,
    })),
    turnedIn([
      [-0.05, -0.01, seal],
      [-0.04, 0.02, seal],
      [-0.012, 0.026, deep],
      [0.0, 0.0, deep],
    ]),
    true,
  );

  // The desk, with a padded hood over it that keeps the glare of the window off the dials.
  for (let i = 0; i + 1 < CORNERS.length; i++) {
    const [a = 0, b = 0] = [CORNERS[i], CORNERS[i + 1]];
    const profile = [
      [0.9, 2.985, seal],
      [0.8, 3.0, seal],
      [0.755, 2.985, deep],
      [0.75, 2.965, deep],
      [0.8, 2.955, seal],
      [...TOP, slate],
      [...FOOT, deep],
      [0.665, 2.655, deep],
      [0.74, 2.62, seal],
      [0.76, 2.6, seal],
    ] as const;
    for (let k = 0; k + 1 < profile.length; k++) {
      const [p, q] = [profile[k], profile[k + 1]];
      if (p && q)
        f.quad(
          round(a, p[0], p[1]),
          round(b, p[0], p[1]),
          round(b, q[0], q[1]),
          round(a, q[0], q[1]),
          [p[2]],
        );
    }
  }
  const { move } = facet(3);
  // The screen sits in a thick orange bezel with a screw at each corner and buttons below.
  const [w, h] = [SCREEN[0] / 2, SCREEN[1] / 2];
  slab(
    f,
    seal,
    [
      [-w - 0.03, -h - 0.04],
      [w + 0.03, -h - 0.04],
      [w + 0.03, h + 0.024],
      [-w - 0.03, h + 0.024],
    ],
    0.02,
    ([x, y, z]) => move([x, y + 0.012, z + 0.002]),
    { bevel: 0.008, wear: false },
  );
  sweep(
    f,
    [
      [-w, -h],
      [w, -h],
      [w, h],
      [-w, h],
    ].map(([x = 0, y = 0]) => ({
      at: move([x, y + 0.012, 0.012]),
      up: [
        move([0, 0, 1])[0] - move([0, 0, 0])[0],
        move([0, 0, 1])[1] - move([0, 0, 0])[1],
        0,
      ] as const,
    })),
    [
      [0.022, 0, accent],
      [0.018, 0.016, accent],
      [0.004, 0.018, ember],
      [0, 0, ember],
    ],
    true,
  );
  for (let i = 0; i < 6; i++)
    key(
      f,
      i === 5 ? accent : cream,
      [0.03, 0.016, 0.014],
      move,
      [-0.115 + i * 0.046, -h - 0.016, 0.014],
      0.003,
    );
  // Dials with a steel ring, a pale face and marks round it.
  for (const [i, [, , , r]] of DIALS.entries()) {
    const face = dial(i);
    const up: Move = ([x, y, z]) => face([x, -z, y]);
    turned(
      f,
      [
        [r + 0.014, -0.012, seal],
        [r + 0.014, 0.004, steel],
        [r + 0.006, 0.014, steel],
        [r, 0.012, seal],
        [r * 0.985, 0.001, 0xe9e2cd],
        [0, 0.001, 0xe9e2cd],
      ],
      20,
      up,
    );
    for (let k = 0; k <= 10; k++) {
      const a = rad(225 - 27 * k);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [near, far, half] = [r * (k % 5 ? 0.78 : 0.66), r * 0.92, k % 5 ? 0.0011 : 0.002];
      const tint = k > 7 ? ember : seal;
      f.quad(
        face([near * c + half * s, near * s - half * c, 0.0025]),
        face([far * c + half * s, far * s - half * c, 0.0025]),
        face([far * c - half * s, far * s + half * c, 0.0025]),
        face([near * c - half * s, near * s + half * c, 0.0025]),
        [tint],
      );
    }
  }
  // Under the dials: rows of switches, each with a guard, and knobs that fingers have worn bright.
  for (const [on, side] of [
    [2, -1],
    [4, 1],
  ] as const) {
    const at = facet(on).move;
    for (let i = 0; i < 4; i++) {
      const x = column(i);
      turned(
        f,
        [
          [0.012, 0, steel],
          [0.012, 0.006, steel],
          [0.005, 0.008, seal],
        ],
        8,
        ([a, b, c]) => at([x + a, ROW - c, b]),
      );
      if (i !== GUARDED)
        rod(
          f,
          bright,
          at([x, ROW, 0.004]),
          at([x, ROW + (i % 2 ? 0.014 : -0.012), 0.03]),
          0.0042,
          6,
        );
      else
        rail(
          f,
          accent,
          [
            at([x - 0.017, -0.075, 0]),
            at([x - 0.017, -0.06, 0.036]),
            at([x + 0.017, -0.06, 0.036]),
            at([x + 0.017, -0.075, 0]),
          ],
          0.003,
          5,
        );
    }
    for (let i = 0; i < 5; i++)
      key(
        f,
        i === (side < 0 ? 0 : 4) ? ember : cream,
        [0.02, 0.011, 0.01],
        at,
        [-0.07 + i * 0.035, -0.105, 0.004],
        0.002,
      );
  }
  for (const on of [1, 5]) {
    const at = facet(on).move;
    for (const [x, y] of on === 1
      ? ([
          [-0.05, -0.06],
          [0.05, -0.06],
        ] as const)
      : ([
          [-0.05, 0.06],
          [0.05, 0.06],
          [-0.05, -0.03],
        ] as const)) {
      turned(
        f,
        [
          [0.026, 0, steel],
          [0.026, 0.004, steel],
          [0.02, 0.006, seal],
          [0.018, 0.026, seal],
          [0.013, 0.03, deep],
          [0, 0.03, deep],
        ],
        12,
        ([a, b, c]) => at([x + a, y - c, b]),
      );
      key(f, pale, [0.004, 0.004, 0.018], at, [x, y + 0.006, 0.0305], 0.001);
    }
    if (on === 5) {
      // The handle that drops the ballast, behind a guard, striped so that nobody pulls it by accident.
      hazard(f, 5, (u, v) => at([0.012 + 0.08 * u, -0.075 + 0.075 * v, 0.003]));
      rail(
        f,
        ember,
        [
          at([0.03, -0.055, 0]),
          at([0.03, -0.05, 0.05]),
          at([0.074, -0.05, 0.05]),
          at([0.074, -0.055, 0]),
        ],
        0.0065,
        6,
      );
    }
  }
  for (const [on, side] of [
    [0, -1],
    [6, 1],
  ] as const) {
    const at = facet(on).move;
    // Fuses in a row on the left and a grille to speak into on the right.
    if (side < 0)
      for (let i = 0; i < 8; i++)
        key(
          f,
          i % 3 ? cream : brass,
          [0.016, 0.034, 0.016],
          at,
          [-0.05 + (i % 4) * 0.033, 0.045 - Math.floor(i / 4) * 0.055, 0.004],
          0.003,
        );
    else
      for (let i = 0; i < 6; i++)
        key(f, seal, [0.1, 0.006, 0.006], at, [0, 0.06 - i * 0.018, 0.002], 0.001);
  }

  // Slim arm rests along the walls. Each yoke stands on a bracket that reaches in from the front.
  for (const side of [-1, 1]) {
    const z = side * 0.53;
    slab(
      f,
      slate,
      [
        [-0.36, 2.74],
        [0.2, 2.74],
        [0.32, 2.77],
        [0.32, 2.82],
        [-0.36, 2.82],
      ],
      0.13,
      moved([0, 0, z]),
      { bevel: 0.016, wear: false },
    );
    plate(
      f,
      (u, v) => [
        lerp(-0.34, 0.24, u),
        2.866 - 0.014 * (2 * v - 1) ** 2 - 0.02 * (2 * u - 1) ** 6,
        z + side * 0.066 * (2 * v - 1),
      ],
      [0, 2.5, z],
      [6, 4],
      () => timber,
      { thick: 0.045, bevel: 0.012, seams: { u: [0.33, 0.66] }, grain: 0.015, wear: false },
    );
    slab(
      f,
      slate,
      [
        [0.24, -0.6],
        [0.24, -0.47],
        [0.44, -0.36],
        [0.54, -0.33],
        [0.64, -0.36],
        [0.67, -0.43],
        [0.6, -0.47],
        [0.46, -0.52],
      ],
      0.05,
      ([x, y, t]) => [x, 2.822 + t, side * -y],
      { bevel: 0.014, wear: false },
    );
    turned(
      f,
      [
        [0.068, 0, steel],
        [0.068, 0.012, steel],
        [0.056, 0.018, seal],
        [0.046, 0.034, seal],
        [0.04, 0.02, seal],
        [0, 0.02, seal],
      ],
      12,
      moved([0.56, 2.846, side * 0.4]),
    );
    for (let i = 0; i < 3; i++)
      block(
        f,
        i ? cream : accent,
        [0.022, 0.01, 0.026],
        [0.45 - i * 0.034, 2.851, side * (0.42 + i * 0.012)],
        [0, 0, 0],
        0.003,
      );
    rod(f, steel, [0.1, 2.74, z], [-0.02, 2.44, side * 0.52], 0.026, 8);
    // Quilted pads along the wall, where a shoulder would hit it.
    pad(f, timber, [side * 86, -20], [side * 127, 8], 5);
    pad(f, timber, [side * 129, -26], [side * 166, 34], 4);
    // A rail to hang on to beside the window, and pipes that go up behind it.
    rail(
      f,
      accent,
      [
        globe(side * 96, 12, 0.92),
        globe(side * 95, 15, 0.82),
        globe(side * 95, 40, 0.8),
        globe(side * 96, 44, 0.9),
      ],
      0.0125,
    );
    for (const [k, tint] of [steel, brass, accent].entries())
      rail(
        f,
        tint,
        [8, 26, 44, 60, 72].map((el) => globe(side * (112 + k * 5), el, 0.905)),
        0.011,
        6,
      );
    for (const el of [20, 52]) pad(f, slate, [side * 109, el], [side * 125, el + 3.5], 1);
  }
  // A valve on the left wall. On the right a mug in its ring, and a chart rolled up behind a strap.
  turned(
    f,
    [
      [0.03, 0, steel],
      [0.03, 0.05, brass],
      [0.014, 0.055, brass],
      [0.014, 0.1, steel],
    ],
    12,
    towards(globe(-104, 12, 0.92), BALL),
  );
  const wheel = facing(globe(-104, 12, 0.81), BALL);
  hose(
    f,
    Array.from({ length: 10 }, (_, k): Triple =>
      wheel([0.055 * Math.cos((k / 10) * TAU), 0.055 * Math.sin((k / 10) * TAU), 0]),
    ),
    0.009,
    () => ember,
    { sides: 6, rows: 20, closed: true },
  );
  for (const a of [0, 2.09, 4.19])
    rod(f, ember, wheel([0, 0, 0]), wheel([0.055 * Math.cos(a), 0.055 * Math.sin(a), 0]), 0.006, 5);
  const mug = moved([0.38, 2.87, 0.61]);
  turned(
    f,
    [
      [0.034, -0.05, ivory],
      [0.036, 0.045, ivory],
      [0.032, 0.046, pale],
      [0.03, 0.02, 0x3a2417],
      [0, 0.02, 0x3a2417],
    ],
    12,
    mug,
  );
  turned(
    f,
    [
      [0.0365, 0.0, accent],
      [0.0368, 0.014, accent],
    ],
    12,
    mug,
  );
  rail(
    f,
    ivory,
    [mug([0, 0.03, 0.034]), mug([0, 0.03, 0.058]), mug([0, -0.015, 0.058]), mug([0, -0.02, 0.034])],
    0.005,
    6,
  );
  turned(
    f,
    [
      [0.046, -0.02, steel],
      [0.05, -0.02, steel],
      [0.05, -0.008, steel],
      [0.046, -0.008, steel],
    ],
    12,
    mug,
  );
  for (const [k, tint] of [0xe6dcc0, 0xcfd9d2, 0xe0c9a0].entries())
    rod(f, tint, globe(100 + k * 5, -2 + k, 0.86), globe(98 + k * 6, 34 - k * 3, 0.85), 0.02, 10);
  pad(f, ember, [97, 10], [114, 14], 1);

  // The seat: a bucket with a high back, wings at the head and a harness in it.
  plate(
    f,
    (u, v) => [
      lerp(-0.3, 0.24, u),
      2.55 + 0.05 * (2 * v - 1) ** 2 + 0.05 * u ** 2,
      lerp(-0.25, 0.25, v),
    ],
    [0, 2.0, 0],
    [6, 6],
    () => cloth,
    {
      thick: 0.09,
      bevel: 0.03,
      seams: { u: [0.3, 0.62], v: [0.24, 0.76] },
      grain: 0.015,
      wear: false,
    },
  );
  plate(
    f,
    (u, v) => [
      -0.36 - 0.14 * v + 0.07 * (2 * u - 1) ** 2,
      lerp(2.6, 3.52, v),
      lerp(-0.25, 0.25, u) * (1 - 0.25 * v ** 2),
    ],
    (_u, v) => [-1.4, lerp(2.6, 3.52, v), 0],
    [7, 9],
    (_u, v) => (v > 0.78 ? timber : cloth),
    {
      thick: 0.09,
      bevel: 0.03,
      seams: { u: [0.25, 0.75], v: [0.27, 0.52, 0.76] },
      grain: 0.015,
      wear: false,
    },
  );
  for (const side of [-1, 1]) {
    rail(
      f,
      ember,
      [
        [-0.44, 3.42, side * 0.1],
        [-0.37, 3.2, side * 0.12],
        [-0.29, 2.9, side * 0.13],
        [-0.24, 2.62, side * 0.17],
      ],
      0.012,
      5,
    );
    rod(f, slate, [-0.5, 2.5, side * 0.2], [-0.62, 3.4, side * 0.2], 0.03, 8);
  }
  block(f, slate, [0.52, 0.1, 0.42], [-0.05, 2.45, 0], [0, 0, 0], 0.02);
  // The deck, and the two treadles' bracket in front of the lower window.
  turned(
    f,
    [
      [0, 2.375, seal],
      [0.4, 2.375, seal],
    ],
    16,
    ([x, y, z]) => [Math.min(x * 1.0 - 0.05, 0.3), y, z],
  );
  for (const side of [-1, 1])
    rod(f, steel, [0.66, 2.36, side * 0.05], [0.66, 2.36, side * 0.3], 0.013, 8);
  rod(f, steel, [0.66, 2.36, 0.3], [0.6, 2.62, 0.42], 0.016, 8);
  rod(f, steel, [0.66, 2.36, -0.3], [0.6, 2.62, -0.42], 0.016, 8);
  // Overhead, within reach: breakers in rows, a guarded key, and the housing of the lamp.
  const above = facing(globe(0, 83, 0.86), [0.06, 3.3, 0]);
  slab(
    f,
    slate,
    [
      [-0.27, -0.11],
      [0.27, -0.11],
      [0.3, 0.0],
      [0.24, 0.13],
      [-0.24, 0.13],
      [-0.3, 0.0],
    ],
    0.05,
    above,
    { bevel: 0.014, wear: false },
  );
  for (let i = 0; i < 14; i++) {
    const [x, y] = [-0.2 + (i % 7) * 0.066, i < 7 ? 0.07 : 0.015];
    key(f, seal, [0.04, 0.012, 0.03], above, [x, y, 0.028], 0.003);
    rod(
      f,
      i % 5 === 2 ? accent : bright,
      above([x, y, 0.03]),
      above([x, y + (i % 4 ? 0.012 : -0.012), 0.055]),
      0.0045,
      6,
    );
  }
  for (const side of [-1, 1])
    rail(
      f,
      accent,
      [
        above([side * 0.33, -0.12, -0.02]),
        above([side * 0.33, -0.1, 0.06]),
        above([side * 0.33, 0.1, 0.06]),
        above([side * 0.33, 0.12, -0.02]),
      ],
      0.0125,
    );
  turned(
    f,
    [
      [0.085, 0, steel],
      [0.09, 0.02, slate],
      [0.075, 0.034, slate],
      [0.066, 0.02, seal],
    ],
    14,
    ([x, y, z]) => above([x, -0.05 - z * 0.55, 0.02 + y]),
  );
  return f;
}

/** The inside of the part that opens. */
function lid(): Forge {
  const f = new Forge(0);
  skin(
    f,
    WITHIN,
    { only: CANOPY, without: [WINDOW] },
    (_az, el) => (el < -14 ? slate : pale),
    true,
  );
  reveal(f, WINDOW, 72, ivory);
  // The two ribs, padded on this side.
  for (const side of [-1, 1]) {
    const line = Array.from({ length: 13 }, (_, i) => {
      const el = lerp(-11, 51, i / 12);
      const at = globe(side * (31 - 0.06 * (el - 19)), el, WITHIN);
      return { at, up: [BALL[0] - at[0], BALL[1] - at[1], -at[2]] as const };
    });
    sweep(
      f,
      line,
      turnedIn([
        [-0.026, -0.06, seal],
        [-0.022, 0.012, slate],
        [-0.01, 0.024, slate],
        [0.01, 0.024, slate],
        [0.022, 0.012, slate],
        [0.026, -0.06, seal],
      ]),
      false,
    );
  }
  // Two latches, and handles to pull it shut by.
  for (const side of [-1, 1]) {
    rail(
      f,
      accent,
      [
        globe(side * 71, 2, 0.91),
        globe(side * 70, 4, 0.83),
        globe(side * 70, 26, 0.82),
        globe(side * 71, 28, 0.9),
      ],
      0.0125,
    );
    pad(f, slate, [side * 66, 36], [side * 73, 44], 1);
  }
  // Somebody's picture of home, and a note under it, stuck to the frame with tape.
  const photo = facing(globe(-56, 47, 0.86));
  const sheet = (l: number, b: number, w: number, h: number, z: number, tint: number) =>
    f.quad(photo([l, b, z]), photo([l + w, b, z]), photo([l + w, b + h, z]), photo([l, b + h, z]), [
      tint,
    ]);
  sheet(-0.05, -0.036, 0.1, 0.076, 0, 0xf6f1e4);
  sheet(-0.044, -0.026, 0.088, 0.06, 0.001, 0xf2b98a);
  sheet(-0.044, -0.026, 0.088, 0.026, 0.0015, 0x2f7f92);
  sheet(0.008, 0.0, 0.016, 0.014, 0.002, 0xfff2c4);
  sheet(-0.03, -0.006, 0.026, 0.007, 0.0022, 0xb5432a);
  sheet(-0.018, 0.001, 0.0025, 0.022, 0.0022, seal);
  sheet(-0.026, 0.032, 0.05, 0.014, 0.003, 0xd9cf9f);
  const note = facing(globe(-60, 38, 0.865));
  f.quad(
    note([-0.03, -0.03, 0]),
    note([0.034, -0.034, 0]),
    note([0.036, 0.03, 0]),
    note([-0.028, 0.034, 0]),
    [0xf5d565],
  );
  for (let i = 0; i < 4; i++)
    f.quad(
      note([-0.022, 0.016 - i * 0.012, 0.001]),
      note([0.024 - (i % 2) * 0.012, 0.0145 - i * 0.012, 0.001]),
      note([0.024 - (i % 2) * 0.012, 0.018 - i * 0.012, 0.001]),
      note([-0.022, 0.0195 - i * 0.012, 0.001]),
      [seal],
    );
  return f;
}

/** A small whale out of driftwood on a cord, with an orange bead over it. */
function whale(): Forge {
  const f = new Forge(0);
  rod(f, seal, [0, 0, 0], [0, -0.1, 0], 0.0018, 5);
  f.rock(accent, 0.009, { at: [0, -0.075, 0], grain: 0 }, 1);
  const wood = (u: number) => (u > 0.5 ? 0xb58a58 : 0xd9b98a);
  plate(
    f,
    (u, v) => {
      const a = u * TAU;
      const x = lerp(0.055, -0.05, v);
      const r = 0.026 * Math.sin(Math.PI * clamp(v * 0.9 + 0.07, 0, 1)) ** 0.62;
      return [x, -0.125 + r * 0.92 * Math.sin(a) + 0.012 * v ** 3, r * 0.8 * Math.cos(a)];
    },
    (_u, v) => [lerp(0.055, -0.05, v), -0.125 + 0.012 * v ** 3, 0],
    [12, 9],
    wood,
    { thick: 0.002, bevel: 0, grain: 0.05 },
  );
  slab(
    f,
    0xb58a58,
    [
      [-0.045, 0],
      [-0.08, 0.03],
      [-0.09, 0.022],
      [-0.072, 0],
      [-0.09, -0.022],
      [-0.08, -0.03],
    ],
    0.007,
    ([x, y, z]) => [x, -0.112 + z - (x + 0.045) * 0.4, y],
    { bevel: 0.002, wear: false },
  );
  for (const side of [-1, 1])
    slab(
      f,
      0xa57c4d,
      [
        [0.02, 0],
        [0.0, 0],
        [-0.018, 0.035],
        [-0.004, 0.034],
      ],
      0.005,
      ([x, y, z]) => [x, -0.137 + z - y * 0.35, side * (0.016 + y)],
      { bevel: 0.0015, wear: false },
    );
  return f;
}
/** Four soft blades in a hoop, clipped to the frame. */
function fan(): Forge {
  const f = new Forge(0);
  const face = facing([0, 0, 0], [-1, 0.25, 0.7]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (r: number, w: number, z: number) => face([r * c - w * s, r * s + w * c, z]);
    for (const way of [1, -1]) {
      const corners = [
        at(0.01, -0.006, 0.004),
        at(0.048, -0.02, 0.009),
        at(0.048, 0.02, -0.007),
        at(0.01, 0.006, -0.004),
      ] as const;
      if (way > 0) f.quad(...corners, [accent]);
      else f.quad(corners[3], corners[2], corners[1], corners[0], [accent]);
    }
  }
  return f;
}
function cage(): Forge {
  const f = new Forge(0);
  const face = facing(FAN, [FAN[0] - 1, FAN[1] + 0.25, FAN[2] + 0.7]);
  const ring = (r: number, z: number, thick: number, tint: number) => {
    hose(
      f,
      Array.from({ length: 10 }, (_, k): Triple =>
        face([r * Math.cos((k / 10) * TAU), r * Math.sin((k / 10) * TAU), z]),
      ),
      thick,
      () => tint,
      { sides: 5, rows: 18, closed: true },
    );
  };
  ring(0.058, 0, 0.0045, seal);
  ring(0.026, 0.016, 0.0022, steel);
  for (let i = 0; i < 6; i++) {
    const [c, s] = [Math.cos((i / 6) * TAU), Math.sin((i / 6) * TAU)];
    rod(f, steel, face([0.058 * c, 0.058 * s, 0]), face([0.02 * c, 0.02 * s, 0.017]), 0.0016, 4);
  }
  turned(
    f,
    [
      [0, -0.05, seal],
      [0.02, -0.048, seal],
      [0.024, -0.02, seal],
      [0.01, -0.006, steel],
    ],
    12,
    ([x, y, z]) => face([x, z, y]),
  );
  rail(
    f,
    seal,
    [face([0, -0.055, -0.01]), face([0, -0.09, -0.02]), globe(-54, -8, 0.92)],
    0.006,
    6,
  );
  return f;
}
const needle = (i: number): Forge => {
  const f = new Forge(0);
  const r = DIALS[i]?.[3] ?? 0.05;
  const face = dial(i);
  const [o] = [face([0, 0, 0])];
  const at = (x: number, y: number, z: number): Triple => {
    const p = face([x, y, z]);
    return [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  };
  f.quad(
    at(-0.003, -r * 0.2, 0.005),
    at(0.003, -r * 0.2, 0.005),
    at(0.0008, r * 0.86, 0.005),
    at(-0.0008, r * 0.86, 0.005),
    [ember],
  );
  turned(
    f,
    [
      [0.008, 0.002, seal],
      [0.007, 0.008, seal],
      [0, 0.009, seal],
    ],
    10,
    ([x, y, z]) => at(x, -z, y),
  );
  return f;
};
/** A treadle with a ribbed face. */
function treadle(): Forge {
  const f = new Forge(0);
  block(f, slate, [0.03, 0.2, 0.012], [0.0, 0.0, 0], [0, 0, 0], 0.004);
  block(f, seal, [0.022, 0.17, 0.1], [-0.018, 0.03, 0], [0, 0, 0.0], 0.008);
  for (let i = 0; i < 4; i++)
    block(
      f,
      i === 3 ? accent : steel,
      [0.008, 0.012, 0.09],
      [-0.032, -0.03 + i * 0.04, 0],
      [0, 0, 0],
      0.002,
    );
  return f;
}

/** Fixed lights that are baked into the paint: a warm one overhead, the window, and the screen. */
const cabinLamps: readonly Lamp[] = [
  { at: [0.1, 3.86, 0], colour: 0xffc98a, power: 1.5, reach: 0.75 },
  { at: [0.95, 3.5, 0], colour: 0xcfe9f2, power: 0.55, reach: 0.9 },
  { at: [0.55, 2.98, 0], colour: 0x8fe6e4, power: 0.6, reach: 0.3 },
  { at: [-0.1, 2.5, 0.0], colour: 0xffb978, power: 0.4, reach: 0.6 },
];
const roomy = { min: [-0.8, 2.3, -0.92], max: [1.04, 4.12, 0.92] } as const;

/** Everything that is seen from the seat, hung on the same bones as the outside. */
function inside(): { readonly cabin: Skin; readonly glow: Skin } {
  const room = new Assembly(true);
  const bake = (bone: string, f: Forge, at: Triple = [0, 0, 0], mirror = false) => {
    const stood = new Forge(0).graft(f, ([x, y, z]) => [x + at[0], y + at[1], z + at[2]]);
    room.fixed(bone, stood.bakeRoom(cabinLamps, 0x77716a, roomy), mirror);
  };
  bake('torso', cockpit());
  bake('canopy', lid());
  bake('canopy', cage());
  bake('charm', whale(), CHARM);
  bake('fan', fan(), FAN);
  for (const i of [0, 1, 2]) bake(`needle${i}`, needle(i), dial(i)([0, 0, 0]));
  const [yoke, foot] = [paired['yoke'], paired['pedal']] as [Triple, Triple];
  for (const side of ['R', 'L']) {
    bake(`pedal${side}`, treadle(), foot, side === 'L');
    bake(`yoke${side}`, grip(), yoke, side === 'L');
  }

  const lit = new Assembly(true);
  const lights = new Forge(0);
  const above = facing(globe(0, 83, 0.86), [0.06, 3.3, 0]);
  turned(
    lights,
    [
      [0.068, 0, 0xffe6bd],
      [0.04, 0.012, 0xfff1d8],
      [0, 0.016, 0xfff6e6],
    ],
    12,
    ([x, y, z]) => above([x, -0.05 - z * 0.55, 0.036 + y]),
  );
  const dot = (move: Move, [x, y]: readonly [number, number], tint: number, size = 0.0065) => {
    turned(
      lights,
      [
        [size, 0, tint],
        [size * 0.7, 0.004, tint],
        [0, 0.005, tint],
      ],
      8,
      ([a, b, c]) => move([x + a, y - c, b + 0.004]),
    );
  };
  const [left, right] = [facet(2).move, facet(4).move];
  for (let i = 0; i < 4; i++) {
    dot(left, [-0.075 + i * 0.05, -0.03], [0x6fe8d2, 0x6fe8d2, 0xffb35c, 0x6fe8d2][i] ?? ember);
    dot(right, [-0.075 + i * 0.05, -0.03], [0x6fe8d2, 0xff6a4a, 0x6fe8d2, 0x6fe8d2][i] ?? ember);
  }
  for (let i = 0; i < 6; i++)
    dot(facet(0).move, [-0.06 + i * 0.022, -0.065], i > 3 ? 0xffb35c : 0x6fe8d2, 0.005);
  for (let i = 0; i < 7; i++)
    dot(above, [-0.2 + i * 0.066, 0.1], i === 4 ? 0xffb35c : 0x6fe8d2, 0.004);
  // A line of light under the edge of the hood, and one along the deck to find the treadles by.
  for (let i = 0; i + 1 < CORNERS.length; i++) {
    const [a = 0, b = 0] = [CORNERS[i], CORNERS[i + 1]];
    lights.quad(
      round(a, 0.79, 2.9565),
      round(b, 0.79, 2.9565),
      round(b, 0.8, 2.9545),
      round(a, 0.8, 2.9545),
      [0xffc78a],
    );
  }
  lit.add('torso', lights);
  return { cabin: room.build(), glow: lit.build() };
}
/** The face of the screen. Its picture is drawn by somebody else. */
function pane(): BufferGeometry {
  const { move } = facet(3);
  const [w, h] = [SCREEN[0] / 2, SCREEN[1] / 2];
  const corners = [
    [-w, -h],
    [w, -h],
    [w, h],
    [-w, -h],
    [w, h],
    [-w, h],
  ] as const;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute(
      corners.flatMap(([x, y]) => place(move([x, y + 0.012, 0.016]))),
      3,
    ),
  );
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      corners.flatMap(([x, y]) => [x / SCREEN[0] + 0.5, y / SCREEN[1] + 0.5]),
      2,
    ),
  );
  geometry.computeVertexNormals();
  return geometry;
}

// ------------------------------------------------------------------------------------- Whole

export interface AtlasParts {
  readonly hull: Skin;
  readonly glow: Skin;
  readonly glass: BufferGeometry;
  /** The cockpit with its light baked in, and the small lamps in it. */
  readonly cabin: Skin;
  readonly cabinGlow: Skin;
  readonly screen: BufferGeometry;
}
/** A skin as it lies in one stance, with no bones in it any more. */
function frozen(skin_: BufferGeometry, rig: Rig): BufferGeometry {
  const geometry = new BufferGeometry();
  const matrices = rig.bones.map((bone, i) =>
    new Matrix4().multiplyMatrices(bone.matrixWorld, rig.skeleton.boneInverses[i] ?? new Matrix4()),
  );
  const list = skin_.index;
  const count = list ? list.count : skin_.getAttribute('position').count;
  const [indices, weights] = [skin_.getAttribute('skinIndex'), skin_.getAttribute('skinWeight')];
  for (const name of ['position', 'normal', 'color']) {
    const from = skin_.getAttribute(name);
    const to = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const at = list ? list.getX(i) : i;
      u.fromBufferAttribute(from, at);
      if (name !== 'color') {
        const share = weights.getX(at);
        const [first, second] = [matrices[indices.getX(at)] ?? m, matrices[indices.getY(at)] ?? m];
        v.copy(u);
        if (name === 'position') u.applyMatrix4(first).lerp(v.applyMatrix4(second), 1 - share);
        else
          u.transformDirection(first)
            .lerp(v.transformDirection(second), 1 - share)
            .normalize();
      }
      u.toArray(to, i * 3);
    }
    geometry.setAttribute(name, new BufferAttribute(to, 3));
  }
  geometry.computeBoundingSphere();
  return geometry;
}
/** Everything on the outside in one piece with no bones in it, just as this rig holds it. */
export function solidAtlas(rig: Rig): BufferGeometry {
  const { hull, glow } = atlasParts();
  const plain = [hull, glow].map((part) =>
    frozen(
      outfit(part, () => false),
      rig,
    ),
  );
  const whole = mergeGeometries(plain);
  for (const geometry of plain) geometry.dispose();
  return whole;
}
function build(): AtlasParts {
  const [hull, glow] = [outside(), shining()];
  const { cabin, glow: cabinGlow } = inside();
  return { hull, glow, glass: glazing(), cabin, cabinGlow, screen: pane() };
}
function glazing(): BufferGeometry {
  const panes = [
    { bone: 'canopy', shape: dome(WINDOW, R - 0.02, HINGE), at: HINGE },
    { bone: 'torso', shape: dome(LOWER, R - 0.03, [0, 0, 0]), at: [0, 0, 0] as const },
  ].map(({ bone, shape, at }) => {
    const count = shape.getAttribute('position').count;
    shape.translate(...at).rotateY(Math.PI / 2);
    shape.setAttribute(
      'skinIndex',
      new BufferAttribute(
        new Uint8Array(count * 4).fill(0).map((_, i) => (i % 4 ? 0 : (order.get(bone) ?? 0))),
        4,
      ),
    );
    shape.setAttribute(
      'skinWeight',
      new BufferAttribute(
        new Uint8Array(count * 4).map((_, i) => (i % 4 ? 0 : 255)),
        4,
        true,
      ),
    );
    return shape;
  });
  const geometry = mergeGeometries(panes);
  for (const pane of panes) pane.dispose();
  return geometry;
}

/** Places that others have to know, in the suit's own frame. */
export const atlasPlaces = {
  ball: place(BALL),
  /** Metres from its middle to the lining of the cockpit. */
  within: WITHIN,
  /** The right one of each. The left one mirrors it. */
  yoke: place(paired['yoke'] ?? [0, 0, 0]),
  pedal: place(paired['pedal'] ?? [0, 0, 0]),
  /** The right lamp and the right nacelle. */
  lamp: place(paired['lamp'] ?? [0, 0, 0]),
  nacelle: place(paired['nacelle'] ?? [0, 0, 0]),
} as const;

let made: AtlasParts | null = null;
/** Built on first use and shared by every Atlas. */
export const atlasParts = (): AtlasParts => (made ??= build());

/** What an Atlas wears on the outside with some of its modules on. */
export interface Outfit {
  readonly hull: BufferGeometry;
  readonly glow: BufferGeometry;
}
const outfits = new Map<string, Outfit>();
/** The modules that can be seen from outside. */
const seen = [
  'itm_deep_frame',
  'itm_heavy_cutter',
  'itm_second_basket',
  'itm_lamp_crown',
  'itm_twin_jets',
];
/** Every frame made for the deep goes on over the same ribs and rings. */
const frames = ['itm_deep_frame', 'itm_draught_brace', 'itm_still_brace'];
/** Shared by every Atlas that wears the same things, and kept until everything is let go. */
export function atlasOutfit(fitted: (item: string) => boolean): Outfit {
  const has = (item: string) => (item === 'itm_deep_frame' ? frames.some(fitted) : fitted(item));
  const key = seen.filter(has).join();
  let found = outfits.get(key);
  if (!found) {
    const { hull, glow } = atlasParts();
    outfits.set(key, (found = { hull: outfit(hull, has), glow: outfit(glow, has) }));
  }
  return found;
}
export function releaseAtlas(): void {
  if (!made) return;
  const { hull, glow, glass, cabin, cabinGlow, screen } = made;
  for (const part of [
    hull.geometry,
    glow.geometry,
    glass,
    cabin.geometry,
    cabinGlow.geometry,
    screen,
  ])
    part.dispose();
  for (const outfit_ of outfits.values())
    for (const part of [outfit_.hull, outfit_.glow]) part.dispose();
  outfits.clear();
  made = null;
}
