import { Euler, Quaternion, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import type { Vec3 } from '../contracts';
import { Forge } from './forge';
import type { WreckModel } from './wreck-models';
import {
  bright,
  char,
  copper,
  dark,
  foam,
  hatch,
  hazard,
  ivory,
  loose,
  orange,
  pale,
  plaque,
  plate,
  steel,
} from './wreck-parts';

const { cos, PI, sin } = Math;
const LEVEL = PI / 2;

/** Metres from one pair of cradles to the next, and how many pairs there are. */
const PITCH = 1.5,
  PAIRS = 7;
/** How far the arms of one side have been bent up where it came down. */
const lift = (side: number, i: number) =>
  side < 0 ? -0.2 : 0.14 + 0.035 * Math.max(0, i - 3) ** 2;
/** The frame lies on its lower rails, and one row of arms has its ends in the sand. */
const spine = 0.5;

/** What the sleds hung from: a long frame with seven cradles on either side, and nothing in them. */
function cradleBody(): BufferGeometry {
  const f = new Forge(0.3);
  const long = PITCH * PAIRS;
  // Four long rails with braces between them.
  for (const y of [-0.42, 0.42])
    for (const z of [-0.42, 0.42])
      f.tube(ivory, 0.055, 0.055, long + 0.9, 8, {
        at: [0, spine + y, z],
        turn: [0, 0, LEVEL],
        grain: 0.04,
      });
  for (let i = 0; i <= PAIRS; i++) {
    const x = (i - PAIRS / 2) * PITCH;
    for (const s of [-1, 1]) {
      f.box(steel, [0.09, 0.09, 0.94], { at: [x, spine + s * 0.42, 0], grain: 0.05 });
      f.box(steel, [0.09, 0.94, 0.09], { at: [x, spine, s * 0.42], grain: 0.05 });
    }
    if (i === PAIRS) break;
    const way = i % 2 ? 1 : -1;
    for (const s of [-1, 1])
      f.tube(bright, 0.026, 0.026, Math.hypot(PITCH, 0.84), 6, {
        at: [x + PITCH / 2, spine, s * 0.42],
        turn: [0, 0, way * Math.atan2(PITCH, 0.84)],
        grain: 0.03,
      });
    // One cradle to either side: two arms, a rail across their ends, and a latch that let go.
    for (const side of [-1, 1]) {
      const a = lift(side, i);
      const out = (r: number, y = 0): Vec3 => [
        x + PITCH / 2,
        spine + 0.2 + r * sin(a) + y * cos(a),
        side * (0.42 + r * cos(a) - y * sin(a)),
      ];
      const turn: Vec3 = [-side * a, 0, 0];
      const at = (r: number, along: number, y = 0): Vec3 => {
        const p = out(r, y);
        return [p[0] + along, p[1], p[2]];
      };
      // The last arm of one side broke off short.
      const broken = side > 0 && i === PAIRS - 1;
      const reach = broken ? 1.1 : 2.7;
      for (const s of [-1, 1]) {
        f.box(ivory, [0.1, 0.16, reach], {
          at: at(reach / 2, s * 0.52),
          turn,
          tip: pale,
          grain: 0.05,
        });
        if (broken) continue;
        // A shoe for each skid.
        for (const r of [0.55, 1.7])
          f.box(foam, [0.2, 0.06, 0.34], { at: at(r, s * 0.52, 0.11), turn, grain: 0.04 });
      }
      if (broken) continue;
      f.box(steel, [1.2, 0.1, 0.12], { at: at(2.66, 0), turn, grain: 0.04 });
      f.panel(orange, [0.3, 0.2, 0.22], { at: at(0.22, 0, 0.06), turn, grain: 0.04 }, 0.04);
      f.box(dark, [0.12, 0.34, 0.08], {
        at: at(0.42, 0, 0.26),
        turn: [-side * (a - 0.9), 0, 0],
        grain: 0.03,
      });
      // Its number, as bars: one long for five and one short for one.
      const n = i * 2 + (side < 0 ? 1 : 2);
      const marks = Array.from({ length: Math.floor(n / 5) + (n % 5) }, (_, k) =>
        k < Math.floor(n / 5) ? 0.2 : 0.1,
      );
      marks.forEach((tall, k) => {
        f.box(hazard, [0.03, 0.012, tall], {
          at: at(2.66, -0.4 + k * 0.08, 0.056),
          turn,
          grain: 0,
        });
      });
    }
  }
  // The front end, with the case for what it knew and a dish on a bent stalk.
  const front = long / 2 + 0.55;
  f.panel(ivory, [0.9, 1.04, 1.16], { at: [front, spine, 0], tip: pale, grain: 0.04 }, 0.08);
  f.panel(orange, [0.92, 0.1, 1.18], { at: [front, spine + 0.3, 0], grain: 0.03 }, 0.02);
  f.panel(foam, [0.62, 0.03, 0.8], { at: [front, spine + 0.525, 0], grain: 0.03 }, 0.01);
  f.tube(steel, 0.035, 0.045, 0.8, 8, {
    at: [front + 0.5, spine + 0.72, -0.42],
    turn: [0.2, 0, -0.5],
  });
  f.cone(pale, 0.46, 0.18, 16, {
    at: [front + 0.78, spine + 1.1, -0.5],
    turn: [0.3, 0, -1.9],
    grain: 0.03,
  });
  // The other end is torn, where the motor went on without it.
  for (const [y, z, bend] of [
    [0.42, 0.42, 0.42],
    [0.42, -0.42, -0.3],
    [-0.42, 0.42, -0.2],
  ] as const)
    f.tube(char, 0.03, 0.056, 0.62, 7, {
      at: [-long / 2 - 0.42 - 0.3 * cos(bend), spine + y - 0.3 * sin(bend), z],
      turn: [0, 0, LEVEL + bend],
      grain: 0.1,
    });
  f.box(steel, [0.7, 0.07, 0.1], { at: [-long / 2 - 0.3, spine + 0.06, 0], grain: 0.04 });
  f.box(steel, [0.08, 0.08, 0.84], { at: [-long / 2, spine + 0.06, 0], grain: 0.04 });
  plaque(f, [-long / 2 - 0.62, spine + 0.34, 0]);
  return f.buildSmooth(0.35, 0.5);
}
const front = (PITCH * PAIRS) / 2 + 0.55;

export const cradles: WreckModel = {
  body: cradleBody,
  solids: [
    { at: [0, spine, 0], half: [5.6, 0.48, 0.48] },
    { at: [front, spine, 0], half: [0.48, 0.54, 0.6] },
    { at: [0, spine - 0.06, -1.75], half: [5.2, 0.24, 1.4] },
    { at: [-1.5, spine + 0.42, 1.75], half: [3.7, 0.2, 1.4] },
    { at: [2.98, spine + 0.8, 1.7], half: [0.72, 0.4, 1.35] },
  ],
  stance: [4.6, 2.4],
  lamp: [-5.2, spine + 0.62, 0.42],
  fixings: {
    locker: {
      shape: () => hatch([0.36, 0.46]),
      hinge: [front, spine + 0.54, -0.46],
      turn: [-1.9, 0, 0],
      at: [front, spine + 0.58, 0],
      half: [0.38, 0.06, 0.48],
      work: [front, spine + 0.62, 0.34],
    },
    latch: {
      shape: loose((f) => {
        f.panel(orange, [0.42, 0.3, 0.3], { grain: 0.04 }, 0.05);
        f.tube(copper, 0.1, 0.1, 0.34, 14, {
          at: [0.02, 0.02, 0.16],
          turn: [LEVEL, 0, 0],
          grain: 0.05,
        });
        f.tube(dark, 0.045, 0.045, 0.42, 10, {
          at: [0.02, 0.02, 0.18],
          turn: [LEVEL, 0, 0],
          grain: 0,
        });
      }),
      hinge: [2.25, spine + 0.02, -0.58],
      at: [2.25, spine + 0.04, -0.6],
      half: [0.24, 0.18, 0.2],
      work: [2.25, spine + 0.06, -0.72],
      comesOff: true,
      sound: 'bolt',
    },
    plate: plate([-(PITCH * PAIRS) / 2 - 0.62, spine + 0.34, 0]),
  },
};

const R = 1.35;
/** The motor that pushed it, on its side: two tanks, a ring of small jets, and one large bell. */
function motorBody(): BufferGeometry {
  const f = new Forge(0.35);
  const y = R - 0.28;
  const along = (
    tint: number,
    a: number,
    b: number,
    long: number,
    x: number,
    sides = 28,
    grain = 0.03,
  ) => f.tube(tint, a, b, long, sides, { at: [x, y, 0], turn: [0, 0, LEVEL], grain });
  // `top` of a tube is its -X end here.
  along(ivory, R, R, 1.5, 0.55);
  along(pale, R * 0.985, R * 0.985, 0.9, -0.66);
  f.part(new SphereGeometry(R * 0.985, 28, 10, 0, PI * 2, 0, LEVEL), ivory, {
    at: [1.3, y, 0],
    turn: [0, 0, -LEVEL],
    scale: [1, 0.55, 1],
    grain: 0.03,
  });
  for (const x of [1.28, -0.2, -1.1])
    f.hoop(x === -0.2 ? orange : steel, R + 0.01, 0.045, 28, {
      at: [x, y, 0],
      turn: [0, LEVEL, 0],
      grain: 0.03,
    });
  // Pipes that run along it, and small round tanks tucked in beside them.
  for (const a of [0.5, 1.25, 2.2, 2.9]) {
    const [py, pz] = [y + (R + 0.05) * sin(a), (R + 0.05) * cos(a)];
    f.tube(a > 2 ? copper : bright, 0.035, 0.035, 2.5, 7, {
      at: [0.05, py, pz],
      turn: [0, 0, LEVEL],
      grain: 0.04,
    });
  }
  for (const a of [0.15, 1.75, 2.62])
    f.part(new SphereGeometry(0.3, 14, 10), hazard, {
      at: [-1.32, y + 0.92 * sin(a), 0.92 * cos(a)],
      grain: 0.03,
    });
  // The frame behind the tanks, and the bell, scorched inside and out of round where it struck.
  along(dark, 0.62, R * 0.9, 0.5, -1.4, 20, 0.05);
  for (let i = 0; i < 6; i++) {
    const a = (i * PI) / 3 + 0.3;
    // Struts from the frame down to the neck of the bell.
    const [from, to] = [
      new Vector3(-1.2, y + 0.84 * sin(a), 0.84 * cos(a)),
      new Vector3(-2.5, y + 0.56 * sin(a), 0.56 * cos(a)),
    ];
    const run = to.clone().sub(from);
    const {
      x: tx,
      y: ty,
      z: tz,
    } = new Euler().setFromQuaternion(
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), run.clone().normalize()),
    );
    f.tube(steel, 0.035, 0.035, run.length(), 7, {
      at: from.add(to).multiplyScalar(0.5).toArray(),
      turn: [tx, ty, tz],
      grain: 0.03,
    });
  }
  along(copper, 0.34, 0.3, 0.55, -1.9, 18, 0.05);
  const bell = [
    [0.3, -2.1],
    [0.5, -2.35],
    [0.72, -2.7],
    [0.9, -3.15],
    [1.0, -3.6],
  ] as const;
  const sides = 26;
  const point = (k: number, i: number, less = 0): Vec3 => {
    const [r, x] = bell[k] ?? [0, 0];
    const a = (i / sides) * PI * 2;
    // Its lower lip is folded in.
    const fold = k === 4 ? 1 - 0.24 * Math.max(0, -sin(a)) ** 3 : 1;
    return [x, y + (r - less) * sin(a) * fold, (r - less) * cos(a)];
  };
  const heat = [bright, 0x7c6a62, 0x5a4a44, 0x3b3230, char];
  for (let k = 0; k < 4; k++)
    for (let i = 0; i < sides; i++) {
      const [p, q, r, s] = [point(k, i), point(k, i + 1), point(k + 1, i + 1), point(k + 1, i)];
      const [c, d] = [heat[k] ?? char, heat[k + 1] ?? char];
      f.quad(p, q, r, s, [c, c, d, d]);
      f.quad(
        point(k + 1, i, 0.04),
        point(k + 1, i + 1, 0.04),
        point(k, i + 1, 0.04),
        point(k, i, 0.04),
        [0x16110f, 0x16110f, char, char],
      );
    }
  // Four sets of small jets round the front.
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2 + 0.62;
    const at = (r: number, x: number, dy = 0, dz = 0): Vec3 => [
      x,
      y + r * sin(a) + dy,
      r * cos(a) + dz,
    ];
    f.panel(
      steel,
      [0.3, 0.24, 0.24],
      { at: at(R + 0.08, 1.02), turn: [-a, 0, 0], grain: 0.04 },
      0.04,
    );
    for (const s of [-1, 1])
      f.cone(dark, 0.075, 0.18, 10, {
        at: at(R + 0.14, 1.02 + s * 0.22),
        turn: [0, 0, s * LEVEL],
        grain: 0.03,
      });
  }
  // Ends of the four rails that tore away from the long frame.
  for (const [dy, dz, bend] of [
    [0.42, 0.42, 0.3],
    [0.42, -0.42, -0.5],
    [-0.42, -0.42, 0.24],
  ] as const)
    f.tube(char, 0.03, 0.056, 0.7, 7, {
      at: [2.24, y + dy, dz],
      turn: [bend, 0, -LEVEL + bend * 0.6],
      grain: 0.1,
    });
  f.panel(foam, [0.8, 0.04, 0.72], { at: [0.5, y + R - 0.03, 0], grain: 0.03 }, 0.01);
  plaque(f, [-0.72, y + 0.46, -R + 0.02]);
  return f.buildSmooth(0.4, 0.5);
}
const crown = R - 0.28 + R;

export const motor: WreckModel = {
  body: motorBody,
  solids: [
    { at: [0.3, 1.02, 0], half: [1.45, 0.98, 1.02] },
    { at: [0.3, 1.02, 0], half: [1.4, 1.3, 0.55] },
    { at: [-2.4, 1.07, 0], half: [1.2, 0.72, 0.72] },
  ],
  stance: [1.6, 0.95],
  lamp: [1.2, crown + 0.1, -0.3],
  fixings: {
    valve: {
      shape: loose((f) => {
        f.hoop(orange, 0.15, 0.022, 20, { grain: 0 });
        for (let i = 0; i < 3; i++)
          f.box(orange, [0.29, 0.026, 0.02], { turn: [0, 0, (i * PI) / 3], grain: 0.03 });
        f.tube(steel, 0.036, 0.036, 0.16, 12, { at: [0, 0, -0.06], turn: [LEVEL, 0, 0], grain: 0 });
      }),
      hinge: [0.6, 1.1, R + 0.17],
      turn: [0, 0, 7.2],
      follows: true,
      at: [0.6, 1.1, R + 0.14],
      half: [0.19, 0.19, 0.08],
      work: [0.6, 1.12, R + 0.22],
      sound: 'valve',
    },
    bay: {
      shape: () => hatch([0.44, 0.4], ivory, true),
      hinge: [0.5, crown, -0.4],
      turn: [-1.9, 0, 0],
      at: [0.5, crown + 0.05, 0],
      half: [0.46, 0.06, 0.42],
      work: [0.5, crown + 0.1, 0.3],
      seam: 0.86,
    },
    pump: {
      shape: loose((f) => {
        f.tube(copper, 0.17, 0.2, 0.4, 16, { grain: 0.05 });
        f.tube(steel, 0.09, 0.09, 0.56, 12, { grain: 0.03 });
        f.panel(dark, [0.3, 0.12, 0.3], { at: [0, -0.18, 0], grain: 0.03 }, 0.03);
        f.tube(bright, 0.035, 0.035, 0.36, 8, {
          at: [0.2, 0.06, 0],
          turn: [0, 0, LEVEL],
          grain: 0,
        });
      }),
      hinge: [-1.86, 1.38, 0.72],
      at: [-1.86, 1.38, 0.74],
      half: [0.24, 0.3, 0.24],
      work: [-1.86, 1.42, 0.92],
      comesOff: true,
      sound: 'bolt',
    },
    plate: plate([-0.72, R - 0.28 + 0.46, -R + 0.02]),
  },
};
