/**
 * Supplies as a hand has them while they are used: the very drawings that are printed, without
 * what they stood on, as large as a real one, and in parts that come off, run out or are eaten.
 */
import { black, chrome, fibre, ivory, rubber } from './finishes';
import { HALF, Smith, type Pair, type Piece } from './smith';
import { supplies } from './supplies';

const { abs, hypot, PI, sin } = Math;

interface Drawing {
  /** Metres that one unit of the drawing is long. */
  readonly unit: number;
  /** Parts of the printed one that the hand has as well, each as a thing of its own. */
  readonly parts?: readonly string[];
  /** And what there is only here. */
  readonly more?: Readonly<Record<string, (s: Smith) => void>>;
}

/** Teeth go through it in a round, with a ridge for each of them. */
interface Bite {
  readonly at: Pair;
  readonly round: number;
}
const [END, STUB, SIDE] = [-5.3, -1.9, 2];
const bites: readonly Bite[] = [
  { at: [-5.75, 0.55], round: 1.95 },
  { at: [-4.7, -0.75], round: 2.3 },
];
const gone = (x: number, z: number, taken: readonly Bite[], more = 0) =>
  taken.some(({ at, round }) => hypot(x - at[0], z - at[1]) < round + more);

/** The end of the biscuit that looks out of its wrapper, once it was bitten into so often. */
function bar(s: Smith, times: number): void {
  const taken = bites.slice(0, times);
  /** How far out it still goes, that far across. */
  const reach = (z: number) => {
    let x = END;
    for (const { at, round } of taken) {
      const across = z - at[1];
      if (abs(across) >= round) continue;
      const tooth = 0.13 * abs(sin((across / round) * PI * 1.9));
      x = Math.max(x, at[0] + Math.sqrt(round * round - across * across) - tooth);
    }
    return x;
  };
  const steps = 34;
  const end = Array.from({ length: steps + 1 }, (_, i): Pair => {
    const z = -SIDE + (2 * SIDE * i) / steps;
    return [Math.min(STUB - 0.1, reach(z)), z];
  });
  s.group([0, 1.3, 0], [0, 0.35, 0], 1, () => {
    // Seen from above, and as thick as it always was.
    s.slab(
      fibre(0x7f9040),
      [[STUB, SIDE], [STUB, -SIDE] as Pair, ...end].map(([x, z]): Pair => [x, -z]),
      1.9,
      [0, 0, 0],
      [-HALF, 0, 0],
      0.12,
    );
    const seeds = [0x94a64e, 0x6a7c34, 0xb7b06a, 0xe6dcae];
    for (let i = 0; i < 30; i++) {
      const size = [s.chance(0.24, 0.6), s.chance(0.1, 0.26), s.chance(0.2, 0.5)] as const;
      const [x, y, z] = [s.chance(-5.1, -2.4), 0.9 + s.chance(-0.05, 0.08), s.chance(-1.8, 1.8)];
      const turn = s.chance(0, 3);
      if (!gone(x, z, taken, 0.3)) s.ball(fibre(seeds[i % 4] ?? 0), size, [x, y, z], [0, turn, 0]);
    }
    if (!times) return;
    // Paler inside, with whole seeds that the teeth went past.
    for (let i = 0; i < 34; i++) {
      const z = s.chance(-1.8, 1.8);
      const x = reach(z);
      const [size, y] = [s.chance(0.1, 0.24), s.chance(-0.75, 0.75)];
      if (x > END + 0.2 && x < STUB - 0.2)
        s.ball(fibre(i % 3 ? 0xc3bd7c : 0x5f7030), size, [x + 0.04, y, z]);
    }
  });
}

/** Shut tight for the water, with a mouthpiece on it that goes to the mask. */
const lid = (round: number, high: number) => (s: Smith) => {
  s.lathe(rubber(0x2f4550), [
    [0, high + 0.62],
    [round * 0.62, high + 0.62],
    [round * 0.9, high + 0.42],
    [round + 0.3, high + 0.3],
    [round + 0.34, high - 0.42],
    [round + 0.08, high - 0.42],
    [round, high],
    [0, high],
  ]);
  s.ring(ivory, round * 0.7, 0.1, [0, high + 0.6, 0]);
  s.rod(chrome, 0.72, 0.7, [0, high + 0.8, round * 0.55]);
  s.hose(black, 0.42, [
    [0, high + 1, round * 0.55],
    [0, high + 1.7, round * 0.62],
    [0, high + 2.1, round * 0.98],
  ]);
};

const drawings = {
  itm_field_ration: {
    unit: 0.0113,
    parts: ['bar'],
    more: {
      bitten: (s) => {
        bar(s, 1);
      },
      eaten: (s) => {
        bar(s, 2);
      },
    },
  },
  itm_clean_water: { unit: 0.0114, parts: ['fill', 'cap'] },
  itm_amber_tea: { unit: 0.0122, parts: ['fill'], more: { lid: lid(3, 5.8) } },
  itm_reef_broth: { unit: 0.0122, parts: ['fill'], more: { lid: lid(5, 3.5) } },
  itm_garden_stew: { unit: 0.0132, parts: ['fill'], more: { lid: lid(4.3, 4.4) } },
  itm_air_flask: { unit: 0.0118 },
  itm_deep_flask: { unit: 0.0096 },
  itm_breath_bulb: { unit: 0.0112 },
  itm_still_flask: { unit: 0.01 },
  itm_heat_pack: { unit: 0.0112 },
  itm_ember_flask: { unit: 0.0106 },
  itm_field_dressing: { unit: 0.0125, parts: ['pad'] },
  itm_suit_patch: {
    unit: 0.0092,
    more: {
      patch: (s) => {
        const [r, thick] = [3.9, 0.3];
        s.lathe({ colour: 0xffb9d5, rough: 0.4, weave: 1 }, [
          [0, 0],
          [r - 0.1, 0],
          [r, thick * 0.4],
          [r - 0.15, thick],
          [0, thick + 0.05],
        ]);
        s.round(26, () =>
          s.box({ colour: 0xfff0e0, rough: 0.12 }, [0.42, 0.1, 0.13], [0, thick + 0.03, 3.4]),
        );
      },
    },
  },
  itm_gold_salve: { unit: 0.0086 },
} as const satisfies Readonly<Record<string, Drawing>>;

export type SupplyName = keyof typeof drawings;
export const supplyNames = Object.keys(drawings) as readonly SupplyName[];
export const isSupply = (item: string): item is SupplyName => item in drawings;

/** One of them in its parts. The one without a name of its own is `body`. */
export type Drawn = Readonly<Record<string, Pick<Piece, 'solid' | 'clear'>>>;

/** Metres to a unit of that drawing. */
export const unitOf = (item: SupplyName): number => drawings[item].unit;

export function drawInHand(item: SupplyName): Drawn {
  const { unit, parts = [], more = {} }: Drawing = drawings[item];
  const whole = supplies[item]?.[1];
  const out: Record<string, Pick<Piece, 'solid' | 'clear'>> = {};
  for (const part of ['', ...parts]) {
    const s = new Smith(part);
    whole?.(s);
    out[part || 'body'] = s.asDrawn(unit);
  }
  for (const [name, make] of Object.entries(more)) {
    const s = new Smith();
    make(s);
    out[name] = s.asDrawn(unit);
  }
  return out;
}
