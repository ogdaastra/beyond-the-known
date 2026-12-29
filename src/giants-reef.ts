import { Matrix4, Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from './contracts';
import { dice } from './expedition/carve';
import type { Garden, Neighbours } from './expedition/reef';
import { guestsOf, planOf, rowsAt, settle, type Sprig } from './expedition/reef/plan';
import { skinOf, type Seat, type Skin } from './expedition/reef/seats';
import type { ElderLife, Lodging } from './wildlife';

const { cos, hypot, max, min, sin } = Math;

/** Days after it fell on which the first of all this takes hold, and how many more it takes. */
const STARTS = 6.5;
const TAKES = 15;
/** Metres from which nobody can see what grows there. */
const SEEN = 240;
/** Seconds between two looks at how far it has come, and milliseconds of a frame for the plan. */
const LOOK = 20;
const BUDGET = 1;
/** How much older it has to be before it is drawn again. */
const STEP = 0.006;
/** Metres round it on the bed, and to either side of the way in between its ribs that stays open. */
const ROUND = [21, 6.4] as const;
const WAY = 1.15;
/** Seats on the bed for every square metre. */
const DENSE = 2.4;
/** It is drawn in this many pieces, from its head to its tail. */
const PIECES = 3;

/** How much of a reef it is after so many days: 0 before the first of it, and 1 for all of it. */
export const reefAt = (days: number) => max(0, (days - STARTS) / TAKES);

interface Growth {
  readonly at: Vec3;
  readonly pieces: { readonly id: string; readonly at: Vec3; readonly sprigs: readonly Sprig[] }[];
  readonly lodging: Lodging;
  readonly done: number;
  shown: number;
}

/**
 * What grows on the bones of something very large, and who comes to live between them. It is the same
 * that would grow on a home there, out of whatever the sea bed round about has.
 */
export class GiantsReef implements GameSystem {
  readonly id = 'giants-reef';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private work: Generator<undefined, Growth> | null = null;
  private growth: Growth | null = null;
  private look = 0;

  constructor(
    private readonly elder: Pick<ElderLife, 'lies' | 'skeleton'>,
    private readonly garden: Garden,
    private readonly neighbours: Neighbours | null,
  ) {}

  init(services: GameServices): void {
    this.services = services;
  }

  /** How much of a reef it is by now, for tests and for looking at it. */
  get age(): number {
    return this.growth?.shown ?? 0;
  }

  update(dt: number): void {
    const { services, elder, growth } = this;
    if (!services || services.clock.paused) return;
    const { lies } = elder;
    if (!lies) {
      if (growth || this.work) this.fell();
      return;
    }
    const { x, z } = services.render.camera.position;
    const { at, days } = lies;
    if (hypot(at[0] - x, at[2] - z) > SEEN || reefAt(days) <= 0) return;
    if (growth && hypot(growth.at[0] - at[0], growth.at[2] - at[2]) > 0.1) this.fell();
    if (!this.growth) {
      this.plan(services, lies, dt);
      return;
    }
    this.look -= dt;
    if (this.look > 0) return;
    this.look = LOOK;
    this.draw(this.growth, reefAt(days));
  }

  /** Go on working out what grows where, for no longer than nobody notices. */
  private plan(services: GameServices, lies: NonNullable<ElderLife['lies']>, dt: number): void {
    this.look -= dt;
    if (!this.work) {
      if (this.look > 0) return;
      this.look = 1;
      const about = this.garden.neighbours(lies.at);
      const bones = this.elder.skeleton();
      if (!about || !bones) return;
      this.work = this.grow(services, lies, about);
    }
    const until = performance.now() + BUDGET;
    do {
      const { done, value } = this.work.next();
      if (!done) continue;
      this.work = null;
      this.growth = value;
      this.look = 0;
      return;
    } while (performance.now() < until);
  }

  private *grow(
    services: GameServices,
    { at, heading }: NonNullable<ElderLife['lies']>,
    about: ReadonlyMap<string, number>,
  ): Generator<undefined, Growth> {
    const { garden, elder } = this;
    const seed = Math.abs(Math.round(at[0] * 7) * 31 + Math.round(at[2] * 7) * 17) + 11;
    const guests = guestsOf(settle(about, seed), (name) => garden.lodger(name));
    yield;
    const bones = elder.skeleton()?.toNonIndexed();
    const skin = bones ? skinOf(bones, seed) : { seats: [], each: 1 };
    bones?.dispose();
    yield;
    const surface = -at[1];
    const zones = { hulls: new Map(), cabins: [], ways: [], panes: [] };
    const over = yield* planOf(
      {
        ...{ seed, own: null, skin, zones, surface },
        ...{ most: 2, budget: 900, stands: 1.15 },
      },
      guests,
    );
    yield;
    const under = yield* planOf(
      {
        ...{ seed: seed + 1, own: null, skin: this.bed(services, at, heading, seed + 2), zones },
        ...{ surface, most: 2.6, budget: 420, stands: 0.42 },
      },
      guests,
    );
    const foot = new Vector3();
    const [fx, fz] = [sin(heading), cos(heading)];
    const all = [...over, ...under].sort((a, b) => a.born - b.born);
    const pieces = Array.from({ length: PIECES }, (_, i) => {
      const middle = 13 - 13 * i;
      return {
        id: `fall:${String(i)}`,
        at: [at[0] + fx * middle, at[1] + 1, at[2] + fz * middle] as Vec3,
        sprigs: all.filter(({ pose }) => {
          foot.setFromMatrixPosition(pose);
          const along = foot.x * fx + foot.z * fz;
          return min(PIECES - 1, max(0, Math.floor((19.5 - along) / 13))) === i;
        }),
      };
    });
    const beside = (along: number, out: number): Vec3 => {
      const [x, z] = [at[0] + fx * along + fz * out, at[2] + fz * along - fx * out];
      return [x, services.world.heightAt(x, z, at[1] + 8) ?? at[1], z];
    };
    return {
      ...{ at, pieces, shown: -1 },
      done: all.reduce((last, { born, life }) => max(last, born + life), 0),
      lodging: {
        // In between its ribs, where it is out of reach of anything that hunts.
        swim: [at[0], at[1] + 2.9, at[2]],
        walks: [
          { at: beside(4, 5.6), radius: 3 },
          { at: beside(-7, -5), radius: 3 },
        ],
        share: 0,
      },
    };
  }

  /** The bed round it and under it. */
  private bed({ world }: GameServices, at: Vec3, heading: number, seed: number): Skin {
    const roll = dice(seed);
    const [long, wide] = ROUND;
    const seats: Seat[] = [];
    const [s, c] = [sin(heading), cos(heading)];
    for (let n = 0; n < 4 * long * wide * DENSE; n++) {
      const [u, v] = [(2 * roll() - 1) * long, (2 * roll() - 1) * wide];
      if (hypot(u / long, v / wide) > 1 || Math.abs(v) < WAY) continue;
      const [x, z] = [u * s + v * c, u * c - v * s];
      const ground = world.groundAt?.(at[0] + x, at[2] + z, at[1] + 8);
      if (!ground || ground.up < 0.7) continue;
      seats.push({
        at: new Vector3(x, ground.y - at[1] - 0.03, z),
        out: new Vector3(ground.toward[0], ground.up, ground.toward[1]).normalize(),
      });
    }
    return { seats, each: 1 / DENSE };
  }

  private draw(growth: Growth, age: number): void {
    const { shown, done, pieces, at, lodging } = growth;
    lodging.share = min(1, age);
    const now = min(age, done);
    if (now === shown || (now < done && now - shown < STEP && shown >= 0)) return;
    if (shown < 0) this.neighbours?.house('fall', lodging);
    growth.shown = now;
    const world = new Matrix4().setPosition(...at);
    for (const { id, sprigs, at: middle } of pieces)
      this.garden.graft(id, rowsAt(sprigs, now, world), middle);
  }

  private fell(): void {
    this.neighbours?.house('fall', null);
    for (const { id, at } of this.growth?.pieces ?? []) this.garden.graft(id, null, at);
    this.growth = this.work = null;
    this.look = 0;
  }

  dispose(): void {
    this.fell();
    this.services = null;
  }
}
