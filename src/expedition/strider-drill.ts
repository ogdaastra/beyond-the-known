import {
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Material,
  type MeshStandardMaterial,
} from 'three';
import type { Grasp, Vec3 } from '../contracts';
import { Forge } from './forge';
import { between, block, bolt, fixed, sides } from './fittings';
import { mount } from './manta-mounts';
import { accent, deep, place, seal, slate, steel, type Triple } from './strider-plan';

/**
 * The drill under the bumper of a Strider: it is carried across the nose, comes forward on two
 * arms, stands itself up and is pushed down a mast. Drawn on the plan, with the nose along +X.
 */

/** The middle of its mast when it is folded away, and how far that comes forward and up. */
const HEAD: Triple = [2.47, 0.2, 0];
const REACH = 0.42;
const RISE = 0.56;
/** How far under its middle the arms take hold, and where they come out of the frame. */
const HOLD = -0.28;
const ROOT: Triple = [2.2, 0.16, 0.14];
/** Half the mast, and the length of the bit under the motor that slides on it. */
const HALF = 0.7;
const BIT = 1.24;
/** From the mast to the middle of the bit. */
const OFF = 0.18;
const TOP = 0.62;
/** How far the motor slides down it. */
export const STROKE = 1.02;
const SCREW = 0.105;
const TURNS = 6;
/** Where the bit goes into the ground, in the rover's own frame, at the height of its axles. */
export const BITE: Vec3 = place([HEAD[0] + REACH + OFF, 0, 0]);
/** The four feet that hold it down, and how far each of them reaches. */
export const FEET: readonly Vec3[] = (
  [
    [2.5, 0, -0.87],
    [2.5, 0, 0.87],
    [-2.56, 0, -0.72],
    [-2.56, 0, 0.72],
  ] as const
).map(place);
const FOOT_UP = 0.06;
const FOOT_DOWN = -0.62;

const bright = 0xb9c4c8;
const gum = 0xa8a06a;
const crust = 0x5d5a3e;
const shell = 0x7d2f1e;
const horn = 0x1d1512;

/** Arms and sleeves that stay on the frame. */
function frame(): Forge {
  const f = new Forge(0);
  for (const side of sides) {
    block(f, seal, [0.34, 0.1, 0.1], [2.28, ROOT[1], side * ROOT[2]], 0.014);
    block(f, slate, [0.04, 0.13, 0.12], [2.36, ROOT[1], side * ROOT[2]], 0.02);
  }
  for (const [z, , x] of FEET.map(([a, b, c]) => [a, b, -c] as const)) {
    f.tube(slate, 0.052, 0.052, 0.4, 14, { at: [x, 0.33, z], grain: 0 });
    f.tube(accent, 0.058, 0.058, 0.045, 14, { at: [x, 0.16, z], grain: 0 });
    f.tube(seal, 0.058, 0.058, 0.03, 14, { at: [x, 0.5, z], grain: 0 });
    const back = Math.sign(x);
    block(f, seal, [0.12, 0.09, 0.09], [x - back * 0.08, 0.36, z], 0.014);
  }
  return f;
}

/** What the mast turns on, and the bracket under it that its arms are fixed to. */
function plate(): Forge {
  const f = new Forge(0);
  f.tube(accent, 0.12, 0.12, 0.04, 24, { at: [-0.066, 0, 0], turn: [0, 0, Math.PI / 2], grain: 0 });
  block(f, slate, [0.026, 0.4, 0.2], [-0.092, -0.13, 0], 0.008);
  f.tube(steel, 0.024, 0.024, 0.3, 12, {
    at: [-0.1, HOLD, 0],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  for (const side of sides)
    f.tube(seal, 0.036, 0.036, 0.05, 14, {
      at: [-0.1, HOLD, side * 0.14],
      turn: [Math.PI / 2, 0, 0],
      grain: 0,
    });
  return f;
}
/** One of the two arms that carry it, a metre long out of its origin. */
function arm(): Forge {
  const f = new Forge(0);
  block(f, steel, [1, 0.05, 0.034], [0.5, 0, 0], 0.01);
  block(f, bright, [1, 0.016, 0.012], [0.5, 0.034, 0], 0.004);
  return f;
}

/** The mast, upright about its middle. */
function mast(): Forge {
  const f = new Forge(0);
  block(f, slate, [0.05, HALF * 2, 0.13], [-0.02, 0, 0], 0.01);
  for (const side of sides) {
    block(f, steel, [0.03, HALF * 2 - 0.04, 0.026], [0.018, 0, side * 0.046], 0.006);
    block(f, accent, [0.09, 0.05, 0.16], [0, side * (HALF - 0.01), 0], 0.012);
  }
  // A rack for the motor to climb on.
  for (const y of between(-HALF + 0.07, HALF - 0.07, 26))
    f.box(deep, [0.014, 0.022, 0.05], { at: [0.01, y, 0], grain: 0 });
  // A ring at its foot that keeps the bit in line, in two jaws.
  for (const side of sides)
    block(f, slate, [0.16, 0.035, 0.03], [0.1, -HALF + 0.05, side * 0.125], 0.008);
  f.hoop(steel, 0.128, 0.016, 26, {
    at: [OFF, -HALF + 0.05, 0],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  for (const y of [-0.5, 0.5])
    fixed(f, mount([-0.046, y, 0], [-1, 0, 0]), (g) => {
      for (const x of sides) bolt(g, x * 0.04, 0, 0, 0.011);
    });
  return f;
}

/** The motor on the slide, with its origin where the bit begins. */
function motor(): Forge {
  const f = new Forge(0);
  block(f, accent, [0.17, 0.2, 0.19], [-0.02, 0.11, 0], 0.026);
  block(f, seal, [0.07, 0.15, 0.11], [-0.135, 0.1, 0], 0.012);
  f.tube(slate, 0.075, 0.085, 0.09, 20, { at: [0, 0.25, 0], grain: 0 });
  f.tube(seal, 0.05, 0.06, 0.03, 20, { at: [0, 0.31, 0], grain: 0 });
  for (const y of [0.225, 0.25, 0.275])
    f.hoop(deep, 0.082, 0.006, 20, { at: [0, y, 0], turn: [Math.PI / 2, 0, 0], grain: 0 });
  f.tube(steel, 0.05, 0.05, 0.05, 18, { at: [0, -0.012, 0], grain: 0 });
  for (const side of sides)
    fixed(f, mount([0.066, 0.11, side * 0.06], [1, 0, 0]), (g) => {
      for (const y of sides) bolt(g, 0, y * 0.065, 0, 0.011);
    });
  return f;
}

/** The bit: a screw round a shaft, hanging from its origin, with teeth at the end. */
function bit(): Forge {
  const f = new Forge(0);
  f.tube(steel, 0.032, 0.032, BIT - 0.06, 14, { at: [0, -(BIT - 0.06) / 2, 0], grain: 0 });
  const steps = 20;
  const [from, to] = [-0.13, -BIT + 0.05];
  const spot = (i: number, radius: number, lift = 0): Vec3 => {
    const a = (i / steps) * Math.PI * 2;
    return [
      radius * Math.cos(a),
      from + ((to - from) * i) / (steps * TURNS) + lift,
      radius * Math.sin(a),
    ];
  };
  const thick = 0.009;
  for (let i = 0; i < steps * TURNS; i++) {
    const outer = SCREW * Math.min(1, 0.55 + i / 12);
    const next = SCREW * Math.min(1, 0.55 + (i + 1) / 12);
    const rows = [
      [
        spot(i, 0.03, thick),
        spot(i + 1, 0.03, thick),
        spot(i + 1, next, thick),
        spot(i, outer, thick),
      ],
      [spot(i, outer), spot(i + 1, next), spot(i + 1, 0.03), spot(i, 0.03)],
      [spot(i, outer, thick), spot(i + 1, next, thick), spot(i + 1, next), spot(i, outer)],
    ] as const;
    for (const [k, [a, b, c, d]] of rows.entries()) f.quad(d, c, b, a, [k === 2 ? bright : steel]);
  }
  f.cone(accent, 0.05, 0.11, 8, { at: [0, -BIT - 0.02, 0], turn: [Math.PI, 0, 0], grain: 0 });
  for (const i of [0, 1, 2]) {
    const a = (i / 3) * Math.PI * 2;
    f.box(accent, [0.07, 0.055, 0.022], {
      at: [0.062 * Math.cos(a), -BIT + 0.035, 0.062 * Math.sin(a)],
      turn: [0.35, -a, 0],
      grain: 0,
    });
  }
  return f;
}

/** One lump of gum round the shaft, about its middle, with some of what made it stuck in it. */
function lump(): Forge {
  const f = new Forge(0);
  const bulge = (x: number, y: number, z: number) =>
    1 +
    0.16 * Math.sin(5.1 * x + 1.3) * Math.sin(4.3 * y + 0.4) +
    0.13 * Math.sin(8.3 * z + 2 * y) +
    0.07 * Math.sin(13 * x - 11 * y + 9 * z);
  const shape = new IcosahedronGeometry(1, 9);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const r = bulge(x, y, z);
    // It has run down a little before it set.
    const sag = 1 - 0.22 * Math.max(-0.4, y);
    at.setXYZ(i, x * r * sag * 0.118, y * r * 0.15, z * r * sag * 0.118);
  }
  f.part(shape, crust, { tip: gum, grain: 0 });
  for (const [a, y, long] of [
    [0.4, -0.1, 0.1],
    [2.3, -0.115, 0.07],
    [4.1, -0.09, 0.12],
  ] as const)
    f.cone(gum, 0.017, long, 7, {
      at: [0.075 * Math.cos(a), y - long / 2, 0.075 * Math.sin(a)],
      turn: [Math.PI, 0, 0],
      grain: 0,
    });
  // Backs of those that are stuck in it, lying every way.
  for (let i = 0; i < 17; i++) {
    const y = -0.8 + 0.1 * i;
    const [a, flat] = [i * 2.4, Math.sqrt(1 - y * y)];
    const n: Vec3 = [flat * Math.cos(a), y, flat * Math.sin(a)];
    const r = bulge(...n) * (1 - 0.22 * Math.max(-0.4, y));
    fixed(f, mount([n[0] * r * 0.119, y * bulge(...n) * 0.151, n[2] * r * 0.119], n), (g) => {
      const turn = i * 1.7;
      g.rock(shell, 0.013, { turn: [0, 0, turn], scale: [0.85, 1.6, 0.6], grain: 0 }, 1);
      g.rock(
        horn,
        0.0075,
        { at: [-0.021 * Math.sin(turn), 0.021 * Math.cos(turn), 0], scale: [1, 1, 0.7], grain: 0 },
        1,
      );
    });
  }
  return f;
}

/** A foot on its rod, with its sole at the origin. */
function foot(): Forge {
  const f = new Forge(0);
  f.tube(bright, 0.03, 0.03, 0.72, 14, { at: [0, 0.39, 0], grain: 0 });
  f.tube(seal, 0.05, 0.06, 0.05, 14, { at: [0, 0.055, 0], grain: 0 });
  f.tube(slate, 0.1, 0.13, 0.035, 20, { at: [0, 0.018, 0], grain: 0 });
  return f;
}

export interface DrillParts {
  readonly frame: BufferGeometry;
  readonly plate: BufferGeometry;
  readonly arm: BufferGeometry;
  readonly mast: BufferGeometry;
  readonly motor: BufferGeometry;
  readonly bit: BufferGeometry;
  readonly lump: BufferGeometry;
  readonly foot: BufferGeometry;
}
let made: DrillParts | null = null;
/** Built on first use and shared by every Strider. */
export function drillParts(): DrillParts {
  if (made) return made;
  const built = (f: Forge, finer = 2) => {
    const geometry = f.buildSmooth(0, 0.6, finer);
    geometry.rotateY(Math.PI / 2);
    geometry.computeBoundingSphere();
    return geometry;
  };
  return (made = {
    frame: built(frame()),
    plate: built(plate()),
    arm: built(arm()),
    mast: built(mast()),
    motor: built(motor()),
    bit: built(bit()),
    lump: built(lump()),
    foot: built(foot()),
  });
}
export function releaseDrill(): void {
  if (made) for (const geometry of Object.values(made)) (geometry as BufferGeometry).dispose();
  made = null;
}

/** What the drill looks like at the moment. */
export interface DrillFrame {
  /** The share of the way out that it is, and how fast it turns, 0 to 1. */
  readonly out: number;
  readonly spin: number;
  /** From the ground under it to as deep as it goes, 0 to 1. */
  readonly deep: number;
  readonly gunk: number;
  /** How hard it labours, 0 to 1, and whether it is stuck fast. */
  readonly strain: number;
  readonly bound: boolean;
  /** Height of the ground at the bit and under each foot, in the rover's own frame. */
  readonly ground: number;
  readonly soles: readonly number[];
}

/** Six lumps, from the lowest, which come one after another as it clogs. */
export const LUMPS = 6;
const spots = [-0.98, -0.72, -1.1, -0.5, -0.86, -0.3].map((y, i) => ({
  at: new Vector3(0.035 * Math.cos(i * 2.2), y, 0.035 * Math.sin(i * 2.2)),
  turn: i * 1.9,
  size: 0.88 + 0.1 * ((i * 7) % 4),
}));
const UP = new Vector3(0, 1, 0);
const ease = (t: number, from: number, to: number) => {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

/** The drill of one Strider in the world. */
export class DrillView {
  readonly root = new Group();
  private readonly plate: Mesh;
  private readonly arms: readonly [left: Mesh, right: Mesh];
  private readonly head = new Group();
  private readonly slide = new Group();
  private readonly bit = new Group();
  private readonly lumps: Mesh[];
  private readonly feet: InstancedMesh;
  private readonly fixed: Mesh;
  private readonly place_ = new Matrix4();
  private readonly spot = new Vector3();
  private readonly turn = new Quaternion();
  private readonly size = new Vector3(1, 1, 1);
  private age = 0;
  private laid = -1;

  constructor(paint: Material, gummy: MeshStandardMaterial) {
    const parts = drillParts();
    const { root, head, slide, bit } = this;
    this.fixed = new Mesh(parts.frame, paint);
    this.plate = new Mesh(parts.plate, paint);
    this.arms = [new Mesh(parts.arm, paint), new Mesh(parts.arm, paint)];
    root.add(this.fixed, this.plate, ...this.arms, head);
    head.add(new Mesh(parts.mast, paint), slide);
    slide.add(new Mesh(parts.motor, paint), bit);
    bit.add(new Mesh(parts.bit, paint));
    this.lumps = spots.map(({ at, turn }) => {
      const mesh = new Mesh(parts.lump, gummy);
      mesh.position.copy(at);
      mesh.rotation.y = turn;
      mesh.visible = false;
      bit.add(mesh);
      return mesh;
    });
    this.feet = new InstancedMesh(parts.foot, paint, FEET.length);
    this.feet.instanceMatrix.setUsage(DynamicDrawUsage);
    this.feet.boundingSphere = new Sphere(new Vector3(), 3.4);
    root.add(this.feet);
  }

  /** The next lump that a hand would pull off: the last one to have come. */
  private get next(): Mesh | null {
    return this.lumps.findLast((lump) => lump.visible) ?? null;
  }
  /** A fist round that lump, which gives way. */
  grasp(): Grasp | null {
    const lump = this.next;
    if (!lump) return null;
    const { spot } = this;
    const out = new Vector3();
    return {
      way: 'grip',
      thick: 0.05,
      holds: 0.42,
      pulls: 0.16,
      at: (frame) => {
        if (!lump.parent) return false;
        lump.updateWorldMatrix(true, false);
        spot.setFromMatrixPosition(lump.matrixWorld);
        // It is taken from the front of the rover, whichever way the bit has stopped.
        this.root.updateWorldMatrix(true, false);
        out.set(0, 0.25, -1).transformDirection(this.root.matrixWorld);
        const side = this.turn.setFromRotationMatrix(this.head.matrixWorld);
        const along = this.size.set(0, 1, 0).applyQuaternion(side);
        along.addScaledVector(out, -along.dot(out)).normalize();
        const across = new Vector3().crossVectors(along, out);
        frame.makeBasis(across, along, out).setPosition(spot.addScaledVector(out, 0.05));
        this.size.set(1, 1, 1);
        return true;
      },
    };
  }
  /** Where the lump that comes off next is, in the world. */
  lumpAt(out: Vector3): Vector3 {
    const from = this.next ?? this.bit;
    from.updateWorldMatrix(true, false);
    return out.setFromMatrixPosition(from.matrixWorld);
  }

  update(dt: number, frame: DrillFrame, hidden: boolean, still: boolean): void {
    const { out, spin, deep, gunk, strain, bound } = frame;
    this.root.visible = !hidden || out > 0;
    if (!this.root.visible) return;
    for (const [i, lump] of this.lumps.entries()) {
      // Each grows from nothing over its own share.
      const grown = Math.max(0, Math.min(1, gunk * LUMPS - i));
      lump.visible = grown > 0.02;
      lump.scale.setScalar((spots[i]?.size ?? 1) * grown ** 0.5);
    }
    this.bit.rotation.y -= dt * spin * 13;
    this.age += dt;
    if (out === 0 && this.laid === 0) return;
    this.laid = out;
    const [forth, up, over] = [ease(out, 0, 0.42), ease(out, 0.12, 0.55), ease(out, 0.4, 0.9)];
    const shudder = still || !out ? 0 : (spin * (0.2 + 0.8 * strain) + (bound ? 0.6 : 0)) * 0.006;
    const { age } = this;
    const [x, y, z] = place([
      HEAD[0] + REACH * forth + shudder * Math.sin(age * 71),
      HEAD[1] + RISE * up,
      shudder * Math.sin(age * 83 + 1),
    ]);
    this.head.position.set(x, y, z);
    this.plate.position.set(x, y, z);
    // From the frame to the plate, however far off that is.
    const [ahead, rise] = [-z - 0.1 - ROOT[0], y + HOLD - ROOT[1]];
    for (const [i, arm] of this.arms.entries()) {
      arm.position.set((i ? 1 : -1) * ROOT[2], ROOT[1], -ROOT[0]);
      arm.rotation.x = Math.atan2(rise, ahead);
      arm.scale.z = Math.hypot(rise, ahead);
    }
    // From across the nose to upright, with its motor on top.
    this.head.rotation.z = -(Math.PI / 2) * (1 - over);
    const touch = TOP - BIT + HEAD[1] + RISE - frame.ground;
    const down = Math.max(0, Math.min(STROKE, touch + (STROKE - 0.02 - touch) * deep));
    const slid = out < 1 ? Math.max(0, touch) * ease(out, 0.88, 1) : down;
    this.slide.position.set(0, TOP - Math.min(STROKE, slid), -OFF);
    const { place_, spot, turn, size } = this;
    turn.setFromAxisAngle(UP, 0);
    const press = ease(out, 0.05, 0.6);
    for (const [i, at] of FEET.entries()) {
      const sole = Math.max(FOOT_DOWN, Math.min(FOOT_UP, frame.soles[i] ?? FOOT_DOWN));
      spot.set(at[0], FOOT_UP + (sole - FOOT_UP) * press, at[2]);
      this.feet.setMatrixAt(i, place_.compose(spot, turn, size));
    }
    this.feet.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.feet.dispose();
    this.root.removeFromParent();
  }
}
