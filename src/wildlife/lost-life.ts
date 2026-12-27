import {
  SYSTEM_ORDER,
  entityId,
  type CreatureDefinition,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { binOf, HOARD } from '../core/hoard';
import { AT_ONCE, footing } from '../core/walls';
import { Cast, type Part } from './cast';
import { Falls } from './falls';
import { chance, flat, settle, type Footing, type Walker } from './land';
import type { LivingSea, Senses, Site } from './living-sea';
import type { Way } from './homeward';
import { LostThings, type Lost, type Stray } from './lost';
import { dread } from './neighbours';
import { openLooks } from './open-bodies';
import { Picker } from './picker';
import { ARRIVES, Porter } from './porter';
import type { Point } from './round';
import { apart, veer, type Sea } from './sea';

const { abs, ceil, cos, hypot, max, min, sin } = Math;
/** Metres from which a thing is seen, and those who carry it, and up or down. */
const SEEN = 44;
const HIGH = 60;
/** Metres from which nobody notices that one of them was not there a moment ago. */
const NOTICED = 28;
/** Metres from which its shape is made, so that it is there in time. */
const SOON = 70;
/** Metres from which something can be picked up. */
const REACH = 2.3;
/** How many of them are drawn at once, with those that live at home. */
const MOST = 22;
/** Those that never leave the hoard. */
const KEEPERS = 4;
/** Metres in a second that a thing gathers as it sinks, and as it falls through air. */
const SINKS = 0.95;
const FALLS = 14;
/** Seconds between two looks at whether something still has ground under it. */
const LOOKS = 0.4;
/** Metres that a thing may be off the bed for anybody on foot to get at it. */
const STEP = 0.5;
/** Metres of the way home that are looked at before anybody sets out, and what is too high for a step. */
const FIRST = 16;
const CLIFF = 1.7;
/** Half of the longest side of a thing that two of them have to carry, and three. */
const HEAVY = [0.17, 0.225] as const;
const AXES = [0, 1, 2] as const;
const body: readonly Part[] = [[0, 0.06, 0.26]];

/** What lies about, for whoever draws it. */
interface Laid {
  readonly item: string;
  readonly spent: boolean;
  readonly at: Vec3;
  readonly up: Vec3;
  readonly turn: number;
  readonly far: number;
}

/** What there is to be lost, who draws it, and where it goes when somebody takes it back. */
export interface Goods {
  knows(item: string): boolean;
  tint(item: string): number;
  /** The wedge that it lies in, for something that is not the colour it is shown in elsewhere. */
  wedge(item: string): number | null;
  name(item: string, spent: boolean): string;
  size(item: string, spent: boolean): { readonly half: number } | null;
  expect(item: string, spent: boolean): unknown;
  show(laid: readonly Laid[]): void;
  /** What has been laid out at home from the first day. */
  hoard(shown: boolean, high: (x: number, z: number) => number | null): void;
  /** Says how many of them there was room for. */
  take(item: string, spent: boolean, count: number, charge?: number): number;
  dispose(): void;
}

export interface LostSenses extends Pick<Senses, 'watch'> {
  readonly goods: Goods;
  /** Let somebody pick up whatever is at this place. */
  accept(id: EntityId, site: Site, name: () => string): Unsubscribe;
}

/** One thing as it is seen now. It takes its time to come to where it belongs. */
interface View {
  readonly at: Point;
  readonly up: Point;
  turn: number;
  /** Metres a second that it falls, while it does. */
  fall: number | null;
  age: number;
  far: number;
}

/** What somebody has lost, those who take it home, and the place where all of it ends up. */
export class LostLife implements GameSystem {
  readonly id = 'lost-life';
  readonly order = SYSTEM_ORDER.gameplay;
  readonly things: LostThings;
  readonly porters = new Map<Stray, Porter>();
  /** Those that have done what they came for, and are on their way out of sight. */
  readonly leaving: Porter[] = [];
  readonly keepers: Picker[] = [];
  private readonly views = new Map<Stray, View>();
  private readonly laid: Laid[] = [];
  private readonly nothing = new Falls();
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly bed: Footing;
  /** Nobody who lives there treads on what they have laid out. */
  private readonly rim: Footing;
  private services: GameServices | null = null;
  private cast: Cast<'clears_falls'> | null = null;
  private readonly spot: Point = [0, 0, 0];
  private readonly hand: Point = [Infinity, 0, 0];
  private aimed: Stray | null = null;
  private looked = 0;
  private turnOf = 0;
  private made = 0;

  constructor(
    private readonly senses: LostSenses,
    living: LivingSea,
  ) {
    const { sea } = living;
    const { goods } = senses;
    this.sea = sea;
    this.things = new LostThings((item) => goods.wedge(item) ?? binOf(goods.tint(item)));
    const clear = footing(sea.walls);
    this.bed = { floor: (x, z, below) => sea.floor(x, z, below), clear };
    this.rim = {
      floor: this.bed.floor,
      clear: (x, z, below) =>
        hypot(x - HOARD.at[0], z - HOARD.at[1]) > HOARD.radius && clear(x, z, below),
    };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('They are at it already');
    this.services = services;
    const { bus, content } = services;
    const cast = (this.cast = new Cast(services, this.senses));
    cast.draw('clears_falls', openLooks.clears_falls, MOST);
    const kind = content.bundle.creatures.find(
      (one: CreatureDefinition) => one.habit === 'clears_falls' && !one.deprecated,
    );
    if (kind) cast.offer('clears_falls', { ...kind, id: `${kind.id}_porter` });
    const [x, z] = HOARD.at;
    for (let i = 0; i < KEEPERS; i++) {
      const turn = i * 2.39996;
      const at = [x + sin(turn) * 1.6, HOARD.y, z + cos(turn) * 1.6] as const;
      this.keepers.push(new Picker({ at, radius: 4.2, count: 1 }, 700 + i, this.rim));
    }
    const id = entityId('lost_thing');
    const site = { position: this.hand, radius: REACH, aim: 0, girth: 0.2, yields: false };
    this.off.push(
      this.senses.accept(id, site, () => {
        const { aimed } = this;
        return aimed ? this.senses.goods.name(aimed.item, aimed.spent) : '';
      }),
      bus.on('interaction:performed', ({ target }) => {
        if (target === id && this.aimed) this.pick(this.aimed);
      }),
      bus.on('save:loaded', () => {
        this.forget();
      }),
    );
  }

  private forget(): void {
    this.porters.clear();
    this.views.clear();
    this.leaving.length = 0;
    this.aimed = null;
    const { strays } = this.things;
    for (const one of [...strays])
      if (!this.senses.goods.knows(one.item)) strays.splice(strays.indexOf(one), 1);
    for (const one of this.keepers) one.reset();
  }

  /** Something falls out of a hand at `from`, and comes to rest at `rest`. */
  lose(what: Lost, from: Vec3, rest: Vec3): void {
    const turn = 6.283 * chance(++this.made * 2.3 + from[0]);
    const one = this.things.lay(what, rest, turn);
    this.views.set(one, {
      ...{ at: [...from], up: [0, 1, 0], turn, fall: 0, age: 0, far: 0 },
    });
    this.senses.goods.expect(what.item, what.spent ?? false);
  }

  private pick(one: Stray): void {
    const { goods } = this.senses;
    const { item, spent, count, charge } = one;
    const taken = goods.take(item, spent, count, charge);
    if (!taken) return;
    this.things.take(one, taken);
    if (taken < count) return;
    this.views.delete(one);
    this.aimed = null;
    this.hand[0] = Infinity;
    const porter = this.porters.get(one);
    if (porter) this.dismiss(one, porter);
  }

  /** It has nothing to carry any more. */
  private dismiss(one: Stray, porter: Porter): void {
    porter.robbed();
    this.porters.delete(one);
    this.leaving.push(porter);
  }

  /** Whether anybody could see it from here: not what is behind them, or far out to the side. */
  private seen([x, y, z]: Vec3): boolean {
    if (!this.cast) return false;
    const { eye, gaze } = this.cast;
    const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
    const far = hypot(dx, dy, dz);
    return far < 4 || dx * gaze[0] + dy * gaze[1] + dz * gaze[2] > 0.3 * far;
  }

  update(dt: number): void {
    const { services, cast, things, sea, laid } = this;
    if (!services || !cast || services.clock.paused || dt <= 0) return;
    cast.begin(dt);
    const { eye } = cast;
    things.update(services.sky?.seconds ?? services.clock.elapsed, eye);
    laid.length = 0;
    this.support(services, dt);
    for (const one of [...things.strays]) this.tend(one, cast, dt);
    this.reach(cast);
    this.senses.goods.show(laid);
    let shown = 0;
    const herd = cast.herd('clears_falls');
    const put = (walker: Walker, arms: number, tuck: number, dug: number, size: number) => {
      const { position: p, nose } = walker;
      if (dug >= 1 || shown >= MOST || !this.seen(p)) return;
      const low: Vec3 = [p[0], p[1] - (0.045 * tuck + 0.26 * dug) * size, p[2]];
      herd?.put(shown++, walker.stood(low), walker.gait, arms, size);
      if (dug < 0.4) cast.trace('clears_falls', p, nose, body, size);
    };
    for (const one of [...this.leaving]) {
      one.update(this.bed, sea.visitor, dt, 0);
      if (one.digs) this.silt(one);
      if (one.done || apart(one.walkers[0]?.position ?? eye, eye) > SEEN + 4)
        this.leaving.splice(this.leaving.indexOf(one), 1);
    }
    for (const { walkers, arms, tuck, dug, size } of [...this.porters.values(), ...this.leaving])
      for (const walker of walkers) put(walker, arms, tuck, dug, size);
    const home: Vec3 = [HOARD.at[0], HOARD.y, HOARD.at[1]];
    const near = apart(home, eye) < SEEN;
    this.senses.goods.hoard(near, (x, z) => sea.floor(x, z, HOARD.y + 4));
    if (near)
      for (const one of this.keepers) {
        const stood = one.seated;
        one.update(this.rim, this.nothing, sea.visitor, dt, 0);
        sea.walls.shoo(one.walker.position, 0.25, stood ? dt : AT_ONCE);
        if (one.seated) put(one.walker, one.arms, one.tuck, one.dug, one.size);
      }
    herd?.show(shown);
    cast.end();
  }

  /** One thing: where it is, and whoever has come for it. */
  private tend(one: Stray, cast: Cast<'clears_falls'>, dt: number): void {
    const { things, views, porters, sea, spot, senses } = this;
    const { goods } = senses;
    const { eye } = cast;
    let view = views.get(one);
    let porter = porters.get(one);
    if (porter?.carries) for (const k of AXES) spot[k] = porter.load[k];
    else if (view && view.fall !== null) for (const k of AXES) spot[k] = view.at[k];
    else things.place(one, spot);
    const far = flat(spot, eye);
    if (far > SEEN || (one.gone === 0 && abs(spot[1] - eye[1]) > HIGH)) {
      if (far < SOON) goods.expect(one.item, one.spent);
      if (porter) porters.delete(one);
      one.held = false;
      if (view) {
        if (view.fall === null || far > SOON) views.delete(one);
        else this.drop(view, one, dt);
      }
      return;
    }
    if (one.slot === null && (view?.fall ?? null) === null) porter ??= this.call(one, spot);
    if (porter) {
      const wary = dread(sea.around, spot[1], chance(porter.index * 4.7));
      const there = porter.update(this.bed, sea.visitor, dt, wary);
      const [first] = porter.walkers;
      if (first) sea.walls.shoo(first.position, 0.25, dt);
      if (porter.digs) this.silt(porter);
      if (porter.lifts && apart(porter.load, eye) < 14)
        cast.sing('picker_patter', porter.load, 80, { who: porter.index, size: porter.size });
      if (there) {
        things.bring(one);
        porters.delete(one);
        this.leaving.push(porter);
        if (!things.strays.includes(one)) {
          views.delete(one);
          return;
        }
      } else if (porter.done) this.again(one, porter);
    }
    view = views.get(one);
    if (!view) {
      things.place(one, spot);
      if (one.gone === 0) spot[1] = this.level(one, spot);
      view = { at: [...spot], up: [0, 1, 0], turn: one.turn, fall: null, age: 9, far: 0 };
      this.lean(one, view, 1);
      views.set(one, view);
    }
    if (porters.get(one)?.carries && porter) {
      for (const k of AXES) {
        view.at[k] = porter.load[k];
        view.up[k] = porter.up[k];
      }
      view.turn = porter.turn;
    } else if (view.fall !== null) this.drop(view, one, dt);
    else {
      things.place(one, spot);
      spot[1] = this.level(one, spot);
      for (const k of AXES) view.at[k] = settle(view.at[k], spot[k], 4, dt);
      view.turn += veer(view.turn, one.turn) * (1 - Math.exp(-3 * dt));
      this.lean(one, view, 1 - Math.exp(-5 * dt));
    }
    view.far = apart(view.at, eye);
    if (!this.seen(view.at)) return;
    const { item, spent } = one;
    this.laid.push({ item, spent, at: view.at, up: view.up, turn: view.turn, far: view.far });
  }

  /** Where the ground is under something that lies there. */
  private level({ at, slot }: Stray, [x, , z]: Vec3): number {
    if (slot === null) return at[1];
    return this.sea.floor(x, z, HOARD.y + 4) ?? HOARD.y;
  }

  /** It lies the way that the ground does. */
  private lean({ at, slot }: Stray, { up }: View, share: number): void {
    const { sea, spot } = this;
    const [x, z] = slot === null ? [at[0], at[2]] : [spot[0], spot[2]];
    const over = (slot === null ? at[1] : HOARD.y) + 1.5;
    const high = (dx: number, dz: number) => sea.floor(x + dx, z + dz, over) ?? over - 1.5;
    const by = 0.15;
    const slope = [
      (high(-by, 0) - high(by, 0)) / (2 * by),
      (high(0, -by) - high(0, by)) / (2 * by),
    ] as const;
    const steep = max(1, hypot(...slope) / 0.9);
    const [nx, nz] = [slope[0] / steep, slope[1] / steep];
    const long = hypot(nx, 1, nz);
    [nx / long, 1 / long, nz / long].forEach((want, k) => {
      const axis = k as 0 | 1 | 2;
      up[axis] += (want - up[axis]) * share;
    });
  }

  /** Down through the water, turning over slowly, or through the air like a stone. */
  private drop(view: View, one: Stray, dt: number): void {
    const { at, up } = view;
    const [, rest] = one.at;
    const wet = at[1] < 0;
    view.age += dt;
    view.fall = wet
      ? settle(view.fall ?? 0, SINKS * (0.8 + 0.4 * chance(one.turn)), 3, dt)
      : (view.fall ?? 0) + FALLS * dt;
    // From wherever it was let go to where it comes down.
    const left = max(0.01, at[1] - rest);
    const share = min(1, (view.fall * dt) / left);
    at[0] += (one.at[0] - at[0]) * share + (wet ? 0.05 * sin(view.age * 2.1) * dt : 0);
    at[2] += (one.at[2] - at[2]) * share + (wet ? 0.05 * cos(view.age * 1.7) * dt : 0);
    at[1] -= view.fall * dt;
    const near = min(1, left / 0.5);
    up[0] = 0.55 * near * sin(view.age * 1.9 + one.turn);
    up[2] = 0.55 * near * cos(view.age * 1.4);
    up[1] = Math.sqrt(1 - up[0] ** 2 - up[2] ** 2);
    if (at[1] > rest) return;
    at[1] = rest;
    view.fall = null;
    if (wet && this.cast && apart(at, this.cast.eye) < 30)
      for (let i = 0; i < 4; i++) {
        const turn = i * 1.7 + one.turn;
        this.sea.stir('silt', at, [0.16 * sin(turn), 0.09, 0.16 * cos(turn)], 0.22, 2.6);
      }
  }

  /** Whoever comes for something that is near enough to be seen. */
  private call(one: Stray, at: Vec3): Porter | undefined {
    const { things, sea } = this;
    const loaded = one.gone > 0;
    if (!things.reached(one.at) || (!loaded && one.wait > ARRIVES)) return undefined;
    if (!loaded) {
      const bed = sea.floor(at[0], at[2], at[1] + 1);
      // On a roof, on a rock or in the wall of a home, nobody can walk up to it.
      if (bed === null || abs(bed - at[1]) > STEP || sea.walls.holds(at, 0.1)) things.shut(one);
    }
    const way = things.wayOf(one);
    if (!way) return undefined;
    if (!loaded && !this.open(way, at)) {
      things.shut(one);
      return undefined;
    }
    const half = this.senses.goods.size(one.item, one.spent)?.half ?? 0;
    const crew = 1 + HEAVY.filter((most) => half > most).length;
    const porter = new Porter(one, way, ++this.made, crew);
    way.at(loaded ? one.gone : 12, this.spot);
    this.spot[1] = at[1];
    const noticed = apart(this.spot, this.cast?.eye ?? at) < NOTICED && this.seen(this.spot);
    if (!porter.start(this.bed, noticed)) return undefined;
    one.held = true;
    this.porters.set(one, porter);
    return porter;
  }

  /** Whether its first steps do not lead up a wall, or out over an edge. */
  private open(way: Way, [, from]: Vec3): boolean {
    let y = from;
    for (let s = 0; s < min(way.length, FIRST); s++) {
      way.at(s, this.spot);
      const next = this.sea.floor(this.spot[0], this.spot[2], y + 2.5);
      if (next === null || abs(next - y) > CLIFF) return false;
      y = next;
    }
    return true;
  }

  /** It could not get on from there, and goes on a little farther along. */
  private again(one: Stray, { carries }: Porter): void {
    this.porters.delete(one);
    one.held = false;
    if (carries || one.gone > 0) one.gone += 5;
    else this.things.shut(one);
    this.views.delete(one);
  }

  /** The one that is looked at, of all that are within reach. */
  private reach({ eye, gaze }: Cast<'clears_falls'>): void {
    const { hand, sea, views } = this;
    let best = 0.8;
    this.aimed = null;
    hand[0] = Infinity;
    if (sea.visitor.craft) return;
    for (const [one, { at, far }] of views) {
      if (far > REACH + 0.2) continue;
      const along =
        AXES.reduce<number>((sum, k) => sum + (at[k] - eye[k]) * gaze[k], 0) / max(0.1, far);
      if (along < best) continue;
      best = along;
      this.aimed = one;
      for (const k of AXES) hand[k] = at[k];
      hand[1] += 0.06;
    }
  }

  /** One thing after another: whether whatever it came to lie on is still there. */
  private support({ physics }: GameServices, dt: number): void {
    this.looked += dt;
    if (this.looked < LOOKS) return;
    this.looked = 0;
    const { strays } = this.things;
    const one = strays[(this.turnOf = (this.turnOf + 1) % max(1, strays.length))];
    const view = one && this.views.get(one);
    if (!one || !view || view.fall !== null || one.slot !== null || one.gone > 0) return;
    const [x, y, z] = one.at;
    const under = physics.raycast([x, y + 0.3, z], [0, -1, 0], 80, ['terrain', 'static']);
    if (!under || under.distance < 0.7) return;
    one.at[1] = y + 0.3 - under.distance;
    view.fall = 0;
    // From down there somebody may well be able to walk.
    delete one.way;
  }

  private silt({ walkers }: Porter): void {
    const eye = this.cast?.eye;
    for (const { position: p } of walkers) {
      if (!eye || apart(p, eye) > SEEN) continue;
      for (let i = 0; i < ceil(4 / walkers.length); i++) {
        const turn = i * 2.1 + p[0];
        this.sea.stir('silt', p, [0.2 * sin(turn), 0.14, 0.2 * cos(turn)], 0.3, 3.2);
      }
    }
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.cast?.dispose();
    this.senses.goods.dispose();
    this.porters.clear();
    this.views.clear();
    this.leaving.length = this.keepers.length = 0;
    this.cast = this.services = null;
  }
}
