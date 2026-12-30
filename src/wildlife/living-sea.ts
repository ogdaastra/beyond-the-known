import { Color, Mesh, Vector3, type BufferGeometry, type MeshStandardMaterial } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  discoveryId,
  entityId,
  type Blow,
  type CreatureDefinition,
  type CreatureHabit,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Shaker,
  type LargeBody,
  type Looming,
  type Mount,
  type Speaker,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { SCAN_REACH } from '../core/scan-reach';
import { Walls, type Structure } from '../core/walls';
import { Bed } from './beds';
import { Acquaintance } from './acquaintance';
import type { CityHabit } from './city-bodies';
import { colossus, lancer, warden, wick } from './bodies';
import { Colossus, SPACING } from './colossus';
import { thin, type DeepHabit } from './deep-bodies';
import { fan } from './fan-body';
import type { GiantHabit } from './giant-bodies';
import type { OpenHabit } from './open-bodies';
import type { FarHabit } from './far-bodies';
import { Herd, type Look } from './herd';
import { hullLooks } from './hull-bodies';
import type { LandHabit } from './land';
import { Lancer } from './lancer';
import { colossusBody, held } from './heard-parts';
import { colossusMount } from './mounts';
import { Motes } from './motes';
import { glint } from './school-bodies';
import { STROKE as CYCLE, type Pod } from './pod';
import { PodView, type Shell } from './pod-view';
import { Rasp, WEAR } from './rasp';
import { Itinerary } from './itinerary';
import type { Point } from './round';
import { apart, clamp, ease, pose, type Lamp, type Rover, type Sea, type Visitor } from './sea';
import { Shoal, type Fright } from './shoal';
import { Sidler } from './sidler';
import { Sighting } from '../core/sighting';
import { enliven, furl, hide, JOINTS, swim, trail } from './skin';
import type { SlopeHabit } from './slope-bodies';
import { Surroundings, type Signs } from './surroundings';
import { Attention } from './vigil';
import { GROUND, Warden } from './warden';
import { Familiars, type Haunt } from './familiar';
import { Hail } from './hail';
import type { Trace } from './traces';
import { Wick } from './wick';

export interface Site {
  readonly position: Vec3;
  readonly radius: number;
  readonly aim: number;
  /** Its whole body, for something whose `position` is only the part of it nearest to the look. */
  readonly body?: { readonly at: Vec3; readonly radius: number };
  readonly yields: boolean;
}

/** What the rest of the game tells the animals, and what they can do to it. */
export interface Senses extends Signs {
  /** The middle of the vehicle being piloted, or null. */
  craft(): Vec3 | null;
  /** Metres from there to its bow, when that is further than the nose of a small one. */
  bow?(): number | null;
  /** Everything lit now. A home shines too. */
  lamps(): readonly Lamp[];
  /** Homes, and vehicles with rooms in them, in the water or not. */
  structures(): readonly Structure[];
  still(): boolean;
  /** Where the explorer has lived so far. Only asked for a save that does not know any better. */
  haunts?(): readonly Haunt[];
  /** Metres below the surface that their suit is made for. */
  rated?(): number;
  /** What they hold on to, and are carried by. */
  carrier?(): Mount | null;
  /** One of the very large ones has been marvelled at. Only asked for a save that is as old as that. */
  marvelled?(): boolean;
  /** Something struck the explorer or their vehicle from there, and that is what it did it with. */
  struck(craft: boolean, from: Vec3, how: Blow): void;
  /** Something is wearing away the plating of this vehicle, by this share of it. */
  gnawed(hull: number, share: number): void;
  /** Offer an animal to the scanner. */
  watch(id: EntityId, discovery: DiscoveryId, site: Site): Unsubscribe;
}

/** A pod with a place of its own in the content, and a body made elsewhere. */
export interface Company {
  readonly pod: Pod;
  shell(render: GameServices['render']): Shell;
  /** The water round them has been changed for good. */
  charged(): boolean;
}

/** Somebody from outside that small animals here have to reckon with. */
export interface Neighbour extends Fright {
  readonly hunts: boolean;
}

/** The same scatter for the same number, from 0 to 1. */
const chance = (n: number) => (((Math.sin(n * 12.9898) * 43758.5453) % 1) + 1) % 1;

/** Shoals and beds further off than this are left alone. */
export const NEAR = 80;
/** Metres down at which the floor of the deepest trench is overhead. */
const UNDER = 335;
/** Metres from which the one on its round goes by an old friend, and by anybody else, before it speaks. */
const HAILS = [30, 17] as const;
/** How strange somebody may be to it and get a greeting instead of a roar. */
const GREETS = 0.55;
/** The same for whoever feels at home beside it. */
const FRIEND = 0.35;
/** Metres at which it puts out its lights before a stranger, and how little is left of them. */
const DARKENS = 54;
const DIMMED = 0.03;
/** Its lights, as they are to a stranger and as they are to a friend. */
const COLD = new Color(0xa9dcff);
const HOMELY = new Color(0xffc48a);
/** Seconds before it roars again for the one that it carries. */
const HOARSE = 7;
/** Metres that the hollows of a full storm come down. */
const HOLLOWS = 1.9;

type SeaHabit = Exclude<
  CreatureHabit,
  | LandHabit
  | CityHabit
  | FarHabit
  | DeepHabit
  | OpenHabit
  | GiantHabit
  | SlopeHabit
  | 'veils'
  | 'keeps_behind'
  | 'does_impressions'
  | 'rides_along'
  | 'touches_glass'
  | 'goes_looking'
  | 'sings_last'
  | 'empties_rooms'
  | 'sits_on_bones'
  | 'carries_its_young'
>;

export const skins: Readonly<Record<SeaHabit, Look>> = {
  shoals: {
    name: 'sea-glint',
    body: glint,
    far: { body: () => glint(false), from: 7 },
    material: thin,
    hide: {
      name: 'glint',
      frame: swim(0.19, 0.42, 0.045, 3.4),
      marks: 26,
      depth: 0.2,
      glow: 0xfff0b8,
    },
  },
  comes_to_light: {
    name: 'sea-wick',
    body: wick,
    hide: {
      name: 'wick',
      frame: swim(0.34, 1.2, 0.17, 3.4, { flap: 0.07, head: 0.2 }),
      marks: 14,
      glow: 0xffc877,
    },
  },
  hunts: {
    name: 'sea-lancer',
    body: lancer,
    hide: {
      name: 'lancer',
      frame: swim(1.42, 2.9, 0.34, 4, { flap: 0.05, head: 0.1 }),
      marks: 7,
      depth: 0.28,
      glow: 0x9fe8ff,
    },
  },
  keeps_ground: {
    name: 'sea-warden',
    body: warden,
    hide: {
      name: 'warden',
      frame: swim(1.1, 3.2, 0.36, 2.4, { folds: true, head: 0.08 }),
      marks: 5,
      depth: 0.5,
      glow: 0xffa040,
    },
  },
  furls: {
    name: 'sea-fan',
    body: () => fan(),
    far: { body: () => fan(false), from: 5 },
    material: thin,
    hide: { name: 'fan', frame: furl, marks: 18, depth: 0.25, glow: 0xff74b4 },
  },
  roams: {
    name: 'sea-colossus',
    body: colossus,
    hide: { name: 'colossus', frame: trail(SPACING), marks: 0.9, depth: 0.55, glow: 0xa9dcff },
  },
  ...hullLooks,
};

type Grown = CreatureDefinition & { readonly habit: SeaHabit };

/**
 * Everything that swims, waits, hunts or passes by in the sea. Each animal minds its own affairs
 * whether or not anybody is watching. Light, noise, haste and other animals change what it does.
 */
export class LivingSea implements GameSystem {
  readonly id = 'living-sea';
  readonly order = SYSTEM_ORDER.gameplay - 1;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly herds = new Map<SeaHabit, Herd>();
  private readonly sightings = new Map<SeaHabit, Sighting>();
  private readonly found = new Map<SeaHabit, DiscoveryId>();
  private motes: Motes | null = null;
  readonly shoals: Shoal[] = [];
  readonly wicks: Wick[] = [];
  readonly lancers: Lancer[] = [];
  readonly wardens: Warden[] = [];
  readonly beds: Bed[] = [];
  readonly giants: Colossus[] = [];
  /** Those that somebody can hold on to. */
  readonly mounts: Mount[] = [];
  /** Those that are heard part by part. */
  readonly bodies: LargeBody[] = [];
  readonly sidlers: Sidler[] = [];
  readonly rasps: Rasp[] = [];
  private giant: { mesh: Mesh<BufferGeometry, MeshStandardMaterial>; spine: Vector3[] } | null =
    null;
  private grounds: CreatureDefinition['grounds'] = [];
  private readonly beat = { value: 0 };
  private readonly night = { value: 0 };
  private readonly wave = { value: 0 };
  private readonly tint = { value: COLD.clone() };
  /** How much of its light the one on its round shows, from 0 to 1. */
  private lit = 1;
  private readonly time = { value: 0 };
  /** Seconds until it can stand up again for whoever it carries. */
  private warded = 0;
  private readonly said = new Map<string, number>();
  private readonly shove: Point = [0, 0, 0];
  private readonly eye: Point = [0, 0, 0];
  private readonly gaze: Point = [0, 0, -1];
  private readonly facing = new Vector3();
  private readonly wake: Point = [0, 0, 0];
  private readonly seen: Point = [0, 0, 0];
  private readonly lamp: Point = [0, 0, 0];
  private noise = 0;
  private trail = 0;
  private fresh = true;
  /** Every shoal and school that is about and can be seen, whoever looks after it. */
  readonly schools: Shoal[] = [];
  /** Everything small ones keep clear of in this frame. */
  readonly frights: Fright[] = [];
  /** Large or fast animals that are looked after somewhere else. They say so in every frame. */
  readonly others: Neighbour[] = [];
  /** Where something large has lain on the bed, for whoever draws what is left there. */
  readonly hollows: Trace[] = [];
  private readonly hails: Hail[] = [];
  private cries: { readonly position: Vec3; readonly reach: number; readonly until: number }[] = [];
  /** Reused from frame to frame: one for every animal that small ones keep clear of. */
  private readonly large: { position: Vec3; reach: number }[] = [];
  private readonly me = { position: [0, 0, 0] as Point, reach: 0, person: true as const };
  private readonly shade: [Point, Point, Point] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  private readonly visitor: Visitor = {
    position: [0, 0, 0],
    velocity: [0, 0, 0],
    speed: 0,
    near: false,
    under: false,
    craft: false,
    noise: 0,
    cover: 0,
    quiet: 1,
    rest: 0,
  };
  /** Who has got used to them, and where. */
  readonly familiars = new Familiars();
  /** The rounds that the largest one can take, the deepest first. */
  private ways: readonly { readonly rated: number; readonly way: Itinerary }[] = [];
  /** How well they know the one on its round. */
  readonly regular = new Acquaintance();
  readonly around: Surroundings;
  private readonly attention = new Attention('sea', (news) => {
    this.services?.bus.emit('wildlife:attention', news);
  });
  /** What the one that keeps its ground is called. */
  private keeper = '';
  /** What every animal here knows. Those of the rooms under the trench go by it too. */
  readonly sea: { -readonly [K in keyof Sea]: Sea[K] };

  private view: PodView | null = null;

  constructor(
    private readonly senses: Senses,
    private readonly company: Company | null = null,
  ) {
    this.around = new Surroundings(senses, this.visitor);
    this.sea = {
      visitor: this.visitor,
      around: this.around,
      lamps: [],
      dark: 0,
      night: 0,
      time: 0,
      still: false,
      walls: new Walls(),
      familiars: this.familiars,
      floor: (x, z, below) => this.services?.world.heightAt(x, z, below) ?? null,
      stir: (kind, at, push, size, life) => {
        if (!this.sea.walls.holds(at)) this.motes?.stir(kind, at, push, size, life);
      },
      halo: (at, size, strength, hue) => this.motes?.halo(at, size, strength, hue),
    };
  }

  /** The three that keep company, where the content places them. */
  get pod(): Pod | null {
    return this.company?.pod ?? null;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The sea is already alive');
    this.services = services;
    const { render, content, world, bus } = services;
    const species = content.bundle.creatures.filter(
      (one): one is Grown => !!one.habit && one.habit in skins && !one.deprecated,
    );
    const { company } = this;
    if (!species.length && !company) return;
    this.motes = new Motes(render);
    if (company) {
      this.view = new PodView(render, company.shell(render), company.pod);
      this.off.push(
        bus.on('scanner:scan-completed', ({ target }) => {
          if (company.pod.members.some((one) => one.target === target)) company.pod.rest();
        }),
      );
    }
    for (const one of species) this.settle(one, render);
    this.off.push(
      ...this.around.attach(services),
      bus.on('engine:load', ({ load, noise = load }) => {
        this.noise = Math.max(this.noise, noise);
      }),
      // Whatever was close belongs to another place now.
      bus.on('save:loaded', () => {
        this.fresh = true;
        this.noise = 0;
        this.shove.fill(0);
        for (const one of this.giants) one.reset();
        for (const animal of [...this.wicks, ...this.lancers]) animal.mood = 'away';
        for (const animal of [...this.sidlers, ...this.rasps]) animal.reset();
        company?.pod.sleep();
      }),
    );
    if (world.addWaterMover) this.off.push(world.addWaterMover((at, out) => this.flow(at, out)));
  }

  private settle(one: Grown, render: GameServices['render']): void {
    const { habit, grounds = [], round } = one;
    const total = grounds.reduce((sum, { count }) => sum + count, 0);
    if (habit === 'roams') {
      if (!round) return;
      this.ways = [
        { rated: 0, way: new Itinerary(round) },
        ...(one.deeper ?? []).map((deep) => ({
          rated: deep.rated,
          way: new Itinerary(deep.round, [...round.slice(0, 9), ...round.slice(24), ...deep.stops]),
        })),
      ].sort((a, b) => b.rated - a.rated);
      const roamer = new Colossus(this.ways.at(-1)?.way ?? new Itinerary(round), 0);
      this.giants.push(roamer);
      const { body, hide: coat } = skins.roams;
      const mesh = new Mesh(body(), hide(0.78));
      mesh.name = 'sea-colossus';
      mesh.frustumCulled = false;
      mesh.visible = false;
      render.add(mesh, 'world');
      const spine = Array.from({ length: JOINTS }, () => new Vector3());
      enliven(
        mesh.material,
        {
          ...coat,
          uniforms: {
            skinSpine: { value: spine },
            skinBeat: this.beat,
            skinNight: this.night,
            skinWave: this.wave,
            skinGlow: this.tint,
          },
        },
        this.time,
      );
      this.giant = { mesh, spine };
      const mount = colossusMount(one, roamer, () => mesh.geometry);
      this.mounts.push(mount);
      this.bodies.push(colossusBody(roamer, mount, () => this.stillness(roamer)));
    } else {
      if (!total) return;
      this.herds.set(habit, new Herd(render, skins[habit], total, this.time));
      grounds.forEach(({ at, radius, count }, i) => {
        const familiar = this.familiars.of(habit, at);
        if (habit === 'shoals') {
          const shoal = new Shoal([...at], radius, count, i * 1.9 + 0.6);
          shoal.familiar = familiar;
          this.shoals.push(shoal);
        }
        if (habit === 'keeps_ground') this.wardens.push(new Warden(at, i + 1));
        if (habit === 'comes_to_light')
          for (let n = 0; n < count; n++) this.wicks.push(new Wick(this.wicks.length + 1));
        if (habit === 'visits_hulls')
          for (let n = 0; n < count; n++) {
            const one = new Sidler(at, radius, this.sidlers.length + 1);
            one.familiar = familiar;
            this.sidlers.push(one);
          }
        if (habit === 'gnaws_hulls')
          for (let n = 0; n < count; n++)
            this.rasps.push(new Rasp(at, radius, this.rasps.length + 1));
        if (habit === 'hunts') for (let n = 0; n < count; n++) this.lancers.push(new Lancer());
      });
      if (habit === 'furls') this.grounds = grounds;
      if (habit === 'keeps_ground') this.keeper = one.name;
    }
    if (!one.scanDiscovery) return;
    const sighting = new Sighting({ eye: this.eye, gaze: this.gaze });
    const discovery = discoveryId(one.scanDiscovery);
    this.sightings.set(habit, sighting);
    this.found.set(habit, discovery);
    this.off.push(
      this.senses.watch(entityId(one.id), discovery, {
        position: sighting.position,
        body: sighting.body,
        radius: SCAN_REACH,
        aim: 0,
        yields: true,
      }),
    );
  }

  /** The water that the largest animal moves, and the shove from a charge. */
  private flow(at: Vec3, out: Point): boolean {
    let moved = false;
    for (const giant of this.giants) moved = giant.wash(at, out) || moved;
    if (!moved) out.fill(0);
    if (Math.hypot(...this.shove) < 0.05) return moved;
    for (const k of [0, 1, 2] as const) out[k] += this.shove[k];
    return true;
  }

  /**
   * A call. Its caption comes back only after `again` seconds without one. A `live` one goes on coming
   * from wherever `position` is by then.
   */
  private sing(name: string, position: Vec3, again = 60, voice?: Speaker, live = false): void {
    const now = this.time.value;
    const last = this.said.get(name);
    const quiet = last !== undefined && now - last < again;
    if (!quiet) this.said.set(name, now);
    this.services?.bus.emit('audio:cue', {
      cue: audioCueId(quiet ? `${name}_on` : name),
      position: [position[0], position[1], position[2]],
      ...(voice && { voice }),
      ...(live && { along: () => position }),
    });
  }

  private sense(services: GameServices, dt: number): void {
    const { visitor, senses, sea } = this;
    const { x, y, z } = services.render.camera.position;
    const hull = senses.craft();
    const at: Vec3 = hull ?? [x, y, z];
    const { position, velocity } = visitor;
    sea.walls.update(senses.structures(), this.fresh);
    const jump = apart(at, position);
    const steady = 1 - Math.exp(-8 * dt);
    for (const k of [0, 1, 2] as const) {
      const now = this.fresh || jump > 6 ? 0 : (at[k] - position[k]) / Math.max(0.001, dt);
      velocity[k] += (now - velocity[k]) * steady;
      position[k] = at[k];
    }
    this.fresh = false;
    visitor.speed = Math.hypot(...velocity);
    visitor.craft = hull !== null;
    // Whoever is only rocked about by the water keeps still all the same.
    const rest = visitor.rest ?? 0;
    visitor.rest =
      visitor.speed > 1.7 || jump > 6
        ? 0
        : Math.max(0, rest + (visitor.speed < 0.8 ? dt : -2 * dt));
    const water = services.world.sampleWater([x, y, z]);
    visitor.near = hull !== null || water.submerged;
    visitor.under = visitor.near || (water.around ?? 0) > 0;
    this.noise = Math.max(0, this.noise - dt * 1.6);
    visitor.noise = this.noise;
    sea.lamps = senses.lamps();
    sea.still = senses.still();
    const daylight = services.sky?.daylight ?? 1;
    sea.dark = ease(1 - daylight, 0.45, 0.86);
    sea.night = ease(1 - (services.sky?.clearlight ?? daylight), 0.45, 0.86);
    sea.time = this.time.value;
    sea.rough = HOLLOWS * (services.world.waves?.height ?? 0);
    this.around.begin(services, dt);
    const carrier = hull ? null : senses.carrier?.();
    visitor.guard = !carrier
      ? null
      : this.mounts.includes(carrier)
        ? this.ward
        : (carrier.ward ?? null);
    if (this.familiars.unwritten) this.familiars.suppose(senses.haunts?.() ?? []);
    if (this.regular.unwritten) {
      const scan = this.found.get('roams');
      const seen = !!scan && services.discovery.isRecorded(scan);
      this.regular.suppose(seen || !!senses.marvelled?.(), services.clock.elapsed);
    }
    this.familiars.learn(visitor, dt);
  }

  update(dt: number): void {
    const { services, sea, motes } = this;
    if (!services || !motes || services.clock.paused) return;
    this.time.value = (this.time.value + dt) % 7200;
    this.warded = Math.max(0, this.warded - dt);
    this.sense(services, dt);
    const { camera, quality } = services.render;
    const { eye } = this;
    camera.position.toArray(eye);
    camera.getWorldDirection(this.facing).toArray(this.gaze);
    for (const sighting of this.sightings.values()) sighting.reset();

    const slow = Math.exp(-3.2 * dt);
    for (const k of [0, 1, 2] as const) this.shove[k] *= slow;

    this.roam(services, dt, eye);
    this.frighten();
    this.school(dt, eye);
    this.gather(dt);
    this.guard(dt, eye);
    this.mingle(dt, eye);
    this.root(dt, eye);
    this.drift(services, eye);
    this.glitter(dt);

    for (const [habit, discovery] of this.found)
      // Once it is in the journal there is nothing more to ask of the scanner.
      if (services.discovery.isRecorded(discovery)) this.sightings.get(habit)?.reset();
    const deep = Math.max(0, -eye[1]);
    motes.update(
      dt,
      // Under the trench there is no day, and the rooms have a light of their own.
      deep > UNDER ? 0.16 : (0.12 + 0.88 * (1 - sea.dark)) * Math.exp(-0.045 * deep),
      window.innerHeight * quality.resolutionScale,
    );
  }

  /** The shared pulse of light: a soft rise once in every cycle. */
  private pulse(offset = 0): number {
    const t = ((this.services?.clock.elapsed ?? 0) + offset) % CYCLE;
    return Math.exp(-(((t < CYCLE / 2 ? t : t - CYCLE) / 0.55) ** 2));
  }

  /** They have never met the one that is here, or it is right beside them and they know it well. */
  get meeting(): 'stranger' | 'friend' | null {
    const near = Math.min(...this.giants.map(({ far }) => far));
    if (near > NEAR) return null;
    if (this.regular.stranger) return 'stranger';
    return this.regular.strange < FRIEND && near < HAILS[0] ? 'friend' : null;
  }

  /** Somebody is on its back, and something wants them from there. It has the last word. */
  readonly ward = (from: Vec3): void => {
    const [one] = this.giants;
    const nose = one?.spine[0];
    if (!one || !nose || this.warded > 0) return;
    this.warded = HOARSE;
    one.flare = 1;
    this.sing('giant_ward', nose, 20, undefined, true);
    this.services?.bus.emit('wildlife:alarm', {
      position: [from[0], from[1], from[2]],
      metres: 54,
    });
  };

  /** How far it holds itself still for somebody who comes closer and has not been hailed. */
  private stillness(one: Colossus): number {
    const hail = this.hails[this.giants.indexOf(one)];
    return hail && !hail.over ? held(one.far, hail.near) : 0;
  }

  /** One of the largest says nothing while somebody comes closer, until it is time. */
  holds(one: Colossus): boolean {
    return one.far < 64 && !this.hails[this.giants.indexOf(one)]?.spoken;
  }

  private roam(services: GameServices, dt: number, eye: Vec3): void {
    const { giant, sea, shade, regular } = this;
    const hour = services.sky?.seconds ?? services.clock.elapsed;
    // As deep as whoever may ride it can go, and no deeper.
    const rated = this.senses.rated?.() ?? 0;
    const way = this.ways.find((one) => one.rated <= rated)?.way;
    for (const one of this.giants) {
      if (way) one.takes(way);
      one.update(sea, dt, hour);
      const shown = one.far < 130;
      if (giant) {
        giant.mesh.visible = shown;
        if (shown) one.spine.forEach((joint, i) => giant.spine[i]?.fromArray(joint));
      }
      this.beat.value = one.beat;
      // Light runs from nose to tail, and starts again with the next pulse.
      this.wave.value = ((services.clock.elapsed % CYCLE) / CYCLE) * 62 - 8;
      const sighting = shown ? this.sightings.get('roams') : undefined;
      if (sighting)
        for (let i = 0; i < one.spine.length; i++) {
          const joint = one.spine[i];
          if (joint) sighting.consider(joint, 3.4 * clamp(1.15 - i / one.spine.length, 0.2));
        }
      const nose = one.spine[0];
      const hail = (this.hails[this.giants.indexOf(one)] ??= new Hail(52, HAILS[1]));
      regular.meets(one.far, sea.visitor.near, dt);
      const { strange, stranger } = regular;
      hail.near = HAILS[0] + (HAILS[1] - HAILS[0]) * strange;
      const news = nose ? hail.meet(one.far, sea.time) : null;
      const metres = 54 * strange;
      if (nose && news && metres > 10)
        this.services?.bus.emit('wildlife:alarm', { position: [...nose], metres });
      if (nose && news === 'roars')
        this.sing(strange > GREETS ? 'giant_roar' : 'giant_hello', nose, 60, undefined, true);
      // It goes dark for somebody it has never seen, until it has said what it thinks of them.
      const shy = stranger && one.far < DARKENS && !hail.over;
      this.lit += ((shy ? DIMMED : 1) - this.lit) * (1 - Math.exp(-(shy ? 0.9 : 2.2) * dt));
      const night = 0.12 + 0.88 * Math.max(sea.dark, ease(-eye[1], 8, 24));
      this.night.value = night * this.lit + 1.1 * one.flare;
      this.tint.value.lerpColors(COLD, HOMELY, ease(1 - strange, 0.3, 0.92));
      if (one.call && nose && !this.holds(one) && !one.sings && !one.flare)
        this.sing(`giant_${one.call}`, nose, one.call === 'far' ? 200 : 90, undefined, true);
      if (one.blow && nose) {
        const back = one.spine[4] ?? nose;
        this.sing('giant_blow', back, 30, undefined, true);
        // A column of breath from one place, and water thrown up all round it.
        for (let i = 0; i < 120; i++) {
          const turn = i * 2.4;
          const mist = i < 50;
          const a = chance(i);
          const b = chance(i + 200);
          const wide = mist ? 0.25 * a : 1 + 1.8 * a;
          const out = mist ? 0.5 + 0.9 * a : 0.4 + 1.5 * b;
          sea.stir(
            'spray',
            [back[0] + Math.sin(turn) * wide, 0.15, back[2] + Math.cos(turn) * wide],
            [Math.sin(turn) * out, mist ? 2 + 9 * b : 1.6 + 3 * a, Math.cos(turn) * out],
            mist ? 0.7 + 0.9 * b : 0.035 + 0.07 * b,
            mist ? 2.6 + 1.8 * a : 1.3,
          );
        }
      }
      if (one.far > 60) {
        services.render.setSeaShade?.(null);
        continue;
      }
      const sun = services.sky?.sun ?? [0, 1, 0];
      [1, 5, 9].forEach((joint, i) => {
        const from = one.spine[joint] ?? [0, 0, 0];
        const to = shade[i];
        if (!to) return;
        const bed = sea.floor(from[0], from[2]) ?? from[1] - 8;
        // Water bends low sun towards the vertical.
        const slant = (Math.max(0, from[1] - bed) * 0.55) / Math.max(0.6, sun[1]);
        to[0] = from[0] - sun[0] * slant;
        to[1] = from[1];
        to[2] = from[2] - sun[2] * slant;
      });
      services.render.setSeaShade?.(shade, 2.7, 0.62 * (1 - sea.dark));
    }
  }

  /** Everything small animals keep clear of this frame. */
  private frighten(): void {
    const { frights, me, visitor, around } = this;
    frights.length = 0;
    if (visitor.near) {
      for (const k of [0, 1, 2] as const) me.position[k] = visitor.position[k];
      me.reach =
        (visitor.craft ? 3.2 : 1.5) + 0.75 * Math.min(4, visitor.speed) + 5 * visitor.noise;
      frights.push(me);
    }
    let used = 0;
    const shun = (position: Vec3, reach: number) => {
      const one = (this.large[used++] ??= { position, reach });
      one.position = position;
      one.reach = reach;
      frights.push(one);
    };
    for (const { rover, mood } of this.lancers)
      if (mood !== 'away') {
        shun(rover.position, mood === 'dashing' ? 5 : 2.4);
        around.add(around.hunters, rover.position, 8);
      }
    for (const { far, spine } of this.giants)
      if (far < NEAR)
        for (let i = 0; i < 9; i += 2) {
          const position = spine[i];
          if (!position) continue;
          shun(position, i ? 6 : 7.5);
          around.add(around.giants, position, 12);
        }
    for (const { rover, mood, seated } of this.wardens) {
      if (!seated || apart(rover.position, visitor.position) > NEAR) continue;
      around.add(around.guards, rover.position, GROUND);
      // Everybody small knows what a raised crest means.
      if (mood === 'warning' || mood === 'charging') shun(rover.position, 7);
    }
    for (const { position, reach, hunts } of this.others) {
      shun(position, reach);
      around.add(hunts ? around.hunters : around.giants, position, hunts ? 8 : 12);
    }
    const { time } = this.sea;
    // An alarm is over in a moment, and it takes them longer than that to feel safe again.
    for (const { position, reach } of around.alarms)
      this.cries.push({ position, reach: Math.min(reach, 40), until: time + 1.1 });
    this.cries = this.cries.filter(({ until }) => until > time && until < time + 2);
    for (const { position, reach } of this.cries) shun(position, reach);
    // Hulls that nobody is in still take up room.
    for (const { position, speed } of around.hulls) if (!speed) shun(position, 3.2);
  }

  private school(dt: number, eye: Vec3): void {
    const { sea, visitor, seen } = this;
    const herd = this.herds.get('shoals');
    let nearest: Shoal | null = null;
    let least = Infinity;
    let slot = 0;
    const flash = this.pulse();
    this.schools.length = 0;
    for (const shoal of this.shoals) {
      const far = apart(shoal.middle, eye);
      if (far > NEAR) continue;
      this.schools.push(shoal);
      if (far < least) {
        least = far;
        nearest = shoal;
      }
      const before = shoal.fear;
      shoal.update(sea, dt, this.frights);
      if (before < 0.4 && shoal.fear >= 0.4 && far < 16) this.sing('shoal_rush', shoal.middle, 45);
      if (!herd) continue;
      const sighting = far < 26 ? this.sightings.get('shoals') : undefined;
      const { body, beat, move, count, here } = shoal;
      for (let i = 0; i < count; i++) {
        const left = here[i] ?? 0;
        if (left <= 0) continue;
        const o = i * 6;
        const vx = body[o + 3] ?? 0;
        const vy = body[o + 4] ?? 0;
        const vz = body[o + 5] ?? 1;
        const speed = Math.max(0.05, Math.hypot(vx, vy, vz));
        if (sighting) {
          for (const k of [0, 1, 2] as const) seen[k] = body[o + k] ?? 0;
          sighting.consider(seen, 0.3);
        }
        // On the pulse they all roll on their sides together, and the light runs down them.
        const roll = flash * 1.15 + 0.12 * Math.sin((beat[i] ?? 0) * 0.13);
        const size = (0.85 + 0.35 * ((i * 0.618) % 1)) * left;
        pose(herd.matrices, slot, body, o, vx / speed, (vy / speed) * 0.7, vz / speed, size, roll);
        herd.live.setXYZ(
          slot,
          beat[i] ?? 0,
          0.1 + 0.25 * sea.dark + flash * (1.2 + 1.4 * sea.dark),
          0,
        );
        const m = i * 3;
        herd.move.setXYZ(slot++, move[m] ?? 0, move[m + 1] ?? 0, move[m + 2] ?? 0);
      }
    }
    herd?.show(slot, eye);

    const hunters = this.herds.get('hunts');
    let shown = 0;
    // With no shoal about, whatever is alone and lit will do.
    const prey = nearest ?? this.straggler();
    for (const [i, one] of this.lancers.entries()) {
      one.update(sea, dt, prey);
      if (one.mood === 'away') continue;
      if (one.struck && apart(one.rover.position, visitor.position) < 30)
        this.sing('hunter_rush', one.rover.position, 40);
      if (one.mood === 'dashing' && !one.fed && nearest?.lose(one.rover.position, 1.1)) {
        one.fed = true;
        this.scales(one.rover.position);
      }
      hunters?.put(shown++, one.rover, one.glow, 0, 0.93 + 0.14 * chance(i * 4.1));
      this.sightings.get('hunts')?.consider(one.rover.position, 1);
    }
    hunters?.show(shown);
  }

  /** All that is left in the water of something small. The scales take the light on the way down. */
  scales(at: Vec3, count = 9): void {
    for (let i = 0; i < count; i++) {
      const a = i * 2.4;
      const push: Vec3 = [1.1 * Math.sin(a), 0.5 * Math.cos(i * 1.7), 1.1 * Math.cos(a)];
      this.sea.stir('spark', at, push, 0.02 + 0.012 * (i % 3), 2.2);
    }
  }

  private readonly stray: { middle: Vec3 } = { middle: [0, 0, 0] };
  private straggler(): { readonly middle: Vec3 } | null {
    const one = this.wicks.find(({ mood }) => mood === 'roaming' || mood === 'drawn');
    if (!one) return null;
    this.stray.middle = one.rover.position;
    return this.stray;
  }

  private gather(dt: number): void {
    const herd = this.herds.get('comes_to_light');
    let shown = 0;
    // They have no home up here, so it is this part of the sea that they know somebody from.
    const familiar =
      this.sea.dark > 0.5
        ? this.familiars.of('comes_to_light', this.visitor.position)
        : this.wicks[0]?.familiar;
    for (const [i, one] of this.wicks.entries()) {
      if (familiar) one.familiar = familiar;
      one.update(this.sea, dt);
      if (one.mood === 'away') continue;
      const { position } = one.rover;
      const size = 0.86 + 0.28 * chance(i * 2.9);
      if (one.cry)
        this.sing(`wick_${one.cry}`, position, one.cry === 'answer' ? 60 : 40, { who: i, size });
      const glow = one.glow * (0.8 + 0.7 * this.pulse());
      herd?.put(shown++, one.rover, 1.6 * glow, 0, size);
      this.shine(one.rover, 0.3, 0, 2.2, glow);
      this.sightings.get('comes_to_light')?.consider(position, 0.35);
    }
    herd?.show(shown);
  }

  /** A glow in the water, `ahead` of the middle of an animal and `up` from it. */
  private shine(
    { position: p, nose }: Rover,
    ahead: number,
    up: number,
    size: number,
    strength: number,
    pale = false,
  ): void {
    const { lamp } = this;
    for (const k of [0, 1, 2] as const) lamp[k] = p[k] + nose[k] * ahead;
    lamp[1] += up;
    this.motes?.halo(lamp, size, strength, pale ? 'pale' : 'warm');
  }

  /** Whatever shakes the ground here as it moves, for a hand that lies on rock. */
  get shakers(): readonly Shaker[] {
    const { position } = this.visitor;
    const all: Shaker[] = [];
    for (const { far, whereabouts, beat } of this.giants)
      if (far < Infinity)
        // It is loudest while its tail goes down.
        all.push({ at: whereabouts, far, carries: 180, moves: 0.65 + 0.35 * Math.sin(beat) });
    for (const { rover, seated } of this.wardens)
      if (seated)
        all.push({
          ...{ at: rover.position, far: apart(rover.position, position), carries: 70 },
          moves: rover.speed / 2,
        });
    return all;
  }

  /** Whatever here is large enough, or cross enough, for the ear to be warned of it. */
  get looming(): readonly Looming[] {
    const { position } = this.visitor;
    const all: Looming[] = [];
    const { strange } = this.regular;
    this.giants.forEach(({ far, spine }, i) => {
      if (far < 95)
        all.push({
          ...{ at: spine[0] ?? position, far, hush: [64, 26], minds: false, strange },
          mood: this.hails[i]?.over ? 'spent' : 'calm',
        });
    });
    for (const { rover, mood, stage, seated, tired } of this.wardens) {
      const far = seated ? apart(rover.position, position) : Infinity;
      if (far > 36) continue;
      const now = mood === 'charging' ? 'striking' : tired ? 'spent' : null;
      const calm = stage === 'wary' || stage === 'warning' ? stage : 'calm';
      all.push({ at: rover.position, far, hush: [24, 12], mood: now ?? calm, minds: true });
    }
    return all;
  }

  /** Where the large ones are, or have their ground. */
  get dens(): readonly Vec3[] {
    return [
      ...this.wardens.map(({ rover }) => rover.position),
      ...this.giants.flatMap(({ far, spine: [nose] }) => (far < Infinity && nose ? [nose] : [])),
    ];
  }

  /** How much the nearest animal that minds somebody being there means it, from 0 to 1. */
  get menace(): number {
    let most = 0;
    for (const { mood, rover } of this.wardens) {
      const level = mood === 'charging' ? 1 : mood === 'warning' ? 0.7 : 0;
      if (level > most && apart(rover.position, this.visitor.position) < 30) most = level;
    }
    return most;
  }

  private guard(dt: number, eye: Vec3): void {
    const { sea, visitor, shove, attention } = this;
    const herd = this.herds.get('keeps_ground');
    let shown = 0;
    attention.begin();
    for (const [who, one] of this.wardens.entries()) {
      if (apart(one.rover.position, eye) > 60 && one.mood === 'resting' && one.seated) continue;
      one.update(sea, dt);
      if (!one.seated) continue;
      const { position, velocity, nose } = one.rover;
      if (apart(position, eye) > 60) continue;
      if (one.ousts) this.oust(one);
      attention.consider(this.keeper, one.stage, one.notice, one.eased, one.cold);
      if (one.act === 'rush')
        this.services?.bus.emit('wildlife:alarm', { position: [...position], metres: 18 });
      if (one.act === 'knock') {
        this.sing('warden_knock', position, 20, { who });
        for (let i = 0; i < 3; i++)
          sea.stir(
            'silt',
            [position[0] + nose[0] * 1.3, position[1] - 0.3, position[2] + nose[2] * 1.3],
            [Math.sin(i * 2.1) * 0.7, 0.35, Math.cos(i * 2.1) * 0.7],
            0.7,
            3,
          );
      }
      if (one.act === 'rush') {
        this.sing('warden_roar', position, 20, { who });
        this.sing('warden_rush', position, 10, { who });
        for (let i = 0; i < 12; i++)
          sea.stir(
            'silt',
            [position[0] + Math.sin(i * 2.4), position[1] - 0.4, position[2] + Math.cos(i * 2.4)],
            [-nose[0] * 1.4 + Math.sin(i), 0.5, -nose[2] * 1.4 + Math.cos(i)],
            1.2,
            4.5,
          );
      }
      if (one.act === 'strike') {
        this.sing('warden_strike', position, 5, { who });
        const speed = Math.max(0.5, Math.hypot(...velocity));
        for (const k of [0, 1, 2] as const)
          shove[k] = (velocity[k] / speed) * (visitor.craft ? 6 : 8);
        shove[1] = Math.max(shove[1], 1.2);
        this.senses.struck(visitor.craft, position, 'rake');
      }
      herd?.put(shown++, one.rover, 0.8 + 1.8 * one.notice, one.crest);
      // The crest lights the water round it, in time with the knocks.
      this.shine(one.rover, 0.3, 0.9, 4.4, one.crest ** 2 * (0.55 + 0.3 * Math.sin(sea.time * 9)));
      this.sightings.get('keeps_ground')?.consider(position, 1.6, 0.4);
    }
    herd?.show(shown);
    attention.end(visitor.near && visitor.cover > 0.5);
  }

  /** It goes for another animal, and everybody small takes that as meant for them. */
  private oust({ rover: { position: p, nose } }: Warden): void {
    this.services?.bus.emit('wildlife:alarm', { position: [...p], metres: 11 });
    for (let i = 0; i < 6; i++)
      this.sea.stir(
        'silt',
        [p[0] + Math.sin(i * 2.4) * 0.8, p[1] - 0.4, p[2] + Math.cos(i * 2.4) * 0.8],
        [Math.sin(i * 2.4) * 0.5 - nose[0], 0.4, Math.cos(i * 2.4) * 0.5 - nose[2]],
        0.9,
        4,
      );
  }

  /** Those that come to look at vehicles, and those that come to take them apart. */
  private mingle(dt: number, eye: Vec3): void {
    const { sea } = this;
    const curious = this.herds.get('visits_hulls');
    let shown = 0;
    for (const [i, one] of this.sidlers.entries()) {
      if (one.seated && one.mood === 'idling' && apart(one.rover.position, eye) > NEAR) continue;
      one.update(sea, dt);
      if (!one.seated) continue;
      const { position } = one.rover;
      const size = 0.85 + 0.3 * chance(i * 3.3);
      if (one.cry)
        this.sing(`sidler_${one.cry}`, position, one.cry === 'ask' ? 40 : 25, { who: i, size });
      const light = one.glow * (0.7 + 0.6 * this.pulse());
      curious?.put(shown++, one.rover, light, one.spread, size);
      this.sightings.get('visits_hulls')?.consider(position, 0.6);
    }
    curious?.show(shown);

    const hungry = this.herds.get('gnaws_hulls');
    shown = 0;
    for (const [who, one] of this.rasps.entries()) {
      if (one.seated && one.mood === 'lying' && apart(one.rover.position, eye) > NEAR) continue;
      one.update(sea, dt);
      if (!one.seated) continue;
      const { rover, act, victim, mood } = one;
      if (act === 'tick') this.sing('rasp_tick', rover.position, 25, { who });
      if (act === 'let_go') this.sing('rasp_off', rover.position, 25);
      if (act === 'grate') {
        this.sing('rasp_grate', rover.position, 20);
        // Filings, bright for a moment, as they fall away from it.
        for (let i = 0; i < 5; i++)
          sea.stir(
            'spark',
            rover.position,
            [0.5 * Math.sin(i * 2.4), -0.15 - 0.1 * i, 0.5 * Math.cos(i * 2.4)],
            0.014,
            1.1,
          );
      }
      if (victim !== null) this.senses.gnawed(victim, WEAR * dt);
      hungry?.put(shown++, rover, one.glow, mood === 'grating' ? 1 : 0.1);
      this.sightings.get('gnaws_hulls')?.consider(rover.position, 0.3);
    }
    hungry?.show(shown);
  }

  private root(dt: number, eye: Vec3): void {
    const { sea, beds, grounds = [] } = this;
    const herd = this.herds.get('furls');
    let shown = 0;
    grounds.forEach(({ at, radius, count }, i) => {
      if (Math.hypot(at[0] - eye[0], at[2] - eye[2]) > NEAR) return;
      let bed = beds[i];
      if (!bed) {
        // They take their seats when the ground under them is there.
        const here = sea.floor(at[0], at[2]);
        if (here === null || sea.floor(at[0] + radius, at[2]) === null) return;
        if (sea.floor(at[0] - radius, at[2]) === null || sea.floor(at[0], at[2] + radius) === null)
          return;
        bed = beds[i] = new Bed(at, radius, count, i * 2.3 + 1, (x, z) => sea.floor(x, z));
        bed.familiar = this.familiars.of('furls', at);
      }
      bed.update(sea, dt);
      if (bed.hush) this.sing('fans_close', bed.middle, 45);
      const sighting = this.sightings.get('furls');
      for (const { at: seat, turn, size, out, lean } of bed.each) {
        if (sea.walls.covers(seat, 0.8 * size, 0.1)) continue;
        sighting?.consider(seat, 0.3 * size, 0.4 * size);
        if (!herd) continue;
        const [s, c] = [Math.sin(turn), Math.cos(turn)];
        // Over towards somebody, without turning on its stalk.
        const [on, over] = [lean[0] * s + lean[1] * c, lean[0] * c - lean[1] * s];
        const level = Math.sqrt(1 - on * on);
        pose(herd.matrices, shown, seat, 0, s * level, -on, c * level, size, -Math.asin(over));
        const light = out * (0.2 + sea.dark * (0.9 + 1.4 * this.pulse(-turn * 0.02)));
        herd.live.setXYZ(shown++, turn, light, out);
      }
    });
    herd?.show(shown, eye);
  }

  /** Three that swim together, push off together, and shine together. */
  private drift(services: GameServices, eye: Vec3): void {
    const { company, view, sea, lamp } = this;
    if (!company || !view) return;
    const { pod } = company;
    const { elapsed } = services.clock;
    let passing: Vec3 | null = null;
    for (const { far, spine } of this.giants) if (far < NEAR) passing = spine[0] ?? null;
    pod.update(sea, elapsed, eye, passing);
    if (pod.answers) this.sing('water_answer', pod.answers.rover.position);
    let nearest = Infinity;
    const base = company.charged() ? 3 : 2.6;
    // A long swell with a crest on the stroke. Anybody counting finds twelve seconds.
    const swell = sea.still ? 0 : Math.cos((elapsed * Math.PI) / 6);
    const beat = sea.still ? 0 : this.pulse();
    if (pod.awake)
      for (const { rover, light, mood } of pod.members) {
        const far = apart(rover.position, eye);
        nearest = Math.min(nearest, far);
        this.shine(rover, -0.1, 0, 3.4, light * (0.1 + 0.06 * swell + 0.5 * beat), true);
        if (!pod.stroke || mood === 'watching' || light < 0.5 || far > 40) continue;
        // What it pushes out behind it goes off as a ring that widens.
        const [nx, ny, nz] = rover.nose;
        const flat = Math.max(1e-3, Math.hypot(nx, nz));
        for (let i = 0; i < 16; i++) {
          const a = Math.sin(i * 0.3927);
          const b = Math.cos(i * 0.3927);
          const ox = (nz / flat) * a - ((nx * ny) / flat) * b;
          const oy = flat * b;
          const oz = (-nx / flat) * a - ((nz * ny) / flat) * b;
          const { position: p } = rover;
          lamp[0] = p[0] - nx * 0.7 + ox * 0.26;
          lamp[1] = p[1] - ny * 0.7 + oy * 0.26;
          lamp[2] = p[2] - nz * 0.7 + oz * 0.26;
          this.wake[0] = ox * 0.55 - nx * 1.5;
          this.wake[1] = oy * 0.55 - ny * 1.5;
          this.wake[2] = oz * 0.55 - nz * 1.5;
          sea.stir('pale', lamp, this.wake, 0.05, 3.4);
        }
      }
    view.update(base + 1.9 * swell, nearest, sea.still, elapsed);
  }

  /** By night the water itself lights up where anything disturbs it. */
  private glitter(dt: number): void {
    const { sea, visitor } = this;
    if (sea.dark < 0.4 || !visitor.near || visitor.speed < 0.8) return;
    this.trail -= dt * Math.min(5, visitor.speed) * (sea.still ? 0.4 : 1);
    if (this.trail > 0) return;
    this.trail = 0.11;
    const { position: p, velocity: v, speed } = visitor;
    const bow = visitor.craft ? (this.senses.bow?.() ?? 2.2) : 0.9;
    const wide = visitor.craft ? 2.1 + bow * 0.12 : 0.75;
    const ahead = bow;
    for (let i = 0; i < 5; i++) {
      const turn = this.time.value * 13 + i * 2.1;
      const side = Math.sin(turn);
      const high = Math.cos(turn * 1.3);
      sea.stir(
        'spark',
        [
          p[0] + (v[0] / speed) * ahead + (v[2] / speed) * side * wide,
          p[1] + (v[1] / speed) * ahead + high * wide * 0.55 - 0.25,
          p[2] + (v[2] / speed) * ahead - (v[0] / speed) * side * wide,
        ],
        [v[0] * 0.25 + side * 0.3, high * 0.25, v[2] * 0.25],
        0.016 + 0.026 * clamp(Math.abs(high)),
        1.1 + 0.9 * Math.abs(side),
      );
    }
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0).reverse()) off();
    services.render.setSeaShade?.(null);
    for (const herd of this.herds.values()) herd.dispose(services.render);
    this.herds.clear();
    if (this.giant) {
      services.render.remove(this.giant.mesh);
      this.giant.mesh.geometry.dispose();
      this.giant.mesh.material.dispose();
      this.giant = null;
    }
    this.view?.dispose();
    this.view = null;
    this.company?.pod.sleep();
    this.motes?.dispose();
    this.motes = null;
    this.sightings.clear();
    this.found.clear();
    for (const list of [
      this.shoals,
      this.schools,
      this.wicks,
      this.lancers,
      this.wardens,
      this.beds,
      this.giants,
      this.sidlers,
      this.rasps,
    ])
      list.length = 0;
    this.services = null;
  }
}
