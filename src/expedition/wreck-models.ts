import {
  CylinderGeometry,
  Euler,
  LatheGeometry,
  Quaternion,
  SphereGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { Vec3 } from '../contracts';
import { caseBody as chestBody, caseLid as chestLid } from './case-model';
import { Forge, type Placing } from './forge';
import { lampAt, lids, plateAt, sledBody, sledLid } from './sled-model';

const ivory = 0xded5bb;
const pale = 0xefe8d2;
const orange = 0xe5652b;
const steel = 0x5d6f7a;
const bright = 0x8d9ba3;
const dark = 0x212c33;
const char = 0x2a2523;
const foam = 0x35454d;
const hazard = 0xd9a227;
const copper = 0xc8703a;
const screen = 0x0b2b33;

export interface Solid {
  readonly at: Vec3;
  readonly half: Vec3;
}

/** Something on a wreck to open, turn, take off or read. */
export interface Fixing extends Solid {
  /** Drawn by itself, so that it can move or go. A fixing without one belongs to the body. */
  readonly shape?: () => BufferGeometry;
  /** Where the moving part hinges. */
  readonly hinge?: Vec3;
  /** How far round it has gone, in radians about each axis, once it is dealt with. */
  readonly turn?: Vec3;
  /** Follows the hand as it is worked, instead of moving once the work is done. */
  readonly follows?: boolean;
  /** It leaves with whoever took it. */
  readonly comesOff?: boolean;
  /** Where sparks and sound come from. */
  readonly work: Vec3;
  /** Metres that a cut runs, level and along the wreck. */
  readonly seam?: number;
  /** What it sounds like when it is pulled about, and when it gives. */
  readonly sound?: 'bolt' | 'valve';
}

export interface WreckModel {
  readonly body: () => BufferGeometry;
  readonly fixings: Readonly<Record<string, Fixing>>;
  readonly solids: readonly Solid[];
  /** Half its length and half its width where it meets the ground. */
  readonly stance: readonly [along: number, across: number];
  readonly lamp?: Vec3;
  /** Where the lines of its canopy are made fast. */
  readonly canopy?: Vec3;
  /** It never fell, and has nothing in it that calls. */
  readonly silent?: boolean;
}

const plate = (at: Vec3): Fixing => ({
  at,
  half: [0.16, 0.24, 0.32],
  work: [at[0], at[1] + 0.05, at[2]],
});

/** A tilted reading plate that faces back along the wreck. */
function plaque(f: Forge, [x, y, z]: Vec3): void {
  f.panel(dark, [0.09, 0.3, 0.1], { at: [x + 0.06, y - 0.18, z], grain: 0 }, 0.02);
  f.panel(ivory, [0.07, 0.34, 0.46], { at: [x, y, z], turn: [0, 0, 0.42], grain: 0.03 }, 0.025);
  f.panel(screen, [0.02, 0.26, 0.38], { at: [x - 0.034, y + 0.016, z], turn: [0, 0, 0.42] }, 0.01);
  for (let i = 0; i < 4; i++)
    f.box(i ? 0x3f9fa8 : orange, [0.012, 0.014, 0.28 - i * 0.045], {
      at: [x - 0.018 - i * 0.021, y + 0.098 - i * 0.05, z - 0.02 - i * 0.018],
      turn: [0, 0, 0.42],
      grain: 0,
    });
}

/** A mesh wheel with cleats, standing in the plane of X and Y. `out` is the side its hub is on. */
function wheel(f: Forge, [x, y, z]: Vec3, out: number, turn = 0): void {
  f.tube(0x39444a, 0.25, 0.25, 0.17, 18, { at: [x, y, z], turn: [1.571, turn, 0], grain: 0.1 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + turn;
    f.box(bright, [0.03, 0.05, 0.19], {
      at: [x + Math.cos(a) * 0.255, y + Math.sin(a) * 0.255, z],
      turn: [0, 0, a - 1.571],
      grain: 0.06,
    });
  }
  f.tube(ivory, 0.13, 0.15, 0.05, 14, {
    at: [x, y, z + out * 0.09],
    turn: [out * 1.571, 0, 0],
    grain: 0.03,
  });
  f.tube(orange, 0.05, 0.055, 0.05, 10, {
    at: [x, y, z + out * 0.125],
    turn: [out * 1.571, 0, 0],
    grain: 0,
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    f.tube(dark, 0.012, 0.012, 0.02, 6, {
      at: [x + Math.cos(a) * 0.092, y + Math.sin(a) * 0.092, z + out * 0.118],
      turn: [1.571, 0, 0],
      grain: 0,
    });
  }
}

const wheelAt = { front: [0.86, 0.26, 0.74], back: [-0.84, 0.26, 0.74] } as const;
const holdHinge = [-0.52, 0.965, -0.4] as const;

/** A six-wheeled scout, stopped where its battery ran out. */
function roverBody(): BufferGeometry {
  const f = new Forge(0.4);
  f.panel(steel, [1.95, 0.12, 0.74], { at: [0, 0.55, 0], grain: 0.05 }, 0.03);
  // An open tub behind, and a closed case in front for what it knew.
  f.box(foam, [0.8, 0.02, 0.76], { at: [-0.52, 0.64, 0], grain: 0.04 });
  for (const side of [-1, 1])
    f.panel(ivory, [0.92, 0.36, 0.07], { at: [-0.52, 0.78, side * 0.4], tip: pale }, 0.025);
  for (const x of [-0.97, -0.08])
    f.panel(ivory, [0.07, 0.36, 0.86], { at: [x, 0.78, 0], tip: pale, grain: 0.04 }, 0.025);
  f.panel(ivory, [0.98, 0.34, 0.86], { at: [0.47, 0.78, 0], tip: pale, grain: 0.04 }, 0.05);
  for (const side of [-1, 1]) {
    f.panel(orange, [1.9, 0.06, 0.05], { at: [-0.02, 0.68, side * 0.425], grain: 0.03 }, 0.015);
    f.panel(dark, [0.4, 0.14, 0.03], { at: [0.55, 0.84, side * 0.43], grain: 0.02 }, 0.01);
    // Rocker arms, jointed in the middle.
    const z = side * 0.56;
    f.tube(steel, 0.035, 0.04, 0.72, 8, { at: [0.43, 0.45, z], turn: [0, 0, 1.24], grain: 0.03 });
    f.tube(steel, 0.035, 0.04, 0.72, 8, { at: [-0.42, 0.45, z], turn: [0, 0, 1.9], grain: 0.03 });
    f.tube(dark, 0.065, 0.065, 0.12, 12, {
      at: [0.05, 0.56, side * 0.5],
      turn: [1.571, 0, 0],
      grain: 0,
    });
    for (const x of [wheelAt.front[0], 0.02, wheelAt.back[0]]) {
      f.tube(dark, 0.045, 0.045, 0.16, 10, {
        at: [x, 0.27, side * 0.6],
        turn: [1.571, 0, 0],
        grain: 0,
      });
      if (side < 0 || x === 0.02) wheel(f, [x, 0.26, side * 0.74], side, x);
    }
  }
  // Two of its sun panels. One still lies flat, and one has come down over the side.
  const cells = (placing: Placing) => {
    f.panel(0x1d3350, [0.86, 0.03, 0.6], { ...placing, grain: 0.16 }, 0.01);
  };
  cells({ at: [0.46, 1.0, 0.1] });
  cells({ at: [0.4, 0.78, -0.62], turn: [-1.22, 0.06, 0.05] });
  f.box(bright, [0.88, 0.012, 0.03], { at: [0.46, 1.02, 0.1], grain: 0 });
  f.box(bright, [0.03, 0.012, 0.62], { at: [0.46, 1.02, 0.1], grain: 0 });
  // The mast, with its head hanging.
  f.tube(steel, 0.026, 0.034, 0.62, 8, { at: [0.84, 1.24, -0.28], turn: [0, 0, -0.12] });
  f.panel(ivory, [0.15, 0.13, 0.34], { at: [0.93, 1.5, -0.28], turn: [0.1, 0, -0.62] }, 0.03);
  for (const side of [-1, 1])
    f.tube(dark, 0.036, 0.04, 0.05, 12, {
      at: [0.985, 1.462, -0.28 + side * 0.1],
      turn: [0, 0, -2.19],
      grain: 0,
    });
  f.tube(bright, 0.007, 0.011, 0.9, 6, { at: [-0.86, 1.36, 0.32], turn: [0.1, 0, 0.16] });
  plaque(f, [-1.06, 0.98, -0.1]);
  return f.buildSmooth(0.4, 0.5);
}

function roverArm(): BufferGeometry {
  const f = new Forge(0);
  const joint = (at: Vec3, r = 0.065) =>
    f.tube(orange, r, r, 0.14, 12, { at, turn: [1.571, 0, 0], grain: 0.02 });
  joint([0, 0, 0]);
  f.tube(ivory, 0.036, 0.045, 0.5, 10, { at: [0.2, 0.13, 0.03], turn: [0, 0, -1.0], tip: pale });
  joint([0.42, 0.27, 0.03], 0.058);
  f.tube(ivory, 0.03, 0.036, 0.5, 10, { at: [0.52, 0.04, 0], turn: [0, 0, 0.42 + Math.PI] });
  joint([0.62, -0.18, 0], 0.048);
  for (const side of [-1, 1])
    f.panel(steel, [0.05, 0.16, 0.02], {
      at: [0.65, -0.28, side * 0.045],
      turn: [side * -0.24, 0, 0.12],
      grain: 0,
    });
  return f.buildSmooth(0, 0.5);
}

function hatch(half: readonly [number, number], tint = ivory, sealed = false): BufferGeometry {
  const f = new Forge(0);
  const [w, d] = half;
  f.panel(tint, [w * 2, 0.06, d * 2], { at: [0, 0.03, d], tip: 0xf3edda, grain: 0.05 }, 0.025);
  f.box(foam, [w * 1.8, 0.012, d * 1.8], { at: [0, -0.004, d], grain: 0.03 });
  for (const x of [-0.7, 0.7])
    f.panel(steel, [0.1, 0.05, 0.08], { at: [x * w, 0.045, 0.03] }, 0.01);
  if (sealed) {
    for (const x of [-1, 1])
      f.box(hazard, [0.04, 0.014, d * 1.86], { at: [x * (w - 0.04), 0.062, d], grain: 0.1 });
    for (const z of [0.05, 2 * d - 0.04])
      f.box(hazard, [w * 1.86, 0.014, 0.04], { at: [0, 0.062, z], grain: 0.1 });
    f.panel(orange, [0.2, 0.03, 0.2], { at: [0, 0.07, d], turn: [0, 0.785, 0] }, 0.01);
  } else {
    f.panel(orange, [w * 1.86, 0.02, 0.08], { at: [0, 0.065, d * 0.6], grain: 0 }, 0.008);
    f.panel(dark, [0.24, 0.05, 0.07], { at: [0, 0.075, 2 * d - 0.1], grain: 0 }, 0.012);
  }
  return f.buildSmooth(0, 0.5);
}

const loose = (make: (f: Forge) => void) => () => {
  const f = new Forge(0);
  make(f);
  return f.buildSmooth(0, 0.5);
};

const rover: WreckModel = {
  body: roverBody,
  solids: [
    { at: [-0.02, 0.76, 0], half: [1.0, 0.24, 0.45] },
    { at: [0, 0.3, -0.7], half: [1.1, 0.27, 0.14] },
    { at: [0.02, 0.27, 0.74], half: [0.27, 0.26, 0.1] },
  ],
  stance: [0.85, 0.7],
  lamp: [-0.98, 1.84, 0.27],
  fixings: {
    wheel_front: {
      shape: loose((f) => {
        wheel(f, [0, 0, 0], 1, 0.3);
      }),
      hinge: wheelAt.front,
      at: wheelAt.front,
      half: [0.27, 0.27, 0.12],
      work: [wheelAt.front[0], 0.28, 0.88],
      comesOff: true,
      sound: 'bolt',
    },
    wheel_back: {
      shape: loose((f) => {
        wheel(f, [0, 0, 0], 1, 0.1);
      }),
      hinge: wheelAt.back,
      at: wheelAt.back,
      half: [0.27, 0.27, 0.12],
      work: [wheelAt.back[0], 0.28, 0.88],
      comesOff: true,
      sound: 'bolt',
    },
    arm: {
      shape: roverArm,
      hinge: [1.02, 0.72, 0.16],
      at: [1.36, 0.74, 0.18],
      half: [0.34, 0.32, 0.14],
      work: [1.1, 0.78, 0.2],
      comesOff: true,
      sound: 'bolt',
    },
    hold: {
      shape: () => hatch([0.44, 0.4]),
      hinge: holdHinge,
      turn: [-1.85, 0, 0],
      at: [-0.52, 1.0, 0],
      half: [0.44, 0.05, 0.4],
      work: [-0.52, 1.04, 0.3],
    },
    plate: plate([-1.06, 0.98, -0.1]),
  },
};

const ducts = [
  [0.52, 0.62],
  [0.52, -0.62],
  [-0.56, 0.62],
  [-0.56, -0.62],
] as const;

/** A flying camera, down on its belly with one of its ducts torn off. */
function droneBody(): BufferGeometry {
  const f = new Forge(0.4);
  f.part(new SphereGeometry(0.34, 18, 12), ivory, {
    at: [0, 0.34, 0],
    scale: [1.85, 0.72, 0.92],
    tip: pale,
    grain: 0.03,
  });
  f.panel(orange, [0.62, 0.1, 0.65], { at: [0.18, 0.36, 0], grain: 0.03 }, 0.04);
  // The well under its top hatch.
  f.panel(dark, [0.5, 0.06, 0.46], { at: [-0.18, 0.56, 0], grain: 0.02 }, 0.02);
  f.tube(char, 0.13, 0.16, 0.12, 14, { at: [0.6, 0.29, 0], turn: [0, 0, 1.3], grain: 0.04 });
  for (const [i, [x, z]] of ducts.entries()) {
    const side = Math.sign(z);
    f.tube(steel, 0.028, 0.045, 0.42, 8, {
      at: [x * 0.86, 0.43, z * 0.62],
      turn: [side * 1.45, 0, 0],
      grain: 0.03,
    });
    // One has gone, and lies on its edge a little way off.
    const torn = i === 1;
    const at: Vec3 = torn ? [1.12, 0.2, -1.0] : [x, 0.46, z];
    const turn: Vec3 = torn ? [0.35, 0.5, 0] : [1.571, 0, 0];
    f.hoop(ivory, 0.29, 0.04, 22, { at, turn, grain: 0.05 });
    f.hoop(orange, 0.29, 0.012, 22, {
      at: torn ? at : [x, 0.5, z],
      turn,
      grain: 0,
    });
    if (torn) continue;
    for (const spin of [0, 2.094, 4.189])
      f.box(dark, [0.26, 0.012, 0.035], {
        at: [x + Math.cos(spin + i) * 0.13, 0.46, z - Math.sin(spin + i) * 0.13],
        turn: [0.25, spin + i, 0],
        grain: 0,
      });
    if (i !== 0) f.tube(steel, 0.045, 0.05, 0.09, 12, { at: [x, 0.46, z], grain: 0 });
  }
  // The tail, a snapped aerial and the skid that it slid in on.
  f.panel(
    ivory,
    [0.34, 0.3, 0.03],
    { at: [-0.66, 0.56, 0], turn: [0, 0, 0.35], tip: orange },
    0.012,
  );
  f.tube(bright, 0.006, 0.009, 0.34, 6, { at: [-0.5, 0.78, 0.12], turn: [0.3, 0, 0.5], grain: 0 });
  for (const side of [-1, 1])
    f.tube(steel, 0.018, 0.018, 0.9, 6, { at: [0, 0.06, side * 0.26], turn: [0, 0, 1.571] });
  plaque(f, [-0.98, 0.42, 0]);
  return f.buildSmooth(0.3, 0.6);
}

const drone: WreckModel = {
  body: droneBody,
  solids: [
    { at: [0, 0.34, 0], half: [0.6, 0.24, 0.3] },
    { at: [-0.56, 0.42, -0.62], half: [0.32, 0.08, 0.32] },
  ],
  stance: [0.6, 0.5],
  lamp: [-0.72, 0.76, 0],
  fixings: {
    eye: {
      shape: loose((f) => {
        f.part(new SphereGeometry(0.115, 16, 12), 0x33424a, { grain: 0.02 });
        f.tube(dark, 0.075, 0.085, 0.07, 16, {
          at: [0.09, -0.02, 0],
          turn: [0, 0, -1.8],
          grain: 0,
        });
        f.part(new SphereGeometry(0.06, 14, 8), 0x2f79a8, {
          at: [0.112, -0.025, 0],
          tip: 0x9fe3ff,
          grain: 0,
        });
        f.hoop(orange, 0.115, 0.01, 18, { turn: [0, 0.2, 0], grain: 0 });
      }),
      hinge: [0.72, 0.26, 0],
      at: [0.74, 0.26, 0],
      half: [0.15, 0.14, 0.15],
      work: [0.72, 0.38, 0],
      comesOff: true,
      sound: 'bolt',
    },
    rotor: {
      shape: loose((f) => {
        f.tube(copper, 0.06, 0.066, 0.12, 14, { grain: 0.05 });
        f.tube(steel, 0.075, 0.075, 0.03, 14, { at: [0, 0.07, 0], grain: 0 });
        f.cone(orange, 0.05, 0.07, 12, { at: [0, 0.115, 0], grain: 0 });
      }),
      hinge: [0.52, 0.48, 0.62],
      at: [0.52, 0.46, 0.62],
      half: [0.3, 0.1, 0.3],
      work: [0.52, 0.56, 0.62],
      comesOff: true,
      sound: 'bolt',
    },
    belly: {
      shape: () => hatch([0.25, 0.2], bright, true),
      hinge: [-0.18, 0.585, -0.2],
      turn: [-1.9, 0, 0],
      at: [-0.18, 0.62, 0],
      half: [0.26, 0.05, 0.22],
      work: [-0.18, 0.67, 0.08],
      seam: 0.44,
    },
    plate: plate([-0.98, 0.42, 0]),
  },
};

const lean = -0.13;
/** A point on the mast, `up` metres along it. */
const onMast = (up: number): Vec3 => [Math.sin(-lean) * up - 0.05, Math.cos(lean) * up, 0];

/** A relay on three legs, still standing, but not straight. */
function mastBody(): BufferGeometry {
  const f = new Forge(0.4);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.52;
    f.tube(steel, 0.035, 0.045, 1.35, 8, {
      at: [Math.cos(a) * 0.46, 0.46, Math.sin(a) * 0.46],
      turn: [Math.sin(a) * -0.72, 0, Math.cos(a) * 0.72],
      grain: 0.04,
    });
    f.tube(dark, 0.13, 0.16, 0.06, 12, {
      at: [Math.cos(a) * 0.9, 0.04, Math.sin(a) * 0.9],
      grain: 0.05,
    });
  }
  const shaft = (from: number, to: number, r: number, tint: number, sides = 10) => {
    const at = onMast((from + to) / 2);
    f.tube(tint, r * 0.94, r, to - from, sides, { at, turn: [0, 0, lean], grain: 0.03 });
  };
  shaft(0.4, 2.0, 0.06, ivory);
  shaft(2.0, 3.5, 0.045, ivory);
  shaft(3.5, 4.7, 0.026, bright);
  for (const up of [0.98, 2.0, 3.5]) shaft(up - 0.03, up + 0.05, 0.085, orange, 12);
  // Cross arms, a dish that has slipped round, and what is left of its stays.
  for (const [up, long] of [
    [3.62, 0.9],
    [4.05, 0.66],
    [4.42, 0.42],
  ] as const)
    f.tube(bright, 0.012, 0.012, long, 6, { at: onMast(up), turn: [1.571, 0, 0], grain: 0 });
  const [dx, dy] = onMast(2.75);
  const bowl = new LatheGeometry(
    Array.from({ length: 7 }, (_, i) => new Vector2(0.055 * i, 0.16 * (i / 6) ** 2)),
    18,
  );
  f.part(bowl.clone(), pale, { at: [dx + 0.12, dy, 0.02], turn: [0.35, 0, -1.9], grain: 0.03 });
  bowl.scale(1, 1, -1);
  f.part(bowl, bright, { at: [dx + 0.115, dy, 0.02], turn: [-0.35, 0, -1.9], grain: 0.03 });
  for (const [i, [x, z]] of (
    [
      [-1.5, 0.7],
      [-1.3, -1.0],
    ] as const
  ).entries()) {
    const [tx, ty] = onMast(3.45);
    const w = 0.008;
    const tint = 0x9aa7ab;
    f.quad([tx - w, ty, 0], [tx + w, ty, 0], [x + w, 0.02, z], [x - w, 0.02, z], [tint]);
    f.quad([x - w, 0.02, z], [x + w, 0.02, z], [tx + w, ty, 0], [tx - w, ty, 0], [tint]);
    f.cone(orange, 0.05, 0.16, 6, { at: [x, 0.06, z], turn: [i ? 0.3 : -0.3, 0, 0.3] });
  }
  // The relay box: a case with one side for a door.
  const [bx, by] = [0.46, 0.62];
  f.panel(ivory, [0.46, 0.62, 0.05], { at: [bx, by, -0.15], tip: pale }, 0.02);
  for (const side of [-1, 1]) {
    f.panel(ivory, [0.05, 0.62, 0.32], { at: [bx + side * 0.21, by, 0], tip: pale }, 0.02);
    f.panel(ivory, [0.46, 0.05, 0.32], { at: [bx, by + side * 0.29, 0], tip: pale }, 0.02);
  }
  for (let i = 0; i < 3; i++) {
    f.box(0x2f7a57, [0.32, 0.012, 0.22], { at: [bx, by - 0.18 + i * 0.17, 0], grain: 0.12 });
    f.box(i ? copper : hazard, [0.1, 0.05, 0.08], { at: [bx - 0.05, by - 0.15 + i * 0.17, 0.02] });
  }
  // The well that its hot cell stands in.
  f.tube(steel, 0.15, 0.17, 0.3, 14, { at: [-0.44, 0.34, 0], grain: 0.03 });
  f.tube(char, 0.12, 0.12, 0.02, 14, { at: [-0.44, 0.5, 0], grain: 0 });
  for (let i = 0; i < 4; i++)
    f.box(hazard, [0.03, 0.2, 0.012], {
      at: [-0.55 + i * 0.07, 0.34, 0.168 - Math.abs(i - 1.5) * 0.012],
      turn: [0, 0, 0.5],
      grain: 0,
    });
  plaque(f, [-0.86, 0.72, -0.3]);
  return f.buildSmooth(0.4, 0.5);
}

const mast: WreckModel = {
  body: mastBody,
  solids: [
    { at: [0.46, 0.6, -0.04], half: [0.25, 0.34, 0.16] },
    { at: [0.05, 1.2, 0], half: [0.12, 1.2, 0.12] },
    { at: [-0.44, 0.24, 0], half: [0.17, 0.24, 0.17] },
  ],
  stance: [0.8, 0.8],
  lamp: [Math.sin(-lean) * 4.74 - 0.05, Math.cos(lean) * 4.74, 0],
  fixings: {
    box: {
      shape: loose((f) => {
        f.panel(ivory, [0.44, 0.6, 0.04], { at: [0.22, 0, 0], tip: pale, grain: 0.03 }, 0.018);
        f.panel(orange, [0.36, 0.05, 0.02], { at: [0.22, 0.2, 0.02], grain: 0 }, 0.008);
        f.panel(dark, [0.05, 0.14, 0.04], { at: [0.38, -0.02, 0.03], grain: 0 }, 0.012);
        for (let i = 0; i < 4; i++)
          f.box(steel, [0.2, 0.012, 0.01], { at: [0.19, -0.14 - i * 0.03, 0.022], grain: 0 });
      }),
      hinge: [0.24, 0.62, 0.17],
      turn: [0, -1.95, 0],
      at: [0.46, 0.62, 0.17],
      half: [0.24, 0.32, 0.05],
      work: [0.62, 0.62, 0.22],
    },
    coil: {
      shape: loose((f) => {
        for (let i = 0; i < 9; i++)
          f.hoop(i % 2 ? copper : 0xe39a62, 0.115, 0.018, 16, {
            at: [0, -0.15 + i * 0.037, 0],
            turn: [1.571, 0, 0],
            grain: 0.05,
          });
        for (const y of [-0.18, 0.18]) f.tube(dark, 0.14, 0.14, 0.024, 16, { at: [0, y, 0] });
        f.panel(orange, [0.05, 0.3, 0.05], { at: [0.13, 0, 0], grain: 0 }, 0.01);
      }),
      hinge: onMast(1.42),
      at: onMast(1.42),
      half: [0.17, 0.2, 0.17],
      work: [onMast(1.42)[0], onMast(1.42)[1], 0.17],
      comesOff: true,
      sound: 'bolt',
    },
    cell: {
      shape: loose((f) => {
        f.tube(0xff7a2c, 0.075, 0.075, 0.2, 12, { tip: 0xffd27a, grain: 0.03 });
        for (const y of [-0.07, 0, 0.07])
          f.hoop(dark, 0.08, 0.012, 14, {
            at: [0, y, 0],
            turn: [1.571, 0, 0],
            grain: 0,
          });
        f.tube(steel, 0.06, 0.08, 0.04, 12, { at: [0, 0.12, 0], grain: 0 });
        f.hoop(bright, 0.045, 0.01, 12, { at: [0, 0.17, 0], grain: 0 });
      }),
      hinge: [-0.44, 0.62, 0],
      at: [-0.44, 0.62, 0],
      half: [0.14, 0.16, 0.14],
      work: [-0.44, 0.74, 0],
      comesOff: true,
    },
    plate: plate([-0.86, 0.72, -0.3]),
  },
};

/** The way its blunt face looks: ahead, and a little up. */
const face = new Vector3(Math.cos(0.42), Math.sin(0.42), 0);
const ROUND = 2.1;
const nose = new Vector3(0.62, 0.98, 0);
const hub = nose.clone().addScaledVector(face, -ROUND);

/** A place on the blunt face: `across` and `up` in radians from its middle, `off` metres out. */
function onFace(across: number, up: number, off: number): { at: Vec3; turn: Vec3 } {
  const out = face
    .clone()
    .applyAxisAngle(new Vector3(0, 0, 1), up)
    .applyAxisAngle(new Vector3(0, 1, 0), -across);
  const at = hub.clone().addScaledVector(out, ROUND + off);
  const turn = new Euler().setFromQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), out),
  );
  return { at: [at.x, at.y, at.z], turn: [turn.x, turn.y, turn.z] };
}

/** Rows of six-sided tiles, scorched towards the middle of the face. */
function tiles(f: Forge, from: number, to: number, skip: (across: number, up: number) => boolean) {
  for (let row = -4; row <= 4; row++)
    for (let i = from; i <= to; i++) {
      const across = (i + (row & 1 ? 0.5 : 0)) * 0.108;
      const up = row * 0.094;
      if (Math.hypot(across, up) > 0.5 || skip(across, up)) continue;
      const heat = Math.max(0, 1 - Math.hypot(across, up) / 0.5);
      const tint = heat > 0.62 ? char : heat > 0.3 ? 0x54443a : 0x8d7a66;
      f.part(new CylinderGeometry(0.112, 0.118, 0.05, 6), tint, {
        ...onFace(across, up, 0.012),
        tip: heat > 0.62 ? 0x3b3431 : 0xa08c75,
        grain: 0.1,
      });
    }
}

const patch = (side: number) => (across: number, up: number) =>
  Math.hypot(across - side * 0.26, up - 0.02) < 0.17;

/** The blunt shell that something heavy came down in, on its edge in the ground. */
function shellBody(): BufferGeometry {
  const f = new Forge(0.45);
  // Turned about its axis, then laid along the way it looks.
  const turn: Vec3 = [0, 0, 0.42 - Math.PI / 2];
  const at: Vec3 = [nose.x, nose.y, 0];
  const profile = (points: readonly (readonly [number, number])[]) =>
    new LatheGeometry(
      points.map(([r, h]) => new Vector2(r, h)),
      28,
    );
  const cap = Array.from({ length: 9 }, (_, i): [number, number] => {
    const a = 0.54 - (i / 8) * 0.54;
    return [Math.max(0.0001, ROUND * Math.sin(a)), ROUND * (Math.cos(a) - 1)];
  });
  f.part(profile(cap), 0x3a332f, { at, turn, grain: 0.1 });
  // The shoulder, and the cone behind it with its skin burnt pale and dark in streaks.
  f.part(
    profile([
      [0.62, -1.18],
      [0.84, -0.86],
      [1.08, -0.42],
      [1.12, -0.33],
      [1.08, -0.3],
    ]),
    0xa08f7c,
    { at, turn, tip: 0x4a3d35, grain: 0.14 },
  );
  f.part(
    profile([
      [1.04, -0.36],
      [0.6, -1.14],
    ]).scale(-1, 1, 1),
    0x2b3338,
    { at, turn, grain: 0.05 },
  );
  tiles(f, -5, 5, (across, up) => patch(1)(across, up) || patch(-1)(across, up));
  // What it carried: a sealed box, thrown half out of the back.
  f.panel(steel, [0.98, 0.1, 0.94], { at: [-0.92, 0.16, 0], grain: 0.04 }, 0.03);
  for (const side of [-1, 1]) {
    f.panel(bright, [0.98, 0.5, 0.07], { at: [-0.92, 0.42, side * 0.45], tip: ivory }, 0.025);
    f.panel(bright, [0.07, 0.5, 0.94], { at: [-0.92 + side * 0.46, 0.42, 0], tip: ivory }, 0.025);
    f.panel(orange, [0.96, 0.07, 0.04], { at: [-0.92, 0.52, side * 0.485], grain: 0.03 }, 0.012);
  }
  f.box(foam, [0.84, 0.02, 0.8], { at: [-0.92, 0.24, 0], grain: 0.04 });
  f.tube(steel, 0.02, 0.026, 0.9, 6, { at: [-1.34, 1.02, 0.4], grain: 0.02 });
  plaque(f, [-1.52, 0.7, -0.12]);
  // Soil that it pushed up in front of itself.
  for (let i = 0; i < 9; i++) {
    const z = (i - 4) * 0.27;
    f.rock(0x6d6459, 0.17 + 0.07 * f.random(), {
      at: [1.0 - 0.045 * (i - 4) ** 2 + 0.1 * f.random(), 0.03, z],
      scale: [1.2, 0.6, 1],
      turn: [f.random() * 3, f.random() * 3, 0],
      grain: 0.12,
    });
  }
  return f.buildSmooth(0.5, 0.5);
}

const tileFixing = (side: number): Fixing => {
  const { at } = onFace(side * 0.26, 0.02, 0.02);
  return {
    shape: loose((f) => {
      tiles(f, -5, 5, (across, up) => !patch(side)(across, up));
    }),
    at,
    half: [0.2, 0.36, 0.34],
    work: onFace(side * 0.26, 0.04, 0.08).at,
    comesOff: true,
    sound: 'bolt',
  };
};

const shell: WreckModel = {
  body: shellBody,
  solids: [
    { at: [0.05, 0.75, 0], half: [0.42, 0.9, 0.8] },
    { at: [-0.92, 0.38, 0], half: [0.5, 0.29, 0.48] },
  ],
  stance: [0.9, 0.8],
  lamp: [-1.34, 1.5, 0.4],
  canopy: [-1.34, 1.1, 0.4],
  fixings: {
    tiles_left: tileFixing(-1),
    tiles_right: tileFixing(1),
    bay: {
      shape: () => hatch([0.46, 0.44], bright, true),
      hinge: [-0.92, 0.68, -0.44],
      turn: [-1.9, 0, 0],
      at: [-0.92, 0.72, 0],
      half: [0.47, 0.05, 0.45],
      work: [-0.92, 0.77, 0.3],
      seam: 0.86,
    },
    plate: plate([-1.52, 0.7, -0.12]),
  },
};

/** An armoured case for deep water. It will not open until the pressure inside is let out. */
function caseBody(): BufferGeometry {
  const f = new Forge(0.42);
  f.panel(steel, [1.52, 0.12, 0.96], { at: [0, 0.2, 0], grain: 0.04 }, 0.03);
  for (const side of [-1, 1]) {
    f.panel(0xd2a93f, [1.5, 0.54, 0.1], { at: [0, 0.5, side * 0.44], tip: 0xe6c566 }, 0.04);
    f.panel(0xd2a93f, [0.1, 0.54, 0.96], { at: [side * 0.71, 0.5, 0], tip: 0xe6c566 }, 0.04);
    for (const x of [-0.5, 0, 0.5])
      f.panel(dark, [0.09, 0.6, 0.06], { at: [x, 0.49, side * 0.5], grain: 0.03 }, 0.02);
    for (const x of [-0.62, 0.62])
      f.panel(dark, [0.2, 0.16, 0.22], { at: [x, 0.1, side * 0.4], grain: 0.04 }, 0.03);
    f.tube(dark, 0.02, 0.02, 0.5, 8, { at: [0, 0.68, side * 0.55], turn: [0, 0, 1.571], grain: 0 });
  }
  f.box(foam, [1.32, 0.02, 0.8], { at: [0, 0.3, 0], grain: 0.03 });
  for (const x of [-0.34, 0.34])
    f.box(0x1a2328, [0.5, 0.03, 0.56], { at: [x, 0.32, 0], grain: 0.02 });
  // The valve block, with a gauge beside it that has stuck.
  f.panel(dark, [0.1, 0.34, 0.4], { at: [0.78, 0.5, 0], grain: 0.02 }, 0.03);
  f.tube(steel, 0.05, 0.05, 0.12, 12, { at: [0.86, 0.5, 0], turn: [0, 0, 1.571], grain: 0 });
  f.tube(pale, 0.05, 0.05, 0.02, 14, { at: [0.84, 0.6, 0.24], turn: [0, 0, 1.571], grain: 0 });
  f.box(orange, [0.01, 0.04, 0.008], { at: [0.853, 0.61, 0.245], turn: [0.7, 0, 0], grain: 0 });
  f.tube(steel, 0.018, 0.022, 0.62, 6, { at: [-0.66, 1.0, 0.38], grain: 0.02 });
  plaque(f, [-0.86, 0.74, -0.14]);
  return f.buildSmooth(0.4, 0.5);
}

const strongbox: WreckModel = {
  body: caseBody,
  solids: [{ at: [0, 0.42, 0], half: [0.78, 0.38, 0.52] }],
  stance: [0.62, 0.44],
  lamp: [-0.66, 1.34, 0.38],
  fixings: {
    valve: {
      shape: loose((f) => {
        f.hoop(orange, 0.13, 0.02, 20, { turn: [0, 1.571, 0], grain: 0 });
        for (let i = 0; i < 3; i++)
          f.box(orange, [0.02, 0.25, 0.026], { turn: [(i * Math.PI) / 3, 0, 0], grain: 0.03 });
        f.tube(steel, 0.036, 0.036, 0.05, 12, { turn: [0, 0, 1.571], grain: 0 });
      }),
      hinge: [0.93, 0.5, 0],
      turn: [7.2, 0, 0],
      follows: true,
      at: [0.92, 0.5, 0],
      half: [0.07, 0.17, 0.17],
      work: [0.96, 0.52, 0],
      sound: 'valve',
    },
    lid: {
      shape: loose((f) => {
        f.panel(0xd2a93f, [1.5, 0.1, 0.96], { at: [0, 0.05, 0.48], tip: 0xe6c566 }, 0.04);
        f.box(foam, [1.32, 0.012, 0.8], { at: [0, -0.004, 0.48], grain: 0.03 });
        for (const x of [-0.5, 0, 0.5])
          f.panel(dark, [0.09, 0.04, 0.98], { at: [x, 0.1, 0.48], grain: 0.03 }, 0.015);
        for (const x of [-0.25, 0.25])
          f.panel(steel, [0.12, 0.1, 0.05], { at: [x, 0.04, 0.98], grain: 0 }, 0.015);
        f.panel(orange, [0.3, 0.02, 0.18], { at: [0.25, 0.105, 0.48], grain: 0 }, 0.008);
      }),
      hinge: [0, 0.77, -0.48],
      turn: [-1.8, 0, 0],
      at: [0, 0.83, 0],
      half: [0.75, 0.07, 0.5],
      work: [0, 0.86, 0.42],
    },
    plate: plate([-0.86, 0.74, -0.14]),
  },
};

const sledHatch = (part: 'locker' | 'bay'): Fixing => {
  const { at, half } = lids[part];
  const [x, y] = at;
  return {
    shape: () => sledLid(part === 'bay'),
    hinge: at,
    turn: [-1.95, 0, 0],
    at: [x, y + 0.05, 0],
    half,
    work: [x, y + 0.1, 0.4],
    seam: 1.05,
  };
};

const sled: WreckModel = {
  body: sledBody,
  solids: [
    { at: [-0.2, 0.5, 0], half: [1.4, 0.44, 0.68] },
    { at: [1.35, 0.55, 0], half: [0.36, 0.34, 0.5] },
    { at: [-1.62, 0.66, 0.1], half: [0.2, 0.36, 0.5] },
  ],
  stance: [1.4, 0.62],
  lamp: lampAt,
  canopy: [-1.66, 0.78, 0.22],
  fixings: { locker: sledHatch('locker'), bay: sledHatch('bay'), plate: plate(plateAt) },
};

/** Left where it was made. Everything else here fell. */
const chest: WreckModel = {
  body: chestBody,
  solids: sled.solids,
  stance: sled.stance,
  lamp: lampAt,
  fixings: {
    locker: { ...sledHatch('locker'), shape: () => chestLid(false) },
    bay: { ...sledHatch('bay'), shape: () => chestLid(true) },
    plate: plate(plateAt),
  },
  silent: true,
};

const models: Readonly<Record<string, WreckModel>> = {
  sled,
  rover,
  drone,
  mast,
  shell,
  case: strongbox,
  instrument_chest: chest,
};

export function wreckModel(name: string): WreckModel {
  const model = models[name];
  if (!model) throw new Error(`Unknown wreck model: ${name}`);
  return model;
}
