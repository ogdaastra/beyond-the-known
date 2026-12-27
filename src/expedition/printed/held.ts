/**
 * The tools that are worked with by hand, in the space of the right glove: Y up and the working
 * end to -Z, in metres. The fabricator prints these very shapes, and the hand then holds them.
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';
import {
  black,
  brass,
  brushed,
  chrome,
  copper,
  dark,
  glass,
  gloss,
  iron,
  ivory,
  light,
  metal,
  navy,
  orange,
  paint,
  rubber,
  steel,
  type Finish,
} from './finishes';
import { HALF, Smith, TAU, type Pair, type Piece, type Triple } from './smith';
import { snapper, snapperLever, snapperVial } from './snapper';
import { squeezeBag, squeezeFoot, squeezeLid } from './squeezebox';

const { abs, cos, sin, sign, PI, max } = Math;

/** One cut through a hull: its middle, half its width and height, and how square it is. */
type Cut = readonly [y: number, z: number, wide: number, high: number, square?: number];

/**
 * A skin through cuts one after the other, with no edge anywhere along it. 2 is an oval, 5 is a
 * box with round corners and 1.3 a blade. `ends` says how round the two ends are.
 */
function hull(
  cuts: readonly Cut[],
  { x = 0, ends = [0.4, 0.4], sides = 28, fine = 4 }: HullLook = {},
): BufferGeometry {
  const line: Required<Record<'y' | 'z' | 'w' | 'h' | 'q', number>>[] = [];
  const at = (i: number) => cuts[max(0, Math.min(cuts.length - 1, i))] ?? [0, 0, 0, 0];
  for (let i = 0; i + 1 < cuts.length; i++)
    for (let k = 0; k < fine + Number(i + 2 === cuts.length); k++) {
      const t = k / fine;
      const v = [0, 1, 2, 3, 4].map((n) => {
        const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)].map((cut) => cut[n] ?? 3);
        if (a === undefined || b === undefined || c === undefined || d === undefined) return 0;
        return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      });
      line.push({ y: v[0] ?? 0, z: v[1] ?? 0, w: v[2] ?? 0, h: v[3] ?? 0, q: v[4] ?? 3 });
    }
  // Round the two ends off, as deep as they are said to be of their own height.
  const tip = (last: boolean) => {
    const [own, near] = last ? [line.at(-1), line.at(-2)] : [line[0], line[1]];
    const depth = ends[Number(last)] ?? 0;
    if (!own || !near || !depth) return [];
    const long = Math.hypot(own.y - near.y, own.z - near.z) || 1;
    const [uy, uz] = [(own.y - near.y) / long, (own.z - near.z) / long];
    const small = Math.min(own.w, own.h);
    return [1, 2, 3, 4].map((k) => {
      const a = (k / 4) * HALF;
      const [out, off] = [sin(a) * depth * small, (1 - cos(a)) * depth * small];
      return {
        ...{ y: own.y + uy * out, z: own.z + uz * out, q: own.q },
        ...{ w: max(1e-5, own.w - off), h: max(1e-5, own.h - off) },
      };
    });
  };
  const rows = [...tip(false).reverse(), ...line, ...tip(true)];
  const place: number[] = [];
  const faces: number[] = [];
  for (const [i, { y, z, w, h, q }] of rows.entries()) {
    const [a, b] = [rows[max(0, i - 1)], rows[Math.min(rows.length - 1, i + 1)]];
    const [dy, dz] = [(b?.y ?? 0) - (a?.y ?? 0), (b?.z ?? 0) - (a?.z ?? 0)];
    const long = Math.hypot(dy, dz) || 1;
    for (let k = 0; k < sides; k++) {
      const angle = (k / sides) * TAU;
      const [c, s] = [cos(angle), sin(angle)];
      const across = sign(c) * abs(c) ** (2 / q) * w;
      const up = sign(s) * abs(s) ** (2 / q) * h;
      place.push(x + across, y - (dz / long) * up, z + (dy / long) * up);
    }
  }
  const last = rows.length - 1;
  for (let i = 0; i < last; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b] = [i * sides + k, i * sides + ((k + 1) % sides)];
      faces.push(a, a + sides, b, b, a + sides, b + sides);
    }
  for (const end of [0, last]) {
    // A flat end has an edge, so its corners are its own.
    const own = (ends[Number(end > 0)] ?? 0) < 0.6;
    const first = own ? place.length / 3 : end * sides;
    if (own) place.push(...place.slice(end * sides * 3, (end + 1) * sides * 3));
    const middle = place.length / 3;
    place.push(x, rows[end]?.y ?? 0, rows[end]?.z ?? 0);
    for (let k = 0; k < sides; k++) {
      const [a, b] = [first + k, first + ((k + 1) % sides)];
      if (end) faces.push(a, middle, b);
      else faces.push(a, b, middle);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(place, 3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}
interface HullLook {
  readonly x?: number;
  readonly ends?: Pair;
  readonly sides?: number;
  readonly fine?: number;
}

const ALONG: Triple = [HALF, 0, 0];
/** Turned about the line that the tool points along. The outline goes from its nose backwards. */
const nose = (s: Smith, finish: Finish, y: number, outline: readonly Pair[], sides = 36) =>
  s.lathe(finish, outline, [0, y, 0], ALONG, sides);
/** A row of points round an outline that has been rounded at every corner. */
const softly = (line: readonly Pair[], round: number): Pair[] =>
  line.flatMap(([r, y], i): Pair[] => {
    const [before, after] = [line[i - 1], line[i + 1]];
    if (!before || !after) return [[r, y]];
    const toward = ([r1, y1]: Pair): Pair => {
      const far = Math.hypot(r1 - r, y1 - y) || 1;
      const go = Math.min(round, far * 0.4) / far;
      return [r + (r1 - r) * go, y + (y1 - y) * go];
    };
    const [a, b] = [toward(before), toward(after)];
    return [0, 0.5, 1].map((t): Pair => {
      const [p, q, o] = [(1 - t) ** 2, t * t, 2 * t * (1 - t)];
      return [a[0] * p + r * o + b[0] * q, a[1] * p + y * o + b[1] * q];
    });
  });

/** On the right and on the left, for what looks the same there and is not mirrored. */
const sides = [1, -1] as const;

/** A moulded grip that fits a glove: a hollow for each finger in front and a palm behind. */
function pistol(s: Smith, top: Pair, foot: Pair, bands: Finish): void {
  const along = (t: number, back = 0): Pair => [
    top[0] + (foot[0] - top[0]) * t,
    top[1] + (foot[1] - top[1]) * t + back,
  ];
  const cuts = Array.from({ length: 19 }, (_, i): Cut => {
    const t = i / 18;
    const finger = 0.0016 * cos(t * 4 * TAU);
    const palm = 0.004 * sin(PI * Math.min(1, t * 1.25));
    const high = 0.0228 + 0.5 * palm + 0.5 * finger - 0.002 * t;
    return [...along(t, 0.5 * palm - 0.5 * finger), 0.0168 + 0.0016 * sin(PI * t), high, 2.5];
  });
  s.add(hull(cuts, { ends: [0, 0.4], sides: 32, fine: 2 }), dark);
  // Ribs let into the palm, and a seam of colour where the grip meets whatever is over it.
  for (let i = 0; i < 7; i++) {
    const [y, z] = along(0.26 + i * 0.075, 0.0235 + 0.003 * sin(PI * (0.33 + i * 0.094)));
    s.box(black, [0.02, 0.0036, 0.0032], [0, y, z], [-0.16, 0, 0], 0.0014);
  }
  const [y, z] = along(0.045);
  s.add(
    hull(
      [
        [y + 0.003, z, 0.0186, 0.0246, 2.6],
        [y - 0.003, z, 0.0186, 0.0246, 2.6],
      ],
      { sides: 32 },
    ),
    bands,
  );
}

/** Screws on both flanks. */
const screws = (s: Smith, x: number, places: readonly Pair[], size = 0.0028) => {
  for (const side of sides)
    for (const [y, z] of places) s.screw(chrome, size, [side * x, y, z], [0, side * HALF, 0]);
};

const tile = paint(0xe4b79c, 0.6);
const fused: Finish = { colour: 0x57cfc6, rough: 0.08, glow: 0.12 };

/** A bar of fibre with a forged head: a point of fused glass before, and a flat pry behind. */
export function surveyPick(s: Smith): void {
  s.unit = 0.02;
  // The bar is oval, so that it cannot turn in the hand.
  s.group([0, 0, -0.02], [0, 0, 0], [0.86, 1, 1.1], () => {
    s.lathe(
      paint(0x3c4a52, 0.35),
      softly(
        [
          ...([
            [0, 0.04],
            [0.0135, 0.04],
            [0.0128, 0.09],
            [0.0118, 0.16],
          ] as const),
          ...([
            [0.0128, 0.215],
            [0.0128, 0.262],
            [0, 0.262],
          ] as const),
        ],
        0.008,
      ),
    );
    // Moulded rubber, with a swell for each finger, and a foot that keeps it from slipping out.
    const grip = Array.from({ length: 45 }, (_, i): Pair => {
      const t = i / 36;
      const swell = 0.0007 * cos(t * 5 * TAU);
      const foot = 0.0062 * max(0, 1 - t * 6) ** 1.6 + 0.0016 * max(0, t * 8 - 7);
      return [0.0158 + swell + foot, -0.088 + 0.136 * t];
    });
    s.lathe(dark, [[0, -0.092], [0.0185, -0.092], ...grip, [0.0128, 0.0505], [0, 0.0505]]);
    s.lathe(
      orange,
      softly(
        [
          [0, 0.05],
          [0.0166, 0.05],
          [0.0166, 0.058],
          [0, 0.058],
        ],
        0.0016,
      ),
    );
    s.lathe(
      orange,
      softly(
        [
          [0, -0.1],
          [0.0195, -0.1],
          [0.0212, -0.09],
          [0, -0.09],
        ],
        0.003,
      ),
    );
    // Where the bar goes into the head.
    s.lathe(
      iron,
      softly(
        [
          [0, 0.205],
          [0.0158, 0.205],
          [0.0172, 0.228],
          [0, 0.228],
        ],
        0.002,
      ),
    );
  });
  s.ring(chrome, 0.0085, 0.0013, [0, -0.1065, -0.02], [0, 0, HALF]);
  // The head is one piece of steel.
  s.add(
    hull(
      [
        ...([
          [0.2215, 0.103, 0.0215, 0.0012, 3.4],
          [0.2325, 0.079, 0.0186, 0.0032, 3.2],
        ] as const),
        ...([
          [0.2415, 0.046, 0.0136, 0.0075, 3],
          [0.245, 0.014, 0.0142, 0.0132, 3],
        ] as const),
        ...([
          [0.2455, -0.02, 0.0208, 0.0188, 3.4],
          [0.2455, -0.05, 0.0152, 0.015, 3],
        ] as const),
        ...([[0.245, -0.078, 0.0124, 0.0126, 2.6]] as const),
      ],
      { sides: 32, fine: 6 },
    ),
    steel,
  );
  s.add(
    hull([
      [0.2645, -0.036, 0.0078, 0.0024, 3],
      [0.2645, -0.004, 0.0078, 0.0024, 3],
    ]),
    orange,
  );
  for (const side of sides)
    s.box(orange, [0.0022, 0.0085, 0.03], [side * 0.0205, 0.2455, -0.021], undefined, 0.001);
  screws(
    s,
    0.0215,
    [
      [0.2455, -0.0125],
      [0.2455, -0.0295],
    ],
    0.0022,
  );
  // The point sits in a collar, so that a worn one can be changed.
  nose(
    s,
    orange,
    0.245,
    softly(
      [
        [0, -0.089],
        [0.0142, -0.089],
        [0.0148, -0.078],
        [0, -0.078],
      ],
      0.0018,
    ),
  );
  s.add(
    hull(
      [
        ...([
          [0.245, -0.084, 0.0106, 0.0116, 1.7],
          [0.2442, -0.115, 0.0092, 0.0108, 1.5],
        ] as const),
        ...([
          [0.2418, -0.155, 0.0062, 0.0078, 1.4],
          [0.2375, -0.195, 0.0024, 0.0034, 1.4],
        ] as const),
        ...([[0.2355, -0.211, 0.0004, 0.0005, 1.6]] as const),
      ],
      { sides: 32 },
    ),
    fused,
  );
}

/** Its pistol grip has a cell in the foot, and its two electrodes stand in a cooled shroud. */
export function arcCutter(s: Smith): void {
  s.unit = 0.02;
  pistol(s, [0.05, -0.022], [-0.078, 0.004], orange);
  // The foot, with a window on what is left in the cell.
  s.add(
    hull(
      [
        [-0.076, 0.0035, 0.0205, 0.0275, 3.4],
        [-0.104, 0.009, 0.0215, 0.0288, 3.6],
      ],
      { sides: 32 },
    ),
    ivory,
  );
  s.box(dark, [0.0445, 0.012, 0.034], [0, -0.091, 0.0065], [-0.18, 0, 0], 0.004);
  s.box(light(0x5fd0ff, 0.8), [0.0455, 0.006, 0.026], [0, -0.091, 0.0065], [-0.18, 0, 0], 0.0025);
  // The body, in one sweep from the back plate to the collar.
  s.add(
    hull(
      [
        ...([
          [0.0715, 0.0215, 0.0276, 0.0268, 3.2],
          [0.074, 0.008, 0.0302, 0.0322, 3.4],
        ] as const),
        ...([
          [0.0725, -0.035, 0.0302, 0.0308, 3.4],
          [0.071, -0.09, 0.0276, 0.0278, 3],
        ] as const),
        ...([[0.07, -0.134, 0.0262, 0.0262, 2]] as const),
      ],
      { sides: 36, ends: [1, 0] },
    ),
    ivory,
  );
  // A stripe down each flank that ends round, and slits to let the heat out.
  for (const side of sides) {
    s.box(
      orange,
      [0.0035, 0.0115, 0.08],
      [side * 0.0288, 0.0855, -0.038],
      [0, side * 0.018, 0],
      0.0016,
    );
    for (let i = 0; i < 5; i++)
      s.box(
        black,
        [0.003, 0.0135, 0.0032],
        [side * 0.0292, 0.063, -0.022 - i * 0.0085],
        [0.35, 0, 0],
        0.0013,
      );
  }
  screws(s, 0.0302, [
    [0.0855, 0.014],
    [0.0585, 0.006],
  ]);
  // The trigger and its guard.
  s.add(
    hull([
      [0.0465, -0.055, 0.0055, 0.0042],
      [0.034, -0.0525, 0.006, 0.0036],
      [0.021, -0.0555, 0.0055, 0.0026],
    ]),
    orange,
  );
  s.hose(dark, 0.0034, [
    [0, 0.046, -0.083],
    [0, 0.026, -0.0835],
    [0, 0.008, -0.072],
    [0, 0.0035, -0.045],
  ]);
  // Fins turned out of one bar.
  const fins: Pair[] = [
    [0, -0.2085],
    [0.02, -0.2085],
  ];
  for (let i = 0; i < 6; i++) {
    const z = -0.205 + i * 0.0115;
    fins.push(
      [0.0212, z],
      [0.0305, z + 0.0008],
      [0.0312, z + 0.0022],
      [0.0305, z + 0.0036],
      [0.0212, z + 0.0046],
    );
  }
  nose(s, brushed(0x8fa0a8), 0.07, [...fins, [0.0212, -0.132], [0, -0.132]], 36);
  nose(
    s,
    orange,
    0.07,
    softly(
      [
        [0, -0.142],
        [0.0292, -0.142],
        [0.0292, -0.132],
        [0, -0.132],
      ],
      0.002,
    ),
    36,
  );
  // The shroud is hollow at the front.
  nose(
    s,
    rubber(0x222c33),
    0.07,
    softly(
      [
        ...([
          [0, -0.244],
          [0.0118, -0.244],
          [0.0135, -0.262],
          [0.0168, -0.262],
        ] as const),
        ...([
          [0.019, -0.245],
          [0.0262, -0.212],
          [0.0262, -0.205],
          [0, -0.205],
        ] as const),
      ],
      0.0022,
    ),
    36,
  );
  for (const side of sides) {
    s.rod(copper, 0.0046, 0.018, [side * 0.0072, 0.07, -0.249], [HALF, 0, 0]);
    s.rod(
      metal(0xffd9a0, 0.25),
      [0.0033, 0.0011],
      0.044,
      [side * 0.0066, 0.07, -0.279],
      [-HALF, 0, side * 0.12],
    );
  }
  // A hose brings the gas to the front.
  s.hose(orange, 0.0036, [
    [0.012, 0.101, -0.012],
    [0.0135, 0.112, -0.04],
    [0.013, 0.1115, -0.09],
    [0.0115, 0.1, -0.132],
  ]);
  s.rod(iron, 0.0056, 0.009, [0.0118, 0.1, -0.012]);
  s.rod(iron, 0.0056, 0.012, [0.0112, 0.0965, -0.138], [HALF, 0, 0]);
  // The gauge leans back to whoever works with it.
  s.box(ivory, [0.045, 0.034, 0.015], [0, 0.1085, 0.0142], [-0.5, 0, 0], 0.006);
  s.box(black, [0.0385, 0.0262, 0.006], [0, 0.1122, 0.0208], [-0.5, 0, 0], 0.0022);
}

/** A soft bulb, a clear chamber and a rounded tip that cannot pierce. */
export function sampler(s: Smith): void {
  s.unit = 0.02;
  const y = 0.03;
  // Squeezed, it draws the water in. Its folds let it spring back.
  const bulb = Array.from({ length: 33 }, (_, i): Pair => {
    const a = (i / 32) * PI * 0.86;
    const fold = 1 + 0.028 * cos(i * 1.5) * sin(a) ** 2;
    return [i ? 0.0345 * sin(a) * fold : 0, 0.097 + 0.034 * cos(a)];
  });
  nose(s, paint(0xe0692e, 0.5), y, [[0, 0.066], ...bulb.reverse()], 36);
  // The handle, waisted for the glove, with rings that it cannot slide along.
  const handle = Array.from({ length: 41 }, (_, i): Pair => {
    const t = i / 40;
    const rib = 0.0011 * max(0, cos(t * 8 * TAU)) * Number(t > 0.1 && t < 0.9);
    return [0.0242 - 0.0044 * sin(PI * t) + rib, -0.012 + 0.074 * t];
  });
  nose(s, dark, y, [[0, -0.012], ...handle, [0, 0.064]], 36);
  nose(
    s,
    ivory,
    y,
    softly(
      [
        [0, 0.06],
        [0.0262, 0.06],
        [0.0262, 0.0665],
        [0, 0.0665],
      ],
      0.0022,
    ),
    36,
  );
  // Two collars hold the chamber, tied by three thin rods.
  for (const [from, to, r] of [
    [-0.021, -0.007, 0.0302],
    [-0.125, -0.113, 0.0302],
  ] as const)
    nose(
      s,
      ivory,
      y,
      softly(
        [
          [0, from],
          [r, from],
          [r, to],
          [0, to],
        ],
        0.0032,
      ),
      36,
    );
  for (const z of [-0.0225, -0.1115])
    nose(
      s,
      orange,
      y,
      softly(
        [
          [0, z - 0.0018],
          [0.0288, z - 0.0018],
          [0.0288, z + 0.0018],
          [0, z + 0.0018],
        ],
        0.001,
      ),
      36,
    );
  nose(
    s,
    glass(0xcdf3ee),
    y,
    [
      [0.0262, -0.113],
      [0.0262, -0.021],
    ],
    36,
  );
  const drinks = [0xb98cf0, 0x7fe0c4, 0xffc46b];
  for (const [i, tint] of drinks.entries()) {
    const a = i * (TAU / 3) + HALF;
    s.group([cos(a) * 0.0122, y + sin(a) * 0.0122, -0.067], [HALF, 0, 0], 1, () => {
      s.rod({ ...gloss(tint), glow: 0.35 }, 0.0086, 0.058, [0, 0.004, 0], undefined, 0.003, 20);
      s.rod(navy, 0.0092, 0.011, [0, 0.0385, 0], undefined, 0.002, 20);
    });
    const b = a + PI / 3;
    s.rod(steel, 0.0019, 0.098, [cos(b) * 0.0278, y + sin(b) * 0.0278, -0.067], ALONG, 0.0002, 12);
  }
  // A long shoulder down to the straw.
  nose(
    s,
    ivory,
    y,
    softly(
      [
        ...([
          [0, -0.184],
          [0.0082, -0.184],
          [0.0092, -0.172],
          [0.0128, -0.156],
        ] as const),
        ...([
          [0.0232, -0.138],
          [0.0262, -0.124],
          [0, -0.124],
        ] as const),
      ],
      0.006,
    ),
    36,
  );
  nose(
    s,
    orange,
    y,
    softly(
      [
        [0, -0.19],
        [0.0088, -0.19],
        [0.0088, -0.183],
        [0, -0.183],
      ],
      0.0014,
    ),
  );
  nose(
    s,
    steel,
    y,
    [
      [0, -0.248],
      [0.0052, -0.248],
      [0.0064, -0.188],
      [0, -0.188],
    ],
    28,
  );
  s.ball(rubber(0xf6efe0), [0.0108, 0.0108, 0.0125], [0, y, -0.253]);
  // A clip along the top, to hang it from a belt.
  s.add(
    hull([
      [0.0585, -0.001, 0.0062, 0.0014, 4],
      [0.0625, 0.016, 0.0062, 0.0015, 4],
      [0.0588, 0.046, 0.0058, 0.0014, 4],
      [0.0602, 0.054, 0.0058, 0.0014, 4],
    ]),
    steel,
  );
}

/** Two arms that cross at a bolt, tiled jaws, and a guard in front of the glove. */
export function tongs(s: Smith): void {
  s.unit = 0.02;
  const y = 0.01;
  // Each arm is one bar that bends out for its jaw. The one is over the other at the bolt.
  s.both((side) => {
    const lift = side * 0.0036;
    s.hose(
      steel,
      0.0062,
      [
        ...([
          [0.0195, y, 0.092],
          [0.0215, y, 0.03],
          [0.012, y + lift, -0.036],
        ] as const),
        ...([
          [0, y + 1.6 * lift, -0.06],
          [-0.0135, y + lift, -0.1],
        ] as const),
        ...([
          [-0.0265, y, -0.2],
          [-0.0275, y, -0.3],
          [-0.0295, y, -0.342],
        ] as const),
      ],
      undefined,
      undefined,
      false,
      8,
    );
    const grip = Array.from({ length: 13 }, (_, i): Cut => {
      const t = i / 12;
      const swell = 0.0006 * cos(t * 4 * TAU) + 0.0022 * sin(PI * t);
      return [y, 0.098 - 0.112 * t, 0.0098 + swell, 0.0122 + swell, 2.3];
    });
    s.group([0.0208, 0, 0], [0, 0, 0], 1, () => {
      s.add(hull(grip, { fine: 3, ends: [0.7, 0.4] }), rubber(0xc9622c));
      s.add(
        hull([
          [y, -0.013, 0.0118, 0.0142, 2.3],
          [y, -0.018, 0.0118, 0.0142, 2.3],
        ]),
        black,
      );
    });
    // The jaw: a holder that is curved behind, and fired tile where it closes.
    s.add(
      hull(
        [
          ...([
            [y, -0.326, 0.0065, 0.0095, 3],
            [y, -0.342, 0.0085, 0.0215, 3.4],
          ] as const),
          ...([
            [y, -0.375, 0.0088, 0.0262, 3.6],
            [y, -0.404, 0.0068, 0.0215, 3.4],
          ] as const),
        ],
        { x: -0.0325, sides: 36 },
      ),
      iron,
    );
    s.add(
      hull(
        [
          ...([
            [y, -0.339, 0.0045, 0.0175, 4],
            [y, -0.37, 0.0056, 0.0232, 4],
          ] as const),
          ...([[y, -0.403, 0.0045, 0.0185, 4]] as const),
        ],
        { x: -0.0212, sides: 36 },
      ),
      tile,
    );
    for (const z of [-0.352, -0.366, -0.38, -0.392])
      s.box(rubber(0x9c6b54), [0.003, 0.036, 0.0016], [-0.0163, y, z], undefined, 0.0007);
    screws(
      s,
      0.0414,
      [
        [y + 0.01, -0.37],
        [y - 0.01, -0.37],
      ],
      0.003,
    );
  });
  // The bolt that they turn on.
  s.rod(brass, 0.0092, 0.032, [0, y, -0.06], undefined, 0.002);
  s.rod(orange, 0.0125, 0.005, [0, y + 0.0155, -0.06], undefined, 0.0015);
  s.rod(orange, 0.0125, 0.005, [0, y - 0.0155, -0.06], undefined, 0.0015);
  // The guard is dished towards the heat, and rolled over at the rim.
  const dish = (u: number, v: number, back = 0): Triple => {
    const a = u * TAU;
    const r = 0.012 + (0.066 - 0.012) * v;
    const [c, n] = [cos(a), sin(a)];
    return [
      sign(c) * abs(c) ** 0.72 * r,
      0.024 + sign(n) * abs(n) ** 0.72 * r * 0.95,
      -0.09 + 0.016 * v * v + back,
    ];
  };
  s.sheet(ivory, dish, 40, 10, 0.0032, undefined, undefined, true);
  s.hose(
    orange,
    0.0031,
    Array.from({ length: 33 }, (_, i) => dish(i / 32, 1)),
    undefined,
    undefined,
    false,
    2,
  );
  s.lathe(
    iron,
    softly(
      [
        [0.0095, -0.006],
        [0.0155, -0.006],
        [0.0155, 0.006],
        [0.0095, 0.006],
      ],
      0.0015,
    ),
    [0, 0.021, -0.089],
    ALONG,
  );
}

/** A stock with a reel of plate over it, and three lenses in front that lay it down. */
export function habitatBuilder(s: Smith): void {
  s.unit = 0.02;
  const [glow, lens] = [light(0x7dfbe6, 0.8), { ...light(0x7dfbe6, 0.7), rough: 0.08 }];
  pistol(s, [0.052, 0.0], [-0.086, 0.034], orange);
  s.add(
    hull(
      [
        [-0.08, 0.0325, 0.0178, 0.0238, 2.8],
        [-0.092, 0.0352, 0.0182, 0.0242, 3],
      ],
      { sides: 32 },
    ),
    orange,
  );
  s.add(
    hull(
      [
        ...([
          [0.0755, 0.047, 0.0352, 0.0338, 3.4],
          [0.075, 0.026, 0.0376, 0.0354, 3.6],
        ] as const),
        ...([
          [0.075, -0.03, 0.038, 0.0356, 3.6],
          [0.075, -0.082, 0.0362, 0.0345, 3.2],
        ] as const),
        ...([[0.075, -0.128, 0.0345, 0.0345, 2.2]] as const),
      ],
      { sides: 36, ends: [0.8, 0] },
    ),
    ivory,
  );
  // Cheeks of brushed plate, screwed on.
  for (const side of sides) {
    s.box(dark, [0.004, 0.0385, 0.104], [side * 0.0372, 0.0745, -0.02], undefined, 0.0019);
    s.box(
      brushed(0xadad96),
      [0.0042, 0.031, 0.0955],
      [side * 0.0386, 0.0745, -0.02],
      undefined,
      0.002,
    );
    s.box(orange, [0.0042, 0.006, 0.052], [side * 0.0394, 0.0745, -0.026], undefined, 0.0018);
  }
  screws(
    s,
    0.0409,
    [
      [0.0835, 0.021],
      [0.0655, 0.021],
      [0.0835, -0.061],
      [0.0655, -0.061],
    ],
    0.0026,
  );
  s.add(
    hull(
      [
        [0.075, -0.096, 0.0372, 0.0358, 2.9],
        [0.075, -0.106, 0.0368, 0.0356, 2.7],
      ],
      { sides: 36 },
    ),
    orange,
  );
  // At the back, what is left on the reel.
  s.box(black, [0.05, 0.036, 0.009], [0, 0.078, 0.0755], undefined, 0.004);
  for (let i = 0; i < 4; i++)
    s.box(
      i < 3 ? glow : paint(0x22505a),
      [0.0068, 0.021, 0.003],
      [-0.0165 + i * 0.011, 0.078, 0.0795],
      undefined,
      0.0014,
    );
  // The reel: wound plate between two flanges with holes through them.
  s.group([0, 0.128, 0.025], [0, 0, HALF], 1, () => {
    const wound: Pair[] = [[0, -0.0215]];
    for (let i = 0; i < 9; i++) {
      const at = -0.0208 + i * 0.0046;
      wound.push([0.0386, at], [0.0398, at + 0.0012], [0.0398, at + 0.0028], [0.0386, at + 0.004]);
    }
    s.lathe(brushed(0xb9c6c9), [...wound, [0, 0.0215]], undefined, undefined, 40);
    for (const side of sides) {
      const round = Array.from({ length: 40 }, (_, i): Pair => [
        0.05 * cos((i / 40) * TAU),
        0.05 * sin((i / 40) * TAU),
      ]);
      const holes = Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * TAU + 0.3;
        return [cos(a) * 0.0285, sin(a) * 0.0285, 0.0088] as const;
      });
      s.slab(dark, round, 0.0062, [0, side * 0.0252, 0], ALONG, 0.0014, holes);
      s.ring(iron, 0.0462, 0.0016, [0, side * 0.0286, 0]);
      s.rod(orange, 0.0128, 0.008, [0, side * 0.0296, 0], undefined, 0.002);
      s.rod(chrome, 0.0052, 0.0036, [0, side * 0.0345, 0], undefined, 0.001);
    }
  });
  // The yoke that it hangs in, and the end of the plate drawn off it.
  for (const side of sides)
    s.add(
      hull(
        [
          [0.129, 0.025, 0.0024, 0.009, 3],
          [0.112, 0.025, 0.0024, 0.0115, 3],
          [0.094, 0.024, 0.0026, 0.018, 3],
        ],
        { x: side * 0.0338, ends: [1, 0.3] },
      ),
      ivory,
    );
  s.sheet(
    brushed(0xb9c6c9),
    (u, v) => {
      const z = 0.012 - 0.158 * v;
      return [(u - 0.5) * 0.036, 0.1665 - 0.052 * Math.min(1, v * 1.02) ** 0.8, z];
    },
    2,
    18,
    0.0022,
  );
  s.box(iron, [0.046, 0.007, 0.012], [0, 0.119, -0.124], undefined, 0.0026);
  // The head: a ring that holds three lenses round a middle one.
  nose(
    s,
    dark,
    0.075,
    softly(
      [
        ...([
          [0, -0.166],
          [0.026, -0.166],
          [0.0285, -0.178],
          [0.0395, -0.178],
        ] as const),
        ...([
          [0.0435, -0.17],
          [0.0405, -0.128],
          [0, -0.122],
        ] as const),
      ],
      0.003,
    ),
    40,
  );
  s.ring(orange, 0.0418, 0.0036, [0, 0.075, -0.1735], ALONG);
  nose(
    s,
    chrome,
    0.075,
    softly(
      [
        [0, -0.171],
        [0.0245, -0.171],
        [0.0245, -0.163],
        [0, -0.163],
      ],
      0.0014,
    ),
    40,
  );
  s.group([0, 0.075, -0.1675], [0, 0, 0], [1, 1, 0.55], () => s.ball(lens, 0.021));
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + HALF;
    s.group([cos(a) * 0.0435, 0.075 + sin(a) * 0.0435, 0], [0, 0, 0], 1, () => {
      nose(
        s,
        ivory,
        0,
        softly(
          [
            ...([
              [0, -0.236],
              [0.0072, -0.236],
              [0.0082, -0.244],
              [0.0108, -0.244],
            ] as const),
            ...([
              [0.0116, -0.234],
              [0.0134, -0.17],
              [0.0098, -0.152],
              [0, -0.152],
            ] as const),
          ],
          0.0022,
        ),
        28,
      );
      nose(
        s,
        orange,
        0,
        softly(
          [
            [0, -0.222],
            [0.0129, -0.222],
            [0.0131, -0.215],
            [0, -0.215],
          ],
          0.0012,
        ),
        28,
      );
      s.ball(lens, [0.0076, 0.0076, 0.0068], [0, 0, -0.2385]);
    });
  }
}

const drawings = {
  'survey-pick': surveyPick,
  'arc-cutter': arcCutter,
  'sample-kit': sampler,
  'long-tongs': tongs,
  'habitat-builder': habitatBuilder,
} as const;

export type HeldName = keyof typeof drawings;
export const heldNames = Object.keys(drawings) as readonly HeldName[];

/** What is put down, or held in both hands, in the parts of it that move. Each is in units of its own. */
const stood = {
  snapper,
  'snapper-lever': snapperLever,
  'snapper-vial': snapperVial,
  'squeeze-foot': squeezeFoot,
  'squeeze-bag': squeezeBag,
  'squeeze-lid': squeezeLid,
} as const;
export type DrawnName = HeldName | keyof typeof stood;
/** Everything that is seen out in the world as it is printed, the hands' own things first. */
export const drawnNames = Object.keys({ ...drawings, ...stood }) as readonly DrawnName[];

/** One of them as it is held or stands, not brought to any size. */
export function drawHeld(name: DrawnName): Pick<Piece, 'solid' | 'clear'> {
  const s = new Smith();
  ({ ...drawings, ...stood })[name](s);
  return s.asDrawn();
}
