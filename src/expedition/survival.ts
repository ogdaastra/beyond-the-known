import { z } from 'zod';
import type {
  ItemDefinition,
  SaveSectionProvider,
  SkyService,
  Strain,
  SurvivalMode,
  SurvivalService,
} from '../contracts';
import { Bends } from './bends';
import type { Bath } from './deep-currents';
import type { Loadout } from './expedition';

/** Metres of water the bare suit is made for. Deeper than anything it has to reach. */
export const SUIT_METRES = 28;
/** Degrees at which the suit keeps up with the cold for ever. */
const COMFORT = 11;
/** Warmth lost in a second for every degree short of that. A clear night takes ten minutes. */
const CHILL = 0.000206;
/** Water carries heat away faster than air. */
const WATER_CHILL = 1.5;
const INDOORS = 19;
/** Out of the weather the suit is warmer than what is round it, but a heated room is far better. */
const SHELTERED = COMFORT + 2.6;
const MINUTE = 60;
/** Minutes that the best night there is does somebody good. */
export const BEST_NIGHT = 30;

interface Rules {
  readonly chill: number;
  readonly harm: number;
  readonly heal: number;
  /** Air in the suit, as a multiple of the ordinary amount. */
  readonly air: number;
  /** The cold never takes more than this. */
  readonly floor: number;
  /** What a gathering site gives. */
  readonly yields: number;
  /** Hunger and thirst. */
  readonly needs: boolean;
  /** After a collapse: how well the explorer is, and the seconds that have gone. */
  readonly wakes: number;
  readonly lost: number;
  /** Materials stay where the explorer fell, in a field bag. */
  readonly drops: boolean;
}
export const rules: Readonly<Record<SurvivalMode, Rules>> = {
  explorer: {
    chill: 0.45,
    harm: 0.5,
    heal: 2,
    air: 1.4,
    floor: 0.25,
    yields: 2,
    needs: false,
    wakes: 1,
    lost: 0,
    drops: false,
  },
  expedition: {
    chill: 1,
    harm: 1,
    heal: 1,
    air: 1,
    floor: 0,
    yields: 1,
    needs: false,
    wakes: 0.6,
    lost: 4 * MINUTE,
    drops: false,
  },
  survival: {
    chill: 1.5,
    harm: 1.5,
    heal: 0.6,
    air: 0.85,
    floor: 0,
    yields: 1,
    needs: true,
    wakes: 0.35,
    lost: 12 * MINUTE,
    drops: true,
  },
};

/** Where the explorer is, as the suit's instruments would put it. */
export interface Surroundings {
  /** Metres of water over the eyes. 0 in air, wherever that air is. */
  readonly depth: number;
  /** Metres above the sea. */
  readonly height: number;
  /** Inside a craft or a habitat, and whether its heating is on. */
  readonly inside: 'warm' | 'stale' | null;
  /** Rock or a ruin overhead keeps the rain and most of the wind off, and lets them get warm. */
  readonly roof: boolean;
  /** Metres to the nearest hot spring under the sea. */
  readonly vent: number;
  /** The reach of its warmth. */
  readonly ventReach: number;
  /** The last breath has gone. */
  readonly airless: boolean;
  /** 1 on coming out of the water, falling to 0 as the suit dries. */
  readonly wet: number;
  /** Metres a second that they take themselves up through the water, or down below 0. */
  readonly climb?: number;
  readonly sky: Pick<SkyService, 'daylight' | 'rain' | 'wind'>;
}

const SCALD = 2.1;

/** What it feels like, in degrees. Instruments, frost and the loss of warmth all follow it. */
export function feelsLike(at: Surroundings, bath?: Readonly<Bath>): number {
  if (at.inside) return at.inside === 'warm' ? INDOORS : SHELTERED;
  if (at.depth > 0) {
    const spring = Math.max(0, 1 - at.vent / at.ventReach);
    const water = Math.max(3, 13 - 0.3 * at.depth) + (bath?.degrees ?? 0);
    return water + (at.vent < SCALD ? 45 : 24) * spring;
  }
  const { daylight, rain, wind } = at.sky;
  const open = at.roof ? 0.15 : 1;
  const air =
    4 +
    14 * daylight -
    0.03 * Math.max(0, at.height - 10) -
    7 * wind * open -
    3.5 * rain * open -
    4 * at.wet;
  // Any cave, overhang or ruin will do to wait for better weather, even for somebody who is wet.
  return at.roof ? Math.max(air, SHELTERED - at.wet) : air;
}

const level = z.number().min(0).max(1);
const saveSchema = z
  .object({
    mode: z.enum(['explorer', 'expedition', 'survival']),
    warmth: level,
    condition: level,
    food: level,
    water: level,
    /** Permanent death. A save without it is from a game that goes on after a collapse. */
    oneLife: z.boolean().optional(),
    /** Seconds left of having slept well. */
    rested: z.number().min(0).max(7200).optional(),
    /** How good that sleep was. */
    slept: level.optional(),
    bags: z
      .array(
        z.object({
          position: z.tuple([z.number(), z.number(), z.number()]),
          items: z
            .array(z.object({ item: z.string(), count: z.number().int().min(1).max(999) }))
            .max(200),
        }),
      )
      .max(12)
      .default([]),
  })
  .strict();
export type SurvivalSave = z.infer<typeof saveSchema>;
export type Bag = SurvivalSave['bags'][number];

const clamp = (value: number, low = 0) => Math.max(low, Math.min(1, value));

/** What a supply can put right. */
export type Supply = 'mend' | 'warmth' | 'food' | 'water';

/** Warmth, wear and appetite. Rules only: nothing here is drawn, heard or said. */
export class Survival implements SurvivalService {
  mode: SurvivalMode = 'expedition';
  oneLife = false;
  warmth = 1;
  condition = 1;
  food = 1;
  water = 1;
  /** Seconds left of having slept well. The cold bites less, and the body mends sooner. */
  rested = 0;
  /** How good that sleep was, from 0 to 1. */
  private slept = 0;
  temperature = 14;
  strain: Strain | null = null;
  /** Deeper than the suit can bear, whether or not something else is hurting more. */
  crushing = false;
  /** What the water round the explorer does besides being deep. Whatever makes it so writes it. */
  readonly bath: Bath = { degrees: 0, scald: 0, brine: 0 };
  readonly bends = new Bends();
  /** What was left behind, oldest first. */
  bags: Bag[] = [];

  constructor(
    private readonly loadout: () => Pick<Loadout, 'insulation' | 'ratedMetres' | 'shielding'>,
  ) {}

  get rules(): Rules {
    return rules[this.mode];
  }
  get rated(): number {
    return SUIT_METRES + this.loadout().ratedMetres;
  }
  get fresh(): number {
    return this.rested > 0 ? this.slept : 0;
  }
  /** Cold hands and a bad fall both slow a body down. */
  get pace(): number {
    return (this.warmth < 0.2 ? 0.88 : 1) * (this.condition < 0.25 ? 0.85 : 1);
  }

  step(dt: number, at: Surroundings): void {
    const { rules } = this;
    const { insulation, shielding } = this.loadout();
    this.rested = Math.max(0, this.rested - dt);
    const rested = this.rested > 0;
    const { bath } = this;
    this.temperature = feelsLike(at, bath);
    const short = COMFORT - this.temperature;
    if (short > 0) {
      const rate =
        CHILL * short * (at.depth > 0 ? WATER_CHILL : 1) * rules.chill * (rested ? 0.65 : 1);
      // Never lift warmth to the floor: only stop it from falling below.
      const floor = Math.min(this.warmth, rules.floor);
      this.warmth = clamp(this.warmth - (rate / insulation) * dt, floor);
    } else this.warmth = clamp(this.warmth + Math.min(0.025, -short / 400) * dt);

    if (rules.needs) {
      this.food = clamp(this.food - dt / (42 * MINUTE));
      // A powered room makes its own water out of the air.
      this.water = clamp(
        this.water + (at.inside === 'warm' ? dt / (2 * MINUTE) : -dt / (28 * MINUTE)),
      );
    }

    this.bends.step(dt, at.climb ?? 0, !!at.inside);

    const over = at.depth - this.rated;
    this.crushing = over > 0.5 && shielding < 1;
    const harms: readonly (readonly [Strain, number])[] = [
      ['pressure', this.crushing ? (1 / 90 + over / 600) * (1 - shielding) : 0],
      ['air', at.airless ? 1 / 45 : 0],
      ['bends', this.bends.harm],
      // Brine burns as heat does, and the same layers keep it out.
      [
        'heat',
        at.depth > 0
          ? (1 - shielding) * ((at.vent < SCALD ? 1 : 0) / 40 + bath.scald / 40 + bath.brine / 22)
          : 0,
      ],
      ['cold', this.warmth <= 0 ? 1 / 100 : 0],
      ['thirst', this.water <= 0 ? 1 / 260 : 0],
      ['hunger', this.food <= 0 ? 1 / 340 : 0],
    ];
    let worst = 0;
    let harm = 0;
    this.strain = null;
    for (const [strain, rate] of harms) {
      harm += rate;
      if (rate > worst) {
        worst = rate;
        this.strain = strain;
      }
    }
    if (harm > 0) this.condition = clamp(this.condition - harm * rules.harm * dt);
    else if (at.inside || this.warmth > 0.2)
      this.condition = clamp(
        this.condition + (rules.heal * (rested ? 1.6 : 1) * dt) / (at.inside ? 60 : 240),
      );
  }

  /** A blow that hurts, and never does more than that. */
  knock(harm: number): void {
    this.condition = Math.max(
      Math.min(this.condition, 0.2),
      this.condition - harm * this.rules.harm,
    );
  }

  /** Returns why a supply would be wasted, or null once it has been used. */
  take(use: NonNullable<ItemDefinition['use']>): string | null {
    const refusal = this.wasted(use);
    if (!refusal) this.gain(use);
    return refusal;
  }
  private gain({ warmth = 0, mend = 0, food = 0, water = 0 }: NonNullable<ItemDefinition['use']>) {
    this.warmth = clamp(this.warmth + warmth);
    this.condition = clamp(this.condition + mend);
    if (!this.rules.needs) return;
    this.food = clamp(this.food + food);
    this.water = clamp(this.water + water);
  }

  /** Returns why a supply would be wasted now, or null. */
  wasted(use: NonNullable<ItemDefinition['use']>): string | null {
    const { warmth, mend, food, water } = use;
    const full = 0.95;
    // A hot meal warms and mends as well, so it is worth cooking in every mode.
    if ((food ?? water) !== undefined && (warmth ?? mend) !== undefined) return this.meal(use);
    if (food !== undefined || water !== undefined) {
      if (!this.rules.needs) return 'The suit feeds you on this expedition.';
      const hungry = !!food && this.food < full;
      const thirsty = !!water && this.water < full;
      if (!hungry && !thirsty)
        return water && !food ? 'You are not thirsty.' : 'You are not hungry.';
      return null;
    }
    if (mend) return this.condition > full ? 'Nothing needs mending.' : null;
    if (warmth) return this.warmth > full ? 'You are warm enough.' : null;
    return 'That cannot be used here.';
  }

  private meal({
    warmth = 0,
    mend = 0,
    food = 0,
    water = 0,
  }: NonNullable<ItemDefinition['use']>): string | null {
    const full = 0.95;
    const { needs } = this.rules;
    const helps =
      (warmth && this.warmth < full) ||
      (mend && this.condition < full) ||
      (needs && ((food && this.food < full) || (water && this.water < full)));
    return helps ? null : 'You want for nothing just now. Keep it for later.';
  }

  /** What would help most now, the most pressing first. */
  needs(): Supply[] {
    const levels: readonly (readonly [Supply, number])[] = [
      ['mend', this.condition / 0.75],
      ['warmth', this.warmth / 0.6],
      ...(this.rules.needs
        ? ([
            ['water', this.water / 0.6],
            ['food', this.food / 0.6],
          ] as const)
        : []),
    ];
    return levels
      .filter(([, level]) => level < 1)
      .sort(([, a], [, b]) => a - b)
      .map(([supply]) => supply);
  }

  /** A night in a bunk. Nobody wakes up starving, but they do wake up hungry. */
  rest(seconds: number, warm: boolean): void {
    if (warm) this.warmth = 1;
    this.condition = 1;
    this.spend(seconds * 0.5);
  }
  /** They slept well, and feel it for that many minutes. A nap that would be over sooner changes nothing. */
  refresh(minutes: number): void {
    const seconds = minutes * MINUTE;
    if (seconds <= this.rested) return;
    this.rested = seconds;
    this.slept = clamp(minutes / BEST_NIGHT);
  }
  /** A while in a chair. */
  sit(seconds: number, warm: boolean): void {
    if (warm) this.warmth = clamp(this.warmth + 0.5);
    this.condition = clamp(this.condition + 0.35);
    this.spend(seconds * 0.5);
  }
  /** Every moment in a chair, at the pace of a short while in it. */
  settle(dt: number, warm: boolean): void {
    if (warm) this.warmth = clamp(this.warmth + dt / 90);
    this.condition = clamp(this.condition + dt / 180);
  }
  /** A long walk home that nobody had to watch. */
  walk(seconds: number): void {
    this.rested = Math.max(0, this.rested - seconds);
    this.spend(seconds);
  }
  private spend(seconds: number): void {
    if (!this.rules.needs) return;
    this.food = Math.min(this.food, Math.max(0.15, this.food - seconds / (42 * MINUTE)));
    this.water = Math.min(this.water, Math.max(0.15, this.water - seconds / (28 * MINUTE)));
  }

  /** The suit has carried the explorer home. */
  wake(): void {
    const { wakes } = this.rules;
    this.condition = wakes;
    this.warmth = Math.max(this.warmth, 0.7);
    this.food = Math.max(this.food, 0.35);
    this.water = Math.max(this.water, 0.35);
    this.strain = null;
    this.bends.clear();
  }

  choose(mode: SurvivalMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    // Nobody starts a harder game hungry because of an easier one, or the other way round.
    this.food = this.water = 1;
  }

  private reset(): void {
    this.mode = 'expedition';
    this.oneLife = false;
    this.warmth = this.condition = this.food = this.water = 1;
    this.rested = this.slept = 0;
    this.strain = null;
    this.bends.clear();
    this.bags = [];
  }

  saveProvider(): SaveSectionProvider<SurvivalSave> {
    return {
      key: 'survival',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => ({
        mode: this.mode,
        warmth: this.warmth,
        condition: this.condition,
        food: this.food,
        water: this.water,
        bags: structuredClone(this.bags),
        ...(this.oneLife && { oneLife: true }),
        ...(this.rested > 0 && { rested: this.rested, slept: this.slept }),
      }),
      restore: ({ bags, ...levels }) => {
        this.reset();
        Object.assign(this, levels);
        // A save made at the last moment must not load into a collapse.
        this.condition = Math.max(0.1, this.condition);
        this.bags = structuredClone(bags);
      },
      reset: () => {
        this.reset();
      },
    };
  }
}
