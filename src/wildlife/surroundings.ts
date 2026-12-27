import type { GameServices, Unsubscribe, Vec3 } from '../contracts';
import {
  Alarms,
  type Around,
  type Hull,
  type Lure,
  type Presence,
  type Whistled,
} from './neighbours';
import type { Point } from './round';
import { clamp, ease, type Visitor } from './sea';

/** What the rest of the game knows that animals would notice. */
export interface Signs {
  /** Vehicles, wherever they were left. */
  hulls(): readonly { readonly id: number; readonly position: Vec3; readonly piloted: boolean }[];
  /** Things put down to be noticed. */
  lures(): readonly Lure[];
  /** How well plants hide somebody standing here, from 0 to 1. */
  cover(at: Vec3): number;
  /** How much of the explorer can be heard and seen. 1 is an ordinary suit, walking. */
  quiet(): number;
  /** Their breath: how far it is held, and how loud a gasp still is, each from 0 to 1. */
  breath?(): { readonly held: number; readonly gasp: number };
  /** How much of a noise they make for real, in the water or in the air, from 0 to 1. */
  voice?(under: boolean): number;
  /** Cold layers in the water. */
  readonly strata?: {
    /** How much of one lies between two places, from 0 to 1. */
    between(a: Vec3, b: Vec3): number;
    /** Moves a goal back to the side that somebody is on, and so many metres clear of it. */
    keep(at: Vec3, goal: Point, clear: number): void;
  };
}

/** Half the length of a vehicle, and a little water round it. */
const GIRTH = 2.7;
/** Seconds that somebody who has whistled can still be found by it. */
const RINGS = 2.2;
/** Metres from which three short ones frighten whatever is small, as any other alarm does. */
const WARNS = 24;
/** How plain the one is that goes down. */
const LOW = 0.35;
/** Metres from which a scream gives away where somebody is, rock or no rock. */
const CARRIES = 40;
/** Animals do not look for anybody further off than this. */
const SIGHT = 45;

/** Everything about one frame that is not the explorer: weather, thunder, vehicles and alarms. */
export class Surroundings implements Around {
  readonly hunters: Presence[] = [];
  readonly giants: Presence[] = [];
  readonly guards: Presence[] = [];
  readonly hulls: Hull[] = [];
  lures: readonly Lure[] = [];
  storm = 0;
  clap = 0;
  omen = 0;
  stirred = 0;
  private readonly cries = new Alarms();
  /** Let out in the middle of a frame, and heard by everybody in the next one. */
  readonly whistles: Whistled[] = [];
  private readonly blown: Whistled[] = [];
  private shrill = 0;
  private readonly pool: { position: Vec3; reach: number }[] = [];
  private used = 0;
  private services: GameServices | null = null;

  constructor(
    private readonly signs: Signs,
    private readonly visitor: Visitor,
    /** Whether these live in the water. What is whistled into the air is not for them. */
    private readonly wet = true,
  ) {}

  get alarms(): readonly Presence[] {
    return this.cries.now;
  }

  attach(services: GameServices): Unsubscribe[] {
    this.services = services;
    const { bus } = services;
    return [
      bus.on('weather:thunder', ({ distance, away }) => {
        // What only mutters on the horizon frightens nobody yet.
        if (away && away > 2) return;
        this.clap = Math.max(this.clap, 1 - 0.6 * distance);
      }),
      bus.on('wildlife:alarm', ({ position, metres }) => {
        this.cries.hear(position, metres);
      }),
      bus.on('player:called', ({ call, position, open, under }) => {
        if (!open || under !== this.wet) return;
        this.blown.push({ call, position });
        if (call === 'thrice') this.cries.hear(position, WARNS);
      }),
      // How plain somebody is does not wait for what they meant.
      bus.on('player:whistled', ({ call, open, under }) => {
        if (!open || under !== this.wet) return;
        this.shrill = call === 'rising' ? 1 : LOW;
      }),
      bus.on('save:loaded', () => {
        this.cries.clear();
        this.clap = this.shrill = this.blown.length = 0;
      }),
      () => {
        this.services = null;
      },
    ];
  }

  /** The start of a frame. Whoever is large or dangerous says so again afterwards. */
  begin({ sky }: GameServices, dt: number): void {
    const { signs, visitor, hulls } = this;
    this.hunters.length = this.giants.length = this.guards.length = hulls.length = this.used = 0;
    this.cries.turn();
    this.whistles.length = 0;
    this.whistles.push(...this.blown);
    this.blown.length = 0;
    this.shrill = Math.max(0, this.shrill - dt / RINGS);
    this.clap = this.clap < 0.02 ? 0 : this.clap * Math.exp(-1.8 * dt);
    this.storm = Math.max(
      ease(sky?.wind ?? 0.2, 0.42, 0.85),
      0.85 * (sky?.rain ?? 0),
      0.8 * (sky?.front ?? 0),
    );
    this.omen = sky?.omen ?? 0;
    this.stirred = sky?.stirred ?? 0;
    this.lures = signs.lures();
    for (const { id, position, piloted } of signs.hulls()) {
      // One pulled up on a beach is nothing to anybody in the sea.
      if (position[1] > 0.2) continue;
      hulls.push({
        id,
        position,
        reach: GIRTH,
        velocity: piloted ? visitor.velocity : STOPPED,
        speed: piloted ? visitor.speed : 0,
        noise: piloted ? visitor.noise : 0,
      });
    }
    // Weed that somebody is crashing through hides nobody.
    const rustle = 1 - 0.6 * clamp((visitor.speed - 1.6) / 2.4);
    visitor.cover = visitor.craft ? 0 : signs.cover(visitor.position) * rustle;
    visitor.quiet = visitor.craft ? 1 : signs.quiet();
    const breath = visitor.craft ? undefined : signs.breath?.();
    visitor.held = breath?.held ?? 0;
    visitor.gasp = breath?.gasp ?? 0;
    visitor.whistle = visitor.craft ? 0 : this.shrill;
    visitor.voice = visitor.craft ? 0 : (signs.voice?.(this.wet) ?? 0);
  }

  /** Reused from frame to frame, so that nothing is thrown away. */
  add(list: Presence[], position: Vec3, reach: number): void {
    const one = (this.pool[this.used++] ??= { position, reach });
    one.position = position;
    one.reach = reach;
    list.push(one);
  }

  veil(at: Vec3): number {
    return this.signs.strata?.between(at, this.visitor.position) ?? 0;
  }

  /** Metres that anything large leaves between itself and the cold. */
  keep(at: Vec3, goal: Point): void {
    this.signs.strata?.keep(at, goal, 4);
  }

  sees([x, y, z]: Vec3): boolean {
    const { services, visitor } = this;
    if (!services) return true;
    const { position: v } = visitor;
    const from: Vec3 = [x, y + 0.5, z];
    const way = [v[0] - x, v[1] - from[1], v[2] - z] as const;
    const far = Math.hypot(...way);
    // Right up against each other there is nothing for a rock to stand on.
    const gap = far - (visitor.craft ? 3 : 0.9);
    if (gap < 0.6) return true;
    if (far > SIGHT) return false;
    // Nobody has to see whoever can be heard. A voice goes round a rock.
    if (far < CARRIES * (visitor.voice ?? 0)) return true;
    const to: Vec3 = [way[0] / far, way[1] / far, way[2] / far];
    return services.physics.raycast(from, to, gap, ['terrain', 'static']) === null;
  }
}

const STOPPED: Vec3 = [0, 0, 0];
