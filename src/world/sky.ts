import { z } from 'zod';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type LocalWeather,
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
  overcast: 80,
  rain: 110,
  storm: 150,
};

/** Seconds ahead of a change at which the highest cloud starts to show it. */
const SIGNS = 260;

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
  for (const [index, [weather, minutes]] of plan.entries()) {
    const length = minutes * 60;
    if (at < length)
      return {
        weather,
        // Nothing came before the landing.
        before: index === 0 && seconds < length ? weather : (plan.at(index - 1)?.[0] ?? weather),
        next: plan[(index + 1) % plan.length]?.[0] ?? weather,
        since: at,
        left: length - at,
      };
    at -= length;
  }
  throw new Error('The weather has no end');
}

export interface Conditions extends Levels {
  readonly weather: WeatherKind;
  readonly front: number;
}
export function weatherAt(seconds: number): Conditions {
  const { weather, before, next, since, left } = spellAt(seconds);
  const t = smooth(since, 0, TURN[weather]);
  const [from, to] = [levels[before], levels[weather]];
  const level = (key: keyof Levels) => mix(from[key], to[key], t);
  const lead = LEAD[next];
  const coming = lead && left < lead ? smooth(lead - left, 0, lead) : 0;
  // The edge goes over last, when it is already as dark on this side of it.
  const turn = TURN[weather];
  const over = LEAD[weather] && before !== weather ? 1 - smooth(since, 0.7 * turn, 1.6 * turn) : 0;
  const front = Math.max(coming, over);
  // Fair-weather cloud thins out after dark, and leaves the stars alone.
  const fair = level('cloud');
  const dusk = (1 - smooth(heightAt(seconds), -0.16, -0.02)) * (1 - smooth(fair, 0.4, 0.8));
  return {
    weather,
    front,
    cloud: Math.max(fair * (1 - 0.5 * dusk), 0.45 * front),
    gloom: level('gloom'),
    mist: level('mist'),
    // The first drops fall behind the edge of the front, not ahead of it.
    rain: mix(from.rain, to.rain, to.rain > from.rain ? t * t : t),
    // The gusts run ahead of it.
    wind: Math.max(
      level('wind'),
      0.55 * Math.max(coming * levels[next].wind, over * levels[weather].wind),
    ),
  };
}

export function daylightAt(seconds: number, { cloud, gloom }: Levels = weatherAt(seconds)): number {
  return smooth(heightAt(seconds), -0.03, 0.28) * (1 - 0.18 * cloud) * (1 - 0.72 * gloom);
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
  private readonly stream: [number, number, number] = [0, 0, 0];
  readonly local: Local = { ...nothing, flow: this.stream };
  private readonly share: Record<LocalKind, number> = { dust: 0, swell: 0, breath: 0 };
  private readonly news = new Set<LocalKind>();
  private services: Pick<GameServices, 'bus' | 'clock'> | undefined;
  private now!: Conditions;
  private height!: Vec3;
  private light = 0;
  private hour!: SkyPhase;
  private readonly heading: [number, number] = [0, 0];
  private readonly off: Unsubscribe[] = [];
  private told: WeatherKind | null = null;
  private below = false;
  private struck = -FLASH;
  private thunderAt = Infinity;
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
  get weather(): WeatherKind {
    return this.now.weather;
  }
  get cloud(): number {
    const { dust, swell } = this.local;
    return Math.max(this.now.cloud, 0.95 * swell, 0.8 * dust);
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
    return Math.max(this.now.wind, 0.55 * this.local.swell, 0.88 * this.local.gale);
  }
  get front(): number {
    return Math.max(this.now.front, this.local.front);
  }
  get coming(): WeatherKind | null {
    const { next, left } = spellAt(this.seconds);
    return next !== 'clear' && left < SIGNS ? next : null;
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
    this.light = daylightAt(seconds, this.now);
    this.hour = phaseAt(seconds);
    // Weather comes off the sea to the north-west, and backs a little through the day.
    const angle = 2.5 + 0.34 * Math.sin(seconds / 640);
    this.heading[0] = Math.sin(angle);
    this.heading[1] = -Math.cos(angle);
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
    if (depth > 0) this.flowAt(at, depth, still, this.stream);
    else this.stream.fill(0);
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
    const { seconds } = this;
    if ((this.now.gloom > 0.85 && this.now.rain > 0.7) || this.local.swell > 0.6) {
      // Uneven, but the same storm every time it comes round.
      const beat = Math.floor(seconds / FLASH_GAP);
      const roll = Math.abs(Math.sin(beat * 91.7) * 437.5) % 1;
      const due = beat * FLASH_GAP + roll * 4;
      if (roll > 0.3 && seconds >= due && this.struck < beat * FLASH_GAP) {
        this.struck = seconds;
        this.distance = (roll * 7.3) % 1;
        this.thunderAt = seconds + 1.6 + 4.5 * this.distance;
      }
    }
    if (seconds >= this.thunderAt) {
      this.thunderAt = Infinity;
      if (!this.sheltered) bus.emit('weather:thunder', { distance: this.distance });
    }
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
    return { seconds: NAP, until: 'rested' };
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
    this.thunderAt = Infinity;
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
