import { BufferGeometry } from 'three';
import {
  discoveryId,
  entityId,
  SYSTEM_ORDER,
  type CreatureDefinition,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Mount,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import {
  BORN,
  cuddledAt,
  girthAt,
  HELD,
  lies,
  OPENS,
  saidIn,
  shellAt,
  smallAt,
  type Small,
} from './birth';
import { ALL_OFF, broodEggLook, TALL } from './brood-egg';
import { Cast } from './cast';
import { Ear } from './ear';
import type { Drawn, Herd } from './herd';
import { GONE, Kindred } from './kindred';
import { chance, settle } from './land';
import type { LivingSea, Senses } from './living-sea';
import { dread, within } from './neighbours';
import { HOPS, IN_REACH, PARTS, Piggyback, type Carer } from './piggyback';
import { lengthAt, parts, piggybackLook, sizeAt, skinOf, thump } from './piggyback-body';
import { CARRIES, Raising, SHOULDER, type Berth, type Friend } from './raising';
import type { Point } from './round';
import { apart, ease, lit, type Sea } from './sea';
import { uneven } from '../core/uneven';

const { abs, atan2, cos, hypot, max, min, PI, sin } = Math;
const AXES = [0, 1, 2] as const;
const HABIT = 'carries_its_young';

/** Animals of the kind that are drawn at once: the raised one, a guest, two wild ones, and two small. */
const MOST = 7;
const EGGS = 3;
/** Metres from which an egg out there is drawn at all, and from which it can be picked up. */
const SEEN = 48;
const TAKES = 2.6;
/** Metres from which one that lies there hears a whistle. */
const HEARS = 30;
/** Metres from a bowl at which a small one would rather lie in it, and at which it wants its shoulder. */
const [BED, MISSES] = [2.3, 3.3] as const;
/** Seconds of calm water before a small one swims out, and for how long it then stays. */
const [DARES, OUTING] = [7, 26] as const;
/** Faster than this, in metres a second, nobody small keeps up. */
const TOO_FAST = 2.7;
/** How much further it may seem to have grown in a second. Nobody shoots up before their eyes. */
const SHOOTS = 0.0035;
/** More seconds of the planet than that between two frames, and somebody has slept. */
const NIGHT = 30;
/** Seconds between two visits of one that was let go, and at least that many before a whistle does it. */
const VISITS = [1500, 3000] as const;
const PRESSED = 360;
/** How far apart two of its sizes are that hands make a difference between. */
const STEP = 0.03;
/** How old the small ones on the backs of the wild ones are. */
const RIDER = 0.15;

/** A bowl that an egg can lie in. */
export interface Bowl extends Berth {
  /** The hollow of it, and how high the floor under it is. */
  readonly at: Vec3;
  readonly floor: number;
  readonly warm: boolean;
}

/** Two hands that something can lie in. */
export interface Lap {
  readonly on: boolean;
  readonly amount: number;
  readonly at: Vec3;
  readonly front: Vec3;
  take(from: Vec3, size: readonly [number, number]): void;
  shape(size: readonly [number, number]): void;
  leave(): void;
  forget(): void;
  step(dt: number): void;
}

interface Words {
  readonly text: string;
  readonly blocked?: boolean;
}

export interface RaiseSenses extends Pick<Senses, 'watch' | 'still'> {
  /** Offer it to whoever looks there. The words may change at any moment. */
  offer(
    id: EntityId,
    verb: InteractionVerb,
    find: DiscoveryId | null,
    site: {
      readonly position: Vec3;
      readonly radius: number;
      readonly aim: number;
      readonly girth: number;
      readonly yields?: boolean;
    },
    words: () => Words,
  ): Unsubscribe;
  /** Where they are, for somebody who cannot come along everywhere. */
  place(): Carer['place'];
  bowls(): readonly Bowl[];
  readonly lap: Lap;
  /** What they have hold of and are carried by, or are about to be. */
  holding(): Mount | null;
  readonly pack: {
    /** They carry an egg. */
    egg(): boolean;
    /** There is room for one. */
    room(): boolean;
    give(): boolean;
    take(): boolean;
    /** They carry something that it eats. */
    food(): boolean;
    feed(): boolean;
  };
  notify(text: string): void;
  /** The words for whatever they look at may be others now. */
  relabel(): void;
}

interface Held {
  readonly born: boolean;
  t: number;
  readonly seed: number;
  readonly bowl: Bowl;
}

/**
 * One animal that somebody raises: from an egg out there and a warm bowl at home, by way of their
 * hands and their shoulder, until it is large enough to carry them. After that it is up to them.
 */
export class RaiseLife implements GameSystem {
  readonly id = 'raise-life';
  /** After whoever holds on to it has been moved, and before the hands are laid out. */
  readonly order = SYSTEM_ORDER.gameplay + 2;
  readonly record = new Raising();
  own: Piggyback | null = null;
  /** One that was let go earlier and comes by, and one that is on its way out. */
  guest: Piggyback | null = null;
  leaver: Piggyback | null = null;
  kin: Kindred | null = null;
  lap: Held | null = null;
  readonly mounts: readonly Mount[];
  private friend: Friend | null = null;
  private shell: { at: Point; off: number; low: number; seed: number } | null = null;
  private services: GameServices | null = null;
  private cast: Cast<typeof HABIT> | null = null;
  private eggs: Herd | null = null;
  private readonly off: Unsubscribe[] = [];
  private grounds: readonly Vec3[] = [];
  private find: DiscoveryId | null = null;
  private readonly carer: { -readonly [K in keyof Carer]: Carer[K] } & {
    eye: Point;
    gaze: Point;
    front: Point;
    water: Point;
  } = { eye: [0, 0, 0], gaze: [0, 0, 1], front: [0, 0, 1], place: 'land', water: [0, -4, 0] };
  /** Where a hand can go, for each of the things that it can do. */
  private readonly sites = {
    take: [Infinity, 0, 0] as Point,
    pet: [Infinity, 0, 0] as Point,
    feed: [Infinity, 0, 0] as Point,
  };
  private asking: Piggyback | null = null;
  private readonly hand: Point = [0, 0, 0];
  private readonly spot: Point = [0, 0, 0];
  private readonly nose: Point = [0, 0, 1];
  private bowls: readonly Bowl[] = [];
  private looks = 0;
  /** Seconds that the bowl with the egg in it has been gone for. */
  private gone = 0;
  /** What a small one makes of where it is. */
  private calm = 0;
  private out = 0;
  private settled = 0;
  private peek = 0;
  private peeks = 5;
  private turned = 0;
  private visit = VISITS[0] / 2;
  private pressed = 0;
  private asks = 6;
  /** Seconds for which whoever is in there is wide awake, and until it knocks by itself. */
  private stirred = 0;
  private knocks = 9;
  private beats = 0;
  private wild: Vec3 | null = null;
  private told = '';
  private warned = 0;
  private readonly ear = new Ear(0.35);
  private readonly calls = new Ear(0.4);
  private rest: BufferGeometry | null = null;
  private readonly skins = new Map<number, BufferGeometry>();
  private readonly reined = new Set<Piggyback>();
  private readonly fars = new Map<EntityId, number>();
  private slot = 0;
  /** The hour of the last frame, and whether far more time than that has gone by since. */
  private last = 0;
  private slept = false;

  constructor(
    private readonly senses: RaiseSenses,
    private readonly living: Pick<LivingSea, 'sea'>,
  ) {
    this.mounts = [
      this.mount('raised', () => this.own),
      this.mount('raised_guest', () => this.guest),
    ];
  }

  private get sea(): Sea {
    return this.living.sea;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Somebody is being raised already');
    this.services = services;
    const cast = (this.cast = new Cast(services, this.senses));
    const kind = services.content.bundle.creatures.find(
      (one): one is CreatureDefinition => one.habit === HABIT && !one.deprecated,
    );
    const herd = cast.draw(HABIT, piggybackLook, MOST);
    this.manner = [herd.extra('mien'), herd.extra('face')];
    this.eggs = cast.crowd(broodEggLook, EGGS);
    this.states = [this.eggs.extra('hatch'), this.eggs.extra('lit')];
    if (kind) {
      this.grounds = (kind.grounds ?? []).map(({ at }) => at);
      cast.offer(HABIT, kind);
      if (kind.scanDiscovery) this.find = discoveryId(kind.scanDiscovery);
    }
    const { senses, sites } = this;
    const small = { aim: 0, yields: false };
    const ids = { take: 'raise_take', pet: 'raise_pet', feed: 'raise_feed' } as const;
    /** It is as easy to look at as it is large. */
    const wide = () => 0.2 + 0.32 * (this.asking?.grown ?? 0);
    const head = (position: Point) => ({
      ...{ ...small, position, radius: IN_REACH + 0.6 },
      get girth() {
        return wide();
      },
    });
    this.off.push(
      senses.offer(
        entityId(ids.take),
        'use',
        null,
        { ...small, position: sites.take, radius: TAKES, girth: 0.22 },
        () =>
          senses.pack.room() ? { text: 'Take it' } : { text: 'No room for it', blocked: true },
      ),
      senses.offer(entityId(ids.pet), 'pet', this.find, head(sites.pet), () => ({
        text: this.asking?.mood === 'torn' ? 'Let it go' : 'Pet',
      })),
      senses.offer(entityId(ids.feed), 'use', this.find, head(sites.feed), () => ({
        text: 'Feed it',
      })),
      services.bus.on('interaction:performed', ({ target }) => {
        if (target === ids.take) this.take();
        else if (target === ids.pet) this.stroke();
        else if (target === ids.feed) this.feed();
      }),
      services.bus.on('save:loaded', () => {
        this.forget();
      }),
    );
  }
  private manner: ReturnType<Herd['extra']>[] = [];
  private states: ReturnType<Herd['extra']>[] = [];

  private forget(): void {
    this.own = this.guest = this.leaver = this.friend = this.kin = this.lap = this.shell = null;
    this.asking = null;
    this.senses.lap.forget();
    this.gone = this.calm = this.out = this.settled = this.peek = 0;
    this.looks = 0;
    this.visit = VISITS[0] / 2;
    this.told = '';
    for (const site of Object.values(this.sites)) site[0] = Infinity;
  }

  private keep(): void {
    this.services?.bus.emit('save:requested', { reason: 'checkpoint' });
  }
  private cue(name: string, at: Vec3, again = 40, size = 1, who = 0): void {
    this.cast?.sing(name, at, again, { who, size });
  }
  /** Say it once, for as long as nothing else has been said. */
  private tell(text: string): void {
    if (this.told === text) return;
    this.told = text;
    this.senses.notify(text);
  }

  // ------------------------------------------------------------------------------------- The egg

  /** Pick up the one that lies out there. */
  private take(): void {
    const { wild, senses } = this;
    if (!wild || !senses.pack.give()) return;
    this.cue('egg_knock', wild, 0);
    this.stirred = 6;
    this.wild = null;
    this.sites.take[0] = Infinity;
    this.keep();
  }

  private bowlOf(nest: Berth | null | undefined): Bowl | null {
    return (
      (nest && this.bowls.find(({ home, piece }) => home === nest.home && piece === nest.piece)) ??
      null
    );
  }

  /** What can be done with that bowl, or null for nothing. */
  label(home: number, piece: number, warm: boolean): string | null {
    const { record, own, senses, lap } = this;
    const here = (nest: Berth | null | undefined) => nest?.home === home && nest.piece === piece;
    if (lap || senses.lap.amount > 0) return null;
    if (here(record.egg?.nest)) {
      if (record.ready) return 'Pick it up';
      return warm ? 'Lay a hand on the egg' : 'Lay a hand on the egg · no power';
    }
    if (own?.mood === 'bed' && here(record.nest)) return 'Pick it up';
    return !record.egg?.nest && !record.young && senses.pack.egg() ? 'Put the egg in' : null;
  }

  /** Both hands are needed for that, or are at it already. */
  lifts(home: number, piece: number): boolean {
    return this.held || this.label(home, piece, true) === 'Pick it up';
  }

  /** Do that. */
  use(home: number, piece: number): void {
    const { record, own, senses, services } = this;
    this.bowls = senses.bowls();
    const bowl = this.bowlOf({ home, piece });
    const said = this.label(home, piece, bowl?.warm ?? false);
    const hour = this.hour;
    if (!bowl || !services || !said) return;
    const [x, y, z] = bowl.at;
    const egg: Point = [x, y + TALL, z];
    if (record.egg?.nest && record.ready) this.lift(false, bowl);
    else if (own?.mood === 'bed') this.lift(true, bowl);
    else if (record.egg?.nest) {
      const { heat } = record.egg;
      const felt = record.warm(hour);
      this.stirred = 7;
      this.cue('egg_beat', egg, 60);
      if (!bowl.warm) {
        this.told = '';
        this.tell(heat < 0.15 ? 'Stone cold. The nest has no power.' : 'The nest has no power.');
      } else if (felt && record.egg.ripe > 0.12) this.tell('Something turns over under your hand.');
    } else if (senses.pack.take()) {
      record.lay({ home, piece }, hour);
      this.told = '';
      this.tell('It sits well in there. Now it needs time, and the power on.');
      this.cue('egg_knock', egg, 0);
      this.stirred = 8;
      this.keep();
    }
    senses.relabel();
  }

  private get hour(): number {
    const { sky, clock } = this.services ?? {};
    return sky?.seconds ?? clock?.elapsed ?? 0;
  }

  /** Both hands round it. */
  private lift(born: boolean, bowl: Bowl): void {
    const { senses, record } = this;
    const seed = record.egg?.seed ?? record.young?.seed ?? 0;
    this.lap = { born, t: 0, seed, bowl };
    const [x, y, z] = bowl.at;
    senses.lap.take([x, y + (born ? 0.07 : TALL), z], girthAt(0, born));
    if (this.own) this.own.become('held');
  }

  /** They have something alive in their hands now. */
  get held(): boolean {
    return this.lap !== null;
  }

  /** They take their hands away. It is put back, unless it is out already. */
  putBack(): void {
    const { lap } = this;
    if (!lap) return;
    if (lap.born || lap.t >= OPENS) this.shoulder();
    else {
      this.lap = null;
      this.senses.lap.leave();
      this.stirred = 6;
    }
  }

  /** From their hands to where it wants to be. */
  private shoulder(): void {
    const { lap, own, senses, record } = this;
    if (!lap) return;
    const { off } = shellAt(lap.t);
    if (!lap.born)
      this.shell = {
        at: [...(senses.lap.at as Point)],
        off: max(off, ALL_OFF),
        low: lap.bowl.floor,
        seed: lap.seed,
      };
    this.lap = null;
    senses.lap.leave();
    if (record.young) record.young.nested = false;
    own?.hop();
    if (!lap.born) this.tell('It seems to think that you laid it.');
    this.keep();
  }

  /** What goes on between their hands. */
  private hatches(dt: number): void {
    const { senses, record, lap, cast } = this;
    senses.lap.step(dt);
    if (!lap || !cast) return;
    const before = lap.t;
    lap.t += dt;
    const { t, born, seed } = lap;
    const { at, front } = senses.lap;
    for (const what of saidIn(before, t, born)) {
      const egg = what === 'knock' || what === 'crack' || what === 'shards';
      if (what === 'shards' || what === 'crack') cast.cue(`egg_${what}`, at);
      else this.cue(egg ? `egg_${what}` : `piggy_${what}`, at, 60, 1, this.voiceOf(seed));
    }
    if (!born && t >= OPENS && record.egg) {
      record.hatch(this.hour);
      this.own = new Piggyback(seed, 0);
      this.own.become('held');
      this.keep();
    }
    senses.lap.shape(girthAt(t, born));
    if (this.own) this.lay(this.own, born ? cuddledAt(t) : smallAt(t), at, front, dt);
    if (t > (born ? HELD : BORN)) this.shoulder();
  }

  /** Hold it like this. */
  private lay(own: Piggyback, how: Small, at: Vec3, front: Vec3, dt: number): void {
    const { spot, nose, sea, carer } = this;
    spot[0] = at[0] - front[0] * how.near;
    spot[1] = at[1] + how.up;
    spot[2] = at[2] - front[2] * how.near;
    own.set(spot, lies(how, front, nose));
    own.rests(sea, dt, carer.eye, how);
    own.tuck = how.tuck;
  }

  private readonly voiceOf = (seed: number) => Math.floor(seed * 97);

  // -------------------------------------------------------------------------------- The small one

  /** Where it sits: on their left shoulder, and further forward when it wants to see something. */
  private seat(dt: number): Point {
    const { carer, spot, peek } = this;
    const { eye, front } = carer;
    // Their body comes round a little after their head.
    const to = atan2(front[0], front[2]);
    const off = atan2(sin(to - this.turned), cos(to - this.turned));
    this.turned += off * (1 - Math.exp(-9 * dt));
    const [s, c] = [sin(this.turned), cos(this.turned)];
    const [fore, left] = [-0.1 + 0.36 * peek, 0.24 + 0.01 * peek];
    spot[0] = eye[0] + s * fore + c * left;
    spot[1] = eye[1] - 0.225 + 0.03 * peek;
    spot[2] = eye[2] + c * fore - s * left;
    return spot;
  }

  private perch(own: Piggyback, dt: number, afraid: boolean): void {
    const { sea, carer, nose } = this;
    const { speed } = sea.visitor;
    const moves = carer.place === 'sea' ? speed : 0;
    this.peeks -= dt;
    if (this.peeks < 0) {
      this.peeks = 9 + 17 * chance(sea.time);
      if (this.peek < 0.2 && !afraid) this.cue('piggy_chirp', own.rover.position, 50, 1, this.voiceOf(own.seed)); // prettier-ignore
    }
    const out = !afraid && this.peeks < 6 && moves < 3.4;
    this.peek = settle(this.peek, out ? 1 : 0, out ? 3.2 : 5, dt);
    const at = this.seat(dt);
    const a = this.turned - 0.35 * this.peek;
    nose[0] = sin(a);
    nose[1] = 0.12 + 0.05 * uneven(sea.time * 1.3);
    nose[2] = cos(a);
    own.set(at, nose);
    own.rests(sea, dt, carer.eye, {
      ...{ shut: afraid ? 1 : 0, ears: afraid ? -1 : 0.4 + 0.5 * uneven(sea.time * 0.7) },
      ...{ tilt: 0.3 * uneven(sea.time * 0.9) * this.peek, tuck: 0.5, glow: 0.3 + 0.5 * sea.dark },
      watches: this.peek > 0.4 && uneven(sea.time * 0.37) > -0.2,
    });
  }

  private naps(own: Piggyback, bowl: Bowl, dt: number): void {
    const { sea, carer, spot, nose } = this;
    const [x, y, z] = bowl.at;
    const near = apart(bowl.at, carer.eye) < 1.5;
    const breath = uneven(sea.time * 1.15);
    [spot[0], spot[1], spot[2]] = [x, y + 0.06 + 0.004 * breath, z];
    const a = own.seed * 6;
    [nose[0], nose[1], nose[2]] = [sin(a) * 0.99, 0.1, cos(a) * 0.99];
    own.bring(spot, nose, 6, dt);
    const wakes = near && this.settled > 1 ? 0.75 : 0;
    own.rests(sea, dt, carer.eye, {
      ...{ shut: 1 - wakes, ears: wakes ? 0.5 : -0.4, watches: wakes > 0, glow: 0.3 },
      rise: 0,
    } as Parameters<Piggyback['rests']>[3]);
    own.tuck = settle(own.tuck, 1, 3, dt);
    this.asks -= dt;
    if (this.asks < 0) {
      this.asks = 8 + 6 * chance(sea.time);
      this.cue('piggy_sleep', own.rover.position, 90, 1, this.voiceOf(own.seed));
    }
  }

  /** Where one that fits on a shoulder would like to be. */
  private keepSmall(own: Piggyback, dt: number): void {
    const { sea, carer, record } = this;
    const { eye, place } = carer;
    const { visitor, around } = sea;
    const { young } = record;
    const p = own.rover.position;
    const afraid = place === 'sea' && !!within(eye, around.hunters, 15);
    const bowl = this.bowlOf(record.nest);
    const off = bowl ? apart(bowl.at, eye) : Infinity;
    if (own.mood === 'held') own.become('perched');
    if (own.mood === 'hops') {
      if (own.since < HOPS) return;
      own.become(young?.nested ? 'bed' : 'perched');
      this.peeks = 7;
      this.calm = this.settled = 0;
    }
    if (own.mood === 'bed') {
      this.settled += dt;
      if (bowl && off < MISSES && place === 'home') {
        this.naps(own, bowl, dt);
        return;
      }
      if (young) young.nested = false;
      if (off < 9) own.hop();
      else own.become('perched');
      return;
    }
    if (own.mood === 'perched') {
      this.perch(own, dt, afraid);
      const quiet = place === 'sea' && visitor.near && !visitor.craft && visitor.speed < 1.3;
      const free = quiet && !afraid && eye[1] < -1.4 && dread(around, eye[1], 0.4) < 0.4;
      this.calm = free ? this.calm + dt : 0;
      const waits = record.young && record.young.grown >= SHOULDER ? 1.5 : DARES;
      if (this.calm > waits) {
        this.calm = this.out = 0;
        own.become('follows');
        this.cue('piggy_chirp', p, 50, 1, this.voiceOf(own.seed));
        return;
      }
      this.settled = place === 'home' && off < BED ? this.settled + dt : 0;
      if (this.settled > 3.5 && bowl && young) {
        young.nested = true;
        this.settled = 0;
        own.hop();
      }
      return;
    }
    // It is out by itself, and only for as long as nothing happens.
    this.out += dt;
    const far = apart(p, eye);
    const hasty = visitor.speed > TOO_FAST || afraid || place !== 'sea' || visitor.craft;
    const busy = ['comes', 'asks', 'petted', 'glad', 'eats'].includes(own.mood);
    const grows = !!young && young.grown >= SHOULDER;
    if (!hasty && (this.out < OUTING || busy || grows)) return;
    if (far < 3.4 && place !== 'craft') own.hop();
    else if (far > 8 || place !== 'sea') own.become('perched');
    if (own.carried) this.peek = 0;
  }

  // ---------------------------------------------------------------------------- Whoever is raised

  private raise(dt: number): void {
    const { record, carer, sea } = this;
    const { young } = record;
    if (!young) {
      this.own = null;
      return;
    }
    if (!this.own) {
      const own = (this.own = new Piggyback(young.seed, young.grown));
      own.set(carer.eye, carer.front);
      this.turned = atan2(carer.front[0], carer.front[2]);
      if (own.small) own.become(young.nested ? 'bed' : 'perched');
    }
    const { own } = this;
    own.hungry = record.hungry;
    const inside = own.small && (own.carried || own.mood === 'hops' || carer.place !== 'sea');
    const want = inside ? min(young.grown, SHOULDER - 1e-3) : young.grown;
    const before = own.grown;
    own.grown = this.slept ? want : min(want, before + SHOOTS * dt);
    if (before < SHOULDER && own.grown >= SHOULDER) {
      this.tell('It no longer fits on your shoulder. It did try.');
      record.nest = null;
    }
    if (before < CARRIES && own.grown >= CARRIES)
      this.tell('It keeps coming up under you. There is room to hold on.');
    if (this.lap) return;
    if (own.small) this.keepSmall(own, dt);
    // Whoever is put on a shoulder now has nowhere else to be.
    own.update(sea, dt, carer, own.mood === 'hops' ? this.hopsTo(dt) : null);
    if (own.mood === 'parting' && own.since > PARTS) this.release(own);
  }

  private hopsTo(dt: number): Vec3 {
    const bowl = this.record.young?.nested ? this.bowlOf(this.record.nest) : null;
    if (!bowl) return this.seat(dt);
    const [x, y, z] = bowl.at;
    return [x, y + 0.06, z];
  }

  /** It may go. */
  private release(own: Piggyback): void {
    const { kin, record } = this;
    if (!record.release()) return;
    own.free = true;
    own.stays = 0;
    own.leaveWith(kin?.middle ?? null);
    this.leaver = own;
    this.own = null;
    this.visit = VISITS[1];
    this.keep();
  }

  /** Its own kind, for one that is grown up. */
  private called(dt: number): void {
    const { sea, carer, own, record, leaver, cast } = this;
    const { visitor, around } = sea;
    const wet = carer.place === 'sea' && visitor.near && !visitor.craft;
    this.asks -= dt;
    if (!this.kin && own && own.grown >= 1 && record.wanted && wet && this.asks < 0) {
      this.asks = 9;
      const idle = ['follows', 'plays', 'noses', 'comes', 'asks'].includes(own.mood);
      const calm = !within(carer.eye, around.hunters, 45) && dread(around, carer.eye[1], 0.4) < 0.3;
      if (idle && calm && carer.eye[1] < -3 && apart(own.rover.position, carer.eye) < 18) {
        this.kin = Kindred.from(sea, carer.eye, carer.front, own.seed);
        if (this.kin) {
          record.heard();
          own.kin = this.kin.middle;
          own.become('torn');
          this.told = '';
          this.tell('Two large shapes in the haze. They call, and it listens.');
          this.keep();
        }
      }
    }
    const { kin } = this;
    if (kin && cast) {
      const before = kin.leaves;
      const mind = own ?? leaver;
      kin.update(sea, dt, carer.eye, mind?.rover.position ?? carer.eye);
      if (kin.voice) this.cue('piggy_far', kin.voice.rover.position, 60, 1, 60);
      if (!wet && own) kin.leaves = true;
      if (leaver && apart(leaver.rover.position, kin.middle) < 9) kin.leaves = true;
      if (kin.leaves && !before && own) {
        own.kin = null;
        this.tell('They have gone. It stayed.');
      }
      if (kin.over) this.kin = null;
    }
    if (leaver) {
      leaver.update(sea, dt, carer, null);
      if (leaver.kin === null || apart(leaver.rover.position, carer.eye) > GONE) this.leaver = null;
    }
  }

  /** One that was let go remembers them. */
  private visits(dt: number): void {
    const { sea, carer, record, kin, leaver } = this;
    const { visitor, around } = sea;
    const wet = carer.place === 'sea' && visitor.near && !visitor.craft && carer.eye[1] < -2;
    const call = this.calls.hear(around.whistles, dt, carer.eye, 40);
    this.pressed += dt;
    if (!this.guest) {
      this.visit -= dt;
      if (call === 'short-long' && this.pressed > PRESSED) this.visit = min(this.visit, 4);
      if (this.visit > 0 || !wet || kin || leaver || !record.free.length) return;
      this.friend = record.free[Math.floor(chance(sea.time) * record.free.length)] ?? null;
      if (!this.friend) return;
      this.guest = new Piggyback(this.friend.seed, 1);
      this.guest.free = true;
      this.pressed = 0;
    }
    const { guest } = this;
    guest.update(sea, dt, carer, null);
    const far = apart(guest.rover.position, carer.eye);
    if (guest.mood !== 'goes' || far < 70) return;
    this.guest = this.friend = null;
    this.visit = VISITS[0] + (VISITS[1] - VISITS[0]) * chance(sea.time * 1.9);
  }

  // ------------------------------------------------------------------------------ What hands can do

  private stroke(): void {
    const { asking, record } = this;
    if (!asking?.pet()) return;
    if (asking === this.own) record.stroke();
  }
  private feed(): void {
    const { own, record, senses } = this;
    if (!own || !senses.pack.feed()) return;
    own.feed();
    record.feed();
    this.keep();
  }

  /** Where the hand that strokes it lies now, or null while nobody does. */
  get palm(): Vec3 | null {
    for (const one of [this.own, this.guest])
      if (one?.mood === 'petted' || one?.mood === 'parting') return one.palm(this.hand);
    return null;
  }
  letGo(): void {
    this.own?.letGo();
    this.guest?.letGo();
  }

  /** Which of them can be reached now, and how. */
  private offers(): void {
    const { sites, sea, carer, own, guest, wild, senses, spot } = this;
    const { eye, gaze, place } = carer;
    for (const site of Object.values(sites)) site[0] = Infinity;
    if (wild && apart(wild, eye) < TAKES + 2) for (const k of AXES) sites.take[k] = wild[k];
    this.asking = null;
    this.fars.clear();
    const free = place === 'sea' && sea.visitor.near && !sea.visitor.craft;
    for (const [i, one] of [own, guest].entries()) {
      const { kind } = this.mounts[i] ?? {};
      if (!one || !kind || one.carried || one.mood === 'hops') continue;
      const { position: p } = one.rover;
      const brow = one.crown(spot);
      const far = apart(brow, eye);
      const along = AXES.reduce<number>((sum, k) => sum + (brow[k] - eye[k]) * gaze[k], 0);
      const beside = Math.sqrt(max(0, far * far - along * along));
      const looked = along > 0 && beside < 0.24 + 0.42 * one.grown;
      const reachable = free && looked && one.offers(far - 0.35 * one.grown, eye);
      if (reachable && !this.asking) {
        this.asking = one;
        const eats = one === own && one.hungry && one.mood !== 'torn' && senses.pack.food();
        const to = eats ? sites.feed : sites.pet;
        for (const k of AXES) to[k] = brow[k];
      }
      const willing =
        one.mood === 'carries' ||
        (one.strong && free && !reachable && ['follows', 'plays', 'noses', 'comes', 'asks', 'waits', 'glad'].includes(one.mood)); // prettier-ignore
      if (willing) this.fars.set(kind, max(0, apart(p, eye) - 0.4 * lengthAt(one.grown)));
    }
  }

  /** What `Hitch` has to know about one of them. */
  private mount(name: string, who: () => Piggyback | null): Mount {
    const kind = entityId(name);
    const outer = (): Pick<Piggyback, 'grown' | 'size'> => who() ?? { grown: 1, size: 1 };
    const life = {
      find: () => this.find,
      far: () => this.fars.get(kind) ?? Infinity,
      skin: () => this.skin(outer().grown),
      rein: (eye: Vec3, look: Vec3, ahead: number, left: number, dt: number) => {
        const one = who();
        if (!one) return;
        this.reined.add(one);
        one.steer(this.sea, dt, eye, look, ahead, left);
      },
    };
    return {
      kind,
      get find() {
        return life.find();
      },
      get far() {
        return life.far();
      },
      skin: life.skin,
      get back() {
        const { size } = outer();
        return { fore: 0.75 * size, aft: -0.3 * size, wide: 0.22 * size };
      },
      voices: ['piggy'],
      get beat() {
        return who()?.rover.beat ?? 0;
      },
      place: (x, y, z, out) => {
        who()?.place(x, y, z, out);
      },
      rein: life.rein,
      ward: (from) => {
        this.ward(who(), from);
      },
    };
  }

  /** Nobody touches whoever is on its back. */
  private ward(one: Piggyback | null, from: Vec3): void {
    if (!one || this.warned > 0) return;
    this.warned = 6;
    this.cue('piggy_call', one.rover.position, 20, 1.6, this.voiceOf(one.seed));
    this.services?.bus.emit('wildlife:alarm', {
      position: [from[0], from[1], from[2]],
      metres: 40,
    });
  }

  private get still(): BufferGeometry | null {
    const herd = this.cast?.herd(HABIT);
    if (!herd) return null;
    if (this.rest) return this.rest;
    // The same numbers as the ones that are drawn, without those of each of them.
    const { geometry } = herd.mesh;
    const rest = (this.rest = new BufferGeometry());
    rest.setIndex(geometry.getIndex());
    for (const name of ['position', 'normal', 'limb', 'young'])
      if (geometry.hasAttribute(name)) rest.setAttribute(name, geometry.getAttribute(name));
    return rest;
  }

  private skin(grown: number): BufferGeometry {
    const step = min(1, Math.round(grown / STEP) * STEP);
    let skin = this.skins.get(step);
    if (!skin) {
      const { still } = this;
      skin = still ? skinOf(still, step) : new BufferGeometry();
      for (const old of this.skins.values()) old.dispose();
      this.skins.clear();
      this.skins.set(step, skin);
    }
    return skin;
  }

  // ------------------------------------------------------------------------------------ Every frame

  update(dt: number): void {
    const { services, cast, senses, carer, record, sea } = this;
    if (!services || !cast || services.clock.paused) return;
    cast.begin(dt);
    const { eye, gaze, front, water } = carer;
    for (const k of AXES) {
      eye[k] = cast.eye[k];
      gaze[k] = cast.gaze[k];
    }
    const flat = hypot(gaze[0], gaze[2]);
    if (flat > 0.08) [front[0], front[2]] = [gaze[0] / flat, gaze[2] / flat];
    carer.place = senses.place();
    if (carer.place === 'sea' && eye[1] < -0.8) for (const k of AXES) water[k] = eye[k];
    this.warned = max(0, this.warned - dt);
    this.stirred = max(0, this.stirred - dt);

    this.looks -= dt;
    if (this.looks <= 0) {
      this.looks = 0.5;
      this.bowls = senses.bowls();
    }
    const { egg } = record;
    const bowl = this.bowlOf(egg?.nest);
    this.gone = egg?.nest && !bowl ? this.gone + dt : 0;
    if (this.gone > 2 && !this.lap && senses.pack.give()) {
      record.lift();
      this.gone = 0;
      senses.notify('You have the egg back.');
    }
    const { own, hour } = this;
    this.slept = abs(hour - this.last) > NIGHT;
    this.last = hour;
    record.pass(hour, {
      warm: bowl?.warm ?? false,
      together: carer.place === 'home' || (!!own && own.mood !== 'away' && own.mood !== 'waits'),
      held: this.held,
    });

    const on = senses.holding();
    for (const [i, one] of [this.own, this.guest].entries()) {
      if (!one) continue;
      const carries = !!on && on === this.mounts[i];
      one.carry(carries);
      // They are on their way on to it, and it waits for them.
      if (carries && !this.reined.has(one)) one.steer(sea, dt, eye, one.rover.nose, -1, 0);
    }
    this.reined.clear();

    this.hatches(dt);
    this.raise(dt);
    this.called(dt);
    this.visits(dt);
    this.wilds(cast);
    this.offers();
    this.drawEggs(cast, dt);
    this.drawAll(cast);
    cast.end();
  }

  /** The nearest that lies out there, for as long as there is any use for one. */
  private wilds({ eye }: Cast<typeof HABIT>): void {
    const { record, senses, sea } = this;
    const last = this.wild;
    this.wild = null;
    if (!record.seeks(this.hour) || senses.pack.egg()) return;
    let least = SEEN;
    for (const at of this.grounds) {
      const far = apart(at, eye);
      if (far >= least) continue;
      least = far;
      this.wild = at;
    }
    const { wild } = this;
    if (!wild) return;
    if (last?.[0] === wild[0] && last[2] === wild[2]) {
      this.wild = last;
      return;
    }
    const bed = sea.floor(wild[0], wild[2], wild[1] + 2);
    if (bed === null) this.wild = null;
    else this.wild = [wild[0], bed + 0.8 * TALL, wild[2]];
  }

  private drawEggs(cast: Cast<typeof HABIT>, dt: number): void {
    const { record, eggs, states, senses, wild, sea, lap, stirred } = this;
    const [hatch, light] = states;
    if (!eggs || !hatch || !light) return;
    let shown = 0;
    this.beats += dt * (stirred > 0 || lap ? 1.5 : 1.05);
    const beat = thump(this.beats);
    const strikes = Math.floor(this.beats) !== Math.floor(this.beats - dt * 1.05);
    const { eye } = cast;
    const nose: Point = [0, 0, 1];
    const put = (
      at: Vec3,
      seed: number,
      how: {
        ripe: number;
        crack?: number;
        off?: number;
        through: number;
        low: number;
        tips?: number;
      },
    ) => {
      // prettier-ignore
      const { ripe, crack = 0, off = -1, through, low, tips = 0 } = how;
      nose[1] = tips;
      const drawn: Drawn = { position: at, nose, roll: 0.7 * tips, beat: this.beats };
      eggs.put(shown, drawn, 0, seed);
      hatch.setXYZ(shown, ripe, crack, off);
      light.setXYZ(shown, through, beat * (0.4 + 0.6 * ripe), max(0, at[1] - low));
      shown++;
    };
    const { egg } = record;
    const bowl = lap?.bowl ?? this.bowlOf(egg?.nest);
    if (lap && !lap.born) {
      const { crack, off, jolt } = shellAt(lap.t);
      put(senses.lap.at, lap.seed, {
        ...{ ripe: 1, crack, off, tips: jolt, low: lap.bowl.floor },
        through: 0.35 + 0.65 * ease(lap.t, 0.4, 2),
      });
    } else if (egg?.nest && bowl) {
      const [x, y, z] = bowl.at;
      const back = senses.lap.amount > 0;
      const at: Vec3 = back ? senses.lap.at : [x, y + TALL - 0.006, z];
      const far = apart(at, eye);
      const { ripe } = egg;
      const wakes = this.knock(cast, at, dt, ripe, record.ready ? 5 : 26, far);
      const tips = wakes * (0.02 + 0.03 * ripe);
      put(at, egg.seed, {
        ...{ ripe, low: back ? bowl.floor : y, tips },
        through: 0.22 + 0.5 * ease(2.2 - far, 0, 1.2) * (bowl.warm ? 1 : 0.4),
      });
      if (strikes && far < 3.4) this.cue('egg_beat', at, 200);
      if (record.ready && far < 9 && this.carer.place === 'home') this.tell('The egg wants out.');
    }
    if (wild) {
      const far = apart(wild, eye);
      const wakes = this.knock(cast, wild, dt, 0.7, 19, far);
      put(wild, 0.37, {
        ...{ ripe: 0.12, low: wild[1] - 0.8 * TALL, tips: 0.12 + 0.03 * wakes },
        through: max(0.3 + 0.3 * sea.dark, lit(sea.lamps, wild)),
      });
      const glow = (0.24 + 0.34 * sea.dark) * (0.3 + beat);
      if (far < 40) sea.halo([wild[0], wild[1] + 0.22, wild[2]], 1 + 0.035 * far, glow, 'amber');
      if (strikes && far < 15) this.cue('egg_beat', wild, 90);
    }
    const { shell } = this;
    if (shell) {
      shell.off += dt;
      put(shell.at, shell.seed, { ripe: 1, crack: 1, off: shell.off, through: 0, low: shell.low });
      if (shell.off > ALL_OFF + 9 && apart(shell.at, eye) > 5) this.shell = null;
    }
    eggs.show(shown);
  }

  /** It knocks now and then, and whenever somebody whistles. Returns how hard it shakes. */
  private knock(
    cast: Cast<typeof HABIT>,
    at: Vec3,
    dt: number,
    ripe: number,
    every: number,
    far: number,
  ): number {
    this.knocks -= dt;
    const call = this.ear.hear(this.sea.around.whistles, dt, at, HEARS);
    if (call) {
      this.stirred = 6;
      this.knocks = 0;
    }
    if (this.knocks <= 0 && (ripe > 0.45 || call)) {
      this.knocks = every * (0.7 + 0.7 * chance(cast.time.value));
      this.shook = 0;
      if (far < 26) this.cue('egg_knock', at, 60);
    }
    this.shook += dt;
    return Math.exp(-5 * this.shook) * sin(this.shook * 38);
  }
  private shook = 9;

  /** Whoever cannot be seen from here does not have to be drawn. */
  private put(
    one: {
      readonly rover: Drawn;
      readonly mien: Point;
      readonly face: Point;
      readonly light: number;
    },
    seed: number,
    grown: number,
    tuck: number,
  ): void {
    const { cast, slot } = this;
    const herd = cast?.herd(HABIT);
    const [mien, face] = this.manner;
    if (!herd || !mien || !face || slot >= MOST) return;
    const { rover } = one;
    const { position, nose, roll, beat, bend = 0, rise = 0, push = 0 } = rover;
    const drawn: Drawn = {
      ...{ position, nose, roll, beat, bend, rise },
      push: tuck > 0.02 ? -tuck : push,
    };
    herd.put(slot, drawn, one.light, grown, sizeAt(grown));
    mien.setXYZ(slot, one.mien[0], one.mien[1], seed);
    face.setXYZ(slot, ...one.face);
    this.slot++;
  }

  /** A small one that holds on to the back of a grown one. */
  private passenger(on: Pick<Piggyback, 'rover' | 'mien' | 'light'>, seed: number): void {
    const { rover } = on;
    const { nose: n, position: p, roll } = rover;
    const high = 0.5;
    const back = 0.95;
    const flat = max(1e-3, hypot(n[0], n[2]));
    const [ux, uy, uz] = [(-n[0] * n[1]) / flat, flat, (-n[2] * n[1]) / flat];
    const [rx, rz] = [n[2] / flat, -n[0] / flat];
    const [c, s] = [cos(roll), sin(roll)];
    const at: Point = [
      p[0] + (ux * c - rx * s) * high - n[0] * back,
      p[1] + uy * c * high - n[1] * back,
      p[2] + (uz * c - rz * s) * high - n[2] * back,
    ];
    const { time } = this.sea;
    this.put(
      {
        rover: { position: at, nose: n, roll, beat: rover.beat, push: 0 },
        mien: [on.mien[0] * 0.6, 0.4 + 0.5 * uneven(time * 0.9 + seed * 7), seed],
        face: [0.6 * sin(time * 0.4 + seed * 5), 0.15, 0.2 * sin(time * 0.7)],
        light: on.light,
      },
      seed,
      RIDER,
      0.55,
    );
  }

  private drawAll(cast: Cast<typeof HABIT>): void {
    const { own, guest, leaver, kin, sea, carer, friend, record } = this;
    this.slot = 0;
    for (const one of [own, guest, leaver]) {
      if (!one) continue;
      const { rover, act, seed, grown, mood } = one;
      const { position: p } = rover;
      const hidden = one.carried && carer.place === 'craft';
      if (act) this.says(one, act);
      if (one.splashes) this.splash(one);
      if (hidden || mood === 'away') continue;
      this.put(one, seed, grown, one.tuck);
      if (
        mood !== 'perched' &&
        mood !== 'held' &&
        mood !== 'petted' &&
        mood !== 'parting' &&
        mood !== 'carries'
      )
        // prettier-ignore
        cast.trace(HABIT, p, rover.nose, parts, sizeAt(grown));
      if (!one.carried && sea.dark > 0.2)
        sea.halo(p, 0.5 + 1.3 * sizeAt(grown), 0.07 * sea.dark * one.light);
      if (one === guest && friend && record.mother(friend)) this.passenger(one, abs(sin(seed * 9)));
    }
    for (const [i, one] of (kin?.all ?? []).entries()) {
      this.put(one, one.seed, 1, 0);
      cast.trace(HABIT, one.rover.position, one.rover.nose, parts, 1);
      if (i) this.passenger(one, 0.71);
    }
    cast.herd(HABIT)?.show(this.slot);
  }

  private says(one: Piggyback, act: NonNullable<Piggyback['act']>): void {
    const { position: p } = one.rover;
    if (one.mood === 'away' || apart(p, this.carer.eye) > 70) return;
    const said = act === 'leap' ? 'glad' : act;
    this.cue(`piggy_${said}`, p, said === 'ask' ? 90 : 60, 1 + 0.75 * one.grown, this.voiceOf(one.seed)); // prettier-ignore
  }

  /** It comes up through the top of the water, or down on it. */
  private splash(one: Piggyback): void {
    const { sea, cast } = this;
    const { position: p, velocity: v } = one.rover;
    one.splashes = false;
    cast?.cue(v[1] > 0 ? 'piggy_leaps' : 'piggy_lands', p);
    if (sea.still) return;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 2 * PI;
      const out = 0.7 + 1.1 * chance(i * 3.7);
      const up = 2.2 + 3 * chance(i * 1.9);
      const push: Vec3 = [out * sin(a) + 0.3 * v[0], up, out * cos(a) + 0.3 * v[2]];
      const at: Vec3 = [p[0] + 0.7 * sin(a), 0.05, p[2] + 0.7 * cos(a)];
      sea.stir('spray', at, push, 0.05 + 0.1 * chance(i * 2.3), 1.3);
    }
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    for (const skin of this.skins.values()) skin.dispose();
    this.skins.clear();
    this.cast?.dispose();
    this.cast = this.eggs = this.services = null;
  }
}
