import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Rendering, TAU, hit, noise, ring, type FieldSound } from './field-sounds';
import type { SoundLayer } from './layer';

/** Something at home that runs, wherever it stands. */
export interface Machine {
  readonly key: string;
  /** Its shape. One without a voice here is simply silent. */
  readonly kind: string;
  readonly position: Vec3;
  /** 0 when it is off, 1 when it works as hard as it can. */
  readonly level: number;
}

/** A sound that has no end. `seconds` is one time round. */
interface Loop extends Pick<FieldSound, 'seconds' | 'gain' | 'voice'> {
  readonly caption: string;
  /** Metres it is loud for. */
  readonly carry: number;
}

/** Slow enough to need few samples. Nothing here goes above ten kilohertz. */
const RATE = 24000;
/** Seconds of the start that are laid over the end, so that nobody hears the join. */
const LAP = 0.4;

/** Notes that fit a whole number of times into a loop, so they never click at the join. */
const whole = (frequency: number, seconds: number) => Math.round(frequency * seconds) / seconds;

const loops: Record<string, Loop> = {
  /** Hot rock and water in a pipe: a churn, and a valve that lets go every so often. */
  thermal: {
    seconds: 5,
    gain: 0.13,
    carry: 2.4,
    caption: 'A thermal tap churns.',
    voice: () => {
      const random = noise(1301);
      const pipe = ring(86, 30);
      const throat = ring(205, 60);
      const steam = ring(2600, 2200);
      return (t, dt) => {
        const work = random();
        const churn = 0.7 + 0.3 * Math.sin(TAU * 1.6 * t) * Math.sin(TAU * 0.4 * t);
        const knock = Math.abs(random()) < 9 * dt ? 1 : 0;
        const puff = Math.min(1, Math.max(0, t - 3.1) / 0.05) * hit(t, 3.1, 0.24);
        return (
          pipe(work * churn, dt) * 3.4 +
          throat(knock, dt) * 24 +
          steam(work * puff, dt) * 0.8 +
          Math.sin(TAU * 43 * t) * 0.16
        );
      };
    },
  },
  /** Panels in the light: a thin inverter note, and a small motor following the sun. */
  solar: {
    seconds: 6,
    gain: 0.035,
    carry: 1.4,
    caption: 'Solar panels sing faintly.',
    voice: () => {
      const random = noise(1311);
      const gear = ring(1500, 240);
      return (t, dt) => {
        const step = (t % 3) - 1.2;
        const turn = step > 0 && step < 0.34 ? Math.max(0, Math.sin(TAU * 26 * t)) ** 6 : 0;
        return (
          Math.sin(TAU * 1800 * t) * 0.16 * (0.7 + 0.3 * Math.sin(TAU * t * 0.5)) +
          Math.sin(TAU * 100 * t) * 0.3 +
          Math.sin(TAU * 200 * t) * 0.16 +
          gear(random() * turn, dt) * 3
        );
      };
    },
  },
  /** Cells under load. The relay in it closes about twice in eight seconds. */
  battery: {
    seconds: 4,
    gain: 0.05,
    carry: 1.2,
    caption: 'A battery bank hums.',
    voice: () => {
      const random = noise(1321);
      const relay = ring(1240, 150);
      return (t, dt) =>
        Math.sin(TAU * 100 * t) * 0.5 +
        Math.sin(TAU * 200 * t + 0.4 * Math.sin(TAU * 0.25 * t)) * 0.24 +
        Math.sin(TAU * 300 * t) * 0.12 +
        relay(random() * (hit(t, 1.7, 0.004) + 0.6 * hit(t, 1.76, 0.004)), dt) * 7;
    },
  },
  /** A bench waiting for work: one small fan, and a head that keeps finding its place. */
  fabricator: {
    seconds: 5,
    gain: 0.05,
    carry: 1.2,
    caption: 'The fabricator ticks over.',
    voice: () => {
      const random = noise(1331);
      const fan = ring(430, 260);
      const servo = whole(620, 5);
      return (t, dt) => {
        const seek = Math.sin(Math.min(1, Math.max(0, (t - 2.6) / 0.42)) * Math.PI) ** 2;
        return (
          fan(random(), dt) * 1.1 +
          Math.sin(TAU * 118 * t) * 0.2 +
          Math.sin(TAU * 236 * t) * 0.1 +
          Math.sin(TAU * servo * t + 5 * seek) * seek * 0.16
        );
      };
    },
  },
  /** Water finding its way down through roots under a warm lamp. */
  planter: {
    seconds: 7,
    gain: 0.06,
    carry: 1.1,
    caption: 'Water trickles through a planter.',
    voice: () => {
      const random = noise(1341);
      const trickle = ring(1350, 700);
      let phase = 0;
      let pitch = 900;
      let level = 0;
      return (t, dt) => {
        if (Math.abs(random()) < 5.5 * dt) {
          level = 0.3 + 0.7 * Math.abs(random());
          pitch = 620 + 900 * Math.abs(random());
        }
        level *= Math.exp(-dt / 0.03);
        pitch *= 1 + 3.5 * dt;
        phase += TAU * pitch * dt;
        const run = 0.6 + 0.4 * Math.sin((TAU * 2 * t) / 7) * Math.sin((TAU * 5 * t) / 7);
        return (
          trickle(random() * run, dt) * 0.55 +
          Math.sin(phase) * level * 0.6 +
          Math.sin(TAU * 100 * t) * 0.07
        );
      };
    },
  },
  /** Three slow blades, each with its own rush of air or water, and the shaft that carries them. */
  turbine: {
    seconds: 6,
    gain: 0.08,
    carry: 2,
    caption: 'A turbine turns over.',
    voice: () => {
      const random = noise(1391);
      const sweep = ring(380, 300);
      const shaft = ring(92, 24);
      return (t, dt) => {
        const work = random();
        const blade = (0.5 + 0.5 * Math.sin(TAU * 1.5 * t)) ** 3;
        return (
          sweep(work * (0.12 + 0.88 * blade), dt) * 1.5 +
          shaft(work, dt) * 1.8 +
          Math.sin(TAU * 74 * t) * 0.12 * (0.7 + 0.3 * blade)
        );
      };
    },
  },
  /** Coils with nothing touching them. */
  cradle: {
    seconds: 4,
    gain: 0.05,
    carry: 1.6,
    caption: 'A charging cradle throbs.',
    voice: () => (t) => {
      const throb = 0.6 + 0.4 * Math.sin(TAU * 0.75 * t);
      return (
        (Math.sin(TAU * 147 * t) * 0.4 +
          Math.sin(TAU * 220.5 * t) * 0.24 +
          Math.sin(TAU * 441 * t) * 0.07) *
        throb
      );
    },
  },
  /** Air stones at the bottom of a glass box. */
  tank: {
    seconds: 5,
    gain: 0.07,
    carry: 1.2,
    caption: 'A tank of water bubbles.',
    voice: () => {
      const random = noise(1351);
      const wash = ring(640, 520);
      const bubbles = Array.from({ length: 5 }, () => ({ phase: 0, pitch: 400, level: 0 }));
      return (t, dt) => {
        let sum = 0;
        for (const bubble of bubbles) {
          if (bubble.level < 0.03 && Math.abs(random()) < 9 * dt) {
            bubble.level = 0.3 + 0.7 * Math.abs(random());
            bubble.pitch = 340 + 760 * Math.abs(random());
          }
          bubble.level *= Math.exp(-dt / 0.03);
          bubble.pitch *= 1 + 2.6 * dt;
          bubble.phase += TAU * bubble.pitch * dt;
          sum += Math.sin(bubble.phase) * bubble.level;
        }
        return sum * 0.5 + wash(random(), dt) * 0.4 + Math.sin(TAU * 50 * t) * 0.12;
      };
    },
  },
  /** The ballast of a big lamp. */
  floodlight: {
    seconds: 4,
    gain: 0.035,
    carry: 1.3,
    caption: 'A floodlight buzzes.',
    voice: () => {
      const random = noise(1361);
      const arc = ring(3200, 900);
      return (t, dt) => {
        const mains = Math.abs(Math.sin(TAU * 50 * t));
        return (
          (mains ** 6 - 0.3) * 0.4 +
          Math.sin(TAU * 100 * t) * 0.26 +
          arc(random() * mains ** 4, dt) * 0.7
        );
      };
    },
  },
  /** Pumps holding the sea out of a collar. */
  dock: {
    seconds: 6,
    gain: 0.07,
    carry: 1.8,
    caption: 'Dock pumps breathe in and out.',
    voice: () => {
      const random = noise(1371);
      const bellows = ring(310, 230);
      const casing = ring(96, 26);
      return (t, dt) => {
        const work = random();
        const breath = Math.sin((TAU * t) / 3);
        const flow = Math.max(0, breath) ** 1.4 + 0.45 * Math.max(0, -breath) ** 1.4;
        return (
          bellows(work * flow, dt) * 1.4 +
          casing(work * (0.3 + 0.7 * flow), dt) * 3 +
          Math.sin(TAU * 58 * t) * 0.16
        );
      };
    },
  },
  /** The landing craft with its engines cold: heaters, a pump, and instruments talking quietly. */
  craft: {
    seconds: 8,
    gain: 0.06,
    carry: 1.7,
    caption: 'The craft hums to itself.',
    voice: () => {
      const random = noise(1381);
      const air = ring(270, 190);
      const tick = ring(2100, 260);
      return (t, dt) => {
        const chirp = hit(t, 5.2, 0.05) + 0.7 * hit(t, 5.34, 0.05);
        return (
          air(random(), dt) * 1.2 +
          Math.sin(TAU * 60 * t) * 0.34 * (0.8 + 0.2 * Math.sin(TAU * 0.25 * t)) +
          Math.sin(TAU * 120 * t) * 0.12 +
          Math.sin(TAU * 988 * t) * chirp * 0.1 +
          tick(random() * (hit(t, 1.1, 0.003) + hit(t, 3.1, 0.003)), dt) * 3
        );
      };
    },
  },
};

const { planter } = loops;
// A garden is watered the way a planter is.
if (planter) loops['garden'] = { ...planter, caption: 'Water trickles through a garden.' };

/** Lay the overlap back over the start, at equal power. */
function join(samples: Float32Array, rate: number): Float32Array<ArrayBuffer> {
  const lap = Math.floor(LAP * rate);
  const length = samples.length - lap;
  const joined = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const own = samples[i] ?? 0;
    if (i >= lap) {
      joined[i] = own;
      continue;
    }
    const share = i / lap;
    joined[i] = own * Math.sqrt(share) + (samples[length + i] ?? 0) * Math.sqrt(1 - share);
  }
  return joined;
}

/** Heard no further off than this, and no more than this many at once. */
const REACH = 17;
const MOST = 6;

interface Running {
  readonly source: AudioBufferSourceNode;
  readonly wall: BiquadFilterNode;
  readonly gain: GainNode;
  readonly panner: PannerNode;
  readonly loop: Loop;
}

/**
 * Every machine the explorer has built can be heard from where it stands. A home with no power is
 * a silent one, so the first thing anybody notices about a failure is what has stopped.
 */
export class MachineVoices implements GameSystem, SoundLayer {
  readonly id = 'machine-voices';
  readonly order = SYSTEM_ORDER.audio + 2;
  private context: AudioContext | null = null;
  private output: AudioNode | null = null;
  private caption: (text: string) => void = () => undefined;
  private services: Pick<GameServices, 'render' | 'clock' | 'audio'> | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly renderings = new Map<string, Rendering>();
  private readonly running = new Map<string, Running>();
  private readonly named = new Set<string>();
  private readonly off: Unsubscribe[] = [];
  private readonly ear: [number, number, number] = [0, 0, 0];
  private lookIn = 0;
  private hushed = false;

  constructor(
    private readonly machines: () => readonly Machine[],
    /** How far up a sound from there still carries, or null with nothing in between. */
    private readonly muffle: (position: Vec3) => number | null,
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
    output: AudioNode,
    signal: AbortSignal,
    caption: (text: string) => void,
  ): void {
    this.context = context;
    this.output = output;
    this.caption = caption;
    signal.addEventListener(
      'abort',
      () => {
        for (const [key] of this.running) this.stop(key, 0);
        this.context = this.output = null;
        this.buffers.clear();
        this.renderings.clear();
      },
      { once: true },
    );
  }

  /** The loop for one kind of machine, worked out over as many frames as it needs. */
  private prepare(ctx: AudioContext, kind: string, loop: Loop): AudioBuffer | null {
    const ready = this.buffers.get(kind);
    if (ready) return ready;
    const { seconds, gain, voice } = loop;
    const rendering =
      this.renderings.get(kind) ?? new Rendering({ seconds: seconds + LAP, gain, voice }, RATE);
    this.renderings.set(kind, rendering);
    const until = performance.now() + 2;
    if (!rendering.work(() => performance.now() >= until)) return null;
    const samples = join(rendering.samples, RATE);
    const buffer = ctx.createBuffer(1, samples.length, RATE);
    buffer.copyToChannel(samples, 0);
    this.buffers.set(kind, buffer);
    this.renderings.delete(kind);
    return buffer;
  }

  private start(ctx: AudioContext, output: AudioNode, buffer: AudioBuffer, loop: Loop): Running {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const wall = ctx.createBiquadFilter();
    wall.type = 'lowpass';
    wall.frequency.value = 20000;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const panner = ctx.createPanner();
    panner.refDistance = loop.carry;
    panner.rolloffFactor = 1.5;
    source.connect(wall).connect(gain).connect(panner).connect(output);
    // Two of a kind side by side must not move together.
    source.start(0, Math.random() * loop.seconds);
    return { source, wall, gain, panner, loop };
  }

  private stop(key: string, fade: number): void {
    const voice = this.running.get(key);
    const { context: ctx } = this;
    if (!voice || !ctx) return;
    this.running.delete(key);
    const { source, gain, panner } = voice;
    gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
    source.onended = () => {
      panner.disconnect();
    };
    source.stop(ctx.currentTime + fade);
  }

  update(dt: number): void {
    const { services, context: ctx, output, ear } = this;
    if (!services || !ctx || !output || this.hushed || services.clock.paused) return;
    if (ctx.state !== 'running') return;
    const { camera } = services.render;
    camera.position.toArray(ear);
    if (this.running.size) {
      const { x, y, z, w } = camera.quaternion;
      services.audio.setListener(ear, [
        -2 * (x * z + w * y),
        -2 * (y * z - w * x),
        -(1 - 2 * (x * x + y * y)),
      ]);
    }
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
        const buffer = this.prepare(ctx, machine.kind, loop);
        if (!buffer) {
          // Carry on with it next frame.
          this.lookIn = 0;
          return;
        }
        voice = this.start(ctx, output, buffer, loop);
        this.running.set(machine.key, voice);
      }
      const now = ctx.currentTime;
      const [x, y, z] = machine.position;
      voice.panner.positionX.value = x;
      voice.panner.positionY.value = y;
      voice.panner.positionZ.value = z;
      // It fades to nothing before the edge of its reach, so it never starts out of the air.
      const edge = Math.min(1, (REACH - away) / 5);
      voice.gain.gain.setTargetAtTime(
        loop.gain * Math.min(1, 0.35 + 0.65 * machine.level) * edge,
        now,
        0.35,
      );
      const cutoff = this.muffle(machine.position);
      voice.wall.frequency.setTargetAtTime(cutoff ?? 20000, now, 0.12);
      if (away < 4 && cutoff === null && !this.named.has(machine.kind)) {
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

/** For checks: every kind of machine with a voice, as sounds. */
export const machineLoops: ReadonlyMap<string, FieldSound> = new Map(Object.entries(loops));
