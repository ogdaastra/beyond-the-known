import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type MovementMode,
  type Unsubscribe,
} from '../contracts';
import type { Both } from './two-ears';
import type { WebAudio } from './web-audio';

const { abs, exp, hypot, log, max, min } = Math;
/** Asked anew each time, so that a test can say what comes. */
const random = () => Math.random();
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The same, a little more or less. */
const about = (n: number) => n * (0.85 + 0.3 * random());

/** How far water in both ears shuts them, on the way under and on the way out. */
const UNDER = 0.9;
const OUT = 0.85;
/** Seconds that it stays there once their head is out, before it runs off. */
const STAYS = 0.45;
/** Pressure is felt as a share of what there is already: the first ten metres are as much as the next twenty. */
const FEELS = 0.16;
const HURTS = 0.52;
const PRESSED = 0.55;
/** On the way up it leaves by itself. */
const VENTS = 0.22;
/** Seconds from a swallow until they begin to clear, and how quickly that goes. Nothing pops. */
const CLEARS = 0.34;
const EASES = 1.8;
const LOOKS = 0.1;

/** Seconds under water after which some of it stays in both ears. */
const LODGES = 6;
/** Seconds out of it until it starts to run out of the first ear, after a short dive and a long one. */
const FIRST = [1.1, 3.2] as const;
/** And until the other one follows. After a long dive that takes a while. */
const SECOND = [0.4, 5.2] as const;
/** Seconds that it takes to run out. The world comes back into that ear just as slowly. */
const OPENS = 2.1;
/** Seconds out of the water after which it is another dive. */
const APART = 4;
/** Radians that the head turns before the water in it goes to the other side, and seconds between two. */
const [SWINGS, SETTLES] = [0.85, 0.8];
/** Seconds by which each of those helps it out. */
const SHAKES = 0.45;

/** Seconds under water for which both ears are as deaf as if they were full, and until they are used to it. */
const ADAPTS = [1.2, 5] as const;
/** Seconds of a front crawl until somebody hears mostly themselves, and until that has gone again. */
const TURNS_IN = 1.2;

/** How far an ear shuts that a wave goes over, or that is down in the water while they swim. */
const DIPPED = 0.92;
/** Seconds between two small waves over an ear in a calm sea, and how long one stays there. */
const SLAPS = [5, 12] as const;
const LAPS = [0.16, 0.42] as const;

const SIDES = [0, 1] as const;
const sideOf = (i: 0 | 1) => (i ? 1 : -1);

/** Atmospheres at so many metres. */
const pressure = (depth: number): number => 1 + max(0, depth) / 10;

/** What their head does in the water. */
export interface Bobbing {
  readonly mode: MovementMode;
  /** How much of a front crawl they swim, and which ear is down: 1 is all of the left one. */
  readonly crawl: number;
  readonly lean: number;
  /** How fast they look round and up, in radians a second. */
  readonly spin: number;
  readonly nod: number;
}

interface Ear {
  /** Water that has stayed in it, from 0 to 1. */
  lodged: number;
  /** Seconds until it starts to run out, and then until the ear is open. */
  due: number;
  opens: number;
  draining: { stop(fade?: number): void } | null;
  /** Down in the water now, from 0 to 1, and for how many seconds more a wave stands over it. */
  dip: number;
  under: number;
}
const ear = (): Ear => ({
  lodged: 0,
  due: Infinity,
  opens: Infinity,
  draining: null,
  dip: 0,
  under: 0,
});

/**
 * What stands between the world and somebody who hears it. Water runs into both ears and out again, the
 * deep presses on them until a swallow clears them, and a blow leaves them dull for a few seconds. Their
 * own breath and heart are on the inside, and are heard as well as ever.
 *
 * After a dive some water stays in there. Then the world is far away and their own body is huge, until
 * it runs out of one ear and later out of the other. On the surface each ear goes under by itself.
 */
export class Ears implements GameSystem {
  readonly id = 'ears';
  readonly order = SYSTEM_ORDER.audio - 2;
  /** How far they are shut now, from 0 to 1. The one that is shut more counts. */
  shut = 0;
  /** Something in their blood dulls them, from 0 to 1, for as long as it is there. */
  daze = 0;
  /** They have only just woken up, from 0 to 1. */
  drowsy = 0;
  private readonly sides: readonly [Ear, Ear] = [ear(), ear()];
  private wet = false;
  /** Is that the water in a room, and not the sea? */
  private shared = false;
  private water = 0;
  private stays = 0;
  /** How deaf the sea made them when it closed over them, from 0 to 1. They get used to it. */
  private flood = 0;
  /** How much they hear of themselves because one ear or the other is down in a front crawl. */
  private soaked = 0;
  /** Seconds since their head last went through the surface. */
  private since = Infinity;
  /** Seconds that their head has been under in this dive. */
  private dived = 0;
  private swallowIn = Infinity;
  /** Radians that they have turned since the water in there last moved, and which way. */
  private swung = 0;
  private toSide = 0;
  private sloshIn = 0;
  private slapIn: number = SLAPS[0];
  private blow = 0;
  private stuns = 0;
  /** The pressure inside, which they were last used to. */
  private inside = 1;
  private press = 0;
  private clearIn = Infinity;
  private lookIn = 0;
  private depth = 0;
  private known = false;
  private readonly told = new Set<string>();
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly audio: Pick<WebAudio, 'ears' | 'play' | 'remark'>,
    /** A hull or a room keeps the water off, and everything that it weighs. */
    private readonly dry: () => boolean,
    /** Null at the controls of something. */
    private readonly head: () => Bobbing | null = () => null,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('player:medium-changed', ({ medium, around }) => {
        const wet = medium === 'water';
        // In a lock or a flooded cabin the water is in there with them.
        const shared = this.shared || (wet && around !== undefined);
        this.shared = wet && around !== undefined;
        if (wet === this.wet) return;
        const { deaf } = this;
        this.wet = wet;
        this.flood = wet ? 0 : deaf;
        // Nothing runs into anybody's ears before they have been anywhere.
        if (!this.known || (this.dry() && !shared)) return;
        // Somebody whose head bobs in the swell has water in both ears already.
        const fresh = 0.3 + 0.7 * ramp(this.since, 0.4, 3);
        // A wave over somebody whose ears are full already fills them again, but not for as long.
        if (wet && this.plugged) this.dived *= 0.5;
        else if (wet && this.since > APART) this.dived = 0;
        if (wet) this.flood = max(fresh, this.plugged);
        this.since = 0;
        this.water = max(this.water, (wet ? UNDER : OUT) * fresh);
        this.stays = wet ? 0 : STAYS;
        if (wet) this.clear();
        else if (this.dived > LODGES) this.lodge();
      }),
      services.bus.on('save:loaded', () => {
        this.known = false;
        this.water = this.blow = this.press = this.stuns = this.dived = 0;
        this.flood = this.soaked = 0;
        this.clearIn = Infinity;
        this.clear();
      }),
    );
  }

  /** A blow, from 0 to 1. */
  struck(strength: number): void {
    this.blow = max(this.blow, 0.8 * strength);
    this.stuns = max(this.stuns, 0.9 * strength);
  }

  /** How much water has stayed in the ear that has more of it, from 0 to 1. */
  get plugged(): number {
    const [left, right] = this.sides;
    return max(left.lodged, right.lodged);
  }

  /** What the sea that closed over them still takes away. */
  private get deaf(): number {
    return this.wet ? this.flood * (1 - ramp(this.since, ...ADAPTS)) : this.flood;
  }

  /** How far they are alone with their own breath and heart, from 0 to 1, whatever the reason. */
  get alone(): number {
    return max(this.plugged, this.deaf, this.soaked);
  }

  /** There is only sea in them now, or nothing. */
  private clear(): void {
    this.swallowIn = Infinity;
    for (const one of this.sides) {
      one.draining?.stop(0.08);
      Object.assign(one, ear());
    }
  }

  /** They came up, and some of it did not run out. */
  private lodge(): void {
    const { dived, sides } = this;
    const first = about(mix(...FIRST, ramp(dived, LODGES, 40)));
    const later = about(mix(...SECOND, ramp(dived, 18, 60)));
    const [one, other] = random() < 0.5 ? sides : [sides[1], sides[0]];
    one.lodged = other.lodged = 1;
    one.due = first;
    other.due = first + later;
    this.sloshIn = 0.55;
    this.swung = 0;
    if (later < 2) return;
    // They try what always helps under water. Not this time.
    this.swallowIn = 0.62 * first;
    // It is heard at once that there is water in there, and that nothing else is wrong.
    this.swung = 2 * SWINGS;
  }

  private say(text: string): void {
    if (this.told.has(text)) return;
    this.told.add(text);
    this.audio.remark(text);
  }

  /** Heard in that ear alone. */
  private within(i: 0 | 1, cue: string, volume: number) {
    return this.audio.play(audioCueId(cue), { ear: sideOf(i), volume });
  }

  private drain(i: 0 | 1, dt: number): void {
    const one = this.sides[i];
    if (!one.lodged) return;
    one.due -= dt;
    if (one.due <= 0 && one.opens === Infinity) {
      one.opens = OPENS;
      const cue = this.told.has('ear_drain') ? 'ear_drain_on' : 'ear_drain';
      this.told.add('ear_drain');
      one.draining = this.within(i, cue, 1);
    }
    if (one.opens === Infinity) return;
    one.opens -= dt;
    if (one.opens <= 0) {
      one.lodged = 0;
      one.due = one.opens = Infinity;
      one.draining = null;
      if (!this.plugged) this.say('Both ears are clear.');
      return;
    }
    one.lodged = ramp(one.opens, 0, OPENS);
  }

  /** The water in there lags behind a head that turns, and knocks against the other side of it. */
  private slosh(dt: number, { spin, nod }: Bobbing): void {
    this.sloshIn -= dt;
    this.swung = this.swung * exp(-dt / 0.9) + hypot(spin, 0.7 * nod) * dt;
    this.toSide += (spin - this.toSide) * (1 - exp(-6 * dt));
    if (this.swung < SWINGS || this.sloshIn > 0) return;
    this.swung = 0;
    this.sloshIn = SETTLES * (0.8 + 0.6 * random());
    const cue = this.told.has('ear_slosh') ? 'ear_slosh_on' : 'ear_slosh';
    this.told.add('ear_slosh');
    const [left, right] = this.sides;
    // `spin` is to the left, and so the water stays behind on the right.
    const to = !left.lodged ? 1 : !right.lodged ? 0 : this.toSide > 0 ? 1 : 0;
    this.within(to, cue, 0.75 + 0.25 * random());
    if (left.lodged && right.lodged) this.within(to ? 0 : 1, 'ear_slosh_on', 0.35);
    for (const one of this.sides) one.due -= SHAKES;
  }

  /** At the surface with their face out: one ear goes down with each stroke, and waves find both. */
  private bob(dt: number, head: Bobbing | null): void {
    const { sides } = this;
    const afloat = !this.wet && head?.mode === 'swimming';
    const crawl = afloat ? head.crawl : 0;
    if (afloat && crawl < 0.3) this.slapIn -= dt * (1 + 2.5 * this.chop);
    else this.slapIn = max(this.slapIn, 2);
    if (this.slapIn <= 0) {
      this.slapIn = mix(...SLAPS, random());
      const i = random() < 0.5 ? 0 : 1;
      if (!sides[i].lodged) {
        sides[i].under = mix(...LAPS, random());
        this.within(i, 'ear_slap', 0.5 + 0.5 * max(random(), this.chop));
      }
    }
    for (const i of SIDES) {
      const one = sides[i];
      one.under -= dt;
      const down = afloat ? crawl * ramp((i ? -1 : 1) * head.lean, 0.1, 0.5) : 0;
      const to = max(down, afloat && one.under > 0 ? 1 : 0);
      const before = one.dip;
      // It is in there quickly, and takes a moment to run out.
      one.dip += (to - one.dip) * (1 - exp(-dt * (to > one.dip ? 18 : 8)));
      if (down > 0.4 && before < 0.4 && one.dip >= 0.4 && !one.lodged)
        this.within(i, 'ear_dip', 0.7 + 0.3 * random());
      if (one.dip < 0.004) one.dip = 0;
    }
    this.soaked += (crawl - this.soaked) * (1 - exp(-dt / TURNS_IN));
    if (!crawl && this.soaked < 0.01) this.soaked = 0;
  }

  /** How rough the sea is where they are, from 0 to 1. */
  private get chop(): number {
    return min(1, this.services?.world.waves?.height ?? 0);
  }

  private look({ render, world }: GameServices): void {
    const { x, y, z } = render.camera.position;
    const depth = this.dry() ? 0 : world.sampleWater([x, y, z]).depth;
    // Put down somewhere else, or behind a door that shut: they have had time to get used to it.
    if (!this.known || abs(depth - this.depth) > 4) this.inside = pressure(depth);
    this.known = true;
    this.depth = depth;
  }

  update(dt: number): void {
    const { services, sides } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = LOOKS;
      this.look(services);
    }
    this.since += dt;
    if (this.wet) this.dived += dt;
    if (this.stays > 0) this.stays -= dt;
    else this.water *= exp(-dt / (this.wet ? 0.42 : 0.3));
    // Out of it again, or in something that keeps it off, there is nothing to get used to.
    if (!this.wet || (this.dry() && !this.shared)) this.flood *= exp(-dt / 0.3);
    if (this.flood < 0.01) this.flood = 0;
    if (this.stuns > 0) this.stuns -= dt;
    else this.blow *= exp(-dt / 1.1);

    const head = this.head();
    this.bob(dt, head);
    if (this.plugged) {
      if (head) this.slosh(dt, head);
      this.swallowIn -= dt;
      if (this.swallowIn <= 0) {
        this.swallowIn = Infinity;
        this.audio.play(audioCueId('ear_swallow'), { volume: 1 });
      }
      for (const i of SIDES) this.drain(i, dt);
    }

    const now = pressure(this.depth);
    const weighs = log(now / this.inside);
    if (weighs < -VENTS) this.inside += (now - this.inside) * (1 - exp(-1.5 * dt));
    if (weighs > HURTS && this.clearIn === Infinity) {
      this.clearIn = CLEARS;
      this.audio.play(audioCueId('ear_swallow'), { volume: 0.8 });
    }
    this.clearIn -= dt;
    if (this.clearIn <= 0) {
      this.clearIn = Infinity;
      this.inside = now;
      this.say('You swallow, and your ears clear.');
    }
    const presses = PRESSED * ramp(log(now / this.inside), FEELS, HURTS);
    // It comes on slowly, and goes without a click.
    this.press += (presses - this.press) * (1 - exp(-(presses < this.press ? EASES : 3) * dt));

    const open =
      (1 - this.water) * (1 - this.press) * (1 - this.blow) * (1 - this.daze) * (1 - this.drowsy);
    const shut = sides.map(({ dip }) => {
      const all = 1 - open * (1 - DIPPED * dip);
      return all < 0.01 ? 0 : all;
    }) as [number, number];
    // Water is water: an ear that is down in it is as deaf as one that is full of it.
    const { deaf } = this;
    const [left, right] = sides.map((one) => max(one.lodged, one.dip, deaf)) as [number, number];
    const lodged: Both = [left, right];
    this.shut = max(...shut, ...lodged);
    this.audio.ears(shut, lodged);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.clear();
    this.services = null;
  }
}
