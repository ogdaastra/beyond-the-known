import { Matrix4, Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from '../../contracts';
import { dice } from '../carve';
import { modelOf, type ModelShop } from '../habitat-models';
import { spin } from '../habitat-shapes';
import { OVER, type Habitats, type Home, type Piece } from '../habitats';
import { guestsOf, planOf, rowsAt, settle, type Guest, type Lodger, type Sprig } from './plan';
import { skinOf, type Seat, type Skin } from './seats';
import { zonesOf, type Zones } from './zones';

/** Seconds until a hull that is new carries all that it ever will: twelve days there. */
export const WHOLE = 12 * 28 * 60;
/** Seconds between two looks at how far everything has come. */
const LOOK = 24;
/** Metres from which nobody can see what grows on a home. */
const SEEN = 240;
/** Shade and cold: this far down nothing is left of the light that some of it lives on. */
const KEEL = 0.3;

/** The plants of the sea bed, as far as this needs to know. */
export interface Garden {
  /** How much grows about a place, or null as long as that is not known. */
  neighbours(at: Vec3): ReadonlyMap<string, number> | null;
  lodger(name: string): Lodger | null;
  graft(id: string, rows: ReadonlyMap<string, Float32Array> | null, at: Vec3): void;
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
  readonly pieces: Home['pieces'];
  readonly zones: Zones;
  readonly guests: readonly Guest[];
  readonly growths: Map<number, Growth>;
  /** Not looked at yet. One is worked out in each frame. */
  readonly left: Piece[];
}

/** From 0 for new to 1 for as grown over as it gets. */
export const ageOf = ({ since }: Pick<Piece, 'since'>, hour: number): number =>
  since === undefined ? 0 : Math.max(0, (hour - since) / WHOLE);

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
  /** Seconds that were played. The sky of an old save may know of fewer. */
  private hour = 0;

  constructor(
    private readonly habitats: Habitats,
    private readonly shop: ModelShop,
    private readonly garden: Garden,
  ) {}

  init(services: GameServices): void {
    this.services = services;
  }

  /** Everything on a home that has taken hold by now, for whoever lives among it. */
  *grown(home: Home): Generator<{ readonly sprig: Sprig; readonly age: number }> {
    for (const { piece, sprigs } of this.reefs.get(home)?.growths.values() ?? []) {
      const age = ageOf(piece, this.hour);
      for (const sprig of sprigs) if (sprig.born < age) yield { sprig, age };
    }
  }

  update(dt: number): void {
    const { services, habitats, reefs } = this;
    if (!services) return;
    const { sky, clock, render } = services;
    this.hour = sky?.seconds ?? clock.elapsed;
    habitats.date(this.hour, Math.max(this.hour, clock.elapsed));
    for (const [home, reef] of reefs)
      if (!habitats.homes.includes(home) || reef.pieces !== home.pieces) this.fell(home, reef);
    this.look -= dt;
    const due = this.look <= 0;
    if (due) this.look = LOOK;
    const { x, z } = render.camera.position;
    for (const home of habitats.homes) {
      if (Math.hypot(home.origin[0] - x, home.origin[2] - z) > SEEN) continue;
      const reef = reefs.get(home) ?? (due || home.settled ? this.start(home) : null);
      if (!reef) continue;
      const next = reef.left.pop();
      if (next) this.plant(services, home, reef, next);
      if (due) for (const growth of reef.growths.values()) this.draw(home, growth);
    }
  }

  private start(home: Home): Reef | null {
    const { habitats, garden, shop } = this;
    if (!habitats.wet(home)) return null;
    if (!home.settled) {
      const about = garden.neighbours(home.origin);
      if (!about) return null;
      home.settled = settle(about, seedOf(home, 0));
    }
    const guests = guestsOf(home.settled, (name) => garden.lodger(name));
    const outside = home.pieces.filter((piece) => {
      const { inside, socket } = habitats.shape(piece);
      return piece.depth > 0 && (inside ?? socket === 'yard');
    });
    const zones = zonesOf(
      habitats,
      home,
      (piece) => shop.get(modelOf(habitats.module(piece.module))).glass,
    );
    const reef = { pieces: home.pieces, zones, guests, growths: new Map(), left: outside };
    this.reefs.set(home, reef);
    return reef;
  }

  /** The home was changed or taken down. What is still right comes back a moment later. */
  private fell(home: Home, { growths }: Reef): void {
    this.reefs.delete(home);
    const stays = this.habitats.homes.includes(home);
    for (const { id, piece, at } of growths.values())
      if (!stays || !home.pieces.includes(piece)) this.garden.graft(id, null, at);
  }

  private skin(piece: Piece): Skin {
    const { habitats, shop, skins } = this;
    const name = modelOf(habitats.module(piece.module));
    let skin = skins.get(name);
    if (!skin) {
      const { hull } = shop.get(name);
      const { socket, top } = habitats.shape(piece);
      // The working parts of a machine are kept clean. Its foot is not.
      const low = socket === 'yard' ? Math.min(0.9, top * 0.4) : Infinity;
      skin = hull ? skinOf(hull, 7 + skins.size, low) : { seats: [], each: 1 };
      skins.set(name, skin);
    }
    return skin;
  }

  private plant(services: GameServices, home: Home, reef: Reef, piece: Piece): void {
    const { habitats } = this;
    const { x, y, z, angle } = habitats.pose(home, piece);
    const { seats, each } = this.skin(piece);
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
    const hull = planOf(
      {
        ...{ seed, own: piece.id, skin: own, zones, surface },
        ...{ most: inside ? 3.4 : 0.4, budget: 520, stands: 0.62 },
      },
      guests,
    );
    const feet = inside
      ? planOf(
          {
            ...{ seed: seed + 1, own: null, skin: this.feet(services, home, piece), zones, surface },
            ...{ most: 2.4, budget: 420, stands: 0.4 },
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
    this.draw(home, growth);
  }

  /** The strip of sea bed round a room, which was laid bare when that was built. */
  private feet({ world }: GameServices, home: Home, piece: Piece): Skin {
    const { habitats } = this;
    const { foot, cut = Infinity } = habitats.shape(piece);
    const { x, y, z, angle } = habitats.pose(home, piece);
    const roll = dice(seedOf(home, piece.id) + 2);
    const wide = 1.7;
    const [w, d] = [foot.x1 - foot.x0 + 2 * wide, foot.z1 - foot.z0 + 2 * wide];
    const seats: Seat[] = [];
    const dense = 3;
    const floor = home.origin[1] + y;
    for (let n = 0; n < w * d * dense; n++) {
      const [lx, lz] = [foot.x0 - wide + w * roll(), foot.z0 - wide + d * roll()];
      const under =
        lx > foot.x0 - KEEL && lx < foot.x1 + KEEL && lz > foot.z0 - KEEL && lz < foot.z1 + KEEL;
      if (under && Math.abs(lx) + Math.abs(lz) < cut + KEEL) continue;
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
    if (Math.min(age, done) === shown) return;
    growth.shown = Math.min(age, done);
    const world = new Matrix4().makeRotationY(home.heading).setPosition(...home.origin);
    this.garden.graft(id, rowsAt(sprigs, age, world), at);
  }

  dispose(): void {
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

