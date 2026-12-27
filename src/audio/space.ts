import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Corners, type Led, type Manner } from './corners';
import {
  EMPTIEST,
  FEELS,
  answer,
  distanceOf,
  distances,
  echoes,
  emptied,
  freePath,
  shareOf,
  sizeOf,
  sized,
  type Echo,
  type Place,
} from './answers';
import { dryness } from './closeness';
import type { Aim, Field } from './field';
import type { Passage, SoundLayer } from './layer';
import type { Library } from './library';
import type { Point } from './point';
import { allRound, Walls } from './walls';

/** Metres looked for rock overhead, and to each side. */
const ROOF = 15;
const SIDE = 11;
const CAVE = 24;
/** Metres within which distance takes nothing from a sound, and the hertz that always come through. */
const CLEAR = 12;
const DIM = 2600;
/** Metres in which the air takes most of the top off it. */
const AIR = 80;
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

/** What a room answers with at most. */
const GIVES = 0.8;
const OPEN_FADES = 1;
/** How wide the far side of the world is, where 1 is on both sides at once. */
const WIDE = 0.55;
/** Frames of a menu between two rooms that are made ahead. */
const AHEAD = 12;
/** Seconds after which nothing is left of a room that they went out of. */
const LEAVES = 1.6;

interface Room {
  readonly echo: ConvolverNode;
  readonly gain: GainNode;
  readonly level: number;
  /** When it has died away, once they are out of it. Infinity while they are in it, and when it is not joined up. */
  leaves: number;
}

export interface Enclosures {
  /** A name for the closed space this point is in, or null in the open. */
  within(position: Vec3): string | null;
  /** Rock is all round this point, but so far off that it answers late. */
  vast?(position: Vec3): boolean;
  /** The player is at the controls of something with a hull round it. */
  aboard(): boolean;
  /** The doorways on the way from one place to another through closed spaces, open or shut. */
  doors?(from: Vec3, to: Vec3): readonly Vec3[];
  /** How much of a cold layer lies over the ear and under a sound, from 0 to 1. */
  veil?(source: Vec3, ear: Vec3): number;
  /** How bare the room around a point is, from 0 for a furnished one to 1. */
  bare?(position: Vec3): number;
}

/**
 * Makes inside, outside and under water three different places to the ear. Rooms, rock and water each
 * give a sound back in their own way, and a large place for longer than a small one. The further off
 * something is, the more of it is that answer. Anything on the far side of a wall or of the surface
 * comes through dull, and what has a way round comes that way.
 */
export class Space implements GameSystem, SoundLayer, Passage {
  readonly bus = 'answer';
  readonly id = 'space';
  readonly order = SYSTEM_ORDER.audio + 1;
  place: Place = 'open';
  /** The space the explorer is in, by name. */
  private room: string | null = null;
  private wet = false;
  private context: AudioContext | null = null;
  private send: GainNode | null = null;
  /** One for each place that they have been in, by name and size. Only what is heard is joined up. */
  private readonly rooms = new Map<string, Room>();
  private live: Room | null = null;
  private output: AudioNode | null = null;
  /** What is far off in the open, and where that is heard from. */
  private readonly beyond = new Map<keyof typeof distances, Room>();
  private yonder: Aim | null = null;
  private aheadIn = AHEAD;
  private walls: Walls | null = null;
  private wallIn = 0;
  /** How many steps larger this place is than others of its kind. */
  size = 0;
  /** How empty this room is, in steps. */
  private empty = 0;
  private told = false;
  private caption: (text: string) => void = () => undefined;
  private services: Pick<GameServices, 'world' | 'physics' | 'render' | 'clock'> | null = null;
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
      veil: (source, ear) => this.enclosures.veil?.(source, ear) ?? 0,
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
    caption: (text: string) => void,
    _library: Library,
    field: Field,
  ): void {
    this.context = context;
    this.caption = caption;
    this.walls = new Walls(context, field);
    this.output = allRound(context, field);
    this.yonder = field.aim();
    this.send = context.createGain();
    this.show(this.place, this.size, this.empty);
    signal.addEventListener(
      'abort',
      () => {
        this.send?.disconnect();
        for (const { echo, gain } of [...this.rooms.values(), ...this.beyond.values()]) {
          echo.disconnect();
          gain.disconnect();
        }
        this.rooms.clear();
        this.beyond.clear();
        this.send = this.context = this.walls = this.live = this.output = this.yonder = null;
      },
      { once: true },
    );
  }

  /** Costs some milliseconds, so each is made once and kept. */
  private build(context: AudioContext, manner: Echo): Room {
    const echo = context.createConvolver();
    echo.buffer = answer(context, manner);
    const gain = context.createGain();
    gain.gain.value = 0;
    echo.connect(gain);
    return { echo, gain, level: manner.level, leaves: Infinity };
  }

  private roomFor(
    context: AudioContext,
    place: Exclude<Place, 'open'>,
    size: number,
    empty: number,
  ): Room {
    const key = `${place} ${String(size)} ${String(empty)}`;
    let room = this.rooms.get(key);
    if (!room) {
      room = this.build(context, sized(emptied(echoes[place], empty), size));
      this.rooms.set(key, room);
    }
    return room;
  }

  private beyondFor(context: AudioContext, kind: keyof typeof distances): Room {
    let room = this.beyond.get(kind);
    if (!room) {
      room = this.build(context, distances[kind]);
      room.gain.gain.value = room.level;
      if (this.yonder) room.gain.connect(this.yonder.input);
      this.beyond.set(kind, room);
    }
    return room;
  }

  /** While nothing moves, nobody sees a frame that is late. So the usual places are made then. */
  private makeAhead(context: AudioContext): void {
    this.aheadIn = AHEAD;
    for (const place of ['water', 'stone', 'room', 'cabin', 'cavern'] as const)
      if (!this.rooms.has(`${place} 0 0`)) return void this.roomFor(context, place, 0, 0);
    for (const kind of ['sea', 'land'] as const)
      if (!this.beyond.has(kind)) return void this.beyondFor(context, kind);
    for (let empty = EMPTIEST; empty > 0; empty--)
      if (!this.rooms.has(`room 0 ${String(empty)}`))
        return void this.roomFor(context, 'room', 0, empty);
  }

  /** Cross over to another room. The old one is still dying away as the new one opens. */
  private show(place: Place, size: number, empty: number): void {
    this.place = place;
    this.size = size;
    this.empty = empty;
    const { context: ctx, send, output, live } = this;
    if (!ctx || !send || !output) return;
    const now = ctx.currentTime;
    const next = place === 'open' ? null : this.roomFor(ctx, place, size, empty);
    if (next === live) return;
    if (live) {
      live.gain.gain.setTargetAtTime(0, now, 0.16);
      live.leaves = now + LEAVES;
    }
    this.live = next;
    if (!next) return;
    if (next.leaves === Infinity) {
      send.connect(next.echo);
      next.gain.connect(output);
    }
    next.leaves = Infinity;
    next.gain.gain.setTargetAtTime(next.level, now, 0.1);
  }

  /** What has died away costs nothing any more. */
  private leaveRooms(now: number): void {
    for (const room of this.rooms.values()) {
      if (room === this.live || now < room.leaves) continue;
      room.leaves = Infinity;
      this.send?.disconnect(room.echo);
      room.gain.disconnect();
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
    const air = Math.max(DIM, 20000 * Math.exp((CLEAR - away) / AIR));
    return Math.min(through ?? Infinity, air);
  }

  private get under(): boolean {
    return this.closed && !this.room;
  }

  lead(position: Vec3, manner: Manner): Led | undefined {
    return this.corners?.find(position, manner, this.ear, this.under);
  }

  follow(led: Led, point: Point): void {
    led.place(point, this.ear);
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
    share.gain.value = GIVES * answer * this.share(away, carry);
    const [dull, soft] = led?.connect(ctx) ?? [];
    if (dull) {
      heard.connect(dull);
      heard = dull;
    }
    heard.connect(share);
    if (walls) share.connect(walls.input);
    if (place !== 'open') share.connect(send);
    this.reachOut(ctx, heard, position, away, carry, answer);
    return soft ?? heard;
  }

  /** How much of a sound from so far off this place gives back. */
  share(away: number, carry: number): number {
    const { place } = this;
    return (
      dryness(away) * shareOf(away, carry, place === 'open' ? OPEN_FADES : echoes[place].fades)
    );
  }

  /** What goes on and on is answered too, by `share` of it, which whoever sends it has to follow. */
  reply(source: AudioNode): GainNode | null {
    const { context: ctx, send, walls } = this;
    if (!ctx || !send) return null;
    const share = ctx.createGain();
    share.gain.value = 0;
    source.connect(share);
    share.connect(send);
    if (walls) share.connect(walls.input);
    return share;
  }

  /** The open sea and land between a far sound and the ear. */
  private reachOut(
    ctx: AudioContext,
    heard: AudioNode,
    position: Vec3,
    away: number,
    carry: number,
    answer: number,
  ): void {
    const { place, ear, yonder } = this;
    if (!yonder || !(place === 'open' || place === 'gully' || place === 'water')) return;
    const kind = this.wet ? 'sea' : 'land';
    const level = answer * distanceOf(away, carry, distances[kind].fades);
    if (level < 0.002) return;
    const share = ctx.createGain();
    share.gain.value = level;
    heard.connect(share).connect(this.beyondFor(ctx, kind).echo);
    const way = (i: 0 | 1 | 2) => (position[i] - ear[i]) / away;
    // It comes from over there, but from all of over there.
    yonder.point([way(0), way(1), way(2)], WIDE);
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

  /** How many steps larger than usual it is here. Only a place with walls all round has a size. */
  private measure({ physics }: Pick<GameServices, 'physics'>, place: Place): number {
    const usual = place === 'open' ? undefined : echoes[place].free;
    if (!usual) return 0;
    const free = freePath((way) => physics.raycast(this.ear, way, FEELS, solid)?.distance ?? null);
    return sizeOf(free, usual, place === this.place ? this.size : null);
  }

  update(dt: number): void {
    const { services } = this;
    if (!services) return;
    if (services.clock.paused) {
      this.aheadIn -= 1;
      if (this.context && this.aheadIn <= 0) this.makeAhead(this.context);
      return;
    }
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
    if (this.context) this.leaveRooms(this.context.currentTime);
    if (!sure) return;
    const size = this.measure(services, place);
    const bare = place === 'room' ? (this.enclosures.bare?.(this.ear) ?? 0) : 0;
    const empty = Math.round(bare * EMPTIEST);
    if (empty === EMPTIEST && !this.told) {
      this.told = true;
      this.caption('The empty room echoes.');
    }
    if (place !== this.place || size !== this.size || empty !== this.empty)
      this.show(place, size, empty);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = this.corners = null;
  }
}
