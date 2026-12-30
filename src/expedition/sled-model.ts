import { Color, SphereGeometry, type BufferGeometry } from 'three';
import { Forge, type Station } from './forge';
import { pipe } from './yard-machines';

const ivory = 0xded5bb;
const orange = 0xe5652b;
const steel = 0x5d6f7a;
const dark = 0x212c33;
const char = 0x2a2523;
const foam = 0x35454d;

/** Hinges, in the sled's own space: +X is the nose, +Y up. Lids turn about X. */
export const lids = {
  locker: { at: [-0.84, 0.95, -0.56], half: [0.5, 0.05, 0.55] },
  bay: { at: [0.34, 0.95, -0.56], half: [0.56, 0.05, 0.55] },
} as const;
export const plateAt = [-1.6, 1.12, -0.18] as const;
export const lampAt = [-1.5, 2.02, 0.42] as const;

const ring = (count: number) =>
  Array.from({ length: count + 1 }, (_, i) => (i / count) * Math.PI * 2);

/**
 * An unmanned cargo sled that has been down for a while: skids, an open tub under two hatches,
 * a burnt nose and the canister its canopy came out of.
 */
export function sledBody(): BufferGeometry {
  const f = new Forge(0.42);
  // Skids with turned-up tips.
  for (const side of [-1, 1]) {
    const z = side * 0.62;
    pipe(
      f,
      steel,
      [
        [-1.57, 0.09, z],
        [-1.4, 0.07, z],
        [0.6, 0.07, z],
        [1.2, 0.075, z],
        [1.5, 0.13, z],
        [1.74, 0.3, z],
      ],
      0.05,
      26,
      10,
    );
    for (const [x, y] of [
      [-1.57, 0.09],
      [1.74, 0.3],
    ] as const)
      f.part(new SphereGeometry(0.056, 12, 8), dark, { at: [x, y, z], grain: 0 });
    for (const x of [-1.2, -0.28, 0.78])
      f.tube(dark, 0.028, 0.038, 0.34, 6, { at: [x, 0.22, z * 0.95], turn: [side * 0.12, 0, 0] });
  }
  // The tub: floor, sides and bulkheads, so that an open hatch shows a real space.
  f.panel(steel, [2.52, 0.1, 1.24], { at: [-0.2, 0.36, 0], grain: 0.04 }, 0.03);
  for (const side of [-1, 1]) {
    f.panel(ivory, [2.5, 0.56, 0.09], { at: [-0.2, 0.65, side * 0.6], tip: 0xefe8d2 }, 0.03);
    f.panel(orange, [2.5, 0.09, 0.1], { at: [-0.2, 0.86, side * 0.604], grain: 0.03 }, 0.02);
    f.panel(steel, [0.74, 0.28, 0.05], { at: [-0.84, 0.6, side * 0.655], grain: 0.03 }, 0.02);
    f.panel(dark, [0.92, 0.3, 0.05], { at: [0.34, 0.6, side * 0.655], grain: 0.03 }, 0.02);
    for (let i = 0; i < 4; i++)
      f.box(0xd9a227, [0.07, 0.24, 0.012], {
        at: [0.02 + i * 0.21, 0.6, side * 0.684],
        turn: [0, 0, 0.5],
        grain: 0,
      });
    f.panel(ivory, [0.09, 0.11, 0.03], { at: [-0.84, 0.62, side * 0.692], grain: 0 }, 0.01);
  }
  for (const x of [-1.42, -0.27, 0.97])
    f.panel(ivory, [0.1, 0.56, 1.2], { at: [x, 0.65, 0], tip: 0xefe8d2, grain: 0.04 }, 0.03);
  // Moulded trays under each hatch.
  for (const [x, w] of [
    [-0.84, 1.02],
    [0.34, 1.12],
  ] as const) {
    f.box(foam, [w, 0.02, 1.1], { at: [x, 0.5, 0], grain: 0.03 });
    f.box(0x1a2328, [w * 0.36, 0.03, 0.7], { at: [x - w * 0.24, 0.515, 0.02], grain: 0.02 });
    f.box(0x1a2328, [w * 0.34, 0.03, 0.3], { at: [x + w * 0.22, 0.515, -0.22], grain: 0.02 });
    f.box(0x1a2328, [w * 0.34, 0.03, 0.28], { at: [x + w * 0.22, 0.515, 0.24], grain: 0.02 });
  }
  // Heat-scorched nose, blunt and off true where it met the ground.
  const nose: Station[] = [
    { x: 1.0, half: 0.63, low: 0.34, high: 0.95, square: 5 },
    { x: 1.3, half: 0.58, low: 0.33, high: 0.9, square: 4 },
    { x: 1.58, half: 0.42, low: 0.35, high: 0.72, square: 3 },
    { x: 1.72, half: 0.2, low: 0.4, high: 0.58, square: 2.4 },
  ];
  const angles = ring(28);
  const scorch = (x: number, y: number) => {
    const t = Math.max(0, Math.min(1, (x - 0.98) / 0.42 + 0.18 * Math.sin(y * 19)));
    return t > 0.62 ? char : t > 0.3 ? 0x5c4a3c : 0xa99679;
  };
  f.loft(nose, angles, scorch);
  f.collar(
    nose[3] ?? { x: 0, half: 0, low: 0, high: 0 },
    { x: 1.76, half: 0.01, low: 0.48, high: 0.5 },
    angles,
    () => char,
    -1,
  );
  // Tail: canopy canister, instrument mast and the tilted data plate.
  f.tube(steel, 0.2, 0.22, 0.86, 24, { at: [-1.66, 0.6, 0.22], turn: [1.571, 0, 0], grain: 0.03 });
  f.hoop(orange, 0.215, 0.02, 28, { at: [-1.66, 0.6, 0.55], grain: 0 });
  f.tube(dark, 0.17, 0.17, 0.03, 24, { at: [-1.66, 0.6, 0.655], turn: [1.571, 0, 0], grain: 0 });
  f.panel(dark, [0.1, 0.34, 0.12], { at: [-1.52, 0.92, -0.18], grain: 0 }, 0.02);
  f.panel(ivory, [0.09, 0.42, 0.56], { at: plateAt, turn: [0, 0, 0.42], grain: 0.03 }, 0.03);
  f.panel(0x0b2b33, [0.02, 0.32, 0.46], { at: [-1.645, 1.14, -0.18], turn: [0, 0, 0.42] }, 0.01);
  for (let i = 0; i < 4; i++)
    f.box(i ? 0x3f9fa8 : orange, [0.012, 0.018, 0.34 - i * 0.055], {
      at: [-1.625 - i * 0.026, 1.24 - i * 0.062, -0.2 - i * 0.022],
      turn: [0, 0, 0.42],
      grain: 0,
    });
  f.tube(steel, 0.018, 0.026, 1.12, 10, { at: [-1.5, 1.42, 0.42], grain: 0.02 });
  f.tube(dark, 0.05, 0.05, 0.05, 8, { at: [-1.5, 1.95, 0.42], grain: 0 });
  return f.buildSmooth(0.5, 0.5);
}

/** A hatch lying shut, with its hinge line on the origin. */
export function sledLid(sealed: boolean): BufferGeometry {
  const f = new Forge(0);
  const { half } = sealed ? lids.bay : lids.locker;
  const [w, , d] = half;
  const face = sealed ? 0x8d9ba3 : ivory;
  f.panel(face, [w * 2, 0.07, d * 2], { at: [0, 0.035, d], tip: 0xf3edda, grain: 0.05 }, 0.03);
  f.box(foam, [w * 1.8, 0.012, d * 1.8], { at: [0, -0.004, d], grain: 0.03 });
  for (const x of [-0.7, 0.7]) f.panel(steel, [0.12, 0.05, 0.1], { at: [x * w, 0.05, 0.03] }, 0.01);
  if (sealed) {
    // Welded shut: a bright seam all the way round and hazard corners.
    for (const x of [-1, 1])
      f.box(0xd9a227, [0.05, 0.014, d * 1.86], { at: [x * (w - 0.05), 0.072, d], grain: 0.1 });
    for (const z of [0.06, 2 * d - 0.05])
      f.box(0xd9a227, [w * 1.86, 0.014, 0.05], { at: [0, 0.072, z], grain: 0.1 });
    f.panel(dark, [0.4, 0.03, 0.4], { at: [0, 0.08, d], turn: [0, 0.785, 0], grain: 0 }, 0.01);
    f.panel(orange, [0.24, 0.03, 0.24], { at: [0, 0.092, d], turn: [0, 0.785, 0] }, 0.01);
  } else {
    f.panel(orange, [w * 1.86, 0.02, 0.12], { at: [0, 0.075, d * 0.6], grain: 0 }, 0.008);
    f.panel(dark, [0.3, 0.06, 0.09], { at: [0, 0.09, 2 * d - 0.14], grain: 0 }, 0.015);
    f.panel(steel, [0.2, 0.03, 0.03], { at: [0, 0.125, 2 * d - 0.14], grain: 0 }, 0.01);
  }
  return f.buildSmooth(0, 0.5);
}

const GORES = 14;
/** Strips of a gore from seam to seam, and rings from the crown to the hem. */
const ACROSS = 4;
const RINGS = 12;
const TURN = Math.PI * 2;
const stripe = (gore: number) => (gore % 4 === 0 ? orange : gore % 2 ? 0xe9dfc6 : 0xd9ccae);
/** How far a gore stands out between its two seams: 0 on a seam, 1 in the middle. */
const puff = (angle: number) => Math.abs(Math.sin((angle * GORES) / 2));

/** Canopy skin from a height and radius profile. Its material draws both sides of it. */
function canopy(at: (ring: number, angle: number) => readonly [number, number, number]) {
  const f = new Forge(0);
  const hem = new Color(0x8f8468);
  for (let g = 0; g < GORES; g++)
    for (let c = 0; c < ACROSS; c++) {
      const a = ((g + c / ACROSS) / GORES) * TURN;
      const b = ((g + (c + 1) / ACROSS) / GORES) * TURN;
      for (let r = 0; r < RINGS; r++) {
        const inner = r / RINGS;
        const outer = (r + 1) / RINGS;
        // The hem has a band sewn round it, and the crown is grey from the packing.
        const tint = new Color(stripe(g));
        if (r === RINGS - 1) tint.lerp(hem, 0.55);
        else if (r === 0) tint.lerp(hem, 0.8);
        f.quad(at(inner, b), at(outer, b), at(outer, a), at(inner, a), [tint.getHex()]);
      }
    }
  return f;
}

/** Spilled over the ground downwind of the sled. `ground` returns height at a local point. */
export function fallenCanopy(ground: (x: number, z: number) => number): BufferGeometry {
  const place = (ring: number, angle: number): [number, number, number] => {
    const folds = 0.1 * Math.sin(angle * 3 + 0.6) + 0.07 * Math.sin(angle * 5 + 1.3);
    const reach = 2.25 * ring * (1 + folds * ring);
    const x = -4.35 + reach * 1.18 * Math.cos(angle);
    const z = 0.35 + reach * 0.86 * Math.sin(angle);
    // Air is still trapped under one side of the crown. The rest lies in folds along its seams.
    const side = 0.5 + 0.5 * Math.cos(angle - 0.7);
    const loft = (0.18 + 0.5 * side) * (1 - ring) ** 1.3 * (1 + 0.5 * ring * side);
    const fold = ring * (0.05 + 0.09 * puff(angle)) * (0.7 + 0.5 * Math.sin(angle * 2 + 5 * ring));
    return [x, ground(x, z) + 0.03 + loft + fold, z];
  };
  const f = canopy(place);
  // From the four lugs on the sled to the seams on the near side of the hem.
  for (let i = 0; i < 8; i++) {
    const [x, y, z] = place(1, ((i - 3.5) / GORES) * TURN);
    const lug = -0.02 + (i >> 1) * 0.16;
    cord(f, [-1.75, ground(-1.75, lug) + 0.62, lug], [x, y, z]);
  }
  return finish(f);
}

/** Still trying to reach the surface, on its lines above the tail. One side of it has given up. */
export function floatingCanopy(height: number): BufferGeometry {
  const radius = Math.min(1.75, 0.8 + height * 0.24);
  const place = (ring: number, angle: number): [number, number, number] => {
    const slack = ring ** 1.6 * Math.max(0, Math.cos(angle - 2.4)) ** 1.5;
    const swell = 1 + ring * (0.09 * puff(angle) - 0.03) + 0.03 * Math.sin(angle * 2 + 1) * ring;
    const reach = radius * Math.sin(ring * 1.46) * swell * (1 - 0.42 * slack);
    return [
      reach * Math.cos(angle) + 0.16 * radius,
      height +
        radius * 0.74 * (Math.cos(ring * 1.42) - 0.1) -
        radius * 0.5 * slack +
        0.05 * radius * ring * Math.sin(angle * 3),
      reach * Math.sin(angle) - 0.08 * radius,
    ];
  };
  const f = canopy(place);
  // Every seam has a line, and the lines run together at four lugs.
  for (let i = 0; i < GORES; i++) {
    const angle = (i / GORES) * TURN;
    const lug = (Math.floor((i / GORES) * 4) + 0.5) * (TURN / 4);
    cord(f, [Math.cos(lug) * 0.17, 0, Math.sin(lug) * 0.17], place(1, angle));
  }
  return finish(f);
}

function cord(
  f: Forge,
  [ax, ay, az]: readonly [number, number, number],
  [bx, by, bz]: readonly [number, number, number],
): void {
  const w = 0.007;
  const tint = 0xcfc5aa;
  f.quad([ax - w, ay, az], [ax + w, ay, az], [bx + w, by, bz], [bx - w, by, bz], [tint]);
  f.quad([bx - w, by, bz], [bx + w, by, bz], [ax + w, ay, az], [ax - w, ay, az], [tint]);
  f.quad([ax, ay, az - w], [ax, ay, az + w], [bx, by, bz + w], [bx, by, bz - w], [tint]);
  f.quad([bx, by, bz - w], [bx, by, bz + w], [ax, ay, az + w], [ax, ay, az - w], [tint]);
}

function finish(f: Forge): BufferGeometry {
  return f.buildSmooth(0.001, 1.1);
}
