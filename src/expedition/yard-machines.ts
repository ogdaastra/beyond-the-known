import {
  CatmullRomCurve3,
  ExtrudeGeometry,
  LatheGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
} from 'three';
import { Forge, type Placing } from './forge';
import type { Parts } from './habitat-models';

/** What stands outside a home and feeds it, or lights the way to it. */
type Triple = readonly [number, number, number];

const dark = 0x1c2731;
const iron = 0x36424d;
const steel = 0x7d8a92;
const cream = 0xd8d0ba;
const pale = 0xe9e3d0;
const seam = 0x5c625f;
const orange = 0xe8703a;
const brass = 0xb98f45;
const ready = 0x86f3c8;

/** A body turned round Y, from its foot up: [metres from the middle, height]. */
export function turned(
  f: Forge,
  tint: number,
  profile: readonly (readonly [out: number, up: number])[],
  placing: Placing = {},
  sides = 32,
): void {
  const line = profile.map(([out, up]) => new Vector2(out, up));
  f.part(new LatheGeometry(line, sides), tint, { grain: 0, ...placing });
}

/** A pipe or a cable that bends softly through these points. */
export function pipe(
  f: Forge,
  tint: number,
  points: readonly Triple[],
  half: number,
  steps = 16,
  sides = 8,
): void {
  const line = new CatmullRomCurve3(points.map((point) => new Vector3(...point)));
  f.part(new TubeGeometry(line, steps, half, sides), tint, { grain: 0 });
}

const ring = (f: Forge, tint: number, half: number, thick: number, placing: Placing = {}): void => {
  const flat = { turn: [Math.PI / 2, 0, 0] as const, grain: 0 };
  f.part(new TorusGeometry(half, thick, 8, 36), tint, { ...flat, ...placing });
};

/** Bolts round a flange, as somebody would count them out. */
function bolts(f: Forge, many: number, out: number, up: number, half = 0.022): void {
  for (let i = 0; i < many; i++) {
    const turn = ((i + 0.5) / many) * Math.PI * 2;
    f.tube(steel, half, half, 0.03, 6, {
      at: [Math.cos(turn) * out, up, -Math.sin(turn) * out],
      turn: [0, i * 0.7, 0],
      grain: 0,
    });
  }
}

/** The box that every one of them has, with its lid, two catches and the light that says it runs. */
function junction(f: Forge, glow: Forge, [x, y, z]: Triple, face: number): void {
  f.panel(orange, [0.2, 0.3, 0.24], { at: [x, y, z], grain: 0 }, 0.03);
  f.panel(0xcf5f2e, [0.02, 0.24, 0.19], { at: [x + face * 0.102, y, z], grain: 0 }, 0.008);
  for (const up of [-0.07, 0.07])
    f.panel(
      steel,
      [0.035, 0.05, 0.025],
      { at: [x + face * 0.09, y + up, z + 0.115], grain: 0 },
      0.006,
    );
  glow.box(ready, [0.012, 0.035, 0.09], { at: [x + face * 0.116, y + 0.06, z - 0.02], grain: 0 });
}

const foot = (f: Forge, x: number, z: number): void => {
  const pad = [
    [0.15, 0],
    [0.15, 0.03],
    [0.12, 0.06],
    [0.05, 0.075],
    [0, 0.075],
  ] as const;
  turned(f, dark, pad, { at: [x, 0, z] }, 20);
};

export function solar(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  for (let i = 0; i < 4; i++) {
    const turn = Math.PI / 4 + (i * Math.PI) / 2;
    const [c, s] = [Math.cos(turn), -Math.sin(turn)];
    foot(f, c * 0.86, s * 0.86);
    pipe(
      f,
      steel,
      [
        [c * 0.06, 0.4, s * 0.06],
        [c * 0.24, 0.27, s * 0.24],
        [c * 0.6, 0.12, s * 0.6],
        [c * 0.86, 0.06, s * 0.86],
      ],
      0.032,
      12,
    );
  }
  f.tube(steel, 0.06, 0.07, 1.36, 20, { at: [0, 0.92, 0], grain: 0 });
  f.tube(iron, 0.095, 0.095, 0.16, 20, { at: [0, 0.36, 0], grain: 0 });
  f.tube(iron, 0.085, 0.085, 0.09, 20, { at: [0, 1.52, 0], grain: 0 });
  junction(f, glow, [0.13, 0.78, 0], 1);
  // Its cable, which goes down the post and off into the ground.
  pipe(
    f,
    dark,
    [
      [0.13, 0.64, 0.05],
      [0.17, 0.5, 0.12],
      [0.12, 0.3, 0.22],
      [0.2, 0.08, 0.36],
      [0.36, 0.0, 0.42],
    ],
    0.014,
    16,
    6,
  );
  // The leaves lean to the south-west, where the light comes from.
  const lean = -0.5;
  const place = (x: number, y: number, z: number): Triple => [
    x * Math.cos(lean) - y * Math.sin(lean),
    1.7 + x * Math.sin(lean) + y * Math.cos(lean),
    z,
  ];
  const turn = [0, 0, lean] as const;
  f.tube(iron, 0.05, 0.05, 2.1, 18, {
    at: place(0, -0.13, 0),
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  for (const z of [-0.95, -0.3, 0.3, 0.95])
    f.panel(steel, [1.3, 0.05, 0.05], { at: place(0, -0.06, z), turn, grain: 0 }, 0.012);
  for (const side of [-1, 1]) {
    const z = side * 0.62;
    f.panel(0xb4bcc0, [1.72, 0.055, 1.18], { at: place(0, 0, z), turn, grain: 0 }, 0.014);
    f.box(0xc9d2d4, [1.63, 0.006, 1.09], { at: place(0, 0.029, z), turn, grain: 0 });
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        // No two cells of a sheet come out of the furnace quite alike.
        const shade = [0x1c3f66, 0x204770, 0x1a3b60, 0x234b75][
          (i * 3 + j * 5 + (side > 0 ? 1 : 0)) % 4
        ];
        f.box(shade ?? 0x1c3f66, [0.258, 0.006, 0.258], {
          at: place(-0.67 + i * 0.268, 0.033, z + (j - 1.5) * 0.268),
          turn,
          grain: 0,
        });
      }
    for (let j = 0; j < 4; j++)
      for (const off of [-0.06, 0.06])
        f.box(0x9fb0ba, [1.6, 0.003, 0.007], {
          at: place(0, 0.0375, z + (j - 1.5) * 0.268 + off),
          turn,
          grain: 0,
        });
  }
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

export function thermal(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  turned(f, iron, [
    [0.8, 0],
    [0.8, 0.05],
    [0.77, 0.08],
    [0.66, 0.1],
    [0.61, 0.16],
    [0.585, 0.3],
    [0.585, 0.34],
  ]);
  bolts(f, 12, 0.72, 0.1);
  turned(
    f,
    cream,
    [
      [0.55, 0.32],
      [0.575, 0.36],
      [0.58, 0.6],
      [0.565, 0.9],
      [0.53, 1.12],
      [0.47, 1.22],
      [0.4, 1.25],
    ],
    { tip: pale },
  );
  // Fins that carry the warmth off, one of them scorched.
  for (let i = 0; i < 4; i++)
    ring(f, i === 2 ? 0x8a5a41 : seam, 0.6 - i * 0.008, 0.028, { at: [0, 0.46 + i * 0.13, 0] });
  turned(f, orange, [
    [0.43, 1.2],
    [0.45, 1.23],
    [0.45, 1.36],
    [0.43, 1.39],
    [0.36, 1.39],
    [0.34, 1.34],
  ]);
  f.tube(dark, 0.36, 0.36, 0.02, 28, { at: [0, 1.32, 0], grain: 0 });
  // A cowl over the mouth, so that nothing falls in.
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * Math.PI * 2 + 0.5;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    pipe(
      f,
      steel,
      [
        [c * 0.39, 1.34, s * 0.39],
        [c * 0.4, 1.55, s * 0.4],
        [c * 0.32, 1.76, s * 0.32],
      ],
      0.022,
      8,
    );
  }
  turned(f, iron, [
    [0, 1.7],
    [0.3, 1.71],
    [0.47, 1.68],
    [0.485, 1.695],
    [0.44, 1.76],
    [0.3, 1.84],
    [0.12, 1.89],
    [0, 1.9],
  ]);
  f.part(new SphereGeometry(0.045, 14, 10), brass, { at: [0, 1.92, 0], grain: 0 });
  // Where it drinks: a pipe out of the drum, over, and into the ground.
  pipe(
    f,
    dark,
    [
      [0.5, 0.72, 0.1],
      [0.7, 0.72, 0.12],
      [0.83, 0.62, 0.13],
      [0.86, 0.4, 0.13],
      [0.86, -0.05, 0.13],
    ],
    0.075,
    22,
    14,
  );
  f.tube(steel, 0.115, 0.115, 0.04, 20, {
    at: [0.6, 0.72, 0.112],
    turn: [0, 0, Math.PI / 2],
    grain: 0,
  });
  f.tube(steel, 0.12, 0.13, 0.05, 20, { at: [0.86, 0.1, 0.13], grain: 0 });
  // A dial on the front of the drum.
  f.tube(brass, 0.1, 0.1, 0.05, 24, { at: [0, 0.98, 0.56], turn: [Math.PI / 2, 0, 0], grain: 0 });
  f.tube(0xf2ecd8, 0.082, 0.082, 0.052, 24, {
    at: [0, 0.98, 0.562],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  f.box(0xb8402a, [0.01, 0.07, 0.006], { at: [0.018, 0.996, 0.59], turn: [0, 0, -0.6], grain: 0 });
  ring(glow, 0xffa04a, 0.36, 0.03, { at: [0, 1.385, 0] });
  glow.box(ready, [0.02, 0.05, 0.12], { at: [-0.575, 0.99, 0], grain: 0 });
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

/** Lamps lean down and forward along +X. `habitat.ts` draws the light itself. */
export const beamFrom: Triple = [0.24, 2.7, 0];

export function floodlight(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  for (let i = 0; i < 3; i++) {
    const turn = (i * Math.PI * 2) / 3;
    const [c, s] = [Math.cos(turn), -Math.sin(turn)];
    pipe(
      f,
      steel,
      [
        [c * 0.04, 0.78, s * 0.04],
        [c * 0.16, 0.62, s * 0.16],
        [c * 0.34, 0.24, s * 0.34],
        [c * 0.43, 0.03, s * 0.43],
      ],
      0.02,
      10,
    );
    f.part(new SphereGeometry(0.04, 12, 8), dark, { at: [c * 0.43, 0.03, s * 0.43], grain: 0 });
    // The stay that keeps the leg out.
    pipe(
      f,
      seam,
      [
        [c * 0.03, 0.36, s * 0.03],
        [c * 0.28, 0.38, s * 0.28],
      ],
      0.01,
      2,
      6,
    );
  }
  f.tube(steel, 0.042, 0.042, 1.5, 18, { at: [0, 1.05, 0], grain: 0 });
  f.tube(0x9aa6ac, 0.03, 0.03, 1.2, 18, { at: [0, 2.1, 0], grain: 0 });
  f.tube(iron, 0.056, 0.056, 0.09, 18, { at: [0, 1.8, 0], grain: 0 });
  // The screw that holds the upper half where somebody set it.
  f.tube(orange, 0.026, 0.026, 0.05, 12, {
    at: [0, 1.8, 0.08],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  f.tube(iron, 0.06, 0.06, 0.08, 18, { at: [0, 0.78, 0], grain: 0 });
  junction(f, glow, [-0.09, 1.14, 0], -1);
  pipe(
    f,
    dark,
    [
      [-0.08, 1.28, 0.06],
      [-0.1, 1.6, 0.05],
      [-0.03, 2.1, 0.05],
      [-0.06, 2.5, 0.07],
      [-0.02, 2.66, 0.16],
    ],
    0.011,
    20,
    6,
  );
  f.tube(iron, 0.026, 0.026, 0.86, 16, {
    at: [0.0, 2.68, 0],
    turn: [Math.PI / 2, 0, 0],
    grain: 0,
  });
  f.panel(iron, [0.09, 0.1, 0.1], { at: [0, 2.67, 0], grain: 0 }, 0.02);
  const nod = [0, 0, -Math.PI / 2 - 0.42] as const;
  for (const side of [-1, 1]) {
    const at: Triple = [0.14, 2.7, side * 0.27];
    turned(
      f,
      cream,
      [
        [0, -0.15],
        [0.05, -0.148],
        [0.085, -0.12],
        [0.12, -0.05],
        [0.158, 0.06],
        [0.166, 0.11],
      ],
      { at, turn: nod },
    );
    turned(
      f,
      dark,
      [
        [0.164, 0.085],
        [0.18, 0.09],
        [0.182, 0.125],
        [0.172, 0.135],
        [0.15, 0.125],
      ],
      { at, turn: nod },
    );
    for (const down of [-0.1, -0.07, -0.04])
      f.part(
        new TorusGeometry(0.09 - down * -0.35 + 0.035, 0.008, 6, 26).rotateX(Math.PI / 2),
        seam,
        {
          at: [at[0] + down * 0.913, at[1] - down * 0.407, at[2]],
          turn: nod,
          grain: 0,
        },
      );
    turned(
      glow,
      0xfff0d0,
      [
        [0.156, 0.118],
        [0.12, 0.127],
        [0.06, 0.134],
        [0, 0.136],
      ],
      { at, turn: nod },
      26,
    );
  }
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

/** Where the blades turn, in the frame of the turbine. */
export const hub = [0.52, 2.35, 0] as const;

export function turbine(): Parts {
  const f = new Forge();
  const glow = new Forge(0);
  turned(f, iron, [
    [0.6, 0],
    [0.6, 0.06],
    [0.57, 0.1],
    [0.3, 0.14],
    [0.17, 0.2],
    [0.135, 0.3],
  ]);
  bolts(f, 8, 0.46, 0.125);
  turned(f, steel, [
    [0.14, 0.18],
    [0.125, 0.6],
    [0.1, 1.3],
    [0.082, 1.9],
    [0.08, 2.14],
    [0.11, 2.2],
  ]);
  ring(f, brass, 0.105, 0.014, { at: [0, 2.12, 0] });
  junction(f, glow, [0.18, 0.64, 0], 1);
  // The body of it, drawn out behind like a fish.
  const back = [0, 0, -Math.PI / 2] as const;
  turned(
    f,
    cream,
    [
      [0, -0.78],
      [0.04, -0.74],
      [0.08, -0.62],
      [0.135, -0.38],
      [0.18, -0.08],
      [0.195, 0.18],
      [0.185, 0.36],
      [0.165, 0.44],
      [0.13, 0.45],
    ],
    { at: [0, hub[1], 0], turn: back, tip: pale },
  );
  ring(f, orange, 0.193, 0.012, { at: [0.26, hub[1], 0], turn: [0, Math.PI / 2, 0] });
  // The tail that keeps it facing the flow.
  const fin = new Shape();
  fin.moveTo(-0.42, 0.02);
  fin.quadraticCurveTo(-0.62, 0.3, -0.86, 0.46);
  fin.quadraticCurveTo(-1.0, 0.5, -0.99, 0.4);
  fin.quadraticCurveTo(-0.9, 0.12, -0.93, -0.14);
  fin.quadraticCurveTo(-0.94, -0.24, -0.84, -0.2);
  fin.quadraticCurveTo(-0.62, -0.12, -0.42, -0.02);
  f.part(
    new ExtrudeGeometry(fin, {
      ...{ depth: 0.014, curveSegments: 8, steps: 1 },
      ...{ bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 },
    }).translate(0, 0, -0.007),
    pale,
    { at: [0, hub[1], 0], tip: orange, grain: 0 },
  );
  return { hull: f.buildSmooth(0.2), glow: glow.build(0.001) };
}

/** Three blades with a twist in them and a nose, turning round X. */
export function rotor(): BufferGeometry {
  const f = new Forge(0);
  turned(
    f,
    orange,
    [
      [0.16, -0.05],
      [0.165, 0.02],
      [0.15, 0.1],
      [0.105, 0.19],
      [0.05, 0.24],
      [0, 0.25],
    ],
    { turn: [0, 0, -Math.PI / 2] },
    28,
  );
  const [rows, round] = [11, 12];
  // Round the blade at `t` of its length: thick in front, thin behind, and flatter towards the tip.
  const skin = (t: number, i: number): Triple => {
    const angle = (i / round) * Math.PI * 2;
    const chord = 0.13 * Math.sin(Math.PI * (0.2 + 0.72 * t)) ** 0.7 * (1 - 0.25 * t) + 0.012;
    const along = Math.cos(angle);
    const thick = (0.03 * (1 - 0.72 * t) + 0.004) * Math.sin(angle) * (0.62 + 0.38 * along);
    const twist = 1.05 - 0.75 * t ** 0.7;
    const z = along * chord + 0.05 * t * t;
    return [
      thick * Math.cos(twist) - z * Math.sin(twist),
      0.1 + 0.83 * t,
      z * Math.cos(twist) + thick * Math.sin(twist),
    ];
  };
  for (let blade = 0; blade < 3; blade++) {
    const turn = (blade * Math.PI * 2) / 3;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = (t: number, i: number): Triple => {
      const [x, y, z] = skin(t, i);
      return [x, y * c - z * s, y * s + z * c];
    };
    for (let row = 0; row < rows; row++) {
      const [a, b] = [row / rows, (row + 1) / rows];
      const tint = row >= rows - 2 ? orange : pale;
      for (let i = 0; i < round; i++)
        f.quad(at(a, i), at(b, i), at(b, i + 1), at(a, i + 1), [tint]);
    }
    for (let i = 1; i + 1 < round; i++) f.face(at(1, 0), at(1, i + 1), at(1, i), orange);
  }
  return f.buildSmooth(0);
}
