import type { Looming, Vec3 } from '../../contracts';
import type { Life } from './life';

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sin } = Math;
const clamp = (n: number, low = 0, high = 1) => max(low, min(high, n));
const ramp = (n: number, from: number, to: number) => {
  const t = clamp((n - from) / (to - from));
  return t * t * (3 - 2 * t);
};
const wrap = (angle: number) => atan2(sin(angle), cos(angle));

/** What one of them can know of the world round it. */
export interface Feels {
  readonly dt: number;
  readonly now: number;
  /** For whoever asked for less motion. */
  readonly still: boolean;
  /** Somebody is at its controls. */
  readonly flown: boolean;
  /** Nothing has hold of it, and it is in the water. */
  readonly free: boolean;
  /** Metres of water over its middle. Negative in the air. */
  readonly depth: number;
  readonly at: Vec3;
  readonly heading: number;
  /** The explorer: where their eyes are, whether they swim, and how full their chest is. */
  readonly who: Vec3;
  readonly swims: boolean;
  readonly chest: number;
  /** Of the air that they carry, what is left. */
  readonly air: number;
  /** The lamp that they carry is lit. */
  readonly lamp: boolean;
  /** Where on it their hand lies, in its own frame, or null. */
  readonly hand: Vec3 | null;
  readonly looming: readonly Looming[];
  readonly sun: Vec3 | null;
  /** Light of the hour, from 0 to 1. */
  readonly day: number;
  readonly hull: number;
  /** How it flies: radians a second to port and nose up, and what its motors do. */
  readonly turning: number;
  readonly lifting: number;
  readonly effort: number;
}

/** What it says, and how loud, from 0 to 1. */
export type Voice = 'hums' | 'starts' | 'sighs';

/** Metres from which it feels something large, and at which it feels nothing else. */
const [FAINT, PLAIN] = [90, 26];
/** Seconds after which it starts at the same thing again. */
const CALMS = 50;
/** Seconds of a breath of its own: awake, and asleep. */
const [BREATH, DEEP] = [8.5, 14];
/** Metres at which it takes up the breath of somebody, and seconds until it has. */
const [CLOSE, TAKES] = [6, 16];
/** Metres at which it wakes, and seconds alone in the dark until it sleeps. */
const [WAKES, DOZES] = [6.5, 40];
/** Metres at which it does not turn, or its wings would knock whoever swims there. */
const ROOM = 4.8;
/** Radians that it lets somebody go round it before it follows, and at which it is content. */
const [LAG, DONE] = [0.5, 0.07];
/** Radians a second. Nobody sees a hull turn that slowly, only that it has. */
const TURNS = 0.11;
/** Lengths in seconds. */
const [SHAKE, RIPPLE, TWITCH] = [1.1, 1.9, 0.8];
/** Seconds between two notes of a flight that it remembers, how many there are, and how fast it dreams. */
const [NOTE, NOTES, HURRY] = [0.5, 420, 5];
/** Seconds with nothing in them between two dreams. */
const PAUSE = 25;
/** A lamp that goes on or off is a sign, for so many seconds. After that it answers. */
const SIGNAL = 1.3;
const LONGEST = 8;

/** Up to 1 and back, `t` seconds into something so long. */
const swellOf = (t: number, long: number) => (t < 0 || t > long ? 0 : sin((PI * t) / long) ** 2);

/**
 * How a hull behaves that something has grown into. It never has a will of its own at the controls:
 * all of this shows in its wings, its lights and how it lies, and none of it is asked by whatever
 * makes it go. As long as nothing has settled in it every figure here is nothing.
 */
export class Manner {
  /** Metres that both wing tips are up by, and that the right one is up and the left one down. */
  stroke = 0;
  lean = 0;
  /** Metres that the trailing edges are turned up, to port and to starboard. */
  readonly flaps: [number, number] = [0, 0];
  /** Metres that each wing trembles by, and how far into that it is. */
  readonly shiver: [number, number] = [0, 0];
  flutter = 0;
  /** How it lies: metres up, and radians nose up and right side up. Only when nobody is in it. */
  rise = 0;
  nod = 0;
  list = 0;
  /** What its lights are multiplied by. */
  tips = 1;
  /** How bright its own light is, which comes and goes with its breath. */
  glow = 0;
  /** Metres from its middle of a light that runs out along the wings. Far out when there is none. */
  run = 9;
  /** Where a hand lies or lay on it, and how much it feels of that. */
  readonly palm: [number, number, number] = [0, 0, 0];
  pressed = 0;
  /** How uneasy it is, from 0 to 1. */
  uneasy = 0;
  /** How deep it sleeps, from 0 to 1. */
  asleep = 0;
  /** The way that it wants to lie, or null while it is content. */
  wants: number | null = null;

  private breath = 0.2;
  private joined = 0;
  private side = 0;
  private started = -Infinity;
  private greeted = -Infinity;
  private shaken = -Infinity;
  private under = 0;
  private alone = 0;
  private away = 0;
  private lag = 0;
  private felt = false;
  private lit: boolean | null = null;
  private readonly flicks: number[] = [];
  private talk: readonly number[] = [];
  private reply = -Infinity;
  private readonly trip: number[] = [];
  private note = 0;
  private dream = 0;
  private readonly recalls: [number, number, number, number] = [0, 0, 0, 0];

  constructor(
    private readonly life: Life,
    private readonly say: (voice: Voice, loud: number) => void = () => undefined,
  ) {}

  /** A light runs out along its wings, and they lift a little. */
  greet(now: number): void {
    if (now - this.greeted < 6 && now >= this.greeted) return;
    this.greeted = now;
  }

  update(feels: Feels): void {
    const { life } = this;
    const { dt, now, still, flown, free, who, at } = feels;
    if (!life.company) {
      this.rest();
      return;
    }
    const ease = (rate: number) => 1 - exp(-rate * dt);
    const [dx, dy, dz] = [who[0] - at[0], who[1] - at[1], who[2] - at[2]];
    const far = flown ? 0 : hypot(dx, dy, dz);
    const [s, c] = [sin(feels.heading), cos(feels.heading)];
    /** How far to its right something is, and how far behind its middle. */
    const right = (x: number, z: number) => x * c - z * s;
    const back = (x: number, z: number) => x * s + z * c;

    // ---------------------------------------------------------------- What frightens it
    let most = 0;
    let side = 0;
    let harm = 0;
    for (const { at: there, mood } of feels.looming) {
      const [x, y, z] = [there[0] - at[0], there[1] - at[1], there[2] - at[2]];
      const near = 1 - ramp(hypot(x, y, z), PLAIN, FAINT);
      const bad = mood === 'striking' || mood === 'warning' ? 1 : mood === 'wary' ? 0.8 : 0.55;
      if (near * bad <= most) continue;
      most = near * bad;
      harm = bad;
      side = right(x, z) / max(4, hypot(x, z));
    }
    most *= life.sign('wary');
    if (most > 0.3 && this.uneasy < 0.25 && now - this.started > CALMS) {
      this.started = now;
      this.say('starts', most);
    }
    this.uneasy += (most - this.uneasy) * ease(most > this.uneasy ? 2.2 : 0.25);
    if (this.uneasy < 1e-3) this.uneasy = 0;
    this.side += (side - this.side) * ease(3);
    const { uneasy } = this;

    // ---------------------------------------------------------------- Asleep and awake
    const night = 1 - ramp(feels.day, 0.12, 0.35);
    const disturbed = flown || far < WAKES || uneasy > 0.25 || !free;
    this.alone = disturbed || !night ? 0 : this.alone + dt;
    const sleeps = this.alone > DOZES ? night * life.sign('sleeps') : 0;
    if (this.asleep > 0.5 && disturbed && !flown) {
      this.greet(now);
      this.say('sighs', 0.6);
      this.asleep = 0.49;
    }
    this.asleep += (sleeps - this.asleep) * ease(sleeps > this.asleep ? 0.2 : 0.9);
    const { asleep } = this;
    // Whoever comes back to it after a while is met.
    if (far > 45) this.away += dt;
    else if (far < 13) {
      if (this.away > 30 && !flown && asleep < 0.3) this.greet(now);
      this.away = 0;
    }

    // ---------------------------------------------------------------- Breath
    const breathes = life.sign('breathes');
    this.breath =
      (this.breath + dt / (BREATH + (DEEP - BREATH) * asleep - 4 * min(1, 2 * uneasy))) % 1;
    const theirs = (flown || (feels.swims && far < CLOSE)) && uneasy < 0.3;
    this.joined = clamp(this.joined + (theirs ? dt / TAKES : -dt / 5));
    const joins = life.sign('joins') * ramp(this.joined, 0.15, 1);
    // Out slowly, and then nothing for a while.
    const own = this.breath < 0.36 ? ramp(this.breath, 0, 0.36) : 1 - ramp(this.breath, 0.42, 0.86);
    const fill = own + (feels.chest - own) * joins;

    // ---------------------------------------------------------------- A hand on it
    const { hand } = feels;
    if (hand) for (const i of [0, 1, 2] as const) this.palm[i] = hand[i];
    if (hand && !this.felt) {
      life.touched(now);
      if (life.sign('feels') > 0.05) this.say('hums', life.sign('feels'));
    }
    this.felt = !!hand;
    this.pressed += ((hand ? life.sign('feels') : 0) - this.pressed) * ease(hand ? 1.7 : 0.55);
    if (!hand && this.pressed < 1e-3) this.pressed = 0;
    const { palm, pressed } = this;

    // ---------------------------------------------------------------- Out of the water
    if (feels.depth > 3) this.under += dt;
    if (feels.depth < 0.75 && this.under > 6) {
      this.under = 0;
      this.shaken = now;
    }

    // ---------------------------------------------------------------- Lamps
    this.signal(feels, far);
    const told = now - this.reply;
    let shows = 1;
    if (told >= 0 && told < (this.talk.at(-1) ?? -1) + 0.4)
      shows = this.talk.filter((moment) => moment <= told).length % 2 ? 3.2 : 0.08;

    // ---------------------------------------------------------------- Dreams
    this.remember(feels);
    const recalls = this.recall(feels, asleep > 0.85 ? life.sign('dreams') : 0);

    // ---------------------------------------------------------------- All of that in one body
    const lively = still ? 0 : 1;
    const hurt = ramp(1 - feels.hull, 0.35, 0.9) * life.sign('droops');
    const met = swellOf(now - this.greeted, RIPPLE) * breathes;
    const twitch = now - this.started;
    const jerk = twitch >= 0 && twitch < TWITCH ? sin(twitch * 21) * exp(-5 * twitch) * most : 0;
    const shake = ramp(SHAKE - (now - this.shaken), 0, SHAKE) * life.sign('shakes');
    const on = (palm[0] / 2.4) * pressed;

    this.stroke =
      lively *
        (breathes * (0.045 + 0.03 * asleep) * (fill - 0.5) + 0.06 * met + 0.05 * recalls[3]) -
      0.11 * hurt -
      0.05 * asleep +
      0.05 * abs(on);
    this.lean = lively * 0.13 * jerk * side + 0.05 * uneasy * this.side + 0.07 * on;
    this.lean += lively * 0.07 * recalls[0];
    const prick = lively * (0.035 * uneasy + 0.09 * abs(jerk));
    this.flaps[0] = prick * (0.4 + 0.6 * max(0, -this.side)) + lively * 0.05 * recalls[1];
    this.flaps[1] = prick * (0.4 + 0.6 * max(0, this.side)) + lively * 0.05 * recalls[1];
    this.flutter = (this.flutter + dt * (shake > 0.02 ? 82 : 46)) % (2 * PI * 50);
    // It comes in fits. Nothing that is alive trembles evenly.
    const fits = ramp(sin(now * 1.9) + sin(now * 0.73 + 1), 0.2, 1.5);
    for (const i of [0, 1] as const) {
      const here = 0.35 + 0.65 * max(0, i ? this.side : -this.side);
      this.shiver[i] = lively * (0.011 * uneasy * here * fits + 0.02 * shake);
    }

    // ---------------------------------------------------------------- How it lies
    const alone = flown || !free ? 0 : 1;
    const { sun } = feels;
    const floats = alone * ramp(-feels.depth, -0.8, -0.4) * ramp(feels.day, 0.3, 0.7);
    const basks = sun && sun[1] > 0.05 ? floats * life.sign('basks') * (1 - pressed) : 0;
    const flat = sun ? 1 - 0.7 * sun[1] : 0;
    const sunRight = sun ? right(sun[0], sun[2]) : 0;
    const sunBack = sun ? back(sun[0], sun[2]) : 0;
    const to = {
      rise:
        lively * breathes * 0.02 * (fill - 0.5) -
        0.13 * hurt -
        0.06 * asleep +
        0.035 * pressed +
        0.02 * met,
      nod: 0.055 * basks * flat * sunBack - 0.025 * (palm[2] / 1.6) * pressed + 0.02 * met,
      list: -0.075 * basks * flat * sunRight + 0.055 * on + this.hurts() * hurt,
    };
    // Whatever it is about, it takes its time over it.
    this.rise += (alone * to.rise - this.rise) * ease(1.6);
    this.nod += (alone * to.nod - this.nod) * ease(1.1);
    this.list += (alone * to.list - this.list) * ease(1.1);

    // ---------------------------------------------------------------- Light
    const calls =
      feels.swims && !flown && far < 160
        ? life.sign('calls') * (1 - ramp(feels.air, 0.22, 0.38))
        : 0;
    const beckons = calls * (0.4 + 3.4 * max(0, sin(now * 4.2)) ** 2);
    const hides = uneasy * (harm > 0.7 ? 0.85 : 0.35);
    this.tips =
      shows * (1 - 0.6 * asleep * (1 - 0.8 * recalls[2])) * (1 - hides) + 0.5 * met + beckons;
    this.glow =
      (0.45 + 0.55 * fill * breathes) * (1 - hides) * (1 - 0.5 * asleep) +
      0.5 * recalls[2] * asleep +
      0.3 * calls;
    const since = now - this.greeted;
    this.run = since >= 0 && since < RIPPLE ? 0.3 + (2.5 * since) / RIPPLE : 9;

    // ---------------------------------------------------------------- Which way it looks
    this.wants = this.faces(feels, far, atan2(-dx, -dz));
  }

  /** The side that was scraped the worst hangs, by so many radians. */
  private hurts(): number {
    let [side, worst] = [0, 0];
    for (const { x, raw } of this.life.scrapes) if (raw > worst) [side, worst] = [x, raw];
    return -0.05 * worst * clamp(side, -1, 1);
  }

  /** Somebody who swims round it finds it looking at them, if they give it the time. */
  private faces(feels: Feels, far: number, towards: number): number | null {
    const { dt, flown, free, heading, swims } = feels;
    const turns = this.life.sign('turns');
    if (!turns || flown || !free || this.asleep > 0.2 || far < ROOM) {
      this.lag = 0;
      return null;
    }
    const off = abs(wrap(towards - heading));
    if (this.wants === null) {
      this.lag = off > LAG ? this.lag + dt : 0;
      // From afar it only has an idea of where they are.
      if (this.lag < (far > 40 || !swims ? 20 : 2.5)) return null;
    }
    return off < DONE ? null : towards;
  }

  /** Radians that it turns by in this frame, for a heading that it wants. */
  turnBy(dt: number, heading: number): number {
    if (this.wants === null) return 0;
    const off = wrap(this.wants - heading);
    this.pace += (min(TURNS * this.life.sign('turns'), abs(off) * 0.4) - this.pace) * min(1, dt);
    return clamp(off, -this.pace * dt, this.pace * dt);
  }
  /** Something is in the way of it. */
  gives(): void {
    this.wants = null;
    this.lag = -12;
    this.pace = 0;
  }
  private pace = 0;

  /** Somebody who works their lamp at it is answered in the same way. */
  private signal({ lamp, now, flown }: Feels, far: number): void {
    const { flicks } = this;
    const changed = this.lit !== null && this.lit !== lamp;
    this.lit = lamp;
    if (flown || far > 40 || !this.life.sign('answers')) {
      flicks.length = 0;
      return;
    }
    if (changed) flicks.push(now);
    const [first = now, last = now] = [flicks[0], flicks.at(-1)];
    if (now - last < SIGNAL && now - first < LONGEST) return;
    // Once is somebody who needs their lamp, or needs it no more.
    if (flicks.length > 2) {
      this.talk = flicks.map((moment) => moment - first);
      this.reply = now;
    }
    flicks.length = 0;
  }

  /** It keeps the last few minutes of every flight. */
  private remember({ dt, flown, turning, lifting, effort, depth }: Feels): void {
    if (!flown) return;
    this.dream = 0;
    this.note -= dt;
    if (this.note > 0) return;
    this.note = NOTE;
    this.trip.push(clamp(turning, -1, 1), clamp(2 * lifting, -1, 1), max(0, depth), effort);
    if (this.trip.length > 4 * NOTES) this.trip.splice(0, 4);
  }
  /**
   * And flies them again in its sleep, faster than they were: a turn is a wing that sinks, and light
   * is how near they were to the surface.
   */
  private recall(
    { dt }: Feels,
    dreams: number,
  ): readonly [turn: number, lift: number, light: number, effort: number] {
    const { trip, recalls } = this;
    const many = floor(trip.length / 4);
    if (!dreams || many < 24) {
      for (const i of [0, 1, 2, 3] as const) recalls[i] *= exp(-dt);
      return recalls;
    }
    const long = (many * NOTE) / HURRY;
    this.dream = (this.dream + dt) % (long + PAUSE);
    const t = this.dream - PAUSE;
    const i = floor((t / long) * many) * 4;
    const within = t > 0 ? dreams * min(1, t, long - t) : 0;
    const goal = [
      -(trip[i] ?? 0),
      trip[i + 1] ?? 0,
      exp(-(trip[i + 2] ?? 0) / 16),
      sin(t * 5) * (trip[i + 3] ?? 0),
    ];
    const ease = 1 - exp(-5 * dt);
    for (const k of [0, 1, 2, 3] as const)
      recalls[k] += ((goal[k] ?? 0) * within - recalls[k]) * ease;
    return recalls;
  }

  /** As it was built. */
  private rest(): void {
    this.stroke = this.lean = this.rise = this.nod = this.list = 0;
    this.flaps.fill(0);
    this.shiver.fill(0);
    this.tips = 1;
    this.glow = this.pressed = this.uneasy = this.asleep = 0;
    this.run = 9;
    this.wants = null;
    this.trip.length = 0;
  }
}
