/** What is held in a hand or clipped to a belt. */
import type { BufferGeometry, Mesh } from 'three';
import { Color } from 'three';
import { arcCutter } from '../arc-cutter';
import { habitatBuilder, sampler, tongs } from '../hand-tools';
import { surveyPick } from '../survey-pick';

import {
  black,
  brass,
  brushed,
  chrome,
  copper,
  dark,
  fibre,
  glass,
  gloss,
  gold,
  ivory,
  light,
  metal,
  navy,
  orange,
  paint,
  rubber,
  slate,
  steel,
  stone,
  type Finish,
} from './finishes';
import type { Models } from './models';
import { HALF, TAU, type Pair, type Smith, type Triple } from './smith';

const { cos, sin, PI } = Math;

/** The colours in the tools that have been in the hand all along, and what those parts are. */
const known: readonly (readonly [colour: number, Finish])[] = [
  ...[0x9fb0b6, 0x7f929b, 0xc4d0d2, 0xb9c6c9, 0x4a5962, 0xadad96].map(
    (c) => [c, brushed(c)] as const,
  ),
  ...[0x2a353b, 0x202b31, 0x2f3a40, 0x17222d].map((c) => [c, rubber(c)] as const),
  ...[0x5fd0ff, 0x7dfbe6, 0xffd08a, 0x67ffde].map((c) => [c, light(c, 0.8)] as const),
  ...[0xbfe9e4, 0x6fd6cf, 0xd8fff6].map((c) => [c, gloss(c)] as const),
];

/**
 * The very tool that is in the hand later on, shaped by whoever drew it there. Only what its parts
 * are made of is told apart here, by their colour.
 */
export function same(s: Smith, shape: BufferGeometry, at?: Triple, turn?: Triple): void {
  const flat = shape.index ? shape.toNonIndexed() : shape;
  const colour = flat.getAttribute('color');
  const groups = new Map<Finish, number[]>();
  const plain = paint(0xffffff);
  const c = new Color();
  const tones = known.map(([hex, finish]) => ({ tone: new Color(hex), finish }));
  for (let i = 0; i < colour.count; i += 3) {
    c.fromBufferAttribute(colour, i);
    const found = tones.find(
      ({ tone }) => Math.abs(tone.r - c.r) + Math.abs(tone.g - c.g) + Math.abs(tone.b - c.b) < 0.03,
    );
    const finish = found?.finish ?? plain;
    const list = groups.get(finish);
    if (list) list.push(i);
    else groups.set(finish, [i]);
  }
  for (const [finish, faces] of groups) {
    const some = flat.clone();
    some.setIndex(faces.flatMap((i) => [i, i + 1, i + 2]));
    s.add(some, finish, at, turn);
  }
  flat.dispose();
}
const shapeOf = (held: { readonly mesh: unknown }) => (held.mesh as Mesh).geometry;
/** It lies on its left side with its nose to the left, on two rests. */
const lying = (
  s: Smith,
  shape: BufferGeometry,
  rests: readonly (readonly [number, number])[] = [],
) => {
  s.group([0, 0, 0], [0, 0, 0], 1, () => {
    same(s, shape, [0, 0.02, 0], [0, HALF, 0]);
    for (const [x, high] of rests) {
      s.box(dark, [0.018, high, 0.07], [x, high / 2 - 0.1, 0], undefined, 0.006);
    }
  });
};

/** A pistol grip that fits a glove, under whatever is at `at`. */
function grip(s: Smith, tint: Finish, at: Triple): void {
  s.group(at, [0, 0, -0.2], 1, () => {
    s.sheet(
      dark,
      (u, v) => {
        const a = u * TAU;
        const swell = 0.92 + 0.1 * sin(v * PI * 3.2 + 0.4) + 0.14 * (1 - v);
        return [
          cos(a) * 0.95 * swell - (cos(a) < 0 ? 0.1 * sin(v * PI * 4) : 0),
          -4.6 + v * 4.8,
          sin(a) * 0.68 * swell,
        ];
      },
      22,
      18,
      0.2,
      undefined,
      undefined,
      true,
    );
    s.box(tint, [2.4, 0.6, 1.8], [0.05, -4.7, 0], undefined, 0.24);
  });
  s.hose(tint, 0.16, [
    [at[0] - 1, at[1] - 0.4, 0],
    [at[0] - 1.9, at[1] - 1.2, 0],
    [at[0] - 1.5, at[1] - 2.5, 0],
    [at[0] - 0.4, at[1] - 2.7, 0],
  ]);
}
/** A stand for a tool whose nose would tip it over. */
const cradle = (s: Smith, xs: readonly number[], high: number) => {
  for (const x of xs) {
    s.box(slate, [0.5, high, 0.5], [x, high / 2, 0], undefined, 0.14);
    s.box(slate, [0.6, 0.5, 2.4], [x, high, 0], undefined, 0.2);
  }
  const [a, b] = [Math.min(...xs), Math.max(...xs)];
  s.box(navy, [b - a + 2.4, 0.5, 3], [(a + b) / 2, 0.25, 0], undefined, 0.2);
};

export const tools: Models = {
  itm_survey_pick: [
    0.36,
    (s) => {
      same(s, shapeOf(surveyPick()), undefined, [0, HALF, 0.0]);
    },
  ],
  itm_arc_cutter: [
    0.38,
    (s) => {
      lying(s, shapeOf(arcCutter()));
    },
  ],
  itm_assembler: [
    0.38,
    (s) => {
      lying(s, shapeOf(habitatBuilder()));
    },
  ],
  itm_sample_kit: [
    0.42,
    (s) => {
      same(s, shapeOf(sampler()), [0, 0.02, 0], [0, HALF, 0]);
      for (const x of [-0.12, 0.06])
        s.box(navy, [0.016, 0.03, 0.06], [x, 0.012, 0], undefined, 0.005);
      s.box(navy, [0.24, 0.008, 0.07], [-0.03, 0, 0], undefined, 0.003);
    },
  ],
  itm_long_tongs: [
    0.46,
    (s) => {
      same(s, shapeOf(tongs()), [0, 0.05, 0], [0, HALF + 0.3, 0]);
    },
  ],
  itm_tuned_pick: [
    0.38,
    (s) => {
      s.group([0, 0.4, 0], [0, 0, 0], 1, () => {
        s.lathe(brushed(0x55656e, 0.5), [
          [0, 0],
          [0.75, 0],
          [0.85, 0.3],
          [0.62, 1.2],
          [0.58, 9.6],
          [0, 9.6],
        ]);
        s.coil(rubber(0x2c3f63), 0.68, 0.19, 4.4, 14, [0, 3.2, 0]);
        for (const y of [0.9, 5.6]) s.rod(brass, 0.82, 0.4, [0, y, 0]);
        // The ring that sings, let into the back of the head.
        s.group([1.7, 10.4, 0], [HALF, 0, 0], 1, () => {
          s.lathe(gloss(0xb9a5ea), [
            [1.05, -0.3],
            [1.5, -0.3],
            [1.5, 0.3],
            [1.05, 0.3],
            [1.05, -0.3],
          ]);
          s.ring(gold, 1.52, 0.11);
          s.ring(gold, 1.02, 0.09);
          s.rod(light(0xcbb8ff, 0.9), 0.3, 0.5);
          s.round(3, () => s.box(gold, [0.12, 0.2, 0.9], [0, 0, 0.6]));
        });
        s.box(brushed(0x7e98a8, 0.35), [2.6, 1.9, 1.5], [0, 10.4, 0], undefined, 0.35);
        // Old alloy: one long curve to a point, with a line of light in it.
        const blade = Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          return [-1 - t * 6.6, 10.4 + 0.75 * (1 - t) - 2.1 * t * t] as Pair;
        });
        const under = Array.from({ length: 13 }, (_, i) => {
          const t = 1 - i / 12;
          return [-1 - t * 6.6, 10.4 - 0.7 * (1 - t) - 2.1 * t * t - 0.05] as Pair;
        });
        s.slab(metal(0x9fc4d8, 0.2), [...blade, ...under], 0.95, [0, 0, 0], undefined, 0.26);
        s.hose(
          light(0xbfe9ff, 0.9),
          0.08,
          blade.slice(1, 9).map(([x, y]): Triple => [x, y - 0.55, 0.5]),
        );
        s.screw(brass, 0.34, [-0.4, 10.4, 0.78]);
      });
    },
  ],
  itm_fine_cutter: [
    0.4,
    (s) => {
      const y = 6.4;
      s.box(paint(0xe9e4c4, 0.35), [8, 2.1, 2], [0.6, y, 0], undefined, 0.75);
      s.box(paint(0xd2d56a, 0.35), [6.6, 0.55, 2.1], [0.4, y + 0.85, 0], undefined, 0.2);
      s.box(black, [1.8, 0.9, 1.3], [3.6, y + 1.35, 0], [0, 0, 0.3], 0.2);
      s.box(light(0xe7ff8a, 0.9), [1.2, 0.05, 0.9], [3.66, y + 1.8, 0], [0, 0, 0.3]);
      // A servo that keeps it from shaking, on the side.
      s.rod(navy, 0.95, 0.9, [-0.8, y, 1.2], [HALF, 0, 0]);
      s.round(1, () => s.ring(gold, 0.8, 0.09, [-0.8, y, 1.68], [HALF, 0, 0]));
      s.screw(steel, 0.4, [-0.8, y, 1.7]);
      s.hose(dark, 0.2, [
        [-0.8, y + 0.8, 1.3],
        [0.6, y + 1.5, 1.6],
        [2.2, y + 0.9, 1.4],
        [3, y, 1],
      ]);
      for (let i = 0; i < 6; i++)
        s.rod(steel, 0.95 - i * 0.05, 0.22, [-3.7 - i * 0.42, y, 0], [0, 0, HALF]);
      s.lathe(
        chrome,
        [
          [0, 0],
          [0.7, 0],
          [0.62, 0.8],
          [0.26, 2.4],
          [0.2, 3],
          [0, 3],
        ],
        [-6, y, 0],
        [0, 0, HALF],
      );
      // The edge of citron spar, as thin as a leaf.
      s.slab(
        gloss(0xe9ee72),
        [
          [0, -0.28],
          [0, 0.28],
          [-3.4, 0.02],
          [-3.4, -0.02],
        ],
        0.12,
        [-8.8, y, 0],
        undefined,
        0.02,
      );
      s.ball(light(0xf6ffb0, 1.4), 0.17, [-12.2, y, 0]);
      grip(s, paint(0xd2d56a), [2.6, y - 0.9, 0]);
      cradle(s, [-4.6, 1.2], y - 1.25);
    },
  ],
  itm_core_cutter: [
    0.38,
    (s) => {
      const y = 6.6;
      s.lathe(
        stone(0x4c5257, 0.55),
        [
          [0, -2.6],
          [2, -2.6],
          [2.5, -2.1],
          [2.7, 0],
          [2.4, 2.2],
          [1.6, 3],
          [0, 3],
        ],
        [1.4, y, 0],
        [0, 0, -HALF],
      );
      for (const x of [-0.6, 3.2]) s.ring(copper, 2.6, 0.2, [x, y, 0], [0, 0, HALF]);
      s.box(ivory, [2.4, 0.9, 1.7], [1.4, y + 2.7, 0], undefined, 0.3);
      s.box(orange, [2.5, 0.25, 0.9], [1.4, y + 3.15, 0], undefined, 0.08);
      s.rod(steel, 1.5, 2, [-2.2, y, 0], [0, 0, HALF]);
      s.group([-3.9, y, 0], [0, 0, HALF], 1, () => {
        s.lathe(
          brushed(0x7f8d94),
          [
            [1.7, -0.8],
            [2.7, -0.6],
            [2.7, 0.6],
            [1.7, 0.8],
            [1.7, -0.8],
          ],
          undefined,
          undefined,
          48,
        );
        s.rod(light(0xffcfa6, 0.8), 1.4, 0.5);
        // Teeth of veil quartz, set close.
        s.round(16, (_a, i) => {
          s.lathe(
            gloss(i % 2 ? 0xffe3cc : 0xf0c4a4),
            [
              [0, 0],
              [0.42, 0],
              [0.34, 1.1],
              [0, 1.9],
            ],
            [0, 0.5, 2.2],
            [0.16, 0, 0],
            6,
          );
        });
      });
      grip(s, orange, [2.9, y - 2.2, 0]);
      s.hose(dark, 0.3, [
        [3.6, y + 1.8, 0.9],
        [4.8, y + 1.4, 1.2],
        [4.9, y - 0.8, 0.9],
        [4, y - 1.6, 0.4],
      ]);
      cradle(s, [-1.8, 0.8], y - 2.5);
    },
  ],
  itm_garnet_cutter: [
    0.4,
    (s) => {
      const y = 6.2;
      s.box(paint(0x3a2c34, 0.35), [7, 2.4, 2.4], [2, y, 0], undefined, 0.9);
      s.box(gold, [5.6, 0.3, 2.5], [2.2, y + 0.7, 0], undefined, 0.12);
      s.box(gold, [5.6, 0.3, 2.5], [2.2, y - 0.7, 0], undefined, 0.12);
      s.rod(brushed(0x4c9f9a, 0.3), [1.5, 1.1], 1.6, [-2, y, 0], [0, 0, HALF]);
      s.box(brushed(0x4c9f9a, 0.3), [5.2, 1, 0.7], [-3.4, y + 0.1, 0], undefined, 0.3);
      // The ring stands in the line of the cut and spins there.
      s.group([-6.2, y, 0], [HALF, 0, 0], 1, () => {
        s.lathe(
          gold,
          [
            [2.4, -0.42],
            [3.1, -0.3],
            [3.1, 0.3],
            [2.4, 0.42],
            [2.4, -0.42],
          ],
          undefined,
          undefined,
          60,
        );
        s.round(38, (_a, i) => {
          s.lathe(
            gloss(i % 3 ? 0xb8223f : 0xe0506a),
            [
              [0, -0.42],
              [0.36, 0],
              [0, 0.42],
            ],
            [0, 0, 3.22],
            [HALF, 0, s.chance(0, 2)],
            6,
          );
        });
        s.round(5, () =>
          s.box(brushed(0x4c9f9a, 0.3), [0.5, 0.42, 2], [0, 0, 1.6], [0, 0.35, 0], 0.12),
        );
        s.rod(gold, 0.9, 1.6);
        s.rod(light(0xff8a4a, 1), 0.42, 1.8);
      });
      s.sheet(
        paint(0x3a2c34, 0.35),
        (u, v) => {
          const a = -0.5 + u * 2.6;
          return [-6.2 + cos(a) * 3.95, y + sin(a) * 3.95, (v - 0.5) * 1.5];
        },
        22,
        3,
        0.3,
      );
      s.rod(light(0xffb24a, 0.9), 0.5, 0.2, [3.6, y + 0.1, 1.22], [HALF, 0, 0]);
      grip(s, gold, [3.9, y - 1.1, 0]);
      cradle(s, [-1.4, 1.6], y - 1.3);
    },
  ],
};

/** What all belt lamps have in common: a body with fins, a clip, and a lens to the front. */
interface LampLook {
  readonly shell: Finish;
  readonly trim: Finish;
  readonly core: number;
}
/** Its middle is at 0, and it looks along +Z. */
function lampBody(s: Smith, { shell, trim, core }: LampLook, r: number): void {
  s.group([0, 0, 0], [HALF, 0, 0], 1, () => {
    s.lathe(
      shell,
      [
        [0, -4.6],
        [r * 0.6, -4.6],
        [r * 0.78, -4.2],
        [r * 0.82, -1],
        [r * 0.98, 0.6],
        [r * 1.02, 2.2],
        [r * 0.9, 2.3],
      ],
      undefined,
      undefined,
      44,
    );
    for (let i = 0; i < 5; i++)
      s.rod(slate, r * 0.93, 0.24, [0, -3.7 + i * 0.52, 0], undefined, 0.07);
    s.lathe(
      trim,
      [
        [r * 0.86, 1.9],
        [r * 1.16, 1.9],
        [r * 1.22, 2.2],
        [r * 1.22, 3],
        [r * 1.12, 3.2],
        [r * 0.95, 3.2],
        [r * 0.9, 2.4],
        [r * 0.86, 1.9],
      ],
      undefined,
      undefined,
      48,
    );
    // A bowl of polished metal round what shines.
    s.lathe(
      chrome,
      [
        [r * 0.95, 2.95],
        [r * 0.7, 1.7],
        [r * 0.3, 1],
        [0, 0.95],
      ].map(([a = 0, b = 0]): Pair => [a, b]),
      undefined,
      undefined,
      40,
    );
    s.ball(light(core, 1.25), r * 0.3, [0, 1.6, 0]);
    s.lathe(
      glass(core, 0.04),
      [
        [r * 0.98, 2.7],
        [r * 0.6, 3.2],
        [0, 3.4],
      ],
      undefined,
      undefined,
      40,
    );
  });
}
const clip = (s: Smith, r: number, tint: Finish) => {
  s.box(tint, [1.5, 0.4, 4.4], [0, r * 1.12, -1.9], undefined, 0.15);
  s.box(tint, [1.5, 1, 0.5], [0, r * 0.9, -3.9], undefined, 0.15);
  s.rod(orange, 0.5, 0.4, [0, r * 1.02, -0.3 + r * 0.1]);
};
/** Up on a foot and turned a little, so that both its lens and its side are seen. */
const shown = (s: Smith, r: number, make: () => void) => {
  s.group([0, r * 1.35 + 0.9, 0], [-0.12, -0.3, 0], 1, make);
  s.box(dark, [r * 1.5, 1.1, 4.4], [0.2, 0.55, -0.6], [0, -0.3, 0], 0.4);
};

export const lamps: Models = {
  itm_field_lamp: [
    0.27,
    (s) => {
      shown(s, 2.5, () => {
        lampBody(s, { shell: ivory, trim: orange, core: 0xffe9a8 }, 2.5);
        clip(s, 2.5, steel);
        s.box(navy, [0.2, 0.9, 2.4], [2.32, 0, -1.2], undefined, 0.08);
      });
    },
  ],
  itm_reef_lamp: [
    0.29,
    (s) => {
      shown(s, 2.8, () => {
        lampBody(s, { shell: paint(0x4f857c, 0.35), trim: brass, core: 0xffd66b }, 2.8);
        clip(s, 2.8, brass);
        // Threads of sponge glass gather what light there is, in front of the lens.
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * TAU;
          s.hose(
            gloss(i % 2 ? 0xf6f0d6 : 0xd9e8d8),
            0.1,
            [
              [cos(a) * 2.9, sin(a) * 2.9, 3],
              [cos(a + 0.35) * 2.5, sin(a + 0.35) * 2.5, 3.7],
              [cos(a + 0.8) * 1.5, sin(a + 0.8) * 1.5, 4],
              [cos(a + 1.1) * 0.95, sin(a + 1.1) * 0.95, 3.8],
            ],
            undefined,
            undefined,
            false,
            3,
          );
        }
        s.ring(brass, 0.95, 0.15, [0, 0, 3.85], [HALF, 0, 0]);
      });
    },
  ],
  itm_still_lamp: [
    0.29,
    (s) => {
      // A core of veil quartz that stands in a cage, so that light leaves it to every side.
      s.rod(paint(0x5a5470, 0.4), 2.6, 1.1, [0, 0.55, 0], undefined, 0.3);
      s.lathe(
        gloss(0xffe2c8),
        [
          [0, 1],
          [1.2, 1.2],
          [1.55, 2.6],
          [1.3, 6],
          [0, 8.2],
        ],
        undefined,
        undefined,
        6,
      );
      s.lathe(
        light(0xffc79a, 1),
        [
          [0, 1.4],
          [0.7, 1.5],
          [0.8, 5.4],
          [0, 6.8],
        ],
        undefined,
        undefined,
        6,
      );
      s.lathe(glass(0xffeedd), [
        [2.15, 1.1],
        [2.3, 1.4],
        [2.3, 7.4],
        [2, 7.9],
      ]);
      s.round(7, () => {
        s.hose(brass, 0.17, [
          [0, 1, 2.45],
          [0, 3, 2.7],
          [0, 5.5, 2.7],
          [0, 7.6, 2.3],
          [0, 8.4, 1.4],
        ]);
      });
      for (const y of [3, 5.6]) s.ring(brass, 2.7, 0.13, [0, y, 0]);
      s.rod(paint(0x5a5470, 0.4), [2, 1.4], 0.9, [0, 8.6, 0], undefined, 0.24);
      s.ring(brass, 0.95, 0.18, [0, 9.7, 0], [HALF, 0, 0]);
      s.box(brass, [0.9, 3, 0.35], [0, 4.4, -2.95], undefined, 0.12);
      s.ring(orange, 2.55, 0.11, [0, 0.95, 0]);
    },
  ],
  itm_evening_lamp: [
    0.29,
    (s) => {
      shown(s, 2.9, () => {
        s.group([0, 0, 0], [HALF, 0, 0], 1, () => {
          s.lathe(fibre(0x7a4f2e), [
            [0, -4.4],
            [1.9, -4.4],
            [2.6, -3.8],
            [2.8, -1.5],
            [2.5, 0.2],
            [2.2, 0.8],
          ]);
          for (const y of [-3.6, -0.4]) s.ring(copper, y < -2 ? 2.68 : 2.66, 0.2, [0, y, 0]);
          s.lathe(
            copper,
            [
              [1.9, 0.6],
              [2.6, 0.6],
              [3.2, 2.6],
              [3.4, 3],
              [3.2, 3.1],
              [2.3, 0.9],
              [1.9, 0.6],
            ],
            undefined,
            undefined,
            48,
          );
          // The bead, which has a splinter of dark in it.
          s.ball(light(0xffa61c, 0.95), [1.7, 1.5, 1.7], [0, 2.2, 0]);
          s.ball(glass(0xffd06a, 0.03), [2.5, 1.7, 2.5], [0, 2.7, 0]);
          s.round(4, () =>
            s.hose(copper, 0.2, [
              [0, 2.9, 3.1],
              [0, 4.1, 2.5],
              [0, 4.7, 1.3],
              [0, 4.9, 0],
            ]),
          );
          s.rod(copper, 0.5, 0.3, [0, 4.95, 0]);
        });
        clip(s, 2.7, copper);
      });
    },
  ],
  itm_vigil_lamp: [
    0.31,
    (s) => {
      s.group([0, 5, 0], [HALF - 0.2, 0, 0], 1, () => {
        s.lathe(
          brushed(0x9fb0c4, 0.24),
          [
            [2.9, -0.5],
            [3.7, -0.6],
            [3.9, 0],
            [3.7, 0.6],
            [2.9, 0.5],
            [2.9, -0.5],
          ],
          undefined,
          undefined,
          64,
        );
        s.ring(light(0xd6e4ff, 0.9), 2.86, 0.1);
        s.round(3, () => {
          s.lathe(
            gold,
            [
              [0.9, -0.9],
              [1.35, -0.7],
              [1.45, 0],
              [1.35, 0.7],
              [0.9, 0.9],
            ],
            [0, 0, 3.3],
          );
          s.ball({ ...light(0xe9efff, 0.55), rough: 0.1 }, 1.32, [0, 0, 3.3]);
          s.ring(gold, 1.42, 0.12, [0, 0, 3.3], [HALF, 0, 0]);
          s.hose(gold, 0.13, [
            [0, 0.4, 2],
            [0, 0.7, 1.2],
            [0, 0.4, 0.3],
          ]);
        });
        s.lathe(glass(0xe6ecff, 0.03), [
          [0, -0.7],
          [1, -0.4],
          [1.2, 0],
          [1, 0.4],
          [0, 0.7],
        ]);
        s.ring(gold, 1.2, 0.12);
      });
      s.box(navy, [6, 0.9, 3], [0, 0.45, -0.1], undefined, 0.35);
      s.box(brass, [1.5, 1.4, 1.1], [0, 1.1, 0.1], undefined, 0.25);
    },
  ],
};
