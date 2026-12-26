import type { Vec3 } from '../../contracts';
import { carved, Mason, tone, type CityServices } from '../city/mason';
import { limb } from '../city/turned';
import { hitbox } from '../../core/hitbox';
import { relief, type Pen } from '../city/relief';
import { put } from '../city/stands';
import { pylonAt } from './plan';
import { radiusAt, standIn } from './pylons';

const { atan2, cos, hypot, PI, sin } = Math;
const ink = { stone: 0x3a5665, faint: 0x8fb0b4, lit: 0xe6dc9a } as const;

/** The flat sides of a shaft that have no rib and no bench, going round from the bench. */
const SIDE = (3 * PI) / 8,
  NEXT = SIDE - PI / 2;
/** The foot of something that hangs on the shaft inside a bell, with its front to whoever stands there. */
function onShaft(pylon: string, bell: string, side: number, out = 0.3) {
  const a = pylonAt(pylon).turn + side;
  return { at: standIn(bell, side, out), turn: atan2(cos(a), sin(a)) };
}

/** A small fine ring, for a head or a star. */
const dot = ({ line }: Pen, u: number, v: number, colour?: number, r = 0.045) => {
  line(
    Array.from({ length: 11 }, (_, i) => {
      const a = (i * PI) / 5;
      return [u + r * cos(a), v + r * sin(a)] as const;
    }),
    colour,
    0.022,
  );
};
/** A small upright figure: a body, and a ring for a head. */
const figure = (pen: Pen, u: number, v: number) => {
  pen.line(
    [
      [u, v],
      [u, v + 0.16],
    ],
    undefined,
    0.042,
  );
  dot(pen, u, v + 0.22);
};

/** Rows of fifteen short strokes. A long one closes every row but the last. */
function tally({ line }: Pen) {
  for (let row = 0; row < 7; row++) {
    const v = 0.66 - row * 0.21;
    for (let i = 0; i < 15; i++) {
      // No two of them were cut by the same hand.
      const lean = 0.022 * sin(i * 5.1 + row * 2.3);
      line(
        [
          [-0.58 + i * 0.075 - lean, v - 0.055],
          [-0.58 + i * 0.075 + lean, v + 0.055],
        ],
        undefined,
        0.026,
      );
    }
    if (row < 6)
      line(
        [
          [0.6, v - 0.09],
          [0.6, v + 0.09],
        ],
        ink.lit,
        0.04,
      );
  }
}

/** Lines that start out side by side and bend away. The one in the middle does not. */
function stars(pen: Pen) {
  for (let i = -4; i <= 4; i++) {
    const end = i * 0.055 + Math.sign(i) * 0.1 * Math.abs(i) ** 1.12;
    pen.line(
      Array.from({ length: 9 }, (_, k) => {
        const t = k / 8;
        return [i * 0.055 + (end - i * 0.055) * t ** 2.4, -0.68 + 1.26 * t] as const;
      }),
      i ? undefined : ink.lit,
      i ? 0.032 : 0.05,
    );
    dot(pen, end, 0.65, i ? undefined : ink.lit);
  }
}

/** Figures that go up out of the sea on one side, and down into the ground on the other. */
function lastWatch(pen: Pen) {
  const { line, ring, wave } = pen;
  wave(-0.62, 0, (u) => 0.16 + 0.035 * sin(u * 26), ink.faint);
  // The tower, with an empty seat in it.
  for (const u of [-0.52, -0.4])
    line(
      [
        [u, -0.72],
        [u, 0.02],
      ],
      ink.faint,
    );
  line([
    [-0.3, -0.5],
    [-0.16, -0.5],
    [-0.16, -0.36],
  ]);
  for (const [u, v] of [
    [-0.24, -0.2],
    [-0.17, 0.12],
    [-0.06, 0.38],
    [0.12, 0.46],
    [0.29, 0.26],
    [0.4, -0.02],
    [0.47, -0.3],
  ] as const)
    figure(pen, u, v);
  line(
    [
      [0.02, 0.3],
      [0.2, 0.3],
      [0.32, 0.12],
      [0.4, -0.18],
      [0.46, -0.46],
    ],
    ink.faint,
  );
  ring(0.13, ink.lit, [0.47, -0.6], 12);
}

/** One wave that gets higher each time, until it no longer fits on the stone. */
function growing({ wave, line }: Pen) {
  for (const v of [-0.62, 0.62])
    line(
      [
        [-0.62, v],
        [0.62, v],
      ],
      ink.faint,
    );
  wave(-0.62, 0.74, (u) => {
    const t = (u + 0.62) / 1.36;
    return (0.04 + 0.95 * t ** 1.6) * sin(t * 6 * PI);
  });
}

/** Eleven of them round something with many sides, and a thread from each of them to it. */
function joined(pen: Pen) {
  const { line, ring } = pen;
  ring(0.17, ink.lit, [0, 0], 7);
  ring(0.09, ink.lit, [0, 0], 7);
  for (let i = 0; i < 11; i++) {
    const a = PI / 2 + (i * 2 * PI) / 11;
    const at = (r: number) => [r * cos(a), r * sin(a)] as const;
    line([at(0.2), at(0.42)], ink.faint, 0.028);
    line([at(0.45), at(0.57)]);
    dot(pen, ...at(0.63));
  }
}

/** A round plate at the height of an ear, worn bright in the middle. */
function plate({ ring }: Pen) {
  for (const [r, colour] of [
    [0.34, tone.alloy],
    [0.26, tone.alloy],
    [0.17, tone.bright],
    [0.08, ink.lit],
  ] as const)
    ring(r, colour, [0, 0.42], 14);
}

/** Where the hoop round the southern pylon is, how wide it is, and how far one half has gone. */
export const hoop = { pylon: pylonAt('south'), y: -47, r: 8.6, slid: 2.1, cut: 0.9 } as const;
/** The nearer of the two places where it is parted. */
export const hoopGap: Vec3 = [
  hoop.pylon.x + hoop.r * cos(hoop.cut),
  hoop.y,
  hoop.pylon.z + hoop.r * sin(hoop.cut),
];

function sunkHoop(m: Mason) {
  const {
    pylon: { x, z },
    y,
    r,
    slid,
    cut,
  } = hoop;
  const parts = 16;
  for (const half of [0, 1]) {
    // One half has moved along the cut. Its ends are as flat as those of the other.
    const [ox, oz] = [half * slid * cos(cut), half * slid * sin(cut)];
    const at = (a: number, far: number, up = 0): Vec3 => [
      x + ox + far * cos(a),
      y + up,
      z + oz + far * sin(a),
    ];
    /** Forged thick on the inside, and drawn out thin where the water meets it. */
    const outline = (a: number, more = 0) =>
      (
        [
          [-0.46, -0.3],
          [-0.3, -0.52],
          [0.1, -0.46],
          [0.5, -0.16],
          [0.5, 0.16],
          [0.1, 0.46],
          [-0.3, 0.52],
          [-0.46, 0.3],
        ] as const
      ).map(([out, up]) => {
        const k = 1 + more / hypot(out, up);
        return at(a, r + out * k, up * k);
      });
    const start = cut + half * PI;
    m.chain(
      Array.from({ length: parts + 1 }, (_, i) => outline(start + (i / parts) * PI)),
      () => tone.alloy,
    );
    // Windings, a hand apart, in five bundles.
    for (let bundle = 0; bundle < 5; bundle++)
      for (let i = 0; i < 5; i++) {
        const a = start + ((bundle + 0.5) / 5) * PI + (i - 2) * 0.026;
        m.chain(
          [
            outline(a - 0.008, 0.03),
            outline(a - 0.004, 0.075),
            outline(a + 0.004, 0.075),
            outline(a + 0.008, 0.03),
          ],
          () => tone.bright,
          { loose: true },
        );
      }
    // Only the half that stayed is still held by anything.
    if (half) continue;
    for (const share of [0.2, 0.5, 0.8]) {
      const a = cut + share * PI;
      const near = radiusAt(hoop.pylon, y) * 0.86;
      limb(
        m,
        [0, 0.25, 0.5, 0.75, 1].map((t) => at(a, near + (r - 0.2 - near) * t, -1.5 * (1 - t) ** 2)),
        (t) => [0.44 - 0.2 * sin(PI * Math.min(1, t * 1.2)), 0.5 - 0.24 * t],
        [0, 1, 0],
        (i) => (i === 3 ? 0x3a5665 : 0x2d4354),
      );
    }
  }
}

/** What the last people down here left in the bells, and round the southern pylon. */
export function buildRecords(services: CityServices): () => void {
  const m = new Mason();
  const slab = (
    find: string,
    pylon: string,
    bell: string,
    side: number,
    draw: (pen: Pen) => void,
    [wide, high]: readonly [number, number] = [1.5, 1.85],
  ) => {
    const { at, turn } = onShaft(pylon, bell, side);
    m.within([at[0], at[2]], () => {
      m.mark(find, () => {
        relief(m, at, turn, { wide, high, stone: ink.stone }, draw);
      });
    });
  };
  slab('expanse_watch_tally', 'tall', 'tall_high', SIDE, tally);
  slab('expanse_star_slab', 'west', 'west_bell', SIDE, stars);
  slab('expanse_last_watch', 'far', 'far_low', SIDE, lastWatch);
  slab('expanse_growing_wave', 'south', 'south_bell', SIDE, growing);
  slab('expanse_joined_ring', 'middle', 'middle_low', SIDE, joined);
  slab('expanse_steps_below', 'middle', 'middle_low', NEXT, plate, [0.95, 1.6]);

  m.mark('expanse_reference_bar');
  // A bar on two lines, that nothing but the lines touches.
  const { at, turn } = onShaft('west', 'west_bell', NEXT, 0);
  m.within([at[0], at[2]], () => {
    for (const s of [-1, 1]) {
      // An arm grows out of the stone and bends down to the line.
      limb(
        m,
        [
          [2, -0.45],
          [2.22, -0.1],
          [2.32, 0.25],
          [2.24, 0.52],
          [2.1, 0.6],
        ].map(([up = 0, out = 0]) => put(at, turn, s * 0.6, up, out)),
        (t) => [0.11 - 0.05 * t, 0.15 - 0.08 * t],
        put([0, 0, 0], turn, 0, 1, 0.2),
        () => tone.alloy,
      );
      m.rod(
        put(at, turn, s * 0.6, 2.12, 0.58),
        put(at, turn, s * 0.6, 1.3, 0.58),
        0.015,
        tone.bright,
      );
    }
    limb(
      m,
      [-0.92, -0.8, -0.6, -0.3, 0, 0.3, 0.6, 0.8, 0.92].map((u) => put(at, turn, u, 1.25, 0.58)),
      (t) => [0.052 + 0.022 * Math.abs(2 * t - 1) ** 3, 0.062 + 0.03 * Math.abs(2 * t - 1) ** 3],
      put([0, 0, 0], turn, 0, 1, 0),
      () => tone.bright,
    );
  });
  m.mark('expanse_sunk_hoop');
  m.within([hoop.pylon.x, hoop.pylon.z], () => {
    sunkHoop(m);
  });
  const drop = m.build('expanse-records', services, carved(0x101a20));
  // The bar and the lines that it hangs from are too thin to point at.
  const middle = put(at, turn, 0, 1.65, 0.55);
  const forget = hitbox(services.physics, 'expanse_reference_bar', middle, [0.9, 0.5, 0.12], turn);
  return () => {
    forget();
    drop();
  };
}
