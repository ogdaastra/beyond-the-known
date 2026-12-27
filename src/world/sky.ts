import { z } from 'zod';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type LocalWeather,
  type Neighbour,
  type Presence,
  type SaveSectionProvider,
  type SkyPhase,
  type SkyService,
  type Unsubscribe,
  type Vec2,
  type Vec3,
  type WeatherKind,
} from '../contracts';
import {
  dustWind,
  heaveAt,
  LOCAL_LEAD,
  localAt,
  localFlow,
  localFront,
  localKinds,
  siltAt,
  type LocalKind,
} from './climate';
import { createNeighbour, eclipseAt, HALF, passageAt } from './neighbour';
import { breezeAt, CLOUD_AHEAD, gustAt, gustSlope } from './wind';

const RAD = Math.PI / 180;

/** One turn of the sky, in seconds of play. The night is a little over a third of it. */
export const DAY = 28 * 60;
/** How high the pole stands, and how far the sun keeps to its side of the sky. */
const POLE = 50 * RAD;
const LEAN = 19.7 * RAD;
/** The landing: the sun a hand above the sea, coming up. The scene was composed in this light. */
const LANDING: Vec2 = [0.48, -1];
const LANDING_HEIGHT = 0.184;

const base = Math.sin(POLE) * Math.sin(LEAN);
const swing = Math.cos(POLE) * Math.cos(LEAN);
/** Hour angle of the landing. 0 is noon, and the morning is negative. */
const START = -Math.acos((LANDING_HEIGHT - base) / swing);
const TO_POLE =
  Math.atan2(LANDING[0], -LANDING[1]) -
  Math.atan2(
    -Math.cos(LEAN) * Math.sin(START),
    Math.cos(POLE) * Math.sin(LEAN) - Math.sin(POLE) * Math.cos(LEAN) * Math.cos(START),
  );

const smooth = (value: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Compass bearing from north (-Z) through east (+X), and a height, as a unit vector. */
function aim(bearing: number, height: number): Vec3 {
  const flat = Math.sqrt(Math.max(0, 1 - height * height));
  return [Math.sin(bearing) * flat, height, -Math.cos(bearing) * flat];
}

export const SKY_POLE = aim(TO_POLE, Math.sin(POLE));

/** Radians the sky has turned since the landing. */
export function skyTurn(seconds: number): number {
  return (seconds / DAY) * 2 * Math.PI;
}

/** The local time in hours, from 0 to 24, with the sun at its highest at 12. */
export function hourAt(seconds: number): number {
  const hour = 12 + ((START + skyTurn(seconds)) / (2 * Math.PI)) * 24;
  return ((hour % 24) + 24) % 24;
}

/** The number of the day since the landing, which is on the first. */
export function dayAt(seconds: number): number {
  return 1 + Math.floor(0.5 + (START + skyTurn(seconds)) / (2 * Math.PI));
}

/** Seconds of a day at which the sun goes down. */
export const SUNSET = ((Math.acos(-base / swing) - START) / (2 * Math.PI)) * DAY;

/** The sine of the sun's height. */
function heightAt(seconds: number): number {
  return base + swing * Math.cos(START + skyTurn(seconds));
}

export function sunAt(seconds: number): Vec3 {
  const hour = START + skyTurn(seconds);
  const north = Math.cos(POLE) * Math.sin(LEAN) - Math.sin(POLE) * Math.cos(LEAN) * Math.cos(hour);
  const east = -Math.cos(LEAN) * Math.sin(hour);
  return aim(TO_POLE + Math.atan2(east, north), heightAt(seconds));
}

/** The sun is on its way up. */
function rising(seconds: number): boolean {
  return Math.sin(START + skyTurn(seconds)) < 0;
}

/** Below this the last colour has gone, and above the second the ordinary day has come. */
const DARK = -0.14;
const FULL = 0.16;
export function phaseAt(seconds: number): SkyPhase {
  const height = heightAt(seconds);
  if (height < DARK) return 'night';
  if (height > FULL) return 'day';
  return rising(seconds) ? 'dawn' : 'dusk';
}

// ------------------------------------------------------------------------------------ Weather

interface Levels {
  readonly cloud: number;
  readonly gloom: number;
  readonly mist: number;
  readonly rain: number;
  readonly wind: number;
}
const levels: Readonly<Record<WeatherKind, Levels>> = {
  clear: { cloud: 0.36, gloom: 0, mist: 0, rain: 0, wind: 0.2 },
  mist: { cloud: 0.42, gloom: 0.08, mist: 1, rain: 0, wind: 0.05 },
  overcast: { cloud: 0.84, gloom: 0.4, mist: 0.22, rain: 0, wind: 0.4 },
  rain: { cloud: 0.95, gloom: 0.6, mist: 0.45, rain: 0.6, wind: 0.5 },
  storm: { cloud: 1, gloom: 1, mist: 0.72, rain: 1, wind: 1 },
};

/**
 * Written out, not rolled: the first shower comes in the first afternoon, the first night is
 * clear, and the first storm has a day of warning. The list and the day differ in length, so the
 * same weather comes back at another hour.
 */
const plan: readonly (readonly [weather: WeatherKind, minutes: number])[] = [
  ['clear', 9.5],
  ['rain', 3.5],
  ['clear', 11],
  ['mist', 5],
  ['clear', 8],
  ['storm', 5.5],
  ['clear', 7.5],
  ['overcast', 4],
  ['rain', 3],
  ['clear', 7],
  ['mist', 4],
  ['clear', 6],
];
const ROUND = plan.reduce((sum, [, minutes]) => sum + minutes, 0) * 60;

/** Seconds over which one kind of weather becomes the next. */
const TURN: Readonly<Record<WeatherKind, number>> = {
  clear: 95,
  mist: 110,
  overcast: 80,
  rain: 60,
  storm: 60,
};
/** Seconds for which a front can be watched coming. */
const LEAD: Readonly<Partial<Record<WeatherKind, number>>> = {
  overcast: 90,
  rain: 160,
  storm: 290,
};
/** Kilometres away at which a storm is first seen. */
const FAR = 9;

/** Seconds ahead of the front at which the highest cloud starts to show it. */
const SIGNS = 130;

/**
 * How high something stands that comes on at an even pace: for a long while it hardly seems to
 * move, and then it is overhead.
 */
const looming = (t: number) => (0.2 * t) / (1.2 - t);

/** What blows out ahead of the rain, in the last seconds before it, and how still it is before that. */
const outflow: Readonly<Partial<Record<WeatherKind, readonly [wind: number, lull: number]>>> = {
  overcast: [0.42, 0],
  rain: [0.47, 0.4],
  storm: [0.96, 0.8],
};
/** How rough the sea gets in the end. */
const seas: Readonly<Record<WeatherKind, number>> = {
  clear: 0,
  mist: 0,
  overcast: 0.08,
  rain: 0.22,
  storm: 1,
};

/** Seconds before a storm at which whatever flies knows of it, and at which its first gust comes. */
const KNOWN = 48;
const GUST = 20;
/** Seconds after a storm in which the water fills with food, and in which it empties again. */
const FILLS = [30, 100] as const;
const EMPTIES = [290, 400] as const;

/** Seconds before a dark hour and after it in which no other weather may show itself. */
const FAIR = [HALF + 60, HALF + 20] as const;
/** What the plan has here. A front that would hide the sun on the one day that matters goes by elsewhere. */
function comesOver(index: number, begins: number): WeatherKind {
  const [weather, minutes] = plan[index] ?? ['clear', 0];
  if (weather === 'clear') return weather;
  const passage = passageAt(begins);
  const seen = begins - (LEAD[weather] ?? SIGNS) - SIGNS;
  const gone = begins + minutes * 60 + TURN.clear;
  return seen < passage + FAIR[1] && gone > passage - FAIR[0] ? 'clear' : weather;
}

interface Spell {
  readonly weather: WeatherKind;
  readonly before: WeatherKind;
  readonly next: WeatherKind;
  /** Seconds since it began, and until the next. */
  readonly since: number;
  readonly left: number;
}
function spellAt(seconds: number): Spell {
  let at = ((seconds % ROUND) + ROUND) % ROUND;
  for (const [index, [, minutes]] of plan.entries()) {
    const length = minutes * 60;
    if (at < length) {
      const begins = seconds - at;
      const weather = comesOver(index, begins);
      const last = (index + plan.length - 1) % plan.length;
      return {
        weather,
        // Nothing came before the landing.
        before:
          index === 0 && seconds < length
            ? weather
            : comesOver(last, begins - (plan[last]?.[1] ?? 0) * 60),
        next: comesOver((index + 1) % plan.length, begins + length),
        since: at,
        left: length - at,
      };
    }
    at -= length;
  }
  throw new Error('The weather has no end');
}

export interface Conditions extends Levels {
  readonly weather: WeatherKind;
  readonly front: number;
  /** How far its edge has gone over: 0 while it is coming, 1 when there is only cloud overhead. */
  readonly over: number;
  /** Kilometres to a storm that is coming, or null. */
  readonly far: number | null;
  /** The wind up where the cloud is. It is ahead of the wind on the ground. */
  readonly aloft: number;
  /** How rough the sea is. It gets up slowly, and is the last to lie down again. */
  readonly sea: number;
  /** What the lull before a storm tells the animals: 1 from the first gust until it is over. */
  readonly omen: number;
  /** How much of what a storm stirred up is still about, and feeds everybody. */
  readonly stirred: number;
}
/** What the breeze of a fair day adds to the wind. */
const fresh = (weather: WeatherKind, seconds: number) =>
  weather === 'clear'
    ? 0.4 * breezeAt(seconds) - 0.08
    : weather === 'overcast'
      ? 0.15 * breezeAt(seconds)
      : 0;
export function weatherAt(seconds: number): Conditions {
  const { weather, before, next, since, left } = spellAt(seconds);
  const t = smooth(since, 0, TURN[weather]);
  const [from, to] = [levels[before], levels[weather]];
  const level = (key: keyof Levels) => mix(from[key], to[key], t);
  const lead = LEAD[next];
  const near = lead ? Math.max(0, 1 - left / lead) : 0;
  const coming = looming(near);
  // The edge goes over last, when it is already as dark on this side of it.
  const turn = TURN[weather];
  const front = LEAD[weather] && before !== weather;
  const over = front ? 1 - smooth(since, 0.7 * turn, 1.6 * turn) : 0;
  const edge = Math.max(coming, over);
  // Fair-weather cloud thins out after dark, and leaves the stars alone.
  const fair = level('cloud');
  const dusk = (1 - smooth(heightAt(seconds), -0.16, -0.02)) * (1 - smooth(fair, 0.4, 0.8));

  const steady = (at: number) =>
    mix(from.wind + fresh(before, at), to.wind + fresh(weather, at), t);
  const [ahead, lull] = outflow[next] ?? [0, 0];
  const [behind] = (front && outflow[weather]) || [0];
  // It picks up, then holds its breath, and then the cold air under the cloud arrives all at once.
  const drawn = lead ? 0.45 * ahead * smooth(near, 0.35, 0.65) : 0;
  const hush = lead ? 1 - lull * smooth(-left, -75, -48) : 1;
  const burst = lead ? ahead * smooth(-left, -21, -2) : 0;
  const held = behind * (1 - smooth(since, 0.2 * turn, 1.2 * turn));
  const wind = Math.max(steady(seconds) * hush, drawn * hush, burst, held);
  return {
    weather,
    front: edge,
    over: front ? smooth(since, 0, 42) : 0,
    far: next === 'storm' && lead && left < lead ? (FAR * left) / lead : null,
    cloud: Math.max(fair * (1 - 0.5 * dusk), 0.45 * edge),
    gloom: level('gloom'),
    mist: level('mist'),
    // The first drops fall behind the edge of the front, not ahead of it.
    rain: mix(from.rain, to.rain, to.rain > from.rain ? t * t : t),
    wind,
    aloft: Math.max(steady(seconds + CLOUD_AHEAD), wind, ahead * smooth(near, 0.3, 0.85)),
    sea:
      seas[weather] > seas[before]
        ? mix(seas[before], seas[weather], smooth(since, 5, 80))
        : mix(seas[before], seas[weather], smooth(since, 20, 190)),
    omen:
      weather === 'storm'
        ? 1
        : next === 'storm'
          ? Math.max(0, Math.min(1, (KNOWN - left) / (KNOWN - GUST)))
          : 0,
    stirred: before === 'storm' ? smooth(since, ...FILLS) * (1 - smooth(since, ...EMPTIES)) : 0,
  };
}

/** Sunlight as if there were never a cloud. */
const clearlightAt = (seconds: number) =>
  smooth(heightAt(seconds), -0.03, 0.28) * (1 - eclipseAt(seconds));

export function daylightAt(
  seconds: number,
  { cloud, gloom }: Pick<Levels, 'cloud' | 'gloom'> = weatherAt(seconds),
): number {
  return clearlightAt(seconds) * (1 - 0.18 * cloud) * (1 - 0.72 * gloom);
}

// --------------------------------------------------------------------------------------- Words

const points = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;
function bearing([x, z]: Vec2): string {
  const turn = Math.atan2(x, -z) / (2 * Math.PI);
  return points[Math.round(turn * 8 + 8) % 8] ?? 'north';
}

/** How long a rest lasts when neither the night nor the weather is worth sleeping through. */
export const NAP = 300;
/** Longest a storm flash takes to fade, and the least time between two. Never a flicker. */
const FLASH = 1.3;
const FLASH_GAP = 13;
/** The same for light far inside a storm that is still coming, and how long each of them lasts. */
const GLOW_GAP = 10;
const GLOW = 1.15;
/** Metres a second at which thunder follows. */
const SOUND = 343;
/** Kilometres from which it can still be heard. */
const EARSHOT = 8;
/** From 0 to 1, the same for the same number every time. */
const roll = (n: number) => Math.abs(Math.sin(n * 91.73) * 437.51) % 1;
/** When the light of this beat comes, or null where it stays dark. */
const glowOf = (beat: number) =>
  roll(beat) > 0.32 ? beat * GLOW_GAP + 3 * roll(beat + 0.4) : null;

/** How fast the sheet of cloud goes by, in its own measure, in still air and in a gale. */
const CREEP = 0.0006;
const RACE = 0.0092;
/** After so much of it every grain of the cloud is back where it was. */
const SHEET = 20;

/** Where the player is, for the weather that belongs to one region only. */
export interface Outlook {
  readonly at: Vec3;
  /** Metres of water over the eye, and 0 out of it. */
  readonly depth: number;
  readonly places: readonly Presence[];
  /** Somebody who asked for less movement. */
  readonly still: boolean;
}
const homes: Readonly<Record<LocalKind, string>> = {
  dust: 'the_fracture',
  swell: 'drowned_expanse',
  breath: 'the_hollow',
};
/** How much of a region has to be around somebody before they are told about its weather. */
const NEAR = 0.35;
const nothing = { dust: 0, silt: 0, wall: 0, swell: 0, heave: 0, breath: 0, front: 0, gale: 0 };
type Local = { -readonly [K in keyof typeof nothing]: number } & Pick<LocalWeather, 'flow'>;

const save = z.object({ seconds: z.number().min(0) }).strict();
export type SkySave = z.infer<typeof save>;

/** Keeps the hour and the weather. Rendering, sound and power read it. Nothing here is drawn. */
export class Sky implements GameSystem, SkyService {
  readonly id = 'sky';
  // Ahead of everything that reads it in the same frame.
  readonly order = SYSTEM_ORDER.world - 1;
  readonly pole = SKY_POLE;
  /** Somebody is where no weather has ever been. The hour goes on outside. */
  sheltered = false;
  /** Seconds of sky since the landing, waking and sleeping. */
  seconds = 0;
  /** Asked once a frame. Without an answer there is only the weather that everybody has. */
  where: (() => Outlook) | undefined;
  /** How storm waves move the water at a point. Fills in `out`. */
  toss: ((at: Vec3, depth: number, out: [number, number, number]) => void) | undefined;
  private readonly stream: [number, number, number] = [0, 0, 0];
  readonly local: Local = { ...nothing, flow: this.stream };
  private readonly share: Record<LocalKind, number> = { dust: 0, swell: 0, breath: 0 };
  private readonly news = new Set<LocalKind>();
  private services: Pick<GameServices, 'bus' | 'clock'> | undefined;
  private now!: Conditions;
  private height!: Vec3;
  private light = 0;
  private hidden = 0;
  private near!: Neighbour;
  private readonly place = createNeighbour(SKY_POLE);
  private hour!: SkyPhase;
  private readonly heading: [number, number] = [0, 0];
  private readonly run: [number, number] = [0, 0];
  private readonly tossed: [number, number, number] = [0, 0, 0];
  private readonly glimmer = { along: 0, wide: 0, light: 0 };
  private readonly off: Unsubscribe[] = [];
  private told: WeatherKind | null = null;
  private below = false;
  private struck = -FLASH;
  private readonly rolling: { at: number; distance: number; away?: number; from?: Vec2 }[] = [];
  private lastGlow = -1;
  private distance = 0;

  constructor() {
    this.settle();
  }

  get sun(): Vec3 {
    return this.height;
  }
  get turn(): number {
    return skyTurn(this.seconds);
  }
  get phase(): SkyPhase {
    return this.hour;
  }
  get daylight(): number {
    return this.light;
  }
  get clearlight(): number {
    return clearlightAt(this.seconds);
  }
  get eclipse(): number {
    return this.hidden;
  }
  get neighbour(): Neighbour {
    return this.near;
  }
  get weather(): WeatherKind {
    return this.now.weather;
  }
  get cloud(): number {
    const { dust, swell } = this.local;
    // The ground cools, nothing rises from it any more, and small cloud goes back into the air.
    const { hidden, now } = this;
    const left =
      hidden > 0 ? mix(now.cloud, Math.min(now.cloud, 0.1), smooth(hidden, 0.04, 0.4)) : now.cloud;
    return Math.max(left, 0.95 * swell, 0.8 * dust);
  }
  get gloom(): number {
    const { dust, swell } = this.local;
    return Math.max(this.now.gloom, 0.82 * swell, 0.25 * dust);
  }
  get mist(): number {
    return this.sheltered ? this.local.breath : this.now.mist;
  }
  get rain(): number {
    // Under the land it is what the roof gives back.
    if (this.sheltered) return 0.42 * smooth(this.local.breath, 0.35, 0.9);
    return Math.max(this.now.rain, 0.5 * smooth(this.local.swell, 0.3, 0.9));
  }
  get wind(): number {
    if (this.sheltered) return 0.06;
    const wind = this.now.wind * (1 - 0.75 * this.hidden ** 2);
    return Math.max(wind, 0.55 * this.local.swell, 0.88 * this.local.gale);
  }
  /** The wind of this second. It comes and goes round the steady one. */
  get gust(): number {
    return Math.min(1.25, this.wind * gustAt(this.seconds));
  }
  /** How much stronger it is for each metre downwind of here. */
  get gustSlope(): number {
    return this.wind * gustSlope(this.seconds);
  }
  /** How far the wind has carried the cloud. */
  get travel(): Vec2 {
    return this.run;
  }
  get sea(): number {
    if (this.sheltered) return 0;
    const { swell, gale } = this.local;
    return Math.max(this.now.sea, 0.4 * swell, 0.84 * gale);
  }
  get omen(): number {
    return this.now.omen;
  }
  get stirred(): number {
    return this.now.stirred;
  }
  get over(): number {
    return this.now.over;
  }
  get front(): number {
    return Math.max(this.now.front, this.local.front);
  }
  get coming(): WeatherKind | null {
    const { next, left } = spellAt(this.seconds);
    return next !== 'clear' && left < (LEAD[next] ?? SIGNS) + SIGNS ? next : null;
  }
  get drift(): Vec2 {
    return this.heading;
  }
  get flash(): number {
    if (this.sheltered) return 0;
    const age = this.seconds - this.struck;
    if (age < 0 || age > FLASH) return 0;
    return smooth(age, 0, 0.22) * (1 - smooth(age, 0.3, FLASH)) * (1 - 0.6 * this.distance);
  }

  /** Light far inside a storm that is not here yet: where along its wall, how wide and how strong. */
  get glow(): NonNullable<SkyService['glow']> {
    const { glimmer, seconds, sheltered } = this;
    glimmer.light = 0;
    if (sheltered || this.front < 0.02) return glimmer;
    if (this.now.far === null && this.weather !== 'storm' && this.local.swell < 0.02)
      return glimmer;
    const beat = Math.floor(seconds / GLOW_GAP);
    const age = seconds - (glowOf(beat) ?? Infinity);
    if (age <= 0 || age >= GLOW) return glimmer;
    glimmer.along = roll(beat + 0.7) * 1.1 - 0.55;
    glimmer.wide = 0.09 + 0.2 * roll(beat + 0.2);
    glimmer.light = smooth(age, 0, 0.24) * (1 - smooth(age, 0.32, GLOW));
    return glimmer;
  }

  init({ bus, clock }: GameServices): void {
    if (this.services) throw new Error('Sky already active');
    this.services = { bus, clock };
    this.off.push(
      bus.on('player:medium-changed', ({ medium, depth, around }) => {
        this.below = medium === 'water' ? depth > 3 : around !== undefined;
      }),
    );
  }

  /** Read the hour and the weather afresh, without telling anybody. */
  private settle(): void {
    const { seconds } = this;
    this.now = weatherAt(seconds);
    this.height = sunAt(seconds);
    this.hidden = eclipseAt(seconds);
    this.near = this.place(seconds, this.height);
    this.light = daylightAt(seconds, this.now);
    this.hour = phaseAt(seconds);
    // Weather comes off the sea to the north-west, and backs a little through the day.
    const angle = 2.5 + 0.34 * Math.sin(seconds / 640);
    this.heading[0] = Math.sin(angle);
    this.heading[1] = -Math.cos(angle);
  }

  /** The wind takes the cloud along. */
  private carry(seconds: number): void {
    const { heading, now, run } = this;
    const pace = CREEP + RACE * Math.max(now.aloft, this.wind) ** 1.3;
    for (const i of [0, 1] as const) run[i] = (run[i] + heading[i] * pace * seconds) % SHEET;
  }

  /** What there is of each region's own weather, where the player is. */
  private look(): void {
    const { local, seconds, share, heading } = this;
    const here = this.where?.();
    if (!here) return;
    const { at, depth, places, still } = here;
    for (const kind of localKinds)
      share[kind] = places.find(({ region }) => region === homes[kind])?.weight ?? 0;
    // Rain lays the dust.
    const dry = share.dust * (1 - smooth(this.now.rain, 0.04, 0.35));
    local.dust = dry * localAt('dust', seconds);
    local.gale = dry * dustWind(seconds);
    local.wall = dry * localFront('dust', seconds);
    local.silt = share.dust > 0 && depth > 0 ? share.dust * siltAt(seconds, depth) : 0;
    local.swell = share.swell * localAt('swell', seconds);
    local.heave = local.swell > 0 && !still ? heaveAt(seconds, at, heading) : 0;
    local.breath = share.breath * localAt('breath', seconds);
    local.front = Math.max(local.wall, share.swell * localFront('swell', seconds));
    this.stream.fill(0);
    if (depth <= 0) return;
    this.flowAt(at, depth, still, this.stream);
    // What drifts in the water goes the same way as whoever is in it.
    this.toss?.(at, depth, this.tossed);
    for (const i of [0, 1, 2] as const) this.stream[i] += this.tossed[i];
  }

  /** Which way that weather moves the water at a point near the player. False where it does not. */
  flowAt(at: Vec3, depth: number, still: boolean, out: [number, number, number]): boolean {
    const moved = localFlow(this.local, this.seconds, at, this.heading, depth, out);
    if (still) for (const i of [0, 1, 2] as const) out[i] *= 0.3;
    return moved;
  }

  /** Said once for each, while it can still be seen coming. */
  private foretell(bus: GameServices['bus'], from: Vec2): void {
    const { seconds, share, news, now } = this;
    for (const kind of localKinds) {
      const due = localAt(kind, seconds + 0.6 * LOCAL_LEAD) > 0.35;
      if (!due) news.delete(kind);
      if (!due || news.has(kind) || share[kind] < NEAR) continue;
      if (kind === 'dust' && now.rain > 0.1) continue;
      news.add(kind);
      // Somebody who walks into the middle of it can see for themselves.
      if (localAt(kind, seconds) > 0.3) continue;
      bus.emit('weather:local', { kind, from: kind === 'breath' ? null : from });
    }
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    this.seconds += dt;
    const { weather, front } = this.now;
    const { phase } = this;
    this.settle();
    this.carry(dt);
    this.look();
    const { bus } = services;
    if (this.phase !== phase) {
      bus.emit('sky:phase-changed', { phase: this.phase, slept: false });
      if (this.phase === 'dusk') this.say('The light is going.');
    }
    const from: Vec2 = [-this.heading[0], -this.heading[1]];
    this.foretell(bus, from);
    if (this.now.weather !== weather) {
      this.told = null;
      bus.emit('weather:changed', { weather: this.now.weather, stage: 'arrived', from });
    }
    const { next, left } = spellAt(this.seconds);
    const lead = LEAD[next];
    // Told once it can be seen, so that the words and the sky agree.
    if (lead && left < lead * 0.72 && this.told !== next && front > 0) {
      this.told = next;
      bus.emit('weather:changed', { weather: next, stage: 'approaching', from });
      const where = bearing(from);
      this.say(
        next === 'storm'
          ? `A storm is building in the ${where}.`
          : next === 'rain'
            ? `Rain is coming from the ${where}.`
            : `Cloud is gathering in the ${where}.`,
      );
    }
    this.strike(bus);
  }

  private strike(bus: GameServices['bus']): void {
    const { rolling, seconds } = this;
    if ((this.now.gloom > 0.85 && this.now.rain > 0.7) || this.local.swell > 0.6) {
      // Uneven, but the same storm every time it comes round.
      const beat = Math.floor(seconds / FLASH_GAP);
      const roll = Math.abs(Math.sin(beat * 91.7) * 437.5) % 1;
      const due = beat * FLASH_GAP + roll * 4;
      if (roll > 0.3 && seconds >= due && this.struck < beat * FLASH_GAP) {
        this.struck = seconds;
        this.distance = (roll * 7.3) % 1;
        rolling.push({ at: seconds + 1.6 + 4.5 * this.distance, distance: this.distance });
      }
    }
    this.mutter();
    for (let i = rolling.length - 1; i >= 0; i--) {
      const thunder = rolling[i];
      if (!thunder || seconds < thunder.at) continue;
      rolling.splice(i, 1);
      const { at: _at, ...said } = thunder;
      if (!this.sheltered) bus.emit('weather:thunder', said);
    }
  }

  /** Each light in a storm that is coming has its thunder, sooner after it the nearer it is. */
  private mutter(): void {
    const { heading, now, seconds } = this;
    const beat = Math.floor(seconds / GLOW_GAP);
    if (beat === this.lastGlow || now.far === null) return;
    const lit = glowOf(beat);
    if (lit !== null && seconds < lit) return;
    this.lastGlow = beat;
    if (lit === null || now.far > EARSHOT) return;
    // As far along the wall as its light was.
    const side = roll(beat + 0.7) * 1.1 - 0.55;
    const [x, z] = [-heading[0], -heading[1]];
    const away = Math.max(0.6, now.far);
    this.rolling.push({
      at: lit + (away * 1000) / SOUND,
      distance: 0.55 + (0.45 * away) / FAR,
      away,
      from: [x - z * side, z + x * side],
    });
  }

  private say(text: string): void {
    if (!this.below && !this.sheltered)
      this.services?.bus.emit('ui:notification', { kind: 'system', text });
  }

  // ------------------------------------------------------------------------------------- Rest

  outlook(): { readonly seconds: number; readonly until: 'light' | 'calm' | 'rested' } {
    const { seconds } = this;
    if (this.height[1] < 0.02) {
      // Wake to colour in the sky, not to the middle of the morning.
      let ahead = 5;
      while (sunAt(seconds + ahead)[1] < 0.05 || !rising(seconds + ahead)) ahead += 5;
      return { seconds: ahead, until: 'light' };
    }
    const { weather, left } = spellAt(seconds);
    if (weather === 'rain' || weather === 'storm')
      return { seconds: left + TURN.clear, until: 'calm' };
    // Nobody sleeps on while it gets dark by day. They wake before there is much to be seen of it.
    const middle = passageAt(seconds) - seconds;
    const wakes = [middle - 0.72 * HALF, middle - 0.15 * HALF].find((ahead) => ahead > 15);
    return { seconds: Math.min(NAP, wakes ?? NAP), until: 'rested' };
  }

  ahead(seconds: number): number {
    if (!(seconds > 0)) return this.light;
    const parts = Math.max(4, Math.min(48, Math.ceil(seconds / 20)));
    let sum = 0;
    for (let i = 0; i < parts; i++) sum += daylightAt(this.seconds + ((i + 0.5) / parts) * seconds);
    return sum / parts;
  }

  pass(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Time only goes forward');
    const { phase, weather } = this;
    this.seconds += seconds;
    this.forget();
    this.carry(seconds);
    const bus = this.services?.bus;
    if (this.phase !== phase) bus?.emit('sky:phase-changed', { phase: this.phase, slept: true });
    if (this.weather !== weather)
      bus?.emit('weather:changed', {
        weather: this.weather,
        stage: 'arrived',
        from: [-this.heading[0], -this.heading[1]],
      });
  }

  /** The clock jumped. Nothing that was on its way arrives late. */
  private forget(): void {
    this.told = null;
    this.struck = -FLASH;
    this.rolling.length = 0;
    this.news.clear();
    this.settle();
    this.look();
  }

  saveProvider(): SaveSectionProvider<SkySave> {
    return {
      key: 'world',
      version: 1,
      migrations: [],
      capture: () => ({ seconds: this.seconds }),
      parse: (data) => save.parse(data),
      restore: ({ seconds }) => {
        this.seconds = seconds;
        this.forget();
      },
      reset: () => {
        this.seconds = 0;
        this.forget();
      },
    };
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.services = undefined;
  }
}
