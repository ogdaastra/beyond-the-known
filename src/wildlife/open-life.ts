import type { InstancedBufferAttribute } from 'three';
import {
  SYSTEM_ORDER,
  discoveryId,
  entityId,
  type CreatureDefinition,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { Bloom } from './bloom';
import { Bonds } from './bonds';
import { Burble, IN_REACH } from './burble';
import type { Caller, Visit } from './caller';
import { AT_ONCE, footing } from '../core/walls';
import { Cast, type Part } from './cast';
import type { Familiar } from './familiar';
import { Falls, SCRAPS } from './falls';
import type { Herd } from './herd';
import { chance, flat, type Footing } from './land';
import type { LivingSea, Senses, Site } from './living-sea';
import { STROKE as CYCLE } from './pod';
import { dread, felt } from './neighbours';
import { openLooks, scrapLook, type Bodied, type OpenHabit } from './open-bodies';
import { Pack } from './pack';
import { Pasture } from './pasture';
import { Picker } from './picker';
import { Present, type Presents } from './present';
import type { Point } from './round';
import { Folding, Hearing, Rising } from './schools';
import { apart, pose, type Sea } from './sea';
import type { Shoal } from './shoal';
import { Tagalong } from './tagalong';
import { uneven } from '../core/uneven';

/** Whose kinds these are. */
const habits: Readonly<Record<OpenHabit, true>> = {
  mows_beds: true,
  clears_falls: true,
  drives_shoals: true,
  keeps_step: true,
  asks_for_touch: true,
  stops_dead: true,
  rises_at_dusk: true,
  hears_all: true,
  blooms: true,
};

const { abs, cos, exp, floor, hypot, max, min, sin } = Math;
/** What the open sea has to be told, and what it tells. */
export interface OpenSenses extends Pick<Senses, 'watch'> {
  /** Let somebody put out a hand to an animal, for as long as this place is within their reach. */
  stroke?(id: EntityId, discovery: DiscoveryId | null, site: Site): Unsubscribe;
  /** Let somebody take what an animal holds out to them, or has put down. */
  accept?(id: EntityId, site: Site): Unsubscribe;
  readonly presents?: Presents;
}
type Grown = CreatureDefinition & { readonly habit: OpenHabit };

const range: Readonly<Record<Bodied, number>> = {
  mows_beds: 85,
  clears_falls: 40,
  drives_shoals: 105,
  keeps_step: 60,
  asks_for_touch: 55,
  stops_dead: 80,
  rises_at_dusk: 85,
  hears_all: 75,
};
/** How far off something can be picked up that one of them has brought. */
const GIFT_REACH = 2.3;
/** Nothing further up or down than this can be seen from here, or matters. */
const HIGH = 110;
/** Balls that cover each body, for whoever points the scanner at any part of it. */
const parts = {
  thatch: [
    [0.9, 0, 0.5],
    [0.1, 0.05, 0.7],
    [-0.8, 0, 0.5],
  ],
  picker: [[0, 0.06, 0.26]],
  drover: [
    [0.6, 0, 0.3],
    [0, 0, 0.42],
    [-0.7, 0, 0.3],
  ],
  tagalong: [
    [0.3, 0, 0.26],
    [-0.15, 0, 0.3],
  ],
  burble: [
    [0.13, 0.02, 0.17],
    [-0.12, 0, 0.15],
  ],
} as const satisfies Record<string, readonly Part[]>;
/** Where the sea under the island stands. It is above the floor of the lowest halls too, and below their roofs. */
const UNDERSEA = -236;
/** Metres over the middle of its home that a school keeps to, where there is rock above it. */
const ROOM = 14;
/** Seconds between two times that small feet are heard. */
const PATTER = 14;
/** Seconds between two things that come down by themselves, where there is somebody to eat them. */
const RAINS = 38;
/** How much sooner it comes down at the height of a storm, which shakes everything loose. */
const SHAKES = 0.6;
/** Seconds between two when a storm has just gone, on the bed and anywhere round somebody. */
const FEEDS = 6;

/** Who lives in the open sea of the older regions, and how they get on with each other. */
export class OpenLife implements GameSystem {
  readonly id = 'open-life';
  /** Just after the sea, whose visitor, lights and shoals it shares. */
  readonly order = SYSTEM_ORDER.gameplay;
  readonly pastures: Pasture[] = [];
  readonly packs: Pack[] = [];
  readonly pickers: Picker[] = [];
  readonly tagalongs: Tagalong[] = [];
  readonly burbles: Burble[] = [];
  /** Which of those remember somebody, and how well. */
  readonly bonds = new Bonds();
  readonly present = new Present();
  readonly folding: Folding[] = [];
  readonly rising: Rising[] = [];
  readonly hearing: Hearing[] = [];
  readonly falls = new Falls();
  bloom: Bloom | null = null;
  /** One of these that is at the window of a home. The others of its kind stay away meanwhile. */
  caller: Visit | null = null;
  /** The planet's own count of seconds. */
  private hour = 0;
  /** Those that somebody is near enough to see. The others live by the hour alone. */
  private readonly awake = new Set<object>();
  private services: GameServices | null = null;
  private cast: Cast<OpenHabit> | null = null;
  private scraps: Herd | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly bed: Footing;
  private readonly spot: Point = [0, 0, 0];
  private readonly nose: Point = [0, 0, 1];
  /** How the soft ones hold themselves, which of them asks for a hand, and where to put it. */
  private manner: Readonly<Record<'mien' | 'face', InstancedBufferAttribute>> | null = null;
  private asking: Burble | null = null;
  private petted: Burble | null = null;
  private readonly hand: Point = [Infinity, 0, 0];
  private readonly under: Point = [0, 0, 0];
  /** Where to reach for what one of them has brought. */
  private readonly gift: Point = [Infinity, 0, 0];
  private readonly last = new Map<string, number>();

  constructor(
    private readonly senses: OpenSenses,
    private readonly living: LivingSea,
  ) {
    const { sea } = living;
    this.sea = sea;
    this.bed = { floor: (x, z, below) => sea.floor(x, z, below), clear: footing(sea.walls) };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The open sea is already alive');
    this.services = services;
    this.cast = new Cast(services, this.senses);
    for (const one of services.content.bundle.creatures)
      if (one.habit && one.habit in habits && !one.deprecated) this.people(one as Grown);
    if (this.pickers.length) {
      this.scraps = this.cast.crowd(scrapLook, SCRAPS);
    }
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.falls.scraps.length = 0;
        this.awake.clear();
        this.present.clear();
        for (const one of [...this.pickers, ...this.tagalongs, ...this.burbles, ...this.packs])
          one.reset();
        for (const one of this.rising) one.forget();
      }),
    );
  }

  private people(one: Grown): void {
    const { cast, services } = this;
    const { habit, grounds = [] } = one;
    if (!cast || !services || !grounds.length) return;
    if (habit === 'blooms') this.bloom = new Bloom(services.render, grounds);
    let total = 0;
    /** One that will know the explorer as well as all others of its kind around there do. */
    const local = <T extends { familiar: Familiar }>(one: T, at: Vec3): T => {
      one.familiar = this.living.familiars.of(habit, at);
      return one;
    };
    grounds.forEach((ground, n) => {
      const seed = n * 1.9 + 0.7;
      const { at } = ground;
      if (habit === 'mows_beds') this.pastures.push(local(new Pasture(ground, seed), at));
      if (habit === 'drives_shoals') this.packs.push(new Pack(ground, seed));
      if (habit === 'stops_dead') {
        const one = new Folding(ground, seed);
        local(one.shoal, at);
        this.folding.push(one);
      }
      if (habit === 'rises_at_dusk') {
        const one = new Rising(ground, seed);
        local(one.shoal, at);
        this.rising.push(one);
      }
      if (habit === 'hears_all') {
        const [, y] = at;
        const one = new Hearing(ground, seed, y < UNDERSEA ? UNDERSEA : y + ROOM);
        local(one.shoal, at);
        this.hearing.push(one);
      }
      for (let i = 0; i < ground.count; i++, total++) {
        if (habit === 'clears_falls') this.pickers.push(local(new Picker(ground, total), at));
        if (habit === 'asks_for_touch')
          this.burbles.push(new Burble(ground, total, this.bonds.of(total)));
        if (habit === 'keeps_step') this.tagalongs.push(local(new Tagalong(ground, total), at));
      }
    });
    if (habit !== 'blooms') {
      // One more for a window.
      const calls = habit === 'asks_for_touch' || habit === 'keeps_step' ? 1 : 0;
      const herd = cast.draw(habit, openLooks[habit], total + calls);
      if (habit === 'asks_for_touch') this.befriend(one, herd);
    }
    cast.offer(habit, one);
  }

  /** One of them at a time can be stroked: the one that asks for it. */
  private befriend({ id, scanDiscovery }: Grown, herd: Herd): void {
    this.manner = { mien: herd.extra('mien'), face: herd.extra('face') };
    const { services, hand } = this;
    const target = entityId(`pet_${id}`);
    const site = { position: hand, radius: IN_REACH, aim: 0, girth: 0.24, yields: false };
    const discovery = scanDiscovery ? discoveryId(scanDiscovery) : null;
    const stop = this.senses.stroke?.(target, discovery, site);
    if (stop) this.off.push(stop);
    if (services)
      this.off.push(
        services.bus.on('interaction:performed', (done) => {
          if (done.target === target && this.asking?.pet()) this.petted = this.asking;
        }),
      );
    if (!services || !this.senses.presents || !this.senses.accept) return;
    const thing = entityId(`gift_${id}`);
    const reach = { position: this.gift, radius: GIFT_REACH, aim: 0, girth: 0.16, yields: false };
    this.off.push(
      this.senses.accept(thing, reach),
      services.bus.on('interaction:performed', (done) => {
        if (done.target === thing) this.accept();
      }),
    );
  }

  /** They put out a hand for what one of them has brought. */
  private accept(): void {
    const { present, bonds, burbles } = this;
    const { item, by, loose } = present;
    if (!item || !this.senses.presents?.take(item)) return;
    bonds.took(item, by);
    bonds.last = this.hour;
    present.clear();
    this.gift[0] = Infinity;
    if (!loose) burbles[by]?.taken();
  }

  /** What one of them brings, from the bed to somebody's hand. `before` is what it was doing. */
  private fetch(one: Burble, before: Burble['mood'], cast: Cast<OpenHabit>): void {
    const { sea, bonds, present } = this;
    const { presents } = this.senses;
    if (!presents) return;
    const { index, bond, mood, rover } = one;
    const p = rover.position;
    if (before === 'glad' && mood === 'asking' && one.strokes > 0 && !present.item) {
      if (bonds.due(bond, this.hour, chance(sea.time * 1.3 + index))) one.fetch(sea, cast.eye);
    } else if (before === 'rooting' && mood === 'coming')
      one.present = present.item ? null : bonds.choose(presents.all, index);
    if (mood === 'rooting' && this.due('roots', 0.16))
      for (const k of [-1, 1]) {
        one.at(this.spot, 0.3, -0.1);
        sea.stir('silt', this.spot, [0.35 * k * sin(sea.time * 9), 0.22, 0.3 * k], 0.45, 3);
      }
    if (one.present) present.carry(one.present, index, one.held(this.spot), rover.nose);
    else if (present.item && !present.loose && present.by === index) present.clear();
    if (!one.drops) return;
    present.drop();
    one.present = null;
    // It has given it, whether or not they come for it.
    bonds.last = this.hour;
    if (apart(p, cast.eye) < 30) cast.cue('burble_peep_on', p, { who: index });
  }

  /** Where the hand that strokes one of them lies on it, or null while nobody does. */
  get palm(): Vec3 | null {
    return this.petted?.mood === 'petted' ? this.petted.palm(this.under) : null;
  }

  /** Take the hand off it. */
  letGo(): void {
    this.petted?.letGo();
    this.petted = null;
  }

  /** Whether anything here is close enough to matter. */
  private near(habit: Bodied, at: Vec3): boolean {
    const eye = this.cast?.eye;
    return !!eye && abs(at[1] - eye[1]) < HIGH && flat(at, eye) < range[habit];
  }

  /** Whether this one was out of sight until now, and has to be put where the hour says it is. */
  private returns(habit: Bodied, one: object, at: Vec3): 'gone' | 'back' | 'here' {
    const { awake } = this;
    if (!this.near(habit, at)) {
      awake.delete(one);
      return 'gone';
    }
    if (awake.has(one)) return 'here';
    awake.add(one);
    return 'back';
  }

  /** Whether anybody could see it from here: not what is behind them, or far out to the side. */
  private seen([x, y, z]: Vec3): boolean {
    if (!this.cast) return false;
    const { eye, gaze } = this.cast;
    const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
    const far = hypot(dx, dy, dz);
    return far < 5 || dx * gaze[0] + dy * gaze[1] + dz * gaze[2] > 0.2 * far;
  }

  /** True once in every so many seconds. */
  private due(what: string, every: number): boolean {
    const now = this.cast?.time.value ?? 0;
    const last = this.last.get(what);
    if (last !== undefined && now >= last && now - last < every) return false;
    this.last.set(what, now);
    return true;
  }

  update(dt: number): void {
    const { services, cast, living } = this;
    if (!services || !cast || services.clock.paused) return;
    cast.begin(dt);
    living.others.length = 0;
    this.hour = services.sky?.seconds ?? services.clock.elapsed;
    /** Seconds of this beat that are over. */
    const at = services.clock.elapsed % CYCLE;
    this.school(cast, dt, at);
    this.graze(cast, dt);
    this.hunt(cast, dt);
    this.follow(cast, dt);
    this.fuss(cast, dt);
    this.clear(cast, dt);
    this.glow(services, cast, dt, at);
    cast.end();
  }

  /**
   * Write one shoal. `light` is how any of them shines. `turn` may change where it faces, and says
   * how much of its own bend is left.
   */
  private write(
    cast: Cast<OpenHabit>,
    habit: Bodied,
    shoal: Shoal,
    slot: number,
    light: (i: number) => number,
    turn?: (at: Vec3, nose: Point) => number,
    grown = 1,
  ): number {
    const herd = cast.herd(habit);
    if (!herd) return slot;
    const { spot, nose } = this;
    const { body, beat, move, count, middle, here } = shoal;
    const sighting = apart(middle, cast.eye) < 30 ? cast.sighting(habit) : undefined;
    for (let i = 0; i < count; i++) {
      const left = here[i] ?? 0;
      if (left <= 0) continue;
      const o = i * 6;
      for (const k of [0, 1, 2] as const) {
        spot[k] = body[o + k] ?? 0;
        nose[k] = body[o + 3 + k] ?? 0;
      }
      const speed = max(0.05, hypot(...nose));
      for (const k of [0, 1, 2] as const) nose[k] /= speed;
      nose[1] *= 0.6;
      const free = turn?.(spot, nose) ?? 1;
      sighting?.consider(spot, 0.3);
      const size = (0.8 + 0.4 * ((i * 0.618) % 1)) * grown * left;
      pose(herd.matrices, slot, body, o, nose[0], nose[1], nose[2], size);
      herd.live.setXYZ(slot, beat[i] ?? 0, light(i), 0);
      const m = i * 3;
      const [bend = 0, rise = 0, push = 0] = [move[m], move[m + 1], move[m + 2]];
      herd.move.setXYZ(slot++, bend * free, rise * free, push * free);
    }
    return slot;
  }

  private school(cast: Cast<OpenHabit>, dt: number, at: number): void {
    const { folding, rising, hearing, sea, living } = this;
    const { frights, schools } = living;
    const { eye } = cast;
    const pulse = exp(-(((at < CYCLE / 2 ? at : at - CYCLE) / 0.6) ** 2));
    let slot = 0;
    for (const one of folding) {
      if (!this.near('stops_dead', one.ground.at)) continue;
      one.update(sea, dt, frights, at);
      const { shoal, still } = one;
      const far = apart(shoal.middle, eye);
      if (one.stops && far < 22) cast.sing('fold_stop', shoal.middle, 90);
      if (still < 0.5) schools.push(shoal);
      // Edge on, whoever is looking: all that is left is a line.
      slot = this.write(
        cast,
        ...(['stops_dead', shoal, slot] as const),
        () => 0.3 + 0.4 * sea.dark - 0.3 * still,
        still > 0
          ? (p, nose) => {
              const off = max(0.1, apart(p, eye));
              const side = (p[0] - eye[0]) * nose[0] + (p[2] - eye[2]) * nose[2] < 0 ? -1 : 1;
              for (const k of [0, 1, 2] as const)
                nose[k] += (((p[k] - eye[k]) / off) * side - nose[k]) * still;
              return 1 - still;
            }
          : undefined,
      );
    }
    cast.herd('stops_dead')?.show(slot, eye);

    slot = 0;
    for (const one of rising) {
      const { shoal, ground } = one;
      if (flat(ground.at, eye) > range.rises_at_dusk + 20) {
        one.forget();
        continue;
      }
      one.update(sea, dt, frights, eye);
      if (!this.near('rises_at_dusk', shoal.middle)) continue;
      schools.push(shoal);
      if (one.way > 0 && apart(shoal.middle, eye) < 60) cast.sing('rise_murmur', shoal.middle, 120);
      slot = this.write(
        cast,
        ...(['rises_at_dusk', shoal, slot] as const),
        // Each of them has a rhythm of its own, but for once in every beat.
        (i) => 0.75 + 0.45 * uneven(sea.time * 1.7 + i * 2.4) + 1.6 * pulse + 0.8 * shoal.fear,
        undefined,
        1.5,
      );
    }
    cast.herd('rises_at_dusk')?.show(slot, eye);

    slot = 0;
    for (const one of hearing) {
      if (!this.near('hears_all', one.ground.at)) continue;
      one.update(sea, dt, []);
      const { shoal } = one;
      if (one.hushed && apart(shoal.middle, eye) < 40) cast.sing('hush_dark', shoal.middle, 45);
      slot = this.write(
        cast,
        ...(['hears_all', shoal, slot] as const),
        (i) => one.light * (0.75 + 0.35 * sin(sea.time * 0.9 - i * 0.3) + 0.7 * pulse),
      );
    }
    cast.herd('hears_all')?.show(slot, eye);
  }

  private graze(cast: Cast<OpenHabit>, dt: number): void {
    const { pastures, sea, spot } = this;
    const herd = cast.herd('mows_beds');
    let shown = 0;
    for (const [n, one] of pastures.entries()) {
      const now = this.returns('mows_beds', one, one.ground.at);
      if (now === 'gone') continue;
      if (now === 'back') one.settle(sea, this.hour);
      one.update(sea, dt, this.hour);
      const off = apart(one.middle, cast.eye);
      if (one.startled && off < 45) cast.sing('thatch_close', one.middle, 45, { who: n });
      // One low voice, and not the whole herd.
      if (one.answers) {
        const { rover, size } = one.each[0] ?? {};
        cast.sing('thatch_answer', rover?.position ?? one.middle, 60, {
          ...{ who: 32 * n, ...(size && { size }) },
        });
      }
      one.each.forEach(({ rover, size, raised, crops }, i) => {
        const { position: p, nose } = rover;
        const breath = 0.5 + 0.5 * uneven(sea.time * 0.5 + i * 1.1);
        if (this.seen(p)) {
          herd?.put(shown++, rover, 0.15 + 1.1 * raised + 1.7 * sea.dark * breath, raised, size);
          cast.trace('mows_beds', p, nose, parts.thatch, size);
        }
        if (!crops || apart(p, cast.eye) > 26) return;
        if (i % 2 === 0 && this.due('crop', 5))
          cast.sing('thatch_crop', p, 150, { who: 32 * n + i, size });
        for (const k of [0, 1, 2] as const) spot[k] = p[k] + nose[k] * 1.2 * size;
        for (let n = 0; n < 3; n++)
          sea.stir('silt', spot, [0.3 * sin(n * 2.1), 0.16, 0.3 * cos(n * 2.1)], 0.4 * size, 3.5);
      });
    }
    herd?.show(shown);
  }

  private hunt(cast: Cast<OpenHabit>, dt: number): void {
    const { packs, sea, falls, living } = this;
    const herd = cast.herd('drives_shoals');
    let shown = 0;
    for (const [n, one] of packs.entries()) {
      const now = this.returns('drives_shoals', one, one.ground.at);
      if (now === 'gone') continue;
      if (now === 'back' && one.settle(sea, this.hour, living.schools)) this.leavings(one.middle);
      one.update(sea, dt, living.schools);
      const { act, middle, caught, looker } = one;
      /** They take turns, and each of them can be told from the next. */
      const speaks = (i: number) => ({ who: 8 * n + i, size: 0.92 + 0.16 * chance(i * 2.3) });
      if (act === 'call' && apart(middle, cast.eye) < 55) {
        const i = Math.floor(chance(sea.time) * one.each.length);
        cast.sing('drover_call', one.each[i]?.rover.position ?? middle, 60, speaks(i));
      }
      if (act === 'look' && looker) cast.sing('drover_call', looker.at, 60, speaks(looker.index));
      if (act === 'answer')
        cast.sing('drover_answer', one.each[0]?.rover.position ?? middle, 60, speaks(0));
      if (act === 'catch') {
        if (apart(caught, cast.eye) < 40) cast.sing('drover_take', caught, 40);
        one.prey?.lose(caught, 3);
        living.scales(caught);
        for (let i = 0; i < 2; i++) falls.drop(caught, [sin(i * 3 + caught[0]), 0.3, cos(i * 3)]);
      }
      if (act === 'tear') {
        falls.drop(caught, [0.6 * sin(caught[0]), 0.5, 0.6 * cos(caught[0])]);
        for (let i = 0; i < 3; i++)
          sea.stir('silt', caught, [0.4 * sin(i * 2.1), 0.2, 0.4 * cos(i * 2.1)], 0.6, 3.5);
      }
      one.each.forEach(({ rover, spread, dash }, i) => {
        const { position } = rover;
        living.others.push({ position, reach: dash > 0 ? 3.4 : 1.5, hunts: true });
        if (!this.seen(position)) return;
        herd?.put(shown++, rover, 0.35 + 0.9 * spread, spread, 0.92 + 0.16 * chance(i * 2.3));
        cast.trace('drives_shoals', position, rover.nose, parts.drover);
      });
    }
    herd?.show(shown);
  }

  /** A hunt was over just before anybody came. What is left of it is still sinking. */
  private leavings([x, y, z]: Vec3): void {
    for (let i = 0; i < 5; i++) {
      const turn = i * 2.4 + x;
      const out = 1 + 2.5 * chance(i + z);
      this.falls.drop([x + sin(turn) * out, y - 4 * chance(i * 1.7 + x), z + cos(turn) * out]);
    }
  }

  /** Whoever of this kind is at a window, if that is near `one`, or anywhere if it is left out. */
  private calls(habit: OpenHabit, one?: { readonly position: Vec3 }): Caller | null {
    const { caller } = this;
    if (caller?.caller.habit !== habit) return null;
    return !one || caller.near(one.position) ? caller.caller : null;
  }

  private follow(cast: Cast<OpenHabit>, dt: number): void {
    const { tagalongs, sea } = this;
    const herd = cast.herd('keeps_step');
    let shown = 0;
    let company = false;
    const taken = tagalongs.some(({ mood }) => mood === 'coming' || mood === 'beside');
    for (const one of tagalongs) {
      const { rover } = one;
      const { position: p, nose } = rover;
      const beside = one.mood === 'coming' || one.mood === 'beside';
      if (!beside && !this.near('keeps_step', one.ground.at)) continue;
      if (this.calls('keeps_step', rover)) continue;
      // One at a time is company. Two would be a crowd.
      if (company && one.mood === 'hovering' && apart(p, cast.eye) < 20) one.waits();
      one.crowded = (company || taken) && !beside;
      one.update(sea, dt, cast.gaze);
      company ||= beside;
      const size = 0.85 + 0.25 * chance(one.index * 3.1);
      const voice = { who: one.index, size: size / 0.975 };
      if (one.act === 'hello' || one.act === 'call') cast.sing(`tagalong_${one.act}`, p, 60, voice);
      if (one.act === 'ink') {
        cast.sing('tagalong_ink', p, 30, voice);
        for (let i = 0; i < 12; i++) {
          const a = i * 2.4;
          const out = 0.25 + 0.5 * chance(i);
          sea.stir('silt', p, [out * sin(a), 0.5 * cos(i), out * cos(a)], 0.55, 5.5);
        }
      }
      herd?.put(shown++, rover, one.light, one.arms, size);
      cast.trace('keeps_step', p, nose, parts.tagalong, size);
    }
    const guest = this.calls('keeps_step');
    if (guest) {
      const { rover, light, spread, ways } = guest;
      herd?.put(shown++, rover, light, spread, ways.size);
      cast.trace('keeps_step', rover.position, rover.nose, parts.tagalong, ways.size);
    }
    herd?.show(shown);
  }

  private fuss(cast: Cast<OpenHabit>, dt: number): void {
    const { burbles, sea, manner, hand } = this;
    const { eye, gaze } = cast;
    const herd = cast.herd('asks_for_touch');
    let shown = 0;
    this.asking = this.petted = null;
    hand[0] = this.gift[0] = Infinity;
    for (const one of burbles) {
      const { rover, mien, face } = one;
      const { position: p, nose } = rover;
      if (!this.near('asks_for_touch', one.seated ? p : one.ground.at)) continue;
      if (this.calls('asks_for_touch', rover)) {
        // It is at a window now, and has let go of what it was bringing.
        if (one.present) this.present.clear();
        one.present = null;
        continue;
      }
      const before = one.mood;
      one.update(sea, dt, eye, gaze);
      this.fetch(one, before, cast);
      if (one.mood === 'petted') this.petted = one;
      // It says little, and what it says is meant for whoever is next to it.
      if (one.act)
        cast.sing(`burble_${one.act}`, p, one.act === 'ask' ? 90 : 60, { who: one.index });
      if (one.act === 'start')
        for (let i = 0; i < 5; i++)
          sea.stir('silt', p, [0.3 * sin(i * 2.4), 0.12, 0.3 * cos(i * 2.4)], 0.35, 3.5);
      if (sea.visitor.near && !sea.visitor.craft && one.offers(apart(p, eye))) {
        this.asking = one;
        one.at(hand, 0.13, 0.03);
      }
      if (sea.visitor.near && !sea.visitor.craft && one.gives(apart(p, eye))) this.reachable();
      if (!this.seen(p)) continue;
      manner?.mien.setXYZ(shown, ...mien);
      manner?.face.setXYZ(shown, ...face);
      herd?.put(shown++, rover, one.light, one.wave);
      // Nobody reads one that they have a hand on, and nothing should light its face up meanwhile.
      if (one.mood !== 'petted' && one.mood !== 'glad')
        cast.trace('asks_for_touch', p, nose, parts.burble);
    }
    const guest = this.calls('asks_for_touch');
    if (guest) {
      const { rover, mien, face, light } = guest;
      manner?.mien.setXYZ(shown, ...mien);
      manner?.face.setXYZ(shown, ...face);
      herd?.put(shown++, rover, light);
      cast.trace('asks_for_touch', rover.position, rover.nose, parts.burble);
    }
    herd?.show(shown);
    const { present } = this;
    present.update(sea, dt, eye);
    if (present.loose && !sea.visitor.craft) this.reachable();
    this.senses.presents?.show(present.item, present.position, present.nose);
  }

  private reachable(): void {
    for (const k of [0, 1, 2] as const) this.gift[k] = this.present.position[k];
  }

  private clear(cast: Cast<OpenHabit>, dt: number): void {
    const { pickers, falls, sea, bed, scraps, spot } = this;
    const herd = cast.herd('clears_falls');
    let shown = 0;
    let least = Infinity;
    let near: Picker | null = null;
    for (const one of pickers) {
      if (!this.near('clears_falls', one.ground.at)) continue;
      const stood = one.seated;
      const [, deep] = one.ground.at;
      const wary = dread(sea.around, deep, chance(one.index * 4.7));
      one.update(one.land ?? bed, falls, sea.visitor, dt, wary);
      if (!one.land) sea.walls.shoo(one.walker.position, 0.25, stood ? dt : AT_ONCE);
      if (!one.seated) continue;
      const { walker, arms, tuck, dug, size } = one;
      const { position: p, nose } = walker;
      const far = apart(p, cast.eye);
      if (one.digs && far < 40)
        for (let i = 0; i < 3; i++)
          sea.stir('silt', p, [0.2 * sin(i * 2.1), 0.14, 0.2 * cos(i * 2.1)], 0.3, 3.2);
      if (far < least) [least, near] = [far, one];
      // They all set out at once. One of them is enough to hear.
      if (one.found && far < 14 && this.due('patter', PATTER))
        cast.sing('picker_patter', p, 80, { who: one.index, size });
      if (dug >= 1 || !this.seen(p)) continue;
      spot[0] = p[0];
      spot[1] = p[1] - (0.045 * tuck + 0.26 * dug) * size;
      spot[2] = p[2];
      herd?.put(shown++, walker.stood(spot), walker.gait, arms, size);
      if (dug < 0.4) cast.trace('clears_falls', p, nose, parts.picker, size);
    }
    herd?.show(shown);
    // Something is always on its way down, a little at a time.
    const { storm, stirred } = sea.around;
    const shaken = near ? felt(near.ground.at[1]) : 0;
    const usual = RAINS * (1 - SHAKES * storm * shaken);
    if (near && this.due('rain', usual + (FEEDS - usual) * stirred * shaken)) {
      const { at, radius } = near.ground;
      const turn = sea.time * 1.7;
      const [x, z] = [at[0] + sin(turn) * radius * 0.5, at[2] + cos(turn) * radius * 0.5];
      const floor = sea.floor(x, z, at[1] + 6);
      if (floor !== null) falls.drop([x, min(floor + 7, floor < UNDERSEA ? UNDERSEA - 1 : -1), z]);
    }
    this.sift(cast);
    falls.update(sea, dt);
    falls.scraps.forEach((one, i) => scraps?.put(i, one, 0.2, 0, max(0.02, falls.left(one))));
    scraps?.show(falls.scraps.length);
  }

  /** For a while after a storm there is something to eat in all of the water, and not only here. */
  private sift({ eye }: Cast<OpenHabit>): void {
    const { sea, falls } = this;
    const much = sea.around.stirred * felt(eye[1]);
    if (much < 0.2 || eye[1] > -1 || !this.due('sift', FEEDS / much)) return;
    const turn = sea.time * 2.3;
    const out = 3 + 9 * chance(sea.time);
    const [x, z] = [eye[0] + sin(turn) * out, eye[2] + cos(turn) * out];
    const floor = sea.floor(x, z, eye[1] + 6);
    const high = min(eye[1] + 4, -0.6);
    // Never out of the roof of a cave.
    if (floor !== null && floor < high - 1 && (sea.floor(x, z) ?? 0) < high)
      falls.drop([x, high, z]);
  }

  private glow({ render }: GameServices, cast: Cast<OpenHabit>, dt: number, at: number): void {
    const { bloom, sea, living, spot } = this;
    if (!bloom) return;
    const { eye, gaze } = cast;
    const tall = window.innerHeight * render.quality.resolutionScale;
    bloom.update(sea, dt, eye, at / CYCLE, tall);
    if (!bloom.shown) return;
    const [mover] = living.around.giants;
    const swimmer = mover ?? living.others[floor(sea.time * 3) % max(1, living.others.length)];
    if (swimmer && this.due('bloom', 0.35)) bloom.touch(swimmer.position);
    // From inside there is always some of it in front of whoever looks.
    if (bloom.holds(eye)) for (const k of [0, 1, 2] as const) spot[k] = eye[k] + gaze[k] * 2.5;
    else for (const k of [0, 1, 2] as const) spot[k] = bloom.middle[k];
    cast.sighting('blooms')?.consider(spot, bloom.holds(eye) ? 1.2 : 4);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.living.others.length = 0;
    this.cast?.dispose();
    this.bloom?.dispose();
    this.senses.presents?.dispose?.();
    this.bloom = this.cast = this.services = this.scraps = this.manner = this.asking = null;
  }
}
