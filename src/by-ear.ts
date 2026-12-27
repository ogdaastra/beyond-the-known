import type { WebAudio } from './audio';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from './contracts';
import type { Caller } from './far-calls';

const { hypot, min } = Math;

/** How well somebody has to listen before any of it reaches them. */
const HEARS = 0.6;
/** Metres that they hear at first, how many more with each second, and at the most. */
const [FIRST, GROWS, MOST] = [70, 15, 260];
/** From closer than this it is here, and has a voice of its own. */
const LEAST = 22;
/** Metres from the ear at which each of them is put. What is left of it says how far off it is. */
const PUT = 45;
/** How loud something is that is close, and at the very end of what they hear. */
const [NEAR, FAR] = [0.5, 0.22];
/** Hertz that arrive from there. */
const [SHARP, DULL] = [5200, 2000];
/** Seconds until the first of them, and between two calls. Whoever turns to one has to hear it again. */
const BEGINS = 1.2;
const EVERY = [3.6, 6.2] as const;
/** So much of a cold layer in between, and nothing comes through. */
const VEILED = 0.5;
const LOOK = 0.2;

export interface Whereabouts {
  /** All that lies or lives out there and can be heard. */
  callers(): readonly Caller[];
  /** How well they listen with their eyes shut, from 0 to 1, and for how many seconds they have. */
  heed(): number;
  since(): number;
  /** In the open sea, or in something that swims there. */
  out(at: Vec3): boolean;
  /** There is something else to be heard, which matters more. */
  busy(): boolean;
  /** How much of a cold layer lies over the ear and under a sound, from 0 to 1. */
  veil(source: Vec3, ear: Vec3): number;
}

/**
 * What somebody can find by ear who shuts their eyes in open water: whatever really is there, each from
 * where it is, one after the other and again and again, so that they can turn until they face it. The
 * longer they listen, the further off they hear.
 */
export class ByEar implements GameSystem {
  readonly id = 'by-ear';
  readonly order = SYSTEM_ORDER.audio - 2;
  private services: GameServices | null = null;
  /** All that there is, from the moment they shut their eyes, and when each of it called last. */
  private callers: readonly Caller[] | null = null;
  private readonly called = new Map<Caller, number>();
  private wait = BEGINS;
  private lookIn = 0;
  private now = 0;

  constructor(
    private readonly audio: Pick<WebAudio, 'play' | 'remark'>,
    private readonly about: Whereabouts,
    private readonly random: () => number = Math.random,
  ) {}

  init(services: GameServices): void {
    this.services = services;
  }

  update(dt: number): void {
    const { services, about } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.now += dt;
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = LOOK;
    if (about.heed() < HEARS) {
      this.called.clear();
      this.callers = null;
      this.wait = BEGINS;
      return;
    }
    const ear: Vec3 = services.render.camera.position.toArray();
    if (about.busy() || !about.out(ear) || !services.world.sampleWater(ear).submerged) return;
    this.wait -= LOOK;
    if (this.wait > 0) return;
    this.callers ??= about.callers();
    const next = this.next(ear, this.callers);
    if (!next) return;
    this.wait = EVERY[0] + (EVERY[1] - EVERY[0]) * this.random();
    const { who, at, far } = next;
    const near = 1 - far / MOST;
    const share = min(1, PUT / far);
    const from = (k: 0 | 1 | 2) => ear[k] + (at[k] - ear[k]) * share;
    this.audio.play(who.cue, {
      position: [from(0), from(1), from(2)],
      volume: FAR + (NEAR - FAR) * near,
      dull: DULL * (SHARP / DULL) ** near,
      direct: true,
    });
    if (!this.called.has(who)) this.audio.remark(who.words, at);
    this.called.set(who, this.now);
  }

  /** Whoever has not called for the longest, and of those the nearest that they have not found yet. */
  private next(
    ear: Vec3,
    callers: readonly Caller[],
  ): { who: Caller; at: Vec3; far: number } | null {
    const { about, called } = this;
    const reach = min(MOST, FIRST + GROWS * about.since());
    const heard = callers.flatMap((who) => {
      const at = who.at();
      if (!at) return [];
      const far = hypot(at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]);
      if (far < LEAST || far > reach || about.veil(at, ear) > VEILED) return [];
      return [{ who, at, far, last: called.get(who) ?? -Infinity, known: !!who.known?.() }];
    });
    heard.sort((a, b) =>
      a.last !== b.last ? a.last - b.last : Number(a.known) - Number(b.known) || a.far - b.far,
    );
    return heard[0] ?? null;
  }
}
