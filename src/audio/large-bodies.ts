import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type LargeBody,
  type Unsubscribe,
  type Whereabout,
} from '../contracts';
import type { Led } from './corners';
import type { Field } from './field';
import type { SoundLayer } from './layer';
import type { Library } from './library';
import type { Between } from './machine-voices';
import type { Point } from './point';

const { exp, hypot, max, min } = Math;

/** Water that runs along something, over and over. */
const TAKE = 'world/water-rush-1';
const GAIN = 0.3;
/** Metres it is loud for, how it fades after that, and metres round the limb that are all limb. */
const CARRY = 8;
const ROLLOFF = 1.4;
const GIRTH = 2.5;
/** Heard no further off than this, and over how many metres it is gone. */
export const REACH = 60;
const EDGE = 14;
/** At most so many limbs at once, and of one animal. */
export const MOST = 6;
export const EACH = 5;
/** Places that are always left for roars, warnings and everything else. */
const SPARE = 5;
/** Metres that a limb counts as nearer for, because it says how long the animal is, or is heard already. */
const LAST = 14;
const KEPT = 4;
/** Metres a second at which it can just be heard, over which most of it comes, and that nothing does. */
const STIRS = 0.3;
const COMES = 2;
const LEAPS = 45;
/** Seconds over which its speed is taken. */
const EVEN = 0.15;
/** Seconds between two changes of how it sounds. Where it is changes with every frame. */
const TELLS = 0.05;
/** What is left of the water, and of the heart, of one that holds itself still. */
const HELD = { water: 0.25, heart: 0.55 } as const;

const BEAT = { reach: 45, edge: 12, named: 120 } as const;
const [heart, again] = [audioCueId('giant_heart'), audioCueId('giant_heart_on')];

/** How loud the water at a limb is, by how fast that goes, and up to how many hertz it is heard. */
export function rush(speed: number): { readonly level: number; readonly edge: number } {
  // What is slow and huge must be heard too, and what falls on somebody has a voice for that.
  return { level: 1 - exp(-max(0, speed - STIRS) / COMES), edge: min(3600, 420 + 360 * speed) };
}

/** One part of one animal, and how fast it has been going. */
export interface Limb {
  readonly where: Whereabout;
  readonly body: LargeBody;
  /** The one that says most about how long it is. */
  readonly last: boolean;
  readonly at: [number, number, number];
  speed: number;
  /** Metres to the ear. */
  away: number;
  /** It has been looked at, so its speed means something. */
  known: boolean;
}

/**
 * Those that are heard. The end of an animal goes before the rest of it, because without that it would
 * have no length. Whoever has `room` for no more than so many gets no more.
 */
export function heardOf(
  limbs: readonly Limb[],
  running: (limb: Limb) => boolean,
  room: number,
): Limb[] {
  const own = new Map<LargeBody, number>();
  const nearness = (limb: Limb) => limb.away - (limb.last ? LAST : 0) - (running(limb) ? KEPT : 0);
  return limbs
    .filter(({ away, known }) => known && away < REACH)
    .sort((a, b) => nearness(a) - nearness(b))
    .filter(({ body }) => {
      const count = (own.get(body) ?? 0) + 1;
      own.set(body, count);
      return count <= EACH;
    })
    .slice(0, max(0, min(MOST, room)));
}

interface Running {
  readonly source: AudioBufferSourceNode;
  readonly tone: BiquadFilterNode;
  readonly gain: GainNode;
  readonly point: Point;
  readonly led: Led | undefined;
  readonly reply: GainNode | null;
}
interface Heart {
  /** How much of the wait for the next beat is over. */
  part: number;
  readonly at: [number, number, number];
}

/**
 * A giant is as large to the ear as it is to the eye. Its heart beats in its chest, and water rushes past
 * the end of its tail and each of its fins, wherever those are by now. So in the dark somebody can tell
 * how long it is, and which way it swims. None of it is loud. It only takes up room.
 */
export class LargeBodies implements GameSystem, SoundLayer {
  readonly id = 'large-bodies';
  readonly bus = 'loud';
  readonly order = SYSTEM_ORDER.audio + 2;
  private context: AudioContext | null = null;
  private field: Field | null = null;
  private library: Library | null = null;
  private caption: (text: string) => void = () => undefined;
  private services: Pick<GameServices, 'render' | 'clock' | 'audio'> | null = null;
  private limbs: Limb[] = [];
  private count = 0;
  private readonly hearts = new Map<LargeBody, Heart>();
  private readonly running = new Map<Limb, Running>();
  private readonly off: Unsubscribe[] = [];
  private readonly ear: [number, number, number] = [0, 0, 0];
  private readonly was: [number, number, number] = [0, 0, 0];
  private lookIn = 0;
  private tellIn = 0;
  private named = -Infinity;
  private told = false;

  constructor(
    private readonly bodies: () => readonly LargeBody[],
    private readonly between: Between,
    /** How many more sounds can have a place, with all that are heard now. */
    private readonly room: () => number,
  ) {}

  get placed(): number {
    return this.running.size;
  }

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('engine:paused', ({ paused }) => {
        if (paused) this.silence(0.4);
      }),
      services.bus.on('save:loaded', () => {
        this.silence(0.1);
        this.named = -Infinity;
        for (const limb of this.limbs) limb.known = false;
      }),
    );
  }

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
    library: Library,
    field: Field,
  ): void {
    this.context = context;
    this.library = library;
    this.field = field;
    this.caption = caption;
    signal.addEventListener(
      'abort',
      () => {
        this.silence(0);
        this.context = this.field = this.library = null;
      },
      { once: true },
    );
  }

  private silence(fade: number): void {
    for (const limb of [...this.running.keys()]) this.stop(limb, fade);
  }

  private start(ctx: AudioContext, field: Field, buffer: AudioBuffer, { at }: Limb): Running {
    const { between } = this;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = -3;
    tone.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const point = field.point();
    point.refDistance = CARRY;
    point.rolloffFactor = ROLLOFF;
    source.connect(tone).connect(gain);
    const led = between.lead([...at], { carry: CARRY, rolloff: ROLLOFF, girth: GIRTH });
    let heard: AudioNode = gain;
    if (led) {
      const [dull, soft] = led.connect(ctx);
      gain.connect(dull);
      soft.connect(point.input);
      between.follow(led, point);
      heard = dull;
    } else gain.connect(point.input);
    const reply = between.reply(heard);
    // Both sides of it must not move together.
    source.start(0, Math.random() * buffer.duration);
    return { source, tone, gain, point, led, reply };
  }

  private stop(limb: Limb, fade: number): void {
    const voice = this.running.get(limb);
    const { context: ctx } = this;
    if (!voice || !ctx) return;
    this.running.delete(limb);
    const { source, tone, gain, point, led, reply } = voice;
    gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
    source.onended = () => {
      for (const node of [source, tone, gain]) node.disconnect();
      point.drop();
      reply?.disconnect();
      if (led) this.between.leave(led);
    };
    source.stop(ctx.currentTime + fade);
  }

  /** They come into the world one region at a time, and never leave it. */
  private meet(bodies: readonly LargeBody[]): void {
    if (bodies.length === this.count) return;
    this.count = bodies.length;
    const known = new Set(this.limbs.map(({ body }) => body));
    for (const body of bodies) {
      if (known.has(body)) continue;
      body.limbs.forEach((where, i) =>
        this.limbs.push({
          ...{ where, body, last: !i, at: [0, 0, 0], speed: 0, away: Infinity, known: false },
        }),
      );
    }
  }

  /** Where it has got to, and how fast that was. */
  private watch(limb: Limb, dt: number): void {
    const { was, ear } = this;
    const { at } = limb;
    for (const k of [0, 1, 2] as const) was[k] = at[k];
    limb.where(at);
    limb.away = hypot(at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]);
    const speed = hypot(at[0] - was[0], at[1] - was[1], at[2] - was[2]) / dt;
    // It was somewhere else altogether until now, and did not swim here.
    if (!limb.known || speed > LEAPS) limb.speed = 0;
    else limb.speed += (speed - limb.speed) * (1 - exp(-dt / EVEN));
    limb.known = true;
  }

  private beat(body: LargeBody, dt: number, now: number): void {
    const { services, ear } = this;
    let one = this.hearts.get(body);
    if (!one) this.hearts.set(body, (one = { part: 0.5, at: [0, 0, 0] }));
    one.part += dt / body.beats;
    if (one.part < 1) return;
    one.part %= 1;
    const { at } = one;
    body.chest(at);
    const away = hypot(at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]);
    if (!services || !(away < BEAT.reach) || this.room() < 2) return;
    const fresh = now - this.named > BEAT.named && away < BEAT.reach - BEAT.edge;
    if (fresh) this.named = now;
    services.audio.play(fresh ? heart : again, {
      position: [...at],
      pace: body.pace,
      volume: min(1, (BEAT.reach - away) / BEAT.edge) * (1 - (1 - HELD.heart) * body.still),
      along: () => {
        body.chest(at);
        return at;
      },
    });
  }

  update(dt: number): void {
    const { services, context: ctx, field, ear, running } = this;
    if (!services || !ctx || !field || services.clock.paused || dt <= 0) return;
    if (ctx.state !== 'running') return;
    services.render.camera.position.toArray(ear);
    this.meet(this.bodies());
    for (const limb of this.limbs) {
      // The rest of it may be a good way nearer than what is asked about.
      if (limb.body.far < REACH) this.watch(limb, dt);
      else {
        limb.known = false;
        limb.away = Infinity;
      }
    }
    for (const body of this.bodies())
      if (body.far < BEAT.reach) this.beat(body, dt, services.clock.elapsed);
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = 0.2;
      this.choose(ctx, field);
    }
    this.tellIn -= dt;
    const tells = this.tellIn <= 0;
    if (tells) this.tellIn = TELLS;
    for (const [limb, voice] of running) {
      voice.led?.move(limb.at);
      if (voice.led?.plain ?? true) voice.point.place([...limb.at]);
      if (!tells) continue;
      const { level, edge } = rush(limb.speed);
      const { still, pace } = limb.body;
      const now = ctx.currentTime;
      const near = min(1, max(0, (REACH - limb.away) / EDGE));
      voice.gain.gain.setTargetAtTime(
        GAIN * level * near * (1 - (1 - HELD.water) * still),
        now,
        0.12,
      );
      voice.tone.frequency.setTargetAtTime(
        min(edge, this.between.muffle(limb.at, voice.led) ?? Infinity),
        now,
        0.12,
      );
      voice.source.playbackRate.setTargetAtTime(
        0.7 * pace * (0.9 + 0.03 * min(10, limb.speed)),
        now,
        0.25,
      );
      voice.reply?.gain.setTargetAtTime(0.6 * this.between.share(limb.away, CARRY), now, 0.3);
      if (!this.told && limb.last && limb.away < 25 && level > 0.2 && !still) {
        this.told = true;
        this.caption('Water rushes past the end of something long.');
      }
    }
  }

  private choose(ctx: AudioContext, field: Field): void {
    const { running } = this;
    const room = running.size + this.room() - SPARE;
    const heard = heardOf(this.limbs, (limb) => running.has(limb), room);
    for (const limb of [...running.keys()]) if (!heard.includes(limb)) this.stop(limb, 0.8);
    for (const limb of heard) {
      if (running.has(limb)) continue;
      // It is sent for the first time that one of them is near, and looked for again after that.
      const buffer = this.library?.get(TAKE);
      if (buffer) running.set(limb, this.start(ctx, field, buffer, limb));
    }
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
