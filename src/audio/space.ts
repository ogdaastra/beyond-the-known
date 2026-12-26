import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Corners, type Led, type Manner } from './corners';
import { noise } from './field-sounds';
import type { Field } from './field';
import type { Passage, SoundLayer } from './layer';
import type { Library } from './library';
import { allRound, Walls } from './walls';

/** Where a sound is heard. `open` gives nothing back. */
export type Place =
  'open' | 'gully' | 'stone' | 'hall' | 'room' | 'cabin' | 'water' | 'flooded' | 'cavern' | 'deeps';

interface Echo {
  /** How long it takes to die away. */
  readonly seconds: number;
  /** Seconds until the nearest wall answers. */
  readonly wall: number;
  /** 0 keeps every edge. Towards 1 only the low part comes back. */
  readonly dull: number;
  readonly level: number;
}
const echoes: Record<Exclude<Place, 'open'>, Echo> = {
  gully: { seconds: 0.9, wall: 0.052, dull: 0.72, level: 0.3 },
  stone: { seconds: 1.7, wall: 0.019, dull: 0.6, level: 0.62 },
  hall: { seconds: 4.2, wall: 0.17, dull: 0.8, level: 0.5 },
  room: { seconds: 0.42, wall: 0.006, dull: 0.45, level: 0.5 },
  cabin: { seconds: 0.16, wall: 0.003, dull: 0.7, level: 0.55 },
  water: { seconds: 1.3, wall: 0.012, dull: 0.93, level: 0.5 },
  flooded: { seconds: 2.6, wall: 0.024, dull: 0.9, level: 0.85 },
  cavern: { seconds: 4.4, wall: 0.045, dull: 0.84, level: 1 },
  deeps: { seconds: 5.4, wall: 0.13, dull: 0.9, level: 0.9 },
};

/** Two sides of one room, made from noise. Each ear gets its own, so it has some width. */
function answer(context: BaseAudioContext, { seconds, wall, dull }: Echo): AudioBuffer {
  const { sampleRate } = context;
  const length = Math.max(1, Math.floor(sampleRate * (seconds + wall)));
  const buffer = context.createBuffer(2, length, sampleRate);
  for (const side of [0, 1]) {
    const random = noise(1201 + side * 7);
    const samples = buffer.getChannelData(side);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate - wall;
      if (t < 0) continue;
      // The echo loses its edge as it goes round.
      const soft = Math.min(0.985, dull + (1 - dull) * 0.6 * (t / seconds));
      last = last * soft + random() * (1 - soft);
      samples[i] = last * Math.exp((-6 * t) / seconds) * Math.min(1, t / 0.004);
    }
    // A few plain reflections in front of the wash, off no two walls at the same moment.
    for (const [n, level] of [0.5, 0.36, 0.27, 0.19].entries()) {
      const at = Math.floor(sampleRate * wall * (1 + n * 0.73 + side * 0.21));
      if (at < length) samples[at] = (samples[at] ?? 0) + level * (1 - dull);
    }
  }
  return buffer;
}

/** Metres looked for rock overhead, and to each side. */
const ROOF = 15;
const SIDE = 11;
const CAVE = 24;
/** Metres within which distance takes nothing from a sound, and the hertz that always come through. */
const CLEAR = 22;
const DIM = 2600;
/** Seconds between two looks for the nearest rock, one side at a time. */
const LOOK = 0.07;
const solid = ['static', 'terrain'] as const;
/** What a sound has to go round. Plants and loose stones are too small for that. */
const stout = ['built', 'terrain'] as const;
const rock = ['terrain'] as const;
const sides: readonly Vec3[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

export interface Enclosures {
  /** A name for the closed space this point is in, or null in the open. */
  within(position: Vec3): string | null;
  /** Rock is all round this point, but so far off that it answers late. */
  vast?(position: Vec3): boolean;
  /** The player is at the controls of something with a hull round it. */
  aboard(): boolean;
  /** The doorways on the way from one place to another through closed spaces, open or shut. */
  doors?(from: Vec3, to: Vec3): readonly Vec3[];
}

/**
 * Makes inside, outside and under water three different places to the ear. Rooms, rock and water
 * each give a sound back in their own way, and anything on the far side of a wall or of the
 * surface comes through dull. What has a way round comes that way.
 */
export class Space implements GameSystem, SoundLayer, Passage {
  readonly bus = 'near';
  readonly id = 'space';
  readonly order = SYSTEM_ORDER.audio + 1;
  place: Place = 'open';
  /** The space the explorer is in, by name. */
  private room: string | null = null;
  private wet = false;
  private context: AudioContext | null = null;
  private send: GainNode | null = null;
  private slots: { readonly echo: ConvolverNode; readonly gain: GainNode }[] = [];
  private walls: Walls | null = null;
  private wallIn = 0;
  private live = 0;
  private services: Pick<GameServices, 'world' | 'physics' | 'render' | 'clock'> | null = null;
  private readonly buffers = new Map<Place, AudioBuffer>();
  private readonly ear: [number, number, number] = [0, 0, 0];
  private sampleIn = 0;
  private seen: Place = 'open';
  /** They have just gone through a door or a surface, so the next look is the right one. */
  private crossed = true;
  private readonly off: Unsubscribe[] = [];
  private corners: Corners | null = null;

  constructor(private readonly enclosures: Enclosures) {}

  init(services: GameServices): void {
    this.services = services;
    const { physics, world } = services;
    const sight = (groups: typeof stout | typeof rock) => (from: Vec3, to: Vec3) => {
      const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
      const far = Math.hypot(dx, dy, dz);
      if (far < 1e-4) return Infinity;
      const way: Vec3 = [dx / far, dy / far, dz / far];
      return physics.raycast(from, way, far, groups)?.distance ?? Infinity;
    };
    this.corners = new Corners({
      floor: (x, z, below) => world.heightAt(x, z, below),
      sight: sight(stout),
      rock: sight(rock),
      between: (source) => {
        if (this.enclosures.aboard()) return 'skin';
        if (world.sampleWater(source).submerged !== this.wet) return 'skin';
        return this.room || this.enclosures.within(source) ? 'wall' : null;
      },
      doors: (from, to) => this.enclosures.doors?.(from, to) ?? [],
    });
    const soon = () => {
      this.sampleIn = 0;
      this.crossed = true;
    };
    this.off.push(
      services.bus.on('player:medium-changed', soon),
      services.bus.on('shelter:changed', soon),
      services.bus.on('save:loaded', () => {
        this.corners?.clear();
        soon();
      }),
    );
  }

  connect(
    context: AudioContext,
    _output: AudioNode,
    signal: AbortSignal,
    _caption: (text: string) => void,
    _library: Library,
    field: Field,
  ): void {
    this.context = context;
    this.walls = new Walls(context, field);
    const output = allRound(context, field);
    const send = context.createGain();
    this.send = send;
    this.slots = [0, 1].map(() => {
      const echo = context.createConvolver();
      const gain = context.createGain();
      gain.gain.value = 0;
      send.connect(echo).connect(gain).connect(output);
      return { echo, gain };
    });
    this.show(this.place);
    signal.addEventListener(
      'abort',
      () => {
        send.disconnect();
        for (const { echo, gain } of this.slots) {
          echo.disconnect();
          gain.disconnect();
        }
        this.slots = [];
        this.send = this.context = this.walls = null;
        this.buffers.clear();
      },
      { once: true },
    );
  }

  /** Cross over to another room. The old one is still dying away as the new one opens. */
  private show(place: Place): void {
    this.place = place;
    const { context: ctx, slots } = this;
    if (!ctx) return;
    const now = ctx.currentTime;
    this.live = 1 - this.live;
    for (const [i, { echo, gain }] of slots.entries()) {
      if (i !== this.live || place === 'open') {
        gain.gain.setTargetAtTime(0, now, 0.16);
        continue;
      }
      let buffer = this.buffers.get(place);
      if (!buffer) {
        buffer = answer(ctx, echoes[place]);
        this.buffers.set(place, buffer);
      }
      echo.buffer = buffer;
      gain.gain.setTargetAtTime(echoes[place].level, now, 0.1);
    }
  }

  /** How far up a sound from there is still heard, in hertz, or null when nothing is between. */
  muffle(position: Vec3, led?: Led): number | null {
    const { services, ear } = this;
    if (!services) return null;
    const away = Math.hypot(position[0] - ear[0], position[1] - ear[1], position[2] - ear[2]);
    // The hull's own sounds are made right here. Everything else has to come through it.
    if (this.enclosures.aboard()) return away > 4 ? 950 : null;
    if (services.world.sampleWater(position).submerged !== this.wet) return 420;
    if (this.enclosures.within(position) === this.room) return null;
    // Through an open door it comes round the corner, and not through the wall.
    return led && !led.walled ? null : 560;
  }

  /** A wall takes the top off a sound, and so does a long way. */
  private dulled(position: Vec3, led?: Led): number | null {
    const { ear } = this;
    const away = Math.hypot(position[0] - ear[0], position[1] - ear[1], position[2] - ear[2]);
    const through = this.muffle(position, led);
    if (away < CLEAR) return through;
    const air = Math.max(DIM, 20000 * Math.exp((CLEAR - away) / 90));
    return Math.min(through ?? Infinity, air);
  }

  private get under(): boolean {
    return this.closed && !this.room;
  }

  lead(position: Vec3, manner: Manner): Led | undefined {
    return this.corners?.find(position, manner, this.ear, this.under);
  }

  follow(led: Led, panner: PannerNode): void {
    led.place(panner, this.ear);
    this.corners?.follow(led);
  }

  leave(led: Led): void {
    this.corners?.leave(led);
  }

  pass(source: AudioNode, position?: Vec3, carry = 1, answer = 1, led?: Led): AudioNode {
    const { context: ctx, send, ear } = this;
    if (!ctx || !send) return source;
    let heard = source;
    const cutoff = position ? this.dulled(position, led) : null;
    if (cutoff !== null) {
      const wall = ctx.createBiquadFilter();
      wall.type = 'lowpass';
      wall.frequency.value = cutoff;
      source.connect(wall);
      heard = wall;
    }
    const { place, walls } = this;
    if (!position) {
      if (walls) heard.connect(walls.input);
      if (place !== 'open') heard.connect(send);
      return heard;
    }
    // Rooms answer a sound beside them, not one that has already crossed a valley.
    const away = Math.hypot(position[0] - ear[0], position[1] - ear[1], position[2] - ear[2]);
    const share = ctx.createGain();
    share.gain.value = (0.8 * answer * carry) / Math.max(carry, away);
    const [dull, soft] = led?.connect(ctx) ?? [];
    if (dull) {
      heard.connect(dull);
      heard = dull;
    }
    heard.connect(share);
    if (walls) share.connect(walls.input);
    if (place !== 'open') share.connect(send);
    return soft ?? heard;
  }

  /** Rock over them, or all round. */
  get closed(): boolean {
    return ['stone', 'flooded', 'cavern', 'hall', 'deeps'].includes(this.place);
  }

  /** A cave, a ruin or a ledge, and not the sea or a room in it. */
  get underRock(): boolean {
    return this.place === 'stone';
  }

  private look({ world, physics }: Pick<GameServices, 'world' | 'physics'>): Place {
    const { ear } = this;
    this.wet = world.sampleWater(ear).submerged;
    if (this.enclosures.aboard()) {
      this.room = 'hull';
      return 'cabin';
    }
    this.room = this.enclosures.within(ear);
    if (this.room) return this.room === 'craft' ? 'cabin' : 'room';
    const walls = (reach: number) =>
      sides.reduce((sum, side) => sum + (physics.raycast(ear, side, reach, solid) ? 1 : 0), 0);
    if (physics.raycast(ear, [0, 1, 0], ROOF, solid)) {
      if (!this.wet) return 'stone';
      // Under a ledge there is still the whole sea to one side. In a cave there isn't.
      return walls(CAVE) > 2 ? 'cavern' : 'flooded';
    }
    if (this.enclosures.vast?.(ear)) return this.wet ? 'deeps' : 'hall';
    if (this.wet) return 'water';
    return walls(SIDE) > 2 ? 'gully' : 'open';
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    services.render.camera.position.toArray(this.ear);
    this.corners?.update(dt, this.context?.currentTime ?? 0, this.ear, this.under);
    this.wallIn -= dt;
    if (this.walls && this.wallIn <= 0) {
      this.wallIn = LOOK;
      if (this.room) this.walls.forget();
      else
        this.walls.look(
          (way, most) => services.physics.raycast(this.ear, way, most, solid)?.distance ?? null,
          this.wet,
        );
    }
    this.sampleIn -= dt;
    if (this.sampleIn > 0) return;
    this.sampleIn = 0.3;
    const place = this.look(services);
    // Twice running, so that one ledge overhead on the way past changes nothing.
    const sure = this.crossed || place === this.seen;
    this.crossed = false;
    this.seen = place;
    if (sure && place !== this.place) this.show(place);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = this.corners = null;
  }
}
