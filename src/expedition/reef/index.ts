import { Matrix4, Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from '../../contracts';
import { dice } from '../carve';
import { modelOf, type ModelShop } from '../habitat-models';
import { spin } from '../habitat-shapes';
import { OVER, YARD, type Habitats, type Home, type Piece } from '../habitats';
import { ageOf } from './age';
import { wiped } from './film';
import { guestsOf, planOf, rowsAt, settle, type Guest, type Lodger, type Sprig } from './plan';
import { roofOf, swimOf, walksOf, type Quarters } from './quarters';
import { skinOf, type Seat, type Skin } from './seats';
import { zonesOf, type Zones } from './zones';

/** Seconds between two looks at how far everything has come. */
const LOOK = 24;
/** The same while the sea bed round one of them is not known. */
const SOON = 1;
/** Milliseconds of a frame to spend on working out what grows where. */
const BUDGET = 1.2;
/** How much older it has to be before it is drawn again. */
const STEP = 0.004;
/** Metres from which nobody can see what grows on a home. */
const SEEN = 240;
/** Just past every side of a room. */
const CORNERS = [
  [5, 5],
  [5, -5],
  [-5, 5],
  [-5, -5],
] as const;
/** Metres that the feet of what grows round a home keep from the hull above them. */
const GAP = 0.3;
/** How wide that strip is. */
const STRIP = 1.3;

/** The plants of the sea bed, as far as this needs to know. */
export interface Garden {
  /** How much grows about a place, or null as long as that is not known. */
  neighbours(at: Vec3): ReadonlyMap<string, number> | null;
  lodger(name: string): Lodger | null;
  graft(id: string, rows: ReadonlyMap<string, Float32Array> | null, at: Vec3): void;
}

/** The small animals of the sea, as far as this needs to know. */
export interface Neighbours {
  /** Who could live there from now on, or null for nobody. */
  house(id: string, quarters: Quarters | null): void;
}

/** All that grows on one piece of a home and at its feet. */
interface Growth {
  readonly id: string;
  readonly piece: Piece;
  readonly at: Vec3;
  readonly sprigs: readonly Sprig[];
  /** How old it was when it was last drawn. */
  shown: number;
}
interface Reef {
  pieces: Home['pieces'];
  /** Those of them that things can grow on. */
  readonly outside: readonly Piece[];
  readonly zones: Zones;
  readonly guests: readonly Guest[];
  readonly growths: Map<number, Growth>;
  /** Not looked at yet, and the one that is being looked at. */
  readonly left: Piece[];
  work: Generator<undefined, void> | null;
  readonly roofs: Quarters['walks'][number][];
  readonly feet: Quarters['walks'][number][];
  /** Null until all of it is known. */
  quarters: Quarters | null;
}

/**
 * Whatever stands in the sea for long is grown over by what lives around it. All of it follows from
 * the hour at which each piece was built, so it goes on while nobody is there.
 */
export class Reefs implements GameSystem {
  readonly id = 'reefs';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private readonly reefs = new Map<Home, Reef>();
  private readonly skins = new Map<string, Skin>();
  private look = 0;
  private hour = 0;

  constructor(
    private readonly habitats: Habitats,
    private readonly shop: ModelShop,
    private readonly garden: Garden,
    private readonly neighbours: Neighbours | null = null,
    /** On its way somewhere else, with nothing of the reef on it. */
    private readonly adrift: (home: Home) => boolean = () => false,
  ) {}

  private stands(home: Home): boolean {
    return this.habitats.homes.includes(home) && !this.adrift(home);
  }

  init(services: GameServices): void {
    this.services = services;
  }

  update(dt: number): void {
    const { services, habitats, reefs } = this;
    if (!services) return;
    const { sky, clock, render } = services;
    this.hour = sky?.seconds ?? clock.elapsed;
    for (const [home, reef] of reefs)
      if (!this.stands(home) || this.rebuilt(home, reef)) this.fell(home, reef);
    this.look -= dt;
    const due = this.look <= 0;
    if (due) this.look = LOOK;
    const { x, z } = render.camera.position;
    for (const home of habitats.homes) {
      if (this.adrift(home)) continue;
      if (Math.hypot(home.origin[0] - x, home.origin[2] - z) > SEEN || !habitats.wet(home))
        continue;
      const reef = reefs.get(home) ?? (due ? this.start(services, home) : null);
      if (!reef) {
        if (due) this.look = SOON;
        continue;
      }
      this.plan(services, home, reef);
      if (!due) continue;
      for (const growth of reef.growths.values()) this.draw(home, growth);
      if (reef.quarters) reef.quarters.share = this.share(reef);
    }
  }

  /** Everything on a home that the sea can get at. */
  private outside(home: Home): Piece[] {
    return home.pieces.filter((piece) => {
      const { inside, socket } = this.habitats.shape(piece);
      return piece.depth > 0 && (inside ?? socket === 'yard');
    });
  }

  /** Whether it looks different from outside. A chair makes no difference to a coral. */
  private rebuilt(home: Home, reef: Reef): boolean {
    if (reef.pieces === home.pieces) return false;
    reef.pieces = home.pieces;
    const now = this.outside(home);
    return now.length !== reef.outside.length || now.some((piece, i) => piece !== reef.outside[i]);
  }

  /** Go on working out what grows where, for no longer than nobody notices. */
  private plan(services: GameServices, home: Home, reef: Reef): void {
    if (reef.quarters) return;
    const until = performance.now() + BUDGET;
    do {
      if (!reef.work) {
        const next = reef.left.pop();
        if (!next) {
          this.let(services, home, reef);
          return;
        }
        reef.work = this.plant(services, home, reef, next);
      }
      if (reef.work.next().done) reef.work = null;
    } while (performance.now() < until);
  }

  private start({ world }: GameServices, home: Home): Reef | null {
    const { habitats, garden, shop } = this;
    // Some of it stands on the ground, so that has to be there.
    for (const { x, z } of home.pieces)
      for (const [dx, dz] of CORNERS) {
        const [wx, , wz] = home.toWorld(x + dx, 0, z + dz);
        if (world.heightAt(wx, wz) === null) return null;
      }
    if (!home.settled) {
      const about = garden.neighbours(home.origin);
      if (!about) return null;
      home.settled = settle(about, seedOf(home, 0));
    }
    const guests = guestsOf(home.settled, (name) => garden.lodger(name));
    const outside = this.outside(home);
    const zones = zonesOf(
      habitats,
      home,
      (piece) => shop.get(modelOf(habitats.module(piece.module))).glass,
    );
    const reef: Reef = {
      ...{ pieces: home.pieces, outside, zones, guests, growths: new Map() },
      ...{ left: [...outside], work: null },
      ...{ roofs: [], feet: [], quarters: null },
    };
    this.reefs.set(home, reef);
    return reef;
  }

  /** The home was changed or taken down. What is still right comes back a moment later. */
  private fell(home: Home, { growths }: Reef): void {
    this.reefs.delete(home);
    const stays = this.stands(home);
    // Whoever lives there stays until it is known where they could live now.
    if (!stays) this.neighbours?.house(String(home.id), null);
    for (const { id, piece, at } of growths.values())
      if (!stays || !home.pieces.includes(piece)) this.garden.graft(id, null, at);
    this.look = 0;
  }

  /** How much of a reef all of it is, from 0 to 1. A room that was just added counts for little. */
  private share({ growths }: Reef): number {
    const ages = [...growths.values()].map(({ piece }) => Math.min(1, ageOf(piece, this.hour)));
    return ages.reduce((sum, age) => sum + age, 0) / Math.max(1, ages.length);
  }

  /** Find places for the animals, once it is known where everything grows. */
  private let({ world }: GameServices, home: Home, reef: Reef): void {
    const { zones, roofs, feet } = reef;
    const seed = seedOf(home, 0) + 5;
    const top = Math.max(0, ...home.pieces.map(({ y, depth }) => y + depth));
    const swim = swimOf(zones, seed, (at) => {
      const [x, , z] = home.toWorld(at.x, 0, at.z);
      const bed = world.heightAt(x, z, home.origin[1] + at.y + OVER);
      // They live with whoever lives there, and not at the far end of a cable.
      if (this.habitats.outlying(home, at.x, at.z) > YARD + 6) return false;
      return at.y < top - 1.6 && bed !== null && bed < home.origin[1] + at.y - 1.3;
    });
    reef.quarters = {
      swim: swim && home.toWorld(swim.x, swim.y, swim.z),
      walks: walksOf(roofs, feet, seed + 1),
      share: this.share(reef),
    };
    this.neighbours?.house(String(home.id), reef.quarters);
  }

  private skin(piece: Piece): Skin {
    const { habitats, shop, skins } = this;
    const name = modelOf(habitats.module(piece.module));
    let skin = skins.get(name);
    if (!skin) {
      const { hull } = shop.get(name);
      let seed = 7;
      for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) % 65521;
      skin = hull ? skinOf(hull, seed, wiped(habitats.shape(piece))) : { seats: [], each: 1 };
      skins.set(name, skin);
    }
    return skin;
  }

  private *plant(
    services: GameServices,
    home: Home,
    reef: Reef,
    piece: Piece,
  ): Generator<undefined, void> {
    const { habitats } = this;
    const { x, y, z, angle } = habitats.pose(home, piece);
    const skin = this.skin(piece);
    const { seats, each } = skin;
    yield;
    const pose = new Matrix4().makeRotationY(angle).setPosition(x, y, z);
    const { inside } = habitats.shape(piece);
    const own = {
      seats: seats.map(({ at, out }) => ({
        at: at.clone().applyMatrix4(pose),
        out: out.clone().transformDirection(pose),
      })),
      each,
    };
    const surface = y + piece.depth;
    const { zones, guests } = reef;
    const seed = seedOf(home, piece.id);
    const hull = yield* planOf(
      {
        ...{ seed, own: piece.id, skin: own, zones, surface },
        ...{ most: inside ? 3.4 : 0.4, budget: 1080, stands: 1.2 },
      },
      guests,
    );
    yield;
    const strip = inside ? this.feet(services, home, piece) : null;
    const feet = strip
      ? yield* planOf(
          {
            ...{ seed: seed + 1, own: null, skin: strip, zones, surface },
            ...{ most: 2.4, budget: 650, stands: 0.6 },
          },
          guests,
        )
      : [];
    const growth: Growth = {
      id: `${String(home.id)}:${String(piece.id)}`,
      piece,
      at: home.toWorld(x, y + 1, z),
      sprigs: [...hull, ...feet].sort((a, b) => a.born - b.born),
      shown: -1,
    };
    reef.growths.set(piece.id, growth);
    const roof = inside && roofOf(home, { x, y, z, angle }, skin);
    if (roof) reef.roofs.push(roof);
    const foot = strip?.seats[0]?.at;
    if (foot) reef.feet.push({ at: home.toWorld(foot.x, foot.y, foot.z), radius: 3 });
    this.draw(home, growth);
  }

  /** The strip of sea bed round a room, which was laid bare when that was built. */
  private feet({ world }: GameServices, home: Home, piece: Piece): Skin {
    const { habitats } = this;
    const { foot, cut = Infinity } = habitats.shape(piece);
    const { x, y, z, angle } = habitats.pose(home, piece);
    const roll = dice(seedOf(home, piece.id) + 2);
    const [w, d] = [foot.x1 - foot.x0 + 2 * STRIP, foot.z1 - foot.z0 + 2 * STRIP];
    const seats: Seat[] = [];
    const dense = 3;
    const floor = home.origin[1] + y;
    for (let n = 0; n < w * d * dense; n++) {
      const [lx, lz] = [foot.x0 - STRIP + w * roll(), foot.z0 - STRIP + d * roll()];
      const under =
        lx > foot.x0 - GAP && lx < foot.x1 + GAP && lz > foot.z0 - GAP && lz < foot.z1 + GAP;
      if (under && Math.abs(lx) + Math.abs(lz) < cut + GAP) continue;
      const [dx, dz] = spin(lx, lz, angle);
      const [wx, , wz] = home.toWorld(x + dx, 0, z + dz);
      const ground = world.groundAt?.(wx, wz, floor + OVER);
      if (!ground || ground.up < 0.6 || ground.y > floor + 1.2 || ground.y < floor - 8) continue;
      const [ox, oz] = spin(ground.toward[0], ground.toward[1], -home.heading);
      seats.push({
        at: new Vector3(x + dx, ground.y - home.origin[1] - 0.03, z + dz),
        out: new Vector3(ox, ground.up, oz).normalize(),
      });
    }
    return { seats, each: 1 / dense };
  }

  private draw(home: Home, growth: Growth): void {
    const age = ageOf(growth.piece, this.hour);
    const { shown, sprigs, id, at } = growth;
    // Nothing changes any more on one that is all grown over.
    const done = sprigs.reduce((last, { born, life }) => Math.max(last, born + life), 0);
    const now = Math.min(age, done);
    if (now === shown || (now < done && now - shown < STEP && shown >= 0)) return;
    growth.shown = now;
    const world = new Matrix4().makeRotationY(home.heading).setPosition(...home.origin);
    this.garden.graft(id, rowsAt(sprigs, age, world), at);
  }

  dispose(): void {
    for (const home of this.reefs.keys()) this.neighbours?.house(String(home.id), null);
    for (const { growths } of this.reefs.values())
      for (const { id, at } of growths.values()) this.garden.graft(id, null, at);
    this.reefs.clear();
    this.services = null;
  }
}

/** The same for as long as the home stands, and another one for every home. */
function seedOf({ id, origin: [x, , z] }: Home, piece: number): number {
  return Math.abs(Math.round(x * 7) * 31 + Math.round(z * 7) * 17 + id * 1009 + piece * 101) + 3;
}
