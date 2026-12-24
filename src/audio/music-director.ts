import { z } from 'zod';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type RegionId,
  type SaveSectionProvider,
  type Strain,
  type Unsubscribe,
} from '../contracts';
import type { Music } from './music';
import type { Mood, Theme } from './music-moods';

/** What the director cannot see for itself. */
export interface Situation {
  /** The recorded score is playing. It always goes first. */
  scored(): boolean;
  /** Metres to the nearest place that is home. */
  fromHome(): number;
  /** Something alive that means it, from 0 to 1. Nothing until it has opened its mouth. */
  threat(): number;
  /** Something large has seen them. */
  watched(): boolean;
  /** It has roared, and is after them, from 0 to 1. */
  hunted(): number;
  /** How far the world has drawn back, from 0 to 1. */
  quiet(): number;
  /** Metres to the nearest of the very large animals. */
  giant(): number;
  /** At the controls of a vehicle. */
  aboard(): boolean;
}

/** Seconds of nothing before a mood may be heard: since any music at all, and since its own last. */
const rests: Readonly<Record<Mood, readonly [any: number, own: number]>> = {
  discovery: [25, 90],
  insight: [6, 30],
  wonder: [60, 200],
  isolation: [200, 900],
  relief: [2, 100],
  major: [0, 0],
};
/** A great moment may break in on a small one. Nothing breaks in on a great one. */
const weight: Readonly<Record<Mood, number>> = {
  isolation: 0,
  discovery: 1,
  wonder: 2,
  relief: 3,
  insight: 3,
  major: 5,
};
const strains: Readonly<Record<Strain, number>> = {
  air: 0.75,
  pressure: 0.7,
  cold: 0.45,
  heat: 0.45,
  // Slow troubles. They need a meal, and not a drum.
  hunger: 0,
  thirst: 0,
};

const save = z.object({ heard: z.array(z.string().max(60)).max(400) });
type MusicSave = z.infer<typeof save>;

/** Metres down at which each of the rooms under the trench begins, and the last of them. */
const floors = [345, 452, 572] as const;
const LAST = 680;

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** How bad things are, from every sign of it at once. The worst one leads. */
export function strainOf(signs: readonly number[]): number {
  const [worst = 0, ...others] = [...signs].sort((a, b) => b - a);
  return clamp(worst + others.reduce((sum, sign) => sum + sign, 0) * 0.12);
}

interface Wanted {
  readonly mood: Mood;
  readonly theme: Theme;
  /** Heard once in a journey, under this name. */
  readonly once?: string;
  /** Not worth playing after this. */
  readonly until: number;
}

/**
 * Decides when there is music, which is hardly ever. Finding something out, seeing something for
 * the first time, being a long way from anywhere, being in trouble, getting out of it, and the
 * few moments that change everything. The rest of the journey belongs to the places themselves.
 */
export class MusicDirector implements GameSystem {
  readonly id = 'music-director';
  readonly order = SYSTEM_ORDER.audio + 4;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly heard = new Set<string>();
  private readonly last = new Map<Mood, number>();
  private quiet = 0;
  private now = 0;
  private wanted: Wanted | null = null;
  private region: RegionId | null = null;
  private lookIn = 0;
  // Trouble
  private low = 0;
  private hull = 0;
  private scare = 0;
  private strained = 0;
  private calm = 0;
  private level = 0;
  private tense = false;
  private since = 0;
  private hunted = 0;
  private peril = 0;
  // Being alone, and being somewhere high
  private alone = 0;
  private lofty = 0;
  private away = 0;
  private inside = false;

  constructor(
    private readonly music: Music,
    private readonly situation: Situation,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus, content } = services;
    this.off.push(
      bus.on('discovery:recorded', ({ discovery }) => {
        // A story moment brings a phrase of its own.
        if (!content.discovery(discovery)?.storyMoment) this.want('discovery', 5);
      }),
      bus.on('insight:earned', () => {
        this.want('insight', 14);
      }),
      bus.on('passage:opened', ({ puzzle }) => {
        this.want('major', 6, `passage ${puzzle}`, 'way');
      }),
      bus.on('vehicle:changed', ({ vehicle, change }) => {
        if (change === 'built') this.want('major', 8, `vehicle ${vehicle}`, 'vessel');
      }),
      bus.on('habitat:changed', ({ change, pieces }) => {
        if (change === 'built' && pieces === 1) this.want('major', 8, 'home', 'hearth');
      }),
      bus.on('sky:phase-changed', ({ phase, slept }) => {
        // From a room, or asleep, it is only a change in the light.
        if (phase === 'dawn' && !slept && !this.inside && this.dry()) this.see('dawn');
      }),
      bus.on('shelter:changed', ({ inside, powered }) => {
        const arrived = inside && !this.inside;
        this.inside = inside;
        // A cabin is not home. Coming in from a long way off, or out of the weather, is.
        if (!arrived || !powered || this.situation.aboard()) return;
        const { sky, survival } = services;
        const hard =
          (survival?.condition ?? 1) < 0.5 ||
          (survival?.warmth ?? 1) < 0.35 ||
          sky?.weather === 'storm';
        if (this.away > 480 || (this.away > 90 && hard)) this.want('relief', 4);
        this.away = 0;
      }),
      bus.on('player:dive-changed', ({ phase }) => {
        this.low = phase === 'low' ? 0.85 : phase === 'ascending' ? 0.6 : 0;
      }),
      bus.on('vehicle:instruments', (panel) => {
        this.hull = !panel
          ? 0
          : panel.state === 'disabled'
            ? 0.8
            : panel.state === 'pressure' || panel.hull < 0.25
              ? 0.7
              : panel.depth > panel.rated * 0.94
                ? 0.45
                : 0;
      }),
      bus.on('weather:thunder', ({ distance }) => {
        if (distance < 0.4 && !this.inside && !this.situation.aboard() && this.dry())
          this.scare = Math.max(this.scare, 0.62 - 0.4 * distance);
      }),
      bus.on('survival:collapsed', () => {
        // What follows is not a rescue to be celebrated.
        this.settle();
        this.music.stop(2);
      }),
      bus.on('save:loaded', () => {
        this.settle();
        this.music.stop(0.5);
        this.wanted = null;
        this.alone = this.lofty = this.away = this.low = this.hull = 0;
      }),
    );
  }

  private settle(): void {
    this.tense = false;
    this.strained = this.calm = this.scare = this.hunted = 0;
  }

  private want(mood: Mood, seconds: number, once?: string, theme: Theme = 'way'): void {
    if (once !== undefined && this.heard.has(once)) return;
    if (this.wanted && weight[this.wanted.mood] > weight[mood]) return;
    this.wanted = { mood, theme, until: this.now + seconds, ...(once !== undefined && { once }) };
  }
  /** Something seen for the first time. */
  private see(name: string): void {
    this.want('wonder', 20, `seen ${name}`);
  }

  private dry(): boolean {
    const { services } = this;
    if (!services) return false;
    const { x, y, z } = services.render.camera.position;
    const water = services.world.sampleWater([x, y, z]);
    return !water.submerged && water.around === undefined;
  }

  /** Play what is wanted, if there has been enough silence for it to mean anything. */
  private answer(): void {
    const { wanted, music, now } = this;
    if (!wanted) return;
    if (now > wanted.until) {
      this.wanted = null;
      return;
    }
    const { mood, theme, once } = wanted;
    if (this.situation.scored()) return;
    // Nor is anything played over a silence that was meant.
    if (this.situation.quiet() > 0.3) return;
    // Nothing gentle is played over trouble.
    if (this.tense && weight[mood] < weight.relief) return;
    const { playing } = music;
    if (playing && weight[playing] >= weight[mood]) return;
    const [any, own] = rests[mood];
    if (!playing && this.quiet < any) return;
    if (now - (this.last.get(mood) ?? -Infinity) < own) return;
    // Each journey writes its own, but the same moment in it is always the same piece.
    const seed = this.heard.size * 13 + Math.floor(now / 7);
    if (!music.play(mood, seed, this.region, theme)) return;
    this.wanted = null;
    this.last.set(mood, now);
    if (once !== undefined) this.heard.add(once);
  }

  /** Four times a second: where they are, how it is going, and whether any of it is new. */
  private look({ render, world, sky, survival }: GameServices, dt: number): void {
    const { situation } = this;
    const { x, y, z } = render.camera.position;
    const water = world.sampleWater([x, y, z]);
    this.region = world.regionAt([x, y, z]) ?? this.region;
    const deep = water.around ?? water.depth;
    const threat = situation.threat();
    if (situation.watched()) this.music.brace(this.region);
    // It takes a moment to be sure that it has let them go.
    this.peril = situation.hunted();
    if (this.peril) this.hunted = 2.5;
    else if (this.hunted > 0) {
      this.hunted -= dt;
      if (this.hunted <= 0) {
        // Let go. That is worth more than any strain that is left of it.
        this.settle();
        this.want('relief', 9);
      }
    }
    const strain = survival?.strain ?? null;
    this.scare = Math.max(0, this.scare - dt * 0.03);
    const signs = [
      this.low,
      this.hull,
      threat,
      this.scare,
      strain ? strains[strain] : 0,
      (survival?.condition ?? 1) < 0.35 ? 0.55 : 0,
    ];
    const level = strainOf(signs);
    // Being charged at needs no second opinion. Everything else has to last.
    const sure = threat > 0.6 ? 0.6 : 2.5;
    this.strained = level > 0.5 ? this.strained + dt : Math.max(0, this.strained - dt);
    this.calm = level < 0.25 ? this.calm + dt : 0;
    if (!this.tense && this.strained > sure) {
      this.tense = true;
      this.since = this.now;
    } else if (this.tense && this.calm > 3) {
      this.settle();
      if (this.now - this.since > 11) this.want('relief', 6);
    }
    this.level = this.tense ? Math.max(0.3, level) : 0;

    const far = situation.fromHome();
    if (far > 60) this.away += dt;
    if (situation.giant() < 42) this.see('giant');
    if (deep > 34) this.see('deep');
    // Each great room under the sea floor, but for the last. Nothing is played there.
    const floor = floors.findLast((level) => deep > level);
    if (floor !== undefined && deep < LAST) this.see(`deep ${String(floor)}`);
    const open = !this.inside && !situation.aboard() && deep === 0;
    const clear = (sky?.cloud ?? 0) < 0.45 && (sky?.mist ?? 0) < 0.4 && !sky?.rain;
    // High up, in clear air, and stopped long enough to look.
    const ground = world.heightAt(x, z, y);
    const stood = ground !== null && y - ground < 3.2;
    this.lofty = open && clear && stood && y > 27 ? this.lofty + dt : 0;
    if (this.lofty > 4) this.see(sky?.phase === 'night' ? 'stars' : 'height');

    const dark = sky?.phase === 'night' || (sky?.mist ?? 0) > 0.6 || deep > 26;
    this.alone = far > 120 && dark && level < 0.2 && !this.inside ? this.alone + dt : 0;
    if (this.alone > 80) {
      this.alone = 0;
      this.want('isolation', 60);
    }
  }

  update(dt: number): void {
    const { services, music } = this;
    if (!services) return;
    const { paused } = services.clock;
    const scored = this.situation.scored();
    if (!paused && dt > 0) {
      this.now += dt;
      this.quiet = music.playing || scored || this.tense ? 0 : this.quiet + dt;
      this.lookIn -= dt;
      if (this.lookIn <= 0) {
        this.look(services, 0.25);
        this.lookIn = 0.25;
      }
      this.answer();
    }
    const chased = this.hunted > 0 ? Math.max(0.3, this.peril) : 0;
    const runs = music.hunt(paused ? 0 : chased, scored);
    music.tension(paused || runs ? 0 : this.level, dt, this.region, scored);
  }

  saveProvider(): SaveSectionProvider<MusicSave> {
    return {
      key: 'music',
      version: 1,
      migrations: [],
      capture: () => ({ heard: [...this.heard] }),
      parse: (data) => save.parse(data),
      restore: ({ heard }) => {
        this.heard.clear();
        for (const name of heard) this.heard.add(name);
      },
      reset: () => {
        this.heard.clear();
      },
    };
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
