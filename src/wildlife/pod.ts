import {
  creatureId,
  discoveryId,
  entityId,
  type EntityId,
  type GameServices,
  type Vec3,
} from '../contracts';
import { Ear } from './ear';
import type { Point } from './round';
import { apart, ease, Rover, type Sea } from './sea';

/** Seconds from one shared stroke to the next. */
export const STROKE = 12;
/** Beyond this from the middle of their course they are not there at all. */
const ASLEEP = 85;
/** Focus targets stand this far below the middle of what they mark. */
const PIVOT = 0.9;
/** Seconds somebody has to keep still before one of them comes to look. */
export const PATIENCE = 3.5;
const LEASH = 24;
/** Metres from which they hear a whistle. */
const HEARS = 42;

export type DrifterMood = 'cruising' | 'visiting' | 'resting' | 'hushed' | 'watching';

/** One of the pod. It is moved by the pod, and drawn from here. */
export class Drifter {
  readonly rover = new Rover(1, 1.4, { girth: 0.8, fore: 0.5, aft: 0.5 });
  readonly target: EntityId;
  readonly yields = true;
  readonly girth = 0.8;
  mood: DrifterMood = 'cruising';
  /** 0 open, 1 drawn in. */
  squeeze = 0;
  /** Share of the shared light that it shows. */
  light = 1;
  /** Where the scanner finds it. Not finite while nobody is near. */
  readonly position: Point = [Infinity, 0, 0];
  /** Where it is heard from. Not finite while it is silent. */
  readonly voice: { readonly position: Point } = { position: [Infinity, 0, 0] };
  clock = 0;
  /** Seconds before it takes an interest again. */
  sated = 0;
  angle = 0;
  spin = 0;

  constructor(
    readonly id: string,
    readonly radius: number,
    public phase: number,
  ) {
    this.target = entityId(id);
  }
}

/**
 * Three peaceful swimmers on one slow figure of eight. They push off together once in every cycle and
 * glide between. One at a time they come to look at somebody who keeps still. Motors shut them up, and
 * they hang there dark until it is quiet. Nothing makes them flee.
 */
export class Pod {
  readonly members: readonly Drifter[];
  awake = false;
  /** How long somebody has been calm, in seconds. */
  calm = 0;
  /** Set for one frame, when they push off. */
  stroke = false;
  /** Set for one frame, when one of them hums back at somebody. */
  answers: Drifter | null = null;
  private readonly ear = new Ear(0.6);
  /** 0 to 1: how far through the push they are. */
  push = 0;
  private restUntil = 0;
  private hush = 0;
  /** Seconds for which all of them are as bright as they can be. */
  private shows = 0;
  private last = 0;
  private readonly goal: Point = [0, 0, 0];

  constructor(
    readonly site: string,
    readonly origin: Vec3,
    radius: number,
  ) {
    this.members = [0, 2.1, 4.2].map(
      (phase, i) => new Drifter(i ? `${site}_${String(i + 1)}` : site, radius, phase),
    );
  }

  /** They all stop where they are and look, for as long as the brief says. */
  rest(): void {
    this.restUntil = this.last + 3;
    this.calm = 0;
  }

  sleep(): void {
    this.awake = false;
    this.calm = this.hush = this.shows = this.restUntil = 0;
    for (const one of this.members) {
      one.mood = 'cruising';
      one.sated = one.clock = one.spin = one.squeeze = one.rover.roll = 0;
      one.light = 1;
      one.position[0] = one.voice.position[0] = Infinity;
    }
  }

  private course(phase: number, floor: number | null, out: Point): Point {
    const [x, y, z] = this.origin;
    // Long ways down the open lane between the rocks, so that no turn meets a wall.
    out[0] = x + 3 * Math.sin(2 * phase);
    out[2] = z + 9 * Math.sin(phase);
    out[1] = Math.max((floor ?? -Infinity) + 1.2, y + 1.4 + 0.25 * Math.sin(phase * 2));
    return out;
  }

  /** `passing` is the nose of something enormous close by, if there is one. */
  update(sea: Sea, elapsed: number, eye: Vec3, passing: Vec3 | null = null): void {
    const { members, origin, goal } = this;
    const { visitor } = sea;
    this.stroke = false;
    this.answers = null;
    if (Math.hypot(eye[0] - origin[0], eye[2] - origin[2]) > ASLEEP) {
      if (this.awake) this.sleep();
      return;
    }
    if (!this.awake) {
      for (const one of members) {
        this.course(one.phase, null, goal);
        const floor = sea.floor(goal[0], goal[2]);
        // They wait for the sea bed, and never swim over dry ground.
        if (floor === null || floor >= -1.6) return;
        one.rover.place(this.course(one.phase, floor, goal));
      }
      this.awake = true;
      this.last = elapsed;
    }
    // Display frames can cover more time than the simulation has advanced.
    // Use the same clock as the scan response, pulse and sound, even on slow machines.
    const dt = Math.max(0, elapsed - this.last);
    const t = elapsed % STROKE;
    this.stroke = !sea.still && Math.floor(elapsed / STROKE) !== Math.floor(this.last / STROKE);
    this.last = elapsed;
    this.push = sea.still ? 0 : Math.max(ease(t, STROKE - 0.7, STROKE), Math.exp(-t / 1.1));
    const pace = sea.still ? 0.5 : 0.26 + 1.9 * Math.exp(-t / 1.5);

    let nearest = Infinity;
    for (const { rover } of members)
      nearest = Math.min(nearest, apart(rover.position, visitor.position));
    if (visitor.near && visitor.noise > 0.42 && nearest < 18) this.hush = 5;
    this.hush = Math.max(0, this.hush - dt);
    if (elapsed < this.restUntil || this.hush > 0) this.stroke = false;
    const quiet =
      elapsed >= this.restUntil &&
      visitor.near &&
      visitor.speed < 0.9 &&
      visitor.noise < 0.25 &&
      nearest < 15;
    this.calm = quiet
      ? Math.min(20, this.calm + dt)
      : Math.max(0, this.calm - dt * (visitor.speed > 1.8 ? 4 : 1));

    this.heed(sea, dt);
    this.invite(sea);
    for (const one of members) this.move(one, sea, dt, pace, passing);
    // Room for each other, so that no two are ever drawn through one another.
    for (const one of members) {
      for (const other of members) if (one !== other) one.rover.keepOff(other.rover.position, 1.7);
      // Separation can move a body onto a different tile. Never leave its voice or
      // scanner behind, even on the frame a piece of the stream goes away.
      const p = one.rover.position;
      const floor = sea.floor(p[0], p[2]);
      if (floor === null || floor >= -1.6) {
        this.sleep();
        return;
      }
      p[1] = Math.max(floor + 1, Math.min(-1.4 - (sea.rough ?? 0), p[1]));
      one.position[0] = p[0];
      one.position[1] = p[1] - PIVOT;
      one.position[2] = p[2];
      one.voice.position[0] = one.light > 0.5 ? p[0] : Infinity;
      one.voice.position[1] = one.position[1];
      one.voice.position[2] = p[2];
    }
  }

  /** Whoever is nearest to somebody who whistles hums back, and goes to see who that is. */
  private heed({ visitor, around }: Sea, dt: number): void {
    const call = this.ear.hear(
      around.whistles,
      dt,
      this.members[0]?.rover.position ?? this.origin,
      HEARS,
    );
    this.shows = Math.max(0, this.shows - dt);
    if (!call || !visitor.near) return;
    if (call === 'falling') {
      this.hush = 0;
      return;
    }
    if (call === 'thrice') {
      this.hush = 6;
      return;
    }
    if (call === 'long-short') {
      this.calm = 0;
      for (const one of this.members) {
        if (one.mood === 'visiting') one.mood = 'cruising';
        one.sated = Math.max(one.sated, 40);
      }
      return;
    }
    if (call === 'short-long') this.hush = 0;
    if (this.hush > 0) return;
    let least = Infinity;
    for (const one of this.members) {
      const off = apart(one.rover.position, visitor.position);
      if (off >= least) continue;
      least = off;
      this.answers = one;
    }
    const { answers } = this;
    if (call === 'twice') {
      this.shows = 3;
      return;
    }
    if (call === 'short-long') {
      for (const one of this.members)
        if (one.mood !== 'visiting') this.visit(one, visitor.position);
      return;
    }
    if (!answers || this.members.some(({ mood }) => mood === 'visiting')) return;
    this.visit(answers, visitor.position);
  }

  private visit(one: Drifter, whom: Vec3): void {
    const { position: p } = one.rover;
    one.mood = 'visiting';
    one.clock = one.sated = 0;
    one.angle = Math.atan2(p[0] - whom[0], p[2] - whom[2]);
  }

  /** Whoever is nearest goes to look, one at a time. */
  private invite(sea: Sea): void {
    if (this.calm < PATIENCE || this.hush > 0 || this.last < this.restUntil) return;
    const { visitor } = sea;
    let keen: Drifter | null = null;
    let least = 15;
    for (const one of this.members) {
      if (one.mood === 'visiting') return;
      const far = apart(one.rover.position, visitor.position);
      if (one.sated > 0 || far >= least) continue;
      least = far;
      keen = one;
    }
    if (keen) this.visit(keen, visitor.position);
  }

  private move(one: Drifter, sea: Sea, dt: number, pace: number, passing: Vec3 | null): void {
    const { rover } = one;
    const { visitor } = sea;
    const { goal } = this;
    const { position: p } = rover;
    one.sated = Math.max(0, one.sated - dt);
    one.clock += dt;
    let open = 1;
    let squeeze = this.push;

    if (one.mood === 'visiting') {
      const stay = this.origin;
      const gone = !visitor.near || Math.hypot(p[0] - stay[0], p[2] - stay[2]) > LEASH;
      if (gone || visitor.speed > 2.4 || one.clock > 17) {
        one.mood = 'cruising';
        one.sated = 22;
      }
    }
    const visiting = one.mood === 'visiting';
    const reach = passing ? apart(p, passing) : Infinity;
    if (this.last < this.restUntil) {
      one.mood = 'resting';
      rover.swim(sea, dt, p, 0, 5, visitor.position);
      squeeze *= 0.25;
      if (this.hush > 0) open = 0.07;
    } else if (this.hush > 0) {
      one.mood = 'hushed';
      open = 0.07;
      squeeze = 0.9;
      goal[0] = p[0];
      goal[1] = p[1] - 0.4;
      goal[2] = p[2];
      rover.swim(sea, dt, goal, 0.35, 1.6);
    } else if (visiting) {
      // It comes up with its open middle towards whoever it is, and goes slowly round them.
      const far = visitor.craft ? 4.6 : 2.3;
      if (!sea.still) one.angle += dt * 0.13;
      const near = ease(12 - apart(p, visitor.position), 0, 9);
      goal[0] = visitor.position[0] + Math.sin(one.angle) * far;
      goal[1] =
        visitor.position[1] - 0.1 + (sea.still ? 0 : 0.15 * Math.sin(this.last * 0.7 + one.phase));
      goal[2] = visitor.position[2] + Math.cos(one.angle) * far;
      rover.swim(sea, dt, goal, 0.45 + pace * (1 - 0.7 * near), 1.7, visitor.position);
    } else if (passing && reach < 26) {
      // Something enormous is going by. They stop, and turn to follow it.
      one.mood = 'watching';
      goal[0] = p[0];
      goal[2] = p[2];
      goal[1] = Math.max(p[1], this.origin[1] + 2.4);
      rover.swim(sea, dt, goal, 0.3, 1.4, passing);
      open = 1.25;
    } else {
      one.mood = 'cruising';
      // Every seat moves at the same speed, so they keep their distance round both turns.
      one.phase += (dt * pace) / Math.hypot(9 * Math.cos(one.phase), 6 * Math.cos(2 * one.phase));
      this.course(one.phase, sea.floor(p[0], p[2]), goal);
      rover.swim(sea, dt, goal, pace + 0.5, 1.9);
    }
    if (visitor.near) rover.keepOff(visitor.position, visitor.craft ? 3.4 : 1.35);

    if (this.shows && this.hush <= 0) open = 1.6;
    const steady = 1 - Math.exp(-(this.hush > 0 || this.shows ? 7 : 1.4) * dt);
    one.light += (open - one.light) * steady;
    one.squeeze += (squeeze - one.squeeze) * (1 - Math.exp(-(squeeze > one.squeeze ? 9 : 3) * dt));
    one.spin =
      one.mood === 'visiting' && !sea.still ? one.spin + dt * 0.3 : one.spin * Math.exp(-0.5 * dt);
  }
}

/** The pod that the content places, or null where there is none. */
export function drifters(
  content: Pick<GameServices['content'], 'creature' | 'discovery'>,
): Pod | null {
  const species = content.creature(creatureId('ruins_phase_drifter'));
  if (!species?.scanDiscovery || species.deprecated || !species.regions.includes('submerged_ruins'))
    return null;
  const site = content.discovery(discoveryId(species.scanDiscovery));
  if (
    !site?.location ||
    site.deprecated ||
    site.trigger !== 'scan' ||
    site.region !== 'submerged_ruins'
  )
    return null;
  return new Pod(site.id, site.location.position, site.location.radius);
}
