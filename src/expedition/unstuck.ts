import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type MovementMode,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { craftClass } from './crafts';
import type { Vessel } from './fleet';
import { around, opens, type Survey } from './resettle';

/** Somewhere that they have been, by themselves or in a vehicle. */
interface Crumb {
  readonly at: Vec3;
  readonly wet: boolean;
  readonly craft: string | null;
}
export interface Wanderer {
  readonly feet: () => Vec3 | null;
  readonly mode: () => MovementMode;
  /** The vehicle that they are in, wherever in it they are. */
  readonly vessel: () => Vessel | null;
  readonly survey: () => Survey;
  /** Puts them down here, or whatever they are in. */
  readonly move: (to: Vec3, aboard: boolean) => Promise<void>;
}

/** Metres from one place that is remembered to the next, and how many of them there are. */
const STRIDE = 3;
const KEPT = 600;
/** Metres that somebody is moved at least, by themselves and in a vehicle. */
const LEAST = 5;
const LEAST_ABOARD = 14;
/** Asked for again within so many seconds, it takes them this many times as far. */
const AGAIN = 180;
const FURTHER = 3;
const FURTHEST = 90;
/** Metres from where it put them within which they are taken to be stuck there still. */
const NEAR = 45;
/** Half as wide as a swimmer needs it, with a little to spare. */
const SHOULDER = 0.4;
/** Metres of water that a vehicle needs under the waves. */
const DRAWS: Readonly<Record<string, number>> = { manta: 5, horizon: 16 };

/**
 * The way out for somebody who cannot move on. It goes back to the nearest place where they have
 * already been that lies in the open and has a way on, so that nothing can be skipped with it. If
 * they have been nowhere since the game was loaded, it looks for open ground or water round them.
 */
export class Unstuck implements GameSystem {
  readonly id = 'unstuck';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private crumbs: Crumb[] = [];
  private last: { readonly at: Vec3; readonly when: number; readonly least: number } | null = null;
  private busy = false;

  constructor(private readonly who: Wanderer) {}

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.crumbs = [];
        this.last = null;
      }),
    );
  }

  private get here(): Vec3 | null {
    const [x, y, z] = this.who.vessel()?.position ?? this.who.feet() ?? [];
    return x === undefined || y === undefined || z === undefined ? null : [x, y, z];
  }

  fixedUpdate(): void {
    const { services, who, here } = this;
    if (!services || this.busy || services.clock.paused || !here) return;
    const vessel = who.vessel();
    const craft = vessel?.craft ?? null;
    const last = this.crumbs.at(-1);
    if (last?.craft === craft && far(last.at, here) < STRIDE) return;
    if (!vessel && ['airborne', 'climbing', 'piloting'].includes(who.mode())) return;
    const water = services.world.sampleWater(here);
    // Dry rooms under the sea have doors of their own.
    if (!vessel && water.around !== undefined) return;
    this.crumbs.push({ at: here, wet: water.submerged, craft });
    if (this.crumbs.length > KEPT) this.crumbs.shift();
  }

  /** Called from the menu, once the game goes on. */
  async free(): Promise<void> {
    const { services, who, here } = this;
    if (!services || !here || this.busy) return;
    this.busy = true;
    const vessel = who.vessel();
    const now = services.clock.elapsed;
    const { last } = this;
    const again = last && now - last.when < AGAIN && far(last.at, here) < NEAR;
    const first = vessel ? LEAST_ABOARD : LEAST;
    const least = again ? Math.min(FURTHEST, last.least * FURTHER) : first;
    const say = (text: string) => {
      services.bus.emit('ui:notification', { kind: 'system', text });
    };
    try {
      const to = this.wayBack(here, vessel, least) ?? (await this.search(here, vessel, least));
      if (!to) {
        say('No open place was found near here.');
        return;
      }
      await who.move(to, !!vessel);
      this.last = { at: to, when: now, least };
      say('Moved you to an open place nearby. If you’re still stuck, do it again to go further.');
      services.bus.emit('save:requested', { reason: 'auto' });
    } catch {
      say('That didn’t work. Try again in a moment.');
    } finally {
      this.busy = false;
    }
  }

  private wayBack(here: Vec3, vessel: Vessel | null, least: number): Vec3 | null {
    const craft = vessel?.craft ?? null;
    const near = this.crumbs
      .filter((crumb) => crumb.craft === craft && far(crumb.at, here) >= least)
      .sort((a, b) => far(a.at, here) - far(b.at, here));
    for (const { at, wet } of near) {
      const [x, , z] = at;
      if (!vessel) {
        if (this.suits(at, wet)) return at;
        continue;
      }
      const spot = this.berth(vessel, x, z, at[1]);
      if (spot) return spot;
    }
    return null;
  }

  private async search(here: Vec3, vessel: Vessel | null, least: number): Promise<Vec3 | null> {
    const survey = this.who.survey();
    const water = this.services?.world.sampleWater(here);
    const sea = !!water?.submerged || water?.around !== undefined;
    for (const centre of [here, survey.landing]) {
      await survey.load(centre);
      // Whoever is in the sea stays in it if they can, and the same on land.
      for (const wet of vessel ? [sea] : [sea, !sea])
        for (const [x, z] of around(centre, 3)) {
          if (centre === here && Math.hypot(x - here[0], z - here[2]) < least) continue;
          if (vessel) {
            const spot = this.berth(vessel, x, z, here[1]);
            if (spot) return spot;
            continue;
          }
          const bed = survey.heightAt(x, z);
          if (bed === null) continue;
          // Close under the waves, so that nobody gets deeper by it than they were.
          const at: Vec3 = [x, wet ? Math.max(bed + 0.6, -2.2) : bed + 0.05, z];
          if (survey.depthAt([x, bed + 0.1, z]) > 0 === wet && this.suits(at, wet)) return at;
        }
    }
    return null;
  }

  /** There is room for a body here, nothing overhead, and a way on. */
  private suits([x, y, z]: Vec3, wet: boolean): boolean {
    const survey = this.who.survey();
    const top = survey.heightAt(x, z);
    if (top === null || top > y + 0.3) return false;
    if (wet ? survey.depthAt([x, top + 0.1, z]) <= 2.8 : y > top + 0.5) return false;
    if (!wet)
      for (const [dx, dz] of sides) {
        const beside = survey.heightAt(x + dx * 0.7, z + dz * 0.7);
        if (beside === null || Math.abs(beside - top) > 0.5) return false;
      }
    const middle = wet ? y + 0.5 : y + 1.1;
    if (survey.blocked([x, middle, z], [0.6, wet ? 0.4 : 0.7, 0.6], 0)) return false;
    return this.clear([x, middle, z], [x, Math.max(0, y) + 12, z]) && this.wayOn(x, z, wet);
  }

  /** Where a vehicle can stand or float here, as the point under it, or null. */
  private berth(vessel: Vessel, x: number, z: number, level: number): Vec3 | null {
    const survey = this.who.survey();
    const { craft, heading } = vessel;
    const top = survey.heightAt(x, z);
    if (top === null) return null;
    const wet = survey.depthAt([x, top + 0.1, z]) > 0;
    if (craftClass(craft).stands) {
      if (!survey.stand?.(craft, x, z, heading) || !this.wayOn(x, z, wet)) return null;
      return [x, top, z];
    }
    const draws = DRAWS[craft] ?? 5;
    for (const [dx, dz] of [[0, 0] as const, ...sides]) {
      const bed = survey.heightAt(x + dx * draws, z + dz * draws);
      if (bed === null || bed > -draws) return null;
    }
    if (!this.wayOn(x, z, true)) return null;
    // The deepest it may go is where it was, and never on the bed.
    const y = Math.min(-1.5, Math.max(level, top + draws * 0.6));
    return this.clear([x, y, z], [x, 6, z]) ? [x, y, z] : null;
  }

  private wayOn(x: number, z: number, wet: boolean): boolean {
    return opens(this.who.survey(), x, z, wet, (from, to) => {
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const long = Math.hypot(dx, dz) || 1;
      return [-SHOULDER, SHOULDER].every((side) => {
        const [sx, sz] = [(-dz / long) * side, (dx / long) * side];
        return this.clear([from[0] + sx, from[1], from[2] + sz], [to[0] + sx, to[1], to[2] + sz]);
      });
    });
  }

  /** Nothing solid between two points. */
  private clear(from: Vec3, to: Vec3): boolean {
    const way: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const long = Math.hypot(...way);
    const along: Vec3 = [way[0] / long, way[1] / long, way[2] / long];
    return !this.services?.physics.raycast(from, along, long, ['built', 'terrain']);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}

const sides = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
