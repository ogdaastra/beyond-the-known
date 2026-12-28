import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Field } from './field';
import type { Led } from './corners';
import type { Passage, SoundLayer } from './layer';
import type { Library } from './library';
import { TAPE } from './music-director';
import type { Point } from './point';

/** Something at home that runs, wherever it stands. */
export interface Machine {
  readonly key: string;
  /** Its shape. One without a voice here is simply silent. */
  readonly kind: string;
  readonly position: Vec3;
  /** 0 when it is off, 1 when it works as hard as it can. */
  readonly level: number;
  /** Hertz that it may hum at. It takes the nearest to its own. */
  readonly notes?: readonly number[];
  /** The home it is part of, and how many rooms that has. */
  readonly home?: { readonly id: number; readonly rooms: number };
}

/** A recording that goes round and round. */
export interface Loop {
  /** Its name in the library. */
  readonly take: string;
  readonly gain: number;
  /** Something of the same kind but larger is slower, and lower. */
  readonly speed?: number;
  /** Hertz of the note that it holds in the recording, if it has one that can be tuned. */
  readonly hums?: number;
  /** It is nothing but that note, which stays behind everything else. */
  readonly quiet?: true;
  readonly caption?: string;
  /** Metres it is loud for. */
  readonly carry: number;
}

const trickle = { take: 'tools/planter-1', gain: 0.18, carry: 1.1 };
export const loops: Readonly<Record<string, Loop>> = {
  thermal: { take: 'tools/thermal-1', gain: 0.13, carry: 2.4, caption: 'A thermal tap churns.' },
  solar: {
    ...{ take: 'tools/solar-1', gain: 0.02, hums: 259.6, carry: 1.4 },
    caption: 'Solar panels sing faintly.',
  },
  battery: {
    ...{ take: 'tools/battery-1', gain: 0.034, hums: 198.1, carry: 1.2 },
    caption: 'A battery bank hums.',
  },
  fabricator: {
    ...{ take: 'tools/fabricator-1', gain: 0.11, carry: 1.2 },
    caption: 'The bodger ticks over.',
  },
  planter: { ...trickle, caption: 'Water trickles through a planter.' },
  // A garden is watered the way a planter is.
  garden: { ...trickle, caption: 'Water trickles through a garden.' },
  turbine: {
    ...{ take: 'tools/turbine-1', gain: 0.077, hums: 223, carry: 2 },
    caption: 'A turbine turns over.',
  },
  // The same coils as in a lamp, but far larger.
  cradle: {
    ...{ take: 'tools/solar-1', gain: 0.045, speed: 0.45, hums: 259.6, carry: 1.6 },
    caption: 'A charging cradle throbs.',
  },
  tank: { take: 'tools/tank-1', gain: 0.052, carry: 1.2, caption: 'A tank of water bubbles.' },
  floodlight: {
    take: 'tools/floodlight-1',
    gain: 0.014,
    hums: 293.3,
    carry: 1.3,
    caption: 'A floodlight buzzes.',
  },
  dock: { take: 'tools/dock-1', gain: 0.1, carry: 1.8, caption: 'Dock pumps breathe in and out.' },
  hearth: { take: 'tools/hearth-1', gain: 0.24, carry: 1.6, caption: 'The hearth crackles.' },
  galley: {
    ...{ take: 'tools/galley-1', gain: 0.11, carry: 1.2 },
    caption: 'Something simmers in the galley.',
  },
  craft: { take: 'tools/craft-1', gain: 0.08, carry: 1.7, caption: 'The craft hums to itself.' },
  // The fans of each room, and the coils and pumps of what stands in it.
  room: { take: 'tools/hum-low-1', gain: 0.044, hums: 110, quiet: true, carry: 3.5 },
  works: { take: 'tools/hum-high-1', gain: 0.05, hums: 220, quiet: true, carry: 1.4 },
};

/** Heard no further off than this, and no more than this many at once. */
const REACH = 17;
const MOST = 6;
/** Hums are counted by themselves, or a home would drown out what makes a sound of its own. */
const MOST_HUMS = 5;
/** Seconds that a machine takes to settle on another note. */
const TUNES = 0.7;
/** With another room the whole home hums up, to so many times as loud, and settles down again. */
const SWELL = { by: 2.2, holds: 3, over: 9 } as const;
/** What is left of a hum beside a record, which is in some other key. */
const UNDER_TAPE = 0.2;
/** How it fades with distance, and metres round its middle that are all machine. */
const ROLLOFF = 1.5;
const GIRTH = 0.8;
/** What the room gives back of a machine right beside them. */
const ANSWERED = 0.8;

/** How fast its recording has to go for the nearest of these notes. */
export function paceOf({ speed = 1, hums }: Loop, notes: readonly number[] = []): number {
  if (!hums) return speed;
  const own = hums * speed;
  const apart = (note: number) => Math.abs(Math.log(note / own));
  const [first = own, ...others] = notes;
  return others.reduce((best, note) => (apart(note) < apart(best) ? note : best), first) / hums;
}

/** What stands between a machine and the ear. */
export interface Between extends Required<Pick<Passage, 'follow' | 'leave' | 'reply' | 'share'>> {
  lead: NonNullable<Passage['lead']>;
  /** How far up a sound from there still carries, or null with nothing in between. */
  muffle(position: Vec3, led?: Led): number | null;
}

interface Running {
  readonly source: AudioBufferSourceNode;
  readonly wall: BiquadFilterNode;
  readonly gain: GainNode;
  readonly point: Point;
  readonly loop: Loop;
  readonly led: Led | undefined;
  /** What the room gives back of it. */
  readonly reply: GainNode | null;
  /** A hair beside its note, as no two machines are quite alike. */
  readonly beside: number;
  pace: number;
}

/**
 * Every machine the explorer has built can be heard from where it stands. A home with no power is
 * a silent one, so the first thing anybody notices about a failure is what has stopped.
 */
export class MachineVoices implements GameSystem, SoundLayer {
  readonly id = 'machine-voices';
  readonly order = SYSTEM_ORDER.audio + 2;
  private context: AudioContext | null = null;
  private field: Field | null = null;
  private caption: (text: string) => void = () => undefined;
  private services: Pick<GameServices, 'render' | 'clock' | 'audio'> | null = null;
  private library: Library | null = null;
  private readonly running = new Map<string, Running>();
  private readonly named = new Set<string>();
  private readonly off: Unsubscribe[] = [];
  private readonly ear: [number, number, number] = [0, 0, 0];
  private lookIn = 0;
  private hushed = false;
  /** How many rooms each home had when it was last heard, and when that changed. */
  private readonly rooms = new Map<number, { count: number; since: number }>();
  private taped = 0;
  /** The player's own songs, which go on for as long as they like. */
  private own = false;

  constructor(
    private readonly machines: () => readonly Machine[],
    private readonly between: Between,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('engine:paused', ({ paused }) => {
        this.hushed = paused;
        this.lookIn = 0;
        if (paused) for (const [key] of this.running) this.stop(key, 0.4);
      }),
      services.bus.on('save:loaded', () => {
        for (const [key] of this.running) this.stop(key, 0.1);
        this.rooms.clear();
        this.taped = 0;
      }),
      services.bus.on('music:own', ({ playing }) => {
        this.own = playing;
      }),
      services.bus.on('audio:cue', ({ cue }) => {
        if (cue.startsWith('tape_')) this.taped = cue === 'tape_stop' ? 0 : TAPE;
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
        for (const [key] of this.running) this.stop(key, 0);
        this.context = this.field = this.library = null;
      },
      { once: true },
    );
  }

  private start(
    ctx: AudioContext,
    field: Field,
    buffer: AudioBuffer,
    loop: Loop,
    { position, notes }: Machine,
  ): Running {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const pace = paceOf(loop, notes);
    const beside = loop.hums ? 1 + 0.003 * (Math.random() - 0.5) : 1;
    source.playbackRate.value = pace * beside;
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = 20000;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const point = field.point();
    point.refDistance = loop.carry;
    point.rolloffFactor = ROLLOFF;
    source.connect(wall).connect(gain);
    const { between } = this;
    const led = between.lead(position, { carry: loop.carry, rolloff: ROLLOFF, girth: GIRTH });
    let heard: AudioNode = gain;
    if (led) {
      const [dull, soft] = led.connect(ctx);
      gain.connect(dull);
      soft.connect(point.input);
      between.follow(led, point);
      heard = dull;
    } else gain.connect(point.input);
    const reply = between.reply(heard);
    // Two of a kind side by side must not move together.
    source.start(0, Math.random() * buffer.duration);
    return { source, wall, gain, point, loop, led, reply, beside, pace };
  }

  private stop(key: string, fade: number): void {
    const voice = this.running.get(key);
    const { context: ctx } = this;
    if (!voice || !ctx) return;
    this.running.delete(key);
    const { source, gain, point, led, reply } = voice;
    gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
    source.onended = () => {
      point.drop();
      reply?.disconnect();
      if (led) this.between.leave(led);
    };
    source.stop(ctx.currentTime + fade);
  }

  /** How much louder than usual a home hums because it has just grown, or lost a room. */
  private swell({ home }: Machine, now: number): number {
    if (!home) return 1;
    const known = this.rooms.get(home.id);
    if (!known) this.rooms.set(home.id, { count: home.rooms, since: -Infinity });
    else if (known.count !== home.rooms) {
      this.rooms.set(home.id, { count: home.rooms, since: now });
      this.caption('The hum of the rooms settles on a new chord.');
    }
    const since = now - (this.rooms.get(home.id)?.since ?? -Infinity);
    const left = Math.max(0, Math.min(1, (SWELL.over - since) / (SWELL.over - SWELL.holds)));
    return 1 + (SWELL.by - 1) * left;
  }

  update(dt: number): void {
    const { services, context: ctx, field, ear } = this;
    if (!services || !ctx || !field || this.hushed || services.clock.paused) return;
    if (ctx.state !== 'running') return;
    const { camera } = services.render;
    camera.position.toArray(ear);
    this.taped = Math.max(0, this.taped - dt);
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = 0.3;
    let [hums, others] = [MOST_HUMS, MOST];
    const near = this.machines()
      .map((machine) => {
        const [x, y, z] = machine.position;
        return { machine, away: Math.hypot(x - ear[0], y - ear[1], z - ear[2]) };
      })
      .filter(
        ({ machine, away }) =>
          away < REACH && machine.level > 0.03 && Object.hasOwn(loops, machine.kind),
      )
      .sort((a, b) => a.away - b.away)
      .filter(({ machine }) => (loops[machine.kind]?.quiet ? hums-- : others--) > 0);
    for (const [key] of this.running)
      // Power failing takes a moment to run down. So does walking out of earshot.
      if (!near.some(({ machine }) => machine.key === key)) this.stop(key, 1.2);
    for (const { machine, away } of near) {
      const loop = loops[machine.kind];
      if (!loop) continue;
      let voice = this.running.get(machine.key);
      if (!voice) {
        // It is sent for the first time that anybody is near one, and looked for again after that.
        const buffer = this.library?.get(loop.take);
        if (!buffer) continue;
        voice = this.start(ctx, field, buffer, loop, machine);
        this.running.set(machine.key, voice);
      }
      const now = ctx.currentTime;
      const pace = paceOf(loop, machine.notes);
      if (pace !== voice.pace) {
        voice.pace = pace;
        voice.source.playbackRate.setTargetAtTime(pace * voice.beside, now, TUNES);
      }
      voice.led?.move(machine.position);
      if (voice.led?.plain ?? true) voice.point.place([...machine.position]);
      // It fades to nothing before the edge of its reach, so it never starts out of the air.
      const edge = Math.min(1, (REACH - away) / 5);
      // A high hum carries more than a low one that is as strong.
      const behind = loop.quiet
        ? (this.swell(machine, now) * (this.taped || this.own ? UNDER_TAPE : 1)) /
          Math.sqrt(voice.pace)
        : 1;
      voice.gain.gain.setTargetAtTime(
        loop.gain * Math.min(1, 0.35 + 0.65 * machine.level) * edge * behind,
        now,
        0.35,
      );
      voice.reply?.gain.setTargetAtTime(ANSWERED * this.between.share(away, loop.carry), now, 0.35);
      const cutoff = this.between.muffle(machine.position, voice.led);
      voice.wall.frequency.setTargetAtTime(cutoff ?? 20000, now, 0.12);
      if (
        loop.caption &&
        away < 4 &&
        cutoff === null &&
        (voice.led?.plain ?? true) &&
        !this.named.has(machine.kind)
      ) {
        this.named.add(machine.kind);
        this.caption(loop.caption);
      }
    }
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
