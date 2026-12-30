import type { BufferGeometry } from 'three';
import { halo, inCorner, mug, paints, type Triple } from './cabin-bits';
import { Forge } from './forge';
import { Joiner, made, rounded, TAU, type Look } from './joinery';

/**
 * What lets a home go from the bottom of the sea: a plug in the floor, on a chain that goes up over
 * a pulley to a wheel. It stands in a corner with its back to -X.
 */
const { cos, PI, sin } = Math;
const { cream, orange, grey, steel, brass, rubber, iron } = paints;
/** Towards the room. */
const out: Triple = [0, 0, -PI / 2];
/** The middle of the drain, and of the wheel that lifts the plug. */
const DRAIN = { x: 0.03, z: -0.3 } as const;
export const wheelAt: Triple = [0.06, 1.06, 0.33];
export const WHEEL = 0.2;
const PULLEY: Triple = [DRAIN.x, 1.5, DRAIN.z];
const tarnished: Look = { ...brass, tint: 0x9d7a42, gloss: 0.5 };

/** A round of points about an axis along Z, or along X. */
const loop = (r: number, sides: number, way: 'x' | 'z' = 'z'): Triple[] =>
  Array.from({ length: sides + 1 }, (_, i): Triple => {
    const [c, s] = [cos((i / sides) * TAU) * r, sin((i / sides) * TAU) * r];
    return way === 'z' ? [c, s, 0] : [0, c, s];
  });

/** One link of a chain that hangs along Y. */
const link: Triple[] = Array.from({ length: 13 }, (_, i): Triple => {
  const a = (i / 12) * TAU;
  return [cos(a) * 0.017, sin(a) * 0.021 + Math.sign(sin(a)) * 0.012, 0];
});

function chain(j: Joiner, look: Look, x: number, z: number, from: number, to: number): void {
  const count = Math.round((to - from) / 0.052);
  for (let i = 0; i <= count; i++)
    j.tube(look, link, 0.0058, {
      at: [x, from + ((to - from) * i) / count, z],
      turn: [0, i % 2 ? PI / 2 : 0, 0],
      sides: 5,
      ring: true,
    });
}

export function bathPlug(): { cabin: BufferGeometry; glow: BufferGeometry } {
  const j = new Joiner();
  const g = new Forge(0);
  // A painted board against the wall, on a plinth.
  const back = rounded(
    [
      [-0.68, 0.03, 0.02],
      [0.62, 0.03, 0.02],
      [0.62, 1.72, 0.16],
      [-0.68, 1.72, 0.16],
    ],
    5,
  );
  j.board(cream, back, 0.05, { at: [-0.36, 0, -0.03], turn: [0, -PI / 2, 0], edge: 0.008 });
  j.block({ ...iron, dim: 0.85 }, [0.74, 0.05, 1.42], {
    at: [-0.01, 0.025, 0],
    edge: 0.02,
    steps: 3,
    cells: [4, 1, 8],
    bare: '-y',
  });
  for (const z of [-0.6, 0.6])
    for (const y of [0.16, 1.6]) j.screw(steel, 0.013, { at: [-0.333, y, z], turn: out });
  // The drain: a brass collar on the plinth, with a rubber plug pressed into it.
  const { x, z } = DRAIN;
  j.turned(
    brass,
    rounded(
      [
        [0.29, 0.05],
        [0.29, 0.075, 0.012],
        [0.262, 0.135, 0.02],
        [0.222, 0.135, 0.02],
        [0.212, 0.09],
      ],
      3,
      false,
    ),
    { at: [x, 0, z], sides: 40 },
  );
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    j.screw(tarnished, 0.012, {
      at: [x + cos(a) * 0.277, 0.108, z + sin(a) * 0.277],
      turn: [0, -a, -0.45],
    });
  }
  j.turned(
    rubber,
    rounded(
      [
        [0.213, 0.088],
        [0.21, 0.15, 0.022],
        [0.15, 0.168, 0.03],
        [0.06, 0.172, 0.012],
        [0.052, 0.198, 0.012],
        [0, 0.2],
      ],
      3,
      false,
    ),
    { at: [x, 0, z], sides: 36 },
  );
  j.tube(steel, loop(0.032, 16), 0.0085, { at: [x, 0.226, z], sides: 7, ring: true });
  // Its chain runs up over a pulley on an arm, and across to the drum of the wheel.
  chain(j, steel, x, z, 0.282, 1.43);
  const [px, py, pz] = PULLEY;
  j.tube(
    iron,
    [
      [-0.34, py + 0.06, pz],
      [-0.1, py + 0.075, pz],
      [px, py + 0.05, pz],
    ],
    (t) => 0.026 - 0.008 * t,
    { sides: 10 },
  );
  j.tube(
    iron,
    [
      [-0.34, py - 0.2, pz],
      [-0.12, py + 0.05, pz],
    ],
    0.014,
    { sides: 8 },
  );
  j.turned(
    { ...iron, gloss: 0.4 },
    rounded(
      [
        [0.045, -0.018],
        [0.075, -0.018, 0.004],
        [0.06, 0, 0.012],
        [0.075, 0.018, 0.004],
        [0.045, 0.018],
      ],
      2,
      false,
    ),
    { at: [px, py - 0.012, pz + 0.005], turn: [PI / 2, 0, 0], sides: 24 },
  );
  j.turned(
    brass,
    [
      [0.03, -0.03],
      [0.03, 0.03],
      [0, 0.032],
    ],
    { at: [px, py - 0.012, pz + 0.005], turn: [PI / 2, 0, 0], sides: 14 },
  );
  const [wx, wy, wz] = wheelAt;
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) / 12;
    const sag = 0.03 * sin(t * PI);
    j.tube(steel, link, 0.0058, {
      at: [
        px + (-0.13 - px) * t,
        py + 0.058 + (wy + 0.09 - py - 0.058) * t - sag,
        pz + 0.05 + (wz - pz - 0.05) * t,
      ],
      turn: [PI / 2 + 0.55, i % 2 ? PI / 2 : 0, 0],
      sides: 5,
      ring: true,
    });
  }
  // The drum, its axle, and a wheel to hold with one hand.
  j.turned(
    iron,
    rounded(
      [
        [0, -0.05],
        [0.115, -0.05, 0.006],
        [0.115, -0.035, 0.004],
        [0.082, -0.03, 0.004],
        [0.082, 0.03, 0.004],
        [0.115, 0.035, 0.004],
        [0.115, 0.05, 0.006],
        [0, 0.05],
      ],
      2,
      false,
    ),
    { at: [-0.13, wy, wz], turn: out, sides: 30, solid: true },
  );
  j.block({ ...grey, dim: 0.9 }, [0.12, 0.3, 0.2], {
    at: [-0.29, wy, wz],
    edge: 0.02,
    steps: 3,
    bare: '-x',
  });
  j.turned(
    steel,
    [
      [0.024, 0],
      [0.024, 0.27],
      [0, 0.27],
    ],
    { at: [-0.22, wy, wz], turn: out, sides: 14 },
  );
  j.group({ at: [wx, wy, wz], turn: [0.35, 0, 0] }, () => {
    j.tube(orange, loop(WHEEL, 44, 'x'), 0.0155, { sides: 10, ring: true });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      j.tube(
        brass,
        [
          [0, cos(a) * 0.03, sin(a) * 0.03],
          [0.006, cos(a) * 0.11, sin(a) * 0.11],
          [0, cos(a) * WHEEL, sin(a) * WHEEL],
        ],
        (t) => 0.013 - 0.003 * t,
        { sides: 7 },
      );
    }
    j.turned(
      brass,
      rounded(
        [
          [0.046, -0.022],
          [0.046, 0.014, 0.008],
          [0.026, 0.03, 0.01],
          [0, 0.034],
        ],
        3,
        false,
      ),
      { turn: out, sides: 20 },
    );
  });
  // Somebody always leaves a mug on the ledge between them.
  j.block({ ...cream, dim: 0.95 }, [0.13, 0.02, 0.24], {
    ...{ at: [-0.275, 0.8, 0.02], edge: 0.008, steps: 2, cells: [1, 1, 3], bare: '-x' },
  });
  mug(j, { ...orange, tint: 0x3f6d7c, gloss: 0.7 }, { at: [-0.27, 0.81, 0.03], turn: [0, 0.9, 0] });
  // How deep it is out there, behind glass.
  j.turned(
    brass,
    rounded(
      [
        [0.128, 0],
        [0.128, 0.05, 0.012],
        [0.106, 0.06, 0.006],
        [0.1, 0.038],
      ],
      3,
      false,
    ),
    { at: [-0.335, 1.45, 0.33], turn: out, sides: 34 },
  );
  j.turned(
    {
      tint: (dx, _y, dz) => {
        const a = Math.atan2(dz, dx);
        const r = Math.hypot(dx, dz);
        const tick = r > 0.076 && r < 0.092 && Math.abs(sin(a * 9)) < 0.16;
        return tick ? 0x26313a : a > 0.2 && a < 1.1 && r > 0.07 && r < 0.095 ? 0xc6502c : 0xf1ead6;
      },
      of: made.enamel,
      gloss: 0.3,
    },
    [
      [0.101, 0],
      [0.095, 0],
      [0.09, 0],
      [0.076, 0],
      [0.07, 0],
      [0.04, 0],
      [0, 0],
    ],
    { at: [-0.297, 1.45, 0.33], turn: out, sides: 72 },
  );
  j.tube(
    { tint: 0x26313a },
    [
      [-0.29, 1.45 - 0.02, 0.33 - 0.012],
      [-0.29, 1.45 + 0.066, 0.33 + 0.036],
    ],
    (t) => 0.004 - 0.0025 * t,
    { sides: 5 },
  );
  // A line of light round the collar, so that nobody trips over it in the dark.
  halo(g, 0xffb066, [0.294, 0.305], [x, 0.0515, z]);
  return {
    cabin: inCorner(j, { at: [x, 0.12, z], colour: 0xffb066, power: 0.25, reach: 0.25 }),
    glow: g.build(0.001),
  };
}
