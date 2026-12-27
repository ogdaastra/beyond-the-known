import type { CharacterBody, CharacterMoveResult, PhysicsService, Vec3 } from '../contracts';

type Triple = [number, number, number];

/** Metres round the middle of a hull that are solid, as its body is made in `Vehicles`. */
const GIRTH = 1.1;
/** Where rock is looked for over and under a hull, across it, and how far its body reaches there. */
const AWRY = 0.78;
const columns = [
  [0, 0, GIRTH],
  [AWRY, 0, Math.sqrt(GIRTH ** 2 - AWRY ** 2)],
  [-AWRY, 0, Math.sqrt(GIRTH ** 2 - AWRY ** 2)],
  [0, AWRY, Math.sqrt(GIRTH ** 2 - AWRY ** 2)],
  [0, -AWRY, Math.sqrt(GIRTH ** 2 - AWRY ** 2)],
] as const;

/**
 * How much of a rise or fall there is room for between the bed and any roof. The waves set a hull
 * higher or lower without moving its body through the water, so nothing else would stop it there.
 */
export function carried(physics: PhysicsService, [x, y, z]: Vec3, rise: number): number {
  if (!rise) return 0;
  const way = Math.sign(rise);
  let far = Math.abs(rise);
  for (const [dx, dz, reach] of columns) {
    const hit = physics.raycast([x + dx, y, z + dz], [0, way, 0], far + reach, ['terrain']);
    if (hit) far = Math.min(far, Math.max(0, hit.distance - reach));
  }
  return way * far;
}

/** Over the highest land, and a little past each surface that a ray has gone through. */
const [SKY, PAST] = [260, 0.004];
/** Every way out from a point: straight, and along the edges and corners of a box round it. */
const ways: readonly Vec3[] = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) =>
    [-1, 0, 1].flatMap((z): Vec3[] => {
      const long = Math.hypot(x, y, z);
      return long ? [[x / long, y / long, z / long]] : [];
    }),
  ),
);

/** Is this point inside the land? From the sky down to it every surface leads into rock or out. */
export function buried(physics: PhysicsService, [x, y, z]: Vec3): boolean {
  let inside = false;
  for (let top = SKY; top > y; inside = !inside) {
    const hit = physics.raycast([x, top, z], [0, -1, 0], top - y, ['terrain']);
    if (!hit) break;
    top = hit.point[1] - PAST;
  }
  return inside;
}

const add = (at: Vec3, way: Vec3, by: number): Triple => [
  at[0] + way[0] * by,
  at[1] + way[1] * by,
  at[2] + way[2] * by,
];
const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Water with room for a hull, and rock on no side of it. */
const roomy = (physics: PhysicsService, at: Vec3) =>
  at[1] < 0 &&
  !buried(physics, at) &&
  ways.every((way) => !physics.raycast(at, way, GIRTH + 0.1, ['terrain', 'static']));

/** Metres through rock that a way out is looked for, and how far beyond the surface it may be. */
const THICK = 30;
const beyond = [1.4, 2.2, 3.5] as const;

/** The nearest water that somebody buried here could have come from. */
export function wayOut(physics: PhysicsService, at: Vec3): Vec3 | null {
  const exits: { readonly by: number; readonly to: Vec3 }[] = [];
  for (const way of ways) {
    const hit = physics.raycast(at, way, THICK, ['terrain']);
    if (hit)
      for (const more of beyond) {
        const by = hit.distance + more;
        exits.push({ by, to: add(at, way, by) });
      }
  }
  exits.sort((a, b) => a.by - b.by);
  return exits.find(({ to }) => roomy(physics, to))?.to ?? null;
}

/** Seconds from one look at the rock round it to the next, and of getting nowhere until one. */
const [LOOKS, TRIES] = [0.5, 2.5];
/** Metres of a trial, and what it has to get somewhere. */
const [TRIAL, SOME] = [0.6, 0.3];
/** Metres between two places that it remembers, how many, and how far off the one has to be. */
const [STRIDE, KEPT, OFF] = [2, 12, 3];

/** Notices when a hull is held fast by rock, and knows where it was free before that. */
export class Footing {
  private trail: Vec3[] = [];
  private since = 0;
  private stays = 0;
  /** It was in the rock the last time too. Land that is still being laid can look like that. */
  private twice = false;
  private spot: Vec3 = [0, 0, 0];

  /** Somebody else has the hull now, or it has been put elsewhere. Look at once. */
  reset(): void {
    this.trail = [];
    this.since = LOOKS;
    this.stays = 0;
    this.twice = false;
  }

  /**
   * Once a step, with the body where it has got to and whether the pilot wants to go anywhere.
   * Null while all is well, else where to put it, which is `lost` when no such place is known.
   */
  step(physics: PhysicsService, body: CharacterBody, asks: boolean, dt: number) {
    const [x, y, z] = body.position;
    const at: Vec3 = [x, y + GIRTH, z];
    this.since += dt;
    if (!asks || far(this.spot, at) > SOME) {
      this.stays = 0;
      this.spot = at;
    } else this.stays += dt;
    const tries = this.stays > TRIES;
    if (this.since < LOOKS && !tries) return null;
    this.since = 0;
    if (tries) this.stays = 0;
    const inside = buried(physics, at);
    const sure = inside && this.twice;
    this.twice = inside;
    if (!inside && !tries) {
      const [last] = this.trail;
      if (last && far(last, at) < STRIDE) return null;
      this.trail.unshift(at);
      this.trail.splice(KEPT);
      return null;
    }
    // Deep in rock there is room to move, as only its surface is solid. It is not a way out.
    const leaves = ({ applied: [dx, dy, dz] }: CharacterMoveResult) =>
      inside ? !buried(physics, [x + dx, y + GIRTH + dy, z + dz]) : Math.hypot(dx, dy, dz) > SOME;
    if ((inside && !sure) || this.finds(body, leaves)) return null;
    const known = this.trail.find((place) => far(place, at) > OFF && !buried(physics, place));
    return (inside ? wayOut(physics, at) : null) ?? known ?? 'lost';
  }

  /** Is there any way to push it that will do? At the surface, up is not one. */
  private finds(body: CharacterBody, will: (moved: CharacterMoveResult) => boolean): boolean {
    const feet: Vec3 = [...body.position];
    return ways.some((way) => {
      if (way[1] > 0 && feet[1] + GIRTH > -1) return false;
      const moved = body.move([way[0] * TRIAL, way[1] * TRIAL, way[2] * TRIAL]);
      const good = will(moved);
      body.teleport(feet);
      return good;
    });
  }
}
