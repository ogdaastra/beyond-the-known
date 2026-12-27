import {
  audioCueId,
  SYSTEM_ORDER,
  type AudioCueId,
  type GameServices,
  type GameSystem,
  type Looming,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { breathing, HOOP, Swinging, type Strike } from './chime-swing';
import { spin } from './habitat-shapes';
import type { Habitats, Home, Piece } from './habitats';

const { exp, hypot, max, min, sin } = Math;

/** Metres from the ear at which nobody hears one any more. */
const EARSHOT = 70;
/** Metres from which something large still moves the water round a chime, and what counts as fast. */
const REACH = 26;
const FAST = 5.5;
/** Metres a second under which it only drifts, and over which it is another animal altogether. */
const [IDLE, LEAP] = [0.7, 40];
/** Metres that one of them may have gone between two looks. */
const SAME = 14;
/** Seconds between two looks. */
const LOOK = 0.25;
/** How hard the water has to be pushed for all of it to go off, how still it has to be again, and for how long. */
const [WILD, OVER, REST] = [0.4, 0.15, 75];
/** Seconds for which the pipes can't be told apart once it goes off. */
const THRASH = 3.4;
/** Metres a second of water that the hardest push is worth. */
const SURGE = 3.4;
/** How far their own vehicle stirs it. It never sets it off: they know that it is them. */
const [HULL, HULL_PUSH] = [11, 0.34];
/** Notes that it can play at once, and how many it gets back each second. */
const [NOTES, REFILL] = [5, 0.42];
/** Seconds without a note after which somebody reads again what they hear. */
const LONG = 300;

export interface Around {
  /** Its home is there to be seen, with its ground under it. */
  raised(home: Home): boolean;
  /** Everything large that is about. */
  looming(): readonly Looming[];
  /** The hull that they are at the controls of. */
  hull(): Vec3 | null;
  /** Is that the sound of something roaring? */
  roars(cue: AudioCueId): boolean;
}

/**
 * How hard something large pushes the water at a point as it goes by, from 0 to 1. What lies still
 * pushes nothing, however large it is.
 */
export const pushed = (metres: number, speed: number, reach = REACH): number =>
  speed < IDLE || speed > LEAP
    ? 0
    : max(0, 1 - metres / reach) ** 1.2 * min(1, 0.25 + (0.75 * speed) / FAST);

interface Hung {
  readonly home: Home;
  readonly piece: Piece;
  readonly at: Vec3;
  /** Radians from the world to its own frame. */
  readonly turn: number;
  readonly swing: Swinging;
  flow: Vec3;
  push: number;
  notes: number;
  /** Seconds since it last went off, and whether the water has been still since. */
  wild: number;
  ready: boolean;
}

/** Pipes hung outside a home, played by whatever moves the water round them. */
export class Chimes implements GameSystem {
  readonly id = 'chimes';
  // Before the homes are drawn, so that they are drawn as they hang now.
  readonly order = SYSTEM_ORDER.gameplay;
  private services: GameServices | null = null;
  private readonly hung = new Map<Piece, Hung>();
  private seen: { readonly at: Vec3; readonly time: number }[] = [];
  private last: { readonly at: Vec3; readonly time: number } | null = null;
  private lookIn = 0;
  private silent = LONG;
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly habitats: Habitats,
    private readonly around: Around,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus } = services;
    this.off.push(
      bus.on('audio:cue', ({ cue, position }) => {
        if (!position || !this.around.roars(cue)) return;
        // It is the noise that shakes these, and it doesn't set them off.
        for (const one of this.hung.values())
          one.push = max(one.push, 0.32 * max(0, 1 - away(one.at, position) / 90));
      }),
      bus.on('save:loaded', () => {
        this.hung.clear();
        this.seen = [];
        this.last = null;
      }),
    );
  }

  /** How one hangs now, or null for one that nobody is near. */
  swing(piece: Piece): Swinging | null {
    return this.hung.get(piece)?.swing ?? null;
  }

  /** Somebody runs a hand along it. */
  brush(piece: Piece): void {
    const one = this.hung.get(piece);
    if (one) one.push = max(one.push, 0.36);
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.lookIn -= dt;
    this.silent += dt;
    if (this.lookIn <= 0) {
      this.lookIn = LOOK;
      this.find(services);
      if (this.hung.size) this.look(services);
      else this.seen = [];
    }
    const now = services.clock.elapsed;
    for (const one of this.hung.values()) this.play(services, one, now, dt);
  }

  private find({ render }: GameServices): void {
    const { habitats, hung } = this;
    const { x, y, z } = render.camera.position;
    const found = new Set<Piece>();
    for (const home of habitats.homes) {
      if (hypot(home.origin[0] - x, home.origin[2] - z) > EARSHOT + 40) continue;
      if (!this.around.raised(home)) continue;
      for (const piece of home.pieces) {
        if (habitats.module(piece.module).shape !== 'chime') continue;
        const pose = habitats.pose(home, piece);
        const [dx, dz] = spin(HOOP.at[0], HOOP.at[2], pose.angle);
        const at = home.toWorld(pose.x + dx, pose.y + HOOP.at[1] - 0.6, pose.z + dz);
        if (away(at, [x, y, z]) > EARSHOT) continue;
        found.add(piece);
        if (hung.has(piece)) continue;
        hung.set(piece, {
          ...{ home, piece, at, turn: -(home.heading + pose.angle), swing: new Swinging() },
          ...{ flow: [0, 0, 0], push: 0, notes: NOTES, wild: REST, ready: true },
        });
      }
    }
    for (const piece of hung.keys()) if (!found.has(piece)) hung.delete(piece);
  }

  /** What goes by, four times a second, and what the water does by itself. */
  private look({ render, world, sky, clock }: GameServices): void {
    const now = clock.elapsed;
    const ear = render.camera.position.toArray();
    const before = this.seen;
    this.seen = [];
    const moving: { at: Vec3; size: number; speed: number }[] = [];
    for (const { at, far } of this.around.looming()) {
      this.seen.push({ at: [...at], time: now });
      let nearest = SAME;
      let speed = 0;
      for (const old of before) {
        const moved = away(at, old.at);
        if (moved >= nearest) continue;
        nearest = moved;
        speed = moved / max(0.05, now - old.time);
      }
      // `at` is the middle of it, and `far` goes to its skin.
      if (speed) moving.push({ at, size: max(0, away(at, ear) - far), speed });
    }
    const hull = this.around.hull();
    const pace = hull && this.last ? away(hull, this.last.at) / max(0.05, now - this.last.time) : 0;
    this.last = hull && { at: [...hull], time: now };
    for (const one of this.hung.values()) {
      let push = 0;
      for (const { at, size, speed } of moving)
        push = max(push, pushed(max(0, away(one.at, at) - size), speed));
      this.stir(one, push);
      if (hull) one.push = max(one.push, HULL_PUSH * pushed(away(one.at, hull), pace, HULL));
      const { submerged, current } = world.sampleWater(one.at);
      const blow = submerged ? 0 : 1.1 * (sky?.gust ?? sky?.wind ?? 0);
      one.flow = submerged
        ? (current ?? [0, 0, 0])
        : [(sky?.drift[0] ?? 0) * blow, 0, (sky?.drift[1] ?? 0) * blow];
    }
  }

  private stir(one: Hung, push: number): void {
    one.push = max(one.push, push);
    if (push < OVER) one.ready = true;
    if (push < WILD || !one.ready || one.wild < REST) return;
    one.ready = false;
    one.wild = 0;
    this.sound('clanger_wild', one.at, 1);
    this.silent = 0;
  }

  private play({ audio }: GameServices, one: Hung, now: number, dt: number): void {
    one.wild += dt;
    one.push *= exp(-dt / 1.6);
    one.notes = min(NOTES, one.notes + REFILL * dt);
    const flow = hypot(one.flow[0], one.flow[2]);
    const [x, z] = breathing(now, one.piece.id, flow);
    // A wake is not a wind. It throws things one way and then the other.
    const surge = SURGE * one.push;
    const wx = one.flow[0] + x + surge * sin(now * 3.3);
    const wz = one.flow[2] + z + surge * 0.75 * sin(now * 4.7 + 1);
    for (const strike of one.swing.step(dt, spin(wx, wz, one.turn))) {
      if (one.wild < THRASH) continue;
      this.note(one, strike);
    }
    if (!audio.unlocked) this.silent = LONG;
  }

  private note(one: Hung, { pipe, force }: Strike): void {
    // While it has few notes left, only the hard knocks are heard.
    if (one.notes < 1 || force < 0.3 * (1 - one.notes / NOTES)) return;
    one.notes -= force > 0.35 ? 0.5 : 1;
    const first = this.silent >= LONG;
    this.silent = 0;
    this.sound(
      first ? 'clanger' : `clanger_${String(pipe + 1)}`,
      one.at,
      min(1, 0.3 + 1.1 * force),
    );
  }

  private sound(name: string, position: Vec3, volume: number): void {
    this.services?.audio.play(audioCueId(name), { position, volume });
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.hung.clear();
    this.services = null;
  }
}

const away = (a: Vec3, b: Vec3): number => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
