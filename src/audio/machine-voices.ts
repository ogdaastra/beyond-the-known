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

/** Something at home that runs, wherever it stands. */
export interface Machine {
  readonly key: string;
  /** Its shape. One without a voice here is simply silent. */
  readonly kind: string;
  readonly position: Vec3;
  /** 0 when it is off, 1 when it works as hard as it can. */
  readonly level: number;
}

/** A recording that goes round and round. */
interface Loop {
  /** Its name in the library. */
  readonly take: string;
  readonly gain: number;
  /** Something of the same kind but larger is slower, and lower. */
  readonly speed?: number;
  readonly caption: string;
  /** Metres it is loud for. */
  readonly carry: number;
}

const trickle = { take: 'tools/planter-1', gain: 0.18, carry: 1.1 };
export const loops: Readonly<Record<string, Loop>> = {
  thermal: { take: 'tools/thermal-1', gain: 0.13, carry: 2.4, caption: 'A thermal tap churns.' },
  solar: { take: 'tools/solar-1', gain: 0.02, carry: 1.4, caption: 'Solar panels sing faintly.' },
  battery: { take: 'tools/battery-1', gain: 0.034, carry: 1.2, caption: 'A battery bank hums.' },
  fabricator: {
    ...{ take: 'tools/fabricator-1', gain: 0.11, carry: 1.2 },
    caption: 'The bodger ticks over.',
  },
  planter: { ...trickle, caption: 'Water trickles through a planter.' },
  // A garden is watered the way a planter is.
  garden: { ...trickle, caption: 'Water trickles through a garden.' },
  turbine: { take: 'tools/turbine-1', gain: 0.077, carry: 2, caption: 'A turbine turns over.' },
  // The same coils as in a lamp, but far larger.
  cradle: {
    ...{ take: 'tools/solar-1', gain: 0.045, speed: 0.45, carry: 1.6 },
    caption: 'A charging cradle throbs.',
  },
  tank: { take: 'tools/tank-1', gain: 0.052, carry: 1.2, caption: 'A tank of water bubbles.' },
  floodlight: {
    take: 'tools/floodlight-1',
    gain: 0.014,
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
};

/** Heard no further off than this, and no more than this many at once. */
const REACH = 17;
const MOST = 6;
/** How it fades with distance, and metres round its middle that are all machine. */
const ROLLOFF = 1.5;
const GIRTH = 0.8;
/** What the room gives back of a machine right beside them. */
const ANSWERED = 0.8;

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
  readonly panner: PannerNode;
  readonly loop: Loop;
  readonly led: Led | undefined;
  /** What the room gives back of it. */
  readonly reply: GainNode | null;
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
    position: Vec3,
  ): Running {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = loop.speed ?? 1;
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = 20000;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const panner = field.point();
    panner.refDistance = loop.carry;
    panner.rolloffFactor = ROLLOFF;
    source.connect(wall).connect(gain);
    const { between } = this;
    const led = between.lead(position, { carry: loop.carry, rolloff: ROLLOFF, girth: GIRTH });
    let heard: AudioNode = gain;
    if (led) {
      const [dull, soft] = led.connect(ctx);
      gain.connect(dull);
      soft.connect(panner);
      between.follow(led, panner);
      heard = dull;
    } else gain.connect(panner);
    const reply = between.reply(heard);
    // Two of a kind side by side must not move together.
    source.start(0, Math.random() * buffer.duration);
    return { source, wall, gain, panner, loop, led, reply };
  }

  private stop(key: string, fade: number): void {
    const voice = this.running.get(key);
    const { context: ctx } = this;
    if (!voice || !ctx) return;
    this.running.delete(key);
    const { source, gain, panner, led, reply } = voice;
    gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
    source.onended = () => {
      panner.disconnect();
      reply?.disconnect();
      if (led) this.between.leave(led);
    };
    source.stop(ctx.currentTime + fade);
  }

  update(dt: number): void {
    const { services, context: ctx, field, ear } = this;
    if (!services || !ctx || !field || this.hushed || services.clock.paused) return;
    if (ctx.state !== 'running') return;
    const { camera } = services.render;
    camera.position.toArray(ear);
    this.lookIn -= dt;
    if (this.lookIn > 0) return;
    this.lookIn = 0.3;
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
      .slice(0, MOST);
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
        voice = this.start(ctx, field, buffer, loop, machine.position);
        this.running.set(machine.key, voice);
      }
      const now = ctx.currentTime;
      voice.led?.move(machine.position);
      if (voice.led?.plain ?? true) {
        const [x, y, z] = machine.position;
        voice.panner.positionX.value = x;
        voice.panner.positionY.value = y;
        voice.panner.positionZ.value = z;
      }
      // It fades to nothing before the edge of its reach, so it never starts out of the air.
      const edge = Math.min(1, (REACH - away) / 5);
      voice.gain.gain.setTargetAtTime(
        loop.gain * Math.min(1, 0.35 + 0.65 * machine.level) * edge,
        now,
        0.35,
      );
      voice.reply?.gain.setTargetAtTime(ANSWERED * this.between.share(away, loop.carry), now, 0.35);
      const cutoff = this.between.muffle(machine.position, voice.led);
      voice.wall.frequency.setTargetAtTime(cutoff ?? 20000, now, 0.12);
      if (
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
