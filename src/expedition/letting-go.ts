import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Decoys } from './decoys';
import type { Expedition } from './expedition';
import type { Stack } from './inventory';
import { leftOver } from './lost-goods';

const { cos, max, min, random, sin } = Math;

/** What has come out of a hand, and what is left of it. */
export type Dropped = Stack & { readonly spent?: boolean };

/** Whatever keeps hold of it from there on. `rest` is where it comes to lie. */
export interface Ground {
  lose(what: Dropped, from: Vec3, rest: Vec3): void;
}

/** How often an empty one slips from behind the hip, and seconds until then. */
const SLIPS = 0.6;
const SOON = 4.5;
/** Metres round a home or a vehicle at which a thing is put outside. */
const OUTSIDE = [6, 9, 13] as const;
/** Nobody sees a spent lamp being taken for what it is now from so far off, or behind them. */
const UNSEEN = 26;
/** It can sink this far before it is said to have no ground under it. */
const DEEP = 90;

/**
 * What the explorer lets go of does not vanish: thrown out of the pack, empty, run down or left
 * behind, it comes to lie on the ground somewhere near.
 */
export class LettingGo implements GameSystem {
  readonly id = 'letting-go';
  readonly order = SYSTEM_ORDER.gameplay - 7;
  private services: GameServices | null = null;
  private off: Unsubscribe | null = null;
  /** Empty ones behind the hip that are about to go, and how long they still hold. */
  private readonly loose: { readonly item: string; left: number }[] = [];
  private readonly gaze = new Vector3();

  constructor(
    private readonly kit: Expedition,
    private readonly ground: Ground,
    private readonly decoys: Pick<Decoys, 'spent'>,
    /** The home or the vehicle that they are in now. */
    private readonly inside: () => Vec3 | null,
    private readonly luck: () => number = random,
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('Nothing can be let go twice');
    this.services = services;
    this.kit.letGo = (what) => {
      this.drop(what);
    };
    this.decoys.spent = (item, at, seen) => {
      if (!seen && !this.unseen(at)) return false;
      this.ground.lose({ item, count: 1, spent: true }, at, at);
      return true;
    };
    this.off = services.bus.on('inventory:changed', ({ item, reason, delta }) => {
      if (reason !== 'used' || delta >= 0 || !leftOver(item) || this.inside()) return;
      // What is left standing somewhere is not in anybody's hand.
      if (this.kit.items.get(item)?.use?.lure || this.luck() > SLIPS) return;
      this.loose.push({ item, left: SOON });
    });
  }

  private unseen([x, y, z]: Vec3): boolean {
    const { services, gaze } = this;
    if (!services) return false;
    const { camera } = services.render;
    const [dx, dy, dz] = [x - camera.position.x, y - camera.position.y, z - camera.position.z];
    camera.getWorldDirection(gaze);
    return (
      Math.hypot(dx, dy, dz) > UNSEEN ||
      (dx * gaze.x + dy * gaze.y + dz * gaze.z < 0 && dx * dx + dz * dz > 9)
    );
  }

  /** What is under a place, or null where nothing is known to be. */
  private under({ physics, world }: GameServices, [x, y, z]: Vec3): number | null {
    const hit = physics.raycast([x, y, z], [0, -1, 0], DEEP, ['terrain', 'static']);
    return hit ? y - hit.distance : world.heightAt(x, z, y);
  }

  /** Out of the pack: a pile falls apart into a few, in front of whoever lets go of it. */
  drop(what: Dropped): void {
    const { services } = this;
    if (!services) return;
    const parts = what.count > 4 ? 3 : what.count > 1 ? 2 : 1;
    let left = what.count;
    for (let i = 0; i < parts; i++) {
      const count = Math.ceil(left / (parts - i));
      left -= count;
      const [from, rest] = this.place(services, i);
      this.ground.lose({ ...what, count }, from, rest);
    }
  }

  private place(services: GameServices, n: number): readonly [from: Vec3, rest: Vec3] {
    const { world, physics, render } = services;
    const { x, y, z } = render.camera.position;
    const home = this.inside();
    const way = render.camera.getWorldDirection(this.gaze);
    const ahead = Math.atan2(way.x, way.z);
    if (home) {
      // Out through the lock, and onto open ground beside it.
      for (const far of OUTSIDE)
        for (let k = 0; k < 8; k++) {
          const turn = ahead + (k + n * 0.3) * 2.39996;
          const [ox, oz] = [home[0] + sin(turn) * far, home[2] + cos(turn) * far];
          const bed = world.heightAt(ox, oz, home[1] + 3);
          if (bed === null || bed > home[1] + 2) continue;
          const top = this.under(services, [ox, bed + 6, oz]);
          if (top !== null && Math.abs(top - bed) > 0.3) continue;
          return [
            [ox, bed + 1.6, oz],
            [ox, bed, oz],
          ];
        }
    }
    const turn = ahead + (n - 0.5) * 0.9 * (n ? 1 : 0.4);
    const from: Vec3 = [x, y - 0.55, z];
    const wall = physics.raycast(from, [sin(turn), 0, cos(turn)], 1.6, ['terrain', 'static']);
    const far = max(0, min(0.8 + 0.25 * n, (wall?.distance ?? 9) - 0.3));
    const out: Vec3 = [x + sin(turn) * far, from[1], z + cos(turn) * far];
    const rest = this.under(services, out) ?? this.under(services, from) ?? y - 1.6;
    return [out, [out[0], rest, out[2]]];
  }

  update(dt: number): void {
    const { services, loose } = this;
    if (!services || services.clock.paused || !loose.length) return;
    for (const one of [...loose]) {
      one.left -= dt;
      if (one.left > 0) continue;
      loose.splice(loose.indexOf(one), 1);
      const { camera } = services.render;
      const way = camera.getWorldDirection(this.gaze);
      const { x, y, z } = camera.position;
      // From behind the left hip, where nobody is looking.
      const flat = Math.hypot(way.x, way.z) || 1;
      const [dx, dz] = [way.x / flat, way.z / flat];
      const from: Vec3 = [x - dx * 0.25 + dz * 0.3, y - 0.85, z - dz * 0.25 - dx * 0.3];
      // On dry land they would hear it fall, and pick it up.
      if (this.inside() || !services.world.sampleWater(from).submerged) continue;
      const rest = this.under(services, from);
      if (rest !== null)
        this.ground.lose({ item: one.item, count: 1, spent: true }, from, [from[0], rest, from[2]]);
    }
  }

  dispose(): void {
    this.off?.();
    this.off = this.services = null;
    this.loose.length = 0;
    this.kit.letGo = null;
    this.decoys.spent = null;
  }
}
