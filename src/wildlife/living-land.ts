import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  discoveryId,
  entityId,
  type CreatureDefinition,
  type DiscoveryId,
  type GameServices,
  type GameSystem,
  type Speaker,
  type Unsubscribe,
  type Vec2,
  type Vec3,
} from '../contracts';
import { SCAN_REACH } from '../core/scan-reach';
import { Bell } from './bell';
import { Bulwark } from './bulwark';
import { ShedCase } from './case';
import { Gleams, Swarm } from './gleam';
import { havenFrom } from './havens';
import { Herd } from './herd';
import { Flock, type Kite } from './kite';
import { chance, flat, OVERHEAD, type Ground, type Land, type LandHabit } from './land';
import { looks } from './land-bodies';
import { hitbox } from '../core/hitbox';
import type { Senses as SeaSenses } from './living-sea';
import { Lines, Marks } from './marks';
import { Motes } from './motes';
import { NightWalk, Wayfarer } from './passers';
import { rainbacks, type Rainback } from './rainback';
import { Ringer } from './ringer';
import { Round, walks, type Point } from './round';
import { clamp, ease, pose, type Visitor } from './sea';
import { Sighting } from '../core/sighting';
import { Colony, type Skirl } from './skirl';
import { LEGS, Stilt } from './stilt';
import { Surroundings, type Signs } from './surroundings';
import { Attention } from './vigil';

/** What the rest of the game tells the animals of the land and the air. */
export interface LandSenses
  extends Signs, Pick<SeaSenses, 'craft' | 'bow' | 'lamps' | 'still' | 'watch'> {
  /** The explorer is inside a dry room, out of sight. */
  indoors(): boolean;
  /** Something struck the explorer from there, and that is how. */
  struck: SeaSenses['struck'];
  /** A path that the explorer has worn into the land, so far off at least and at most. */
  trodden?(eye: Vec3, near: number, far: number): readonly Vec2[] | null;
  /** The water beside the land, whose walls stand on both sides of the tide line. */
  readonly sea?: Land['sea'];
}

type Grown = CreatureDefinition & { readonly habit: LandHabit };

/** How far off each is worth drawing. */
const far: Readonly<Record<LandHabit, number>> = {
  burrows: 75,
  wades: 230,
  comes_with_rain: 45,
  soars: 420,
  swarms: 110,
  drifts: 120,
  stands_ground: 200,
  rings_rock: 45,
};
/** The beat that everything alive here keeps. */
const CYCLE = 12;
/** Seconds that a print in sand lasts, above the waves and within reach of them. */
const LASTS = 540;
const WASHED = 70;
/** The same for a trail that nobody saw anybody leave. It should still be there in the morning. */
const TRAIL = 1500;
/** Dried mud keeps the oldest prints. The journal has a page for them. */
const OLD_PRINTS = 'basin_night_prints';
/** Which way they lead: out of the cave, and into the water. */
const SEAWARD = 3;

/** One ground of theirs has a page in the journal. */
const silver: Vec3 = [-136, 10.2, 142];

interface Patch {
  readonly ground: Ground;
  each: readonly Rainback[] | null;
  lines: Lines | null;
}

/** Everything alive above the water, and the marks that it leaves. */
export class LivingLand implements GameSystem {
  readonly id = 'living-land';
  readonly order = SYSTEM_ORDER.gameplay - 4;
  /** Public, so that a test can find them. */
  readonly colonies: {
    readonly ground: Ground;
    /** The way to where they sit out a storm, or no way at all. */
    readonly way: readonly Vec3[];
    colony: Colony | null;
  }[] = [];
  readonly stilts: Stilt[] = [];
  readonly patches: Patch[] = [];
  readonly swarms: Swarm[] = [];
  readonly bells: Bell[] = [];
  readonly bulwarks: Bulwark[] = [];
  readonly ringers: Ringer[] = [];
  flock: Flock | null = null;
  readonly land: { -readonly [K in keyof Land]: Land[K] };

  private services: GameServices | null = null;
  private motes: Motes | null = null;
  private marks: Marks | null = null;
  private gleams: Gleams | null = null;
  private readonly shed = new ShedCase();
  /** Those that find a path useful that somebody else has made. */
  readonly wayfarer = new Wayfarer();
  readonly nightWalk = new NightWalk();
  private readonly herds = new Map<keyof typeof looks, Herd>();
  private readonly sightings = new Map<LandHabit, Sighting>();
  private readonly found = new Map<LandHabit, DiscoveryId>();
  private readonly off: Unsubscribe[] = [];
  private readonly time = { value: 0 };
  private readonly eye: Point = [0, 0, 0];
  private readonly gaze: Point = [0, 0, 1];
  private readonly facing = new Vector3();
  private readonly seen: Point = [0, 0, 0];
  private readonly said = new Map<string, number>();
  private readonly overhead: Vec3[] = [];
  private readonly prey: Vec3[] = [];
  /** Whether something stands on each half metre of ground, and until when that is trusted. */
  private readonly cells = new Map<number, number>();
  private round: Round | null = null;
  /** Ground that three long legs find room on. */
  private readonly room = walks({ floor: (x, z, below) => this.land.floor(x, z, below) }, 1.3, 2.4);
  private noise = 0;
  private fresh = true;
  private printed = false;
  private mouths = 0;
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
  };
  readonly around: Surroundings;
  private readonly attention = new Attention('land', (news) => {
    this.services?.bus.emit('wildlife:attention', news);
  });
  /** What the one that stands its ground is called. */
  private keeper = '';
  /** Metres a second that the explorer is being moved at, and which way. */
  private readonly push: [number, number] = [0, 0];

  constructor(private readonly senses: LandSenses) {
    this.around = new Surroundings(senses, this.visitor, false);
    if (senses.sea?.familiars) senses.sea.familiars.ashore = this.visitor;
    this.land = {
      visitor: this.visitor,
      around: this.around,
      lamps: [],
      dark: 0,
      wet: 0,
      mist: 0,
      morning: 0,
      gale: 0,
      omen: 0,
      wind: [0, 0, 0],
      time: 0,
      pulse: 0,
      still: false,
      overhead: this.overhead,
      ...(senses.sea && { sea: senses.sea }),
      floor: (x, z, below) => this.services?.world.heightAt(x, z, below) ?? null,
      clear: (x, z, below) => this.clear(x, z, below),
      stir: (kind, at, push, size, life) => this.motes?.stir(kind, at, push, size, life),
    };
  }

  /** Whatever is shouldering the explorer aside just now, on their own feet. */
  get shove(): readonly [number, number] | null {
    return Math.hypot(...this.push) > 0.1 ? this.push : null;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The land is already alive');
    this.services = services;
    const { render, content, bus } = services;
    this.motes = new Motes(render);
    this.marks = new Marks(render);
    for (const one of content.bundle.creatures)
      if (one.habit && one.habit in far && !one.deprecated) this.settle(one as Grown, render);
    if (this.swarms.length) this.gleams = new Gleams(render, this.swarms);
    const afresh = () => {
      for (const { colony } of this.colonies) colony?.reset();
      for (const stilt of this.stilts) stilt.reset();
      for (const { each } of this.patches)
        each?.forEach((one) => {
          one.reset();
        });
      for (const swarm of this.swarms) swarm.reset();
      for (const bell of this.bells) bell.reset();
      for (const one of this.bulwarks) one.reset();
      this.push.fill(0);
      this.flock?.reset();
      this.wayfarer.reset();
    };
    this.off.push(
      ...this.around.attach(services),
      bus.on('engine:load', ({ load, noise = load }) => {
        this.noise = Math.max(this.noise, noise);
      }),
      bus.on('save:loaded', () => {
        this.fresh = true;
        this.noise = 0;
        afresh();
        this.nightWalk.reset();
      }),
      // Nobody saw them come and go.
      bus.on('sky:phase-changed', ({ slept }) => {
        if (!slept) return;
        afresh();
        this.nightWalk.slept();
      }),
    );
  }

  private settle(one: Grown, render: GameServices['render']): void {
    const { habit, grounds = [], round, roosts = [] } = one;
    const total = grounds.reduce((sum, { count }) => sum + count, 0);
    if (!total) return;
    // One of the small runners may be out on its own.
    const most = total + Number(habit === 'burrows');
    if (habit !== 'swarms') this.herds.set(habit, new Herd(render, looks[habit], most, this.time));
    if (habit === 'burrows') {
      this.herds.set('mouth', new Herd(render, looks.mouth, total, this.time));
      for (const ground of grounds)
        this.colonies.push({ ground, way: havenFrom(ground.at), colony: null });
    }
    if (habit === 'wades') {
      if (!round) throw new Error(`${one.id} has nowhere to walk`);
      this.round = new Round(round);
      const familiar = this.senses.sea?.familiars?.of(habit, round[0] ?? [0, 0, 0]);
      for (let i = 0; i < total; i++) {
        const stilt = new Stilt(this.round, i);
        if (familiar) stilt.manners.familiar = familiar;
        this.stilts.push(stilt);
      }
      for (let i = 0; i < LEGS; i++) this.herds.get(habit)?.extra(`foot${String(i)}`);
    }
    if (habit === 'comes_with_rain')
      for (const ground of grounds) this.patches.push({ ground, each: null, lines: null });
    if (habit === 'soars') this.flock = new Flock(grounds, roosts);
    if (habit === 'swarms') for (const ground of grounds) this.swarms.push(new Swarm(ground));
    if (habit === 'stands_ground') {
      this.keeper = one.name;
      this.herds.get(habit)?.extra('more');
      for (const { at, radius, count } of grounds)
        for (let i = 0; i < count; i++)
          this.bulwarks.push(new Bulwark(at, radius, this.bulwarks.length + 1));
    }
    if (habit === 'rings_rock') {
      for (const ground of grounds)
        for (let i = 0; i < ground.count; i++)
          this.ringers.push(new Ringer(ground, this.ringers.length + 1));
      // Whoever has just read about one gets to hear it.
      this.off.push(
        this.services?.bus.on('scanner:scan-completed', ({ target }) => {
          if (target === entityId(one.id)) this.nearest?.ring();
        }) ?? (() => undefined),
      );
    }
    if (habit === 'drifts') {
      this.herds.get(habit)?.extra('drag');
      for (const ground of grounds)
        for (let i = 0; i < ground.count; i++)
          this.bells.push(new Bell(ground, this.bells.length + 1));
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

  /** Is there open ground here? Stones and homes stand still, so an answer keeps for a while. */
  private clear(x: number, z: number, below?: number): boolean {
    const { services, cells } = this;
    if (!services) return false;
    const [cx, cz] = [Math.round(x * 2), Math.round(z * 2)];
    // A cave has its own answer, apart from the hill on top of it.
    const level = below === undefined ? 0 : Math.round(below / 4) + 1000;
    const key = (level * 4001 + cx) * 4001 + cz;
    const now = services.clock.elapsed;
    const known = cells.get(key);
    // Kept as the time it runs out, below zero where the ground is taken.
    if (known !== undefined && Math.abs(known) > now) return known > 0;
    if (cells.size > 5000) cells.clear();
    const [px, pz] = [cx / 2, cz / 2];
    const y = services.world.heightAt(px, pz, below);
    const open =
      y !== null &&
      services.physics.raycast([px, y + 2.1, pz], [0, -1, 0], 1.98, ['static']) === null;
    const until = now + 20 + 10 * chance(key);
    cells.set(key, open ? until : -until);
    return open;
  }

  /** A sound. Its caption comes back only after `again` seconds without one. */
  private sing(name: string, position: Vec3, again = 60, voice?: Speaker): void {
    const now = this.time.value;
    const last = this.said.get(name);
    const quiet = last !== undefined && now - last < again;
    if (!quiet) this.said.set(name, now);
    this.services?.bus.emit('audio:cue', {
      cue: audioCueId(quiet ? `${name}_on` : name),
      position: [position[0], position[1], position[2]],
      ...(voice && { voice }),
    });
  }

  private sense(services: GameServices, dt: number): void {
    const { render, world, sky, clock } = services;
    const { visitor, senses, land } = this;
    const { x, y, z } = render.camera.position;
    const hull = senses.craft();
    const at: Vec3 = hull ?? [x, y, z];
    const { position, velocity } = visitor;
    const jump = Math.hypot(at[0] - position[0], at[1] - position[1], at[2] - position[2]);
    const steady = 1 - Math.exp(-8 * dt);
    for (const k of [0, 1, 2] as const) {
      const now = this.fresh || jump > 6 ? 0 : (at[k] - position[k]) / Math.max(0.001, dt);
      velocity[k] += (now - velocity[k]) * steady;
      position[k] = at[k];
    }
    this.fresh = false;
    visitor.speed = Math.hypot(...velocity);
    visitor.craft = hull !== null;
    visitor.under = world.sampleWater(at).depth > 1.2;
    visitor.near = !visitor.under && (hull !== null || !senses.indoors());
    this.noise = Math.max(0, this.noise - dt * 1.6);
    visitor.noise = this.noise;

    land.lamps = senses.lamps();
    land.still = senses.still();
    const high = sky?.sun[1] ?? 1;
    // Only the hour counts as dark. A storm at noon does not bring the night out.
    // Another world in front of the sun does.
    land.dark = Math.max(1 - ease(high, -0.1, 0.12), ease(sky?.eclipse ?? 0, 0.4, 0.8));
    land.wet = sky?.rain ?? 0;
    land.mist = sky?.mist ?? 0;
    land.morning =
      sky?.phase === 'dawn' || (sky?.seconds ?? 999) < 240 ? 1 - ease(high, 0.2, 0.4) : 0;
    // It comes back as it does at the start of a day, and nobody down here knows that it is not one.
    const along = sky?.neighbour?.along ?? 1;
    if (along > 0 && along < 1)
      land.morning = Math.max(land.morning, ease(along, 0, 0.12) * (1 - ease(along, 0.7, 1)));
    const wind = sky?.wind ?? 0.2;
    land.gale = Math.max(ease(wind, 0.42, 0.85), 0.85 * land.wet, 0.8 * (sky?.front ?? 0));
    land.omen = sky?.omen ?? 0;
    const [wx, wz] = sky?.drift ?? [0.6, 0.8];
    land.wind = [wx * wind * 5, 0, wz * wind * 5];
    land.time = this.time.value;
    const t = clock.elapsed % CYCLE;
    land.pulse = Math.exp(-(((t < CYCLE / 2 ? t : t - CYCLE) / 0.55) ** 2));

    const { around } = this;
    around.begin(services, dt);
    // Whoever is on long legs or heavy feet matters to everybody near the ground.
    for (const { position: p, mood } of this.stilts)
      if (mood !== 'asleep') around.add(around.giants, p, 3);
    for (const { walker, seated } of this.bulwarks)
      if (seated) around.add(around.giants, walker.position, 4);
  }

  /** Something took fright, and whoever is in earshot knows what that means. */
  private alarm(position: Vec3, metres: number): void {
    this.services?.bus.emit('wildlife:alarm', {
      position: [position[0], position[1], position[2]],
      metres,
    });
  }

  update(dt: number): void {
    const { services, motes, marks, land, eye } = this;
    if (!services || !motes || !marks || services.clock.paused) return;
    this.time.value = (this.time.value + dt) % 7200;
    this.sense(services, dt);
    const { camera, quality } = services.render;
    camera.position.toArray(eye);
    camera.getWorldDirection(this.facing).toArray(this.gaze);
    for (const sighting of this.sightings.values()) sighting.reset();

    this.stand(dt);
    this.graze(dt);
    this.dig(dt);
    this.fly(dt);
    this.wade(dt);
    this.crawl(dt);
    this.float(dt);
    const tall = window.innerHeight * quality.resolutionScale;
    for (const swarm of this.swarms) {
      if (flat(swarm.home.at, eye) > far.swarms) {
        swarm.light = 0;
        continue;
      }
      swarm.update(land, dt);
      if (swarm.light > 0.25) this.sightings.get('swarms')?.consider(swarm.at, swarm.spread * 0.7);
    }
    this.gleams?.update(land, dt, tall);
    this.oldPrints();
    this.nightWalk.update(
      land,
      dt,
      (near, far) => this.senses.trodden?.(eye, near, far) ?? null,
      (at, heading) => {
        marks.print(land, at, heading, 0.2, TRAIL);
      },
    );
    const day = services.sky?.daylight ?? 1;
    this.shed.update(services, day);

    for (const [habit, discovery] of this.found)
      // Once it is in the journal there is nothing more to ask of the scanner.
      if (services.discovery.isRecorded(discovery)) this.sightings.get(habit)?.reset();
    marks.update(dt, land.wet);
    motes.update(dt, 0.1 + 0.9 * day, tall);
  }

  /** Large grazers that will not share their ground. */
  private stand(dt: number): void {
    const { land, eye, visitor, attention, marks, push } = this;
    const herd = this.herds.get('stands_ground');
    const more = herd?.mesh.geometry.getAttribute('more');
    const slow = Math.exp(-3.4 * dt);
    push[0] *= slow;
    push[1] *= slow;
    let shown = 0;
    attention.begin();
    for (const [who, one] of this.bulwarks.entries()) {
      const { walker } = one;
      const off = one.seated ? flat(walker.position, eye) : 0;
      if (off > far.stands_ground) continue;
      one.update(land, dt);
      if (!one.seated) continue;
      const { position: p, heading } = walker;
      // It may only have found its feet in this frame, a long way from here.
      const beside = flat(p, eye);
      const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
      attention.consider(this.keeper, one.stage, one.notice, one.eased);
      if (one.act) this.sing(`bulwark_${one.act}`, p, one.act === 'stamp' ? 20 : 12, { who });
      if (one.act === 'stamp') {
        const foot: Vec3 = [p[0] + sin * 0.6 + cos * 0.4, p[1], p[2] + cos * 0.6 - sin * 0.4];
        marks?.print(land, foot, heading, 0.26, LASTS);
        this.scuff(foot, 5, 0.5);
      }
      if (one.act === 'rush') {
        this.alarm(p, 45);
        this.scuff(p, 9, 0.8);
      }
      if (one.act === 'halt') this.scuff([p[0] + sin * 1.4, p[1], p[2] + cos * 1.4], 14, 1);
      if (one.act === 'shove') {
        const gap = Math.max(0.2, flat(p, visitor.position));
        push[0] = ((visitor.position[0] - p[0]) / gap) * 11;
        push[1] = ((visitor.position[2] - p[2]) / gap) * 11;
        this.senses.struck(false, p, 'knock');
      } else if (visitor.near && !visitor.craft && beside < 1.6) {
        // Nobody walks through one. It leans, and they give way.
        const gap = Math.max(0.2, beside);
        push[0] = Math.max(-3, Math.min(3, ((eye[0] - p[0]) / gap) * 3));
        push[1] = Math.max(-3, Math.min(3, ((eye[2] - p[2]) / gap) * 3));
      }
      more?.setXYZ(shown, one.head, one.frill, one.sunk);
      herd?.put(shown++, walker.stood(), walker.gait, one.glow * (1 + 0.5 * land.pulse));
      marks?.shadow(land, p, heading, 1.7, 0.85, this.shade);
      this.sightings.get('stands_ground')?.consider(p, 1.5, 1.1);
    }
    herd?.show(shown);
    attention.end(visitor.near && visitor.cover > 0.5);
  }

  /** The ringer that is nearest to somebody. */
  private get nearest(): Ringer | undefined {
    const far = ({ walker }: Ringer) => flat(walker.position, this.eye);
    return this.ringers.reduce<Ringer | undefined>(
      (best, one) => (best && far(best) <= far(one) ? best : one),
      undefined,
    );
  }

  /** Slow ones on bare rock, that ring when they shut. */
  private graze(dt: number): void {
    const { land, eye, ringers, marks } = this;
    const herd = this.herds.get('rings_rock');
    let shown = 0;
    for (const [who, one] of ringers.entries()) {
      if (flat(one.home, eye) > far.rings_rock || !one.update(land, dt)) continue;
      const { walker, size, light, down } = one;
      const { position: p, heading, gait } = walker;
      if (one.rings) {
        this.sing('ringer_note', p, 40, { who, size });
        // Only what lay on the rock beside it.
        for (let i = 0; i < 6; i++) {
          const [x, z] = [Math.sin(i * 1.05), Math.cos(i * 1.05)];
          const edge: Vec3 = [p[0] + 0.2 * size * x, p[1] + 0.02, p[2] + 0.2 * size * z];
          land.stir('silt', edge, [0.3 * x, 0.06, 0.3 * z], 0.13, 0.9);
        }
      }
      herd?.put(shown++, { ...walker.stood(), push: gait }, 0.12 + 1.5 * light, down, size);
      marks?.shadow(land, p, heading, 0.27 * size, 0.18 * size, this.shade);
      this.sightings.get('rings_rock')?.consider(p, 0.3, 0.1);
    }
    herd?.show(shown);
  }

  /** Earth thrown up by something heavy. */
  private scuff([x, y, z]: Vec3, count: number, wide: number): void {
    if (this.land.still) count = Math.ceil(count / 3);
    for (let i = 0; i < count; i++) {
      const turn = i * 2.4;
      this.motes?.stir(
        'silt',
        [x + Math.sin(turn) * 0.3 * wide, y + 0.08, z + Math.cos(turn) * 0.3 * wide],
        [Math.sin(turn) * 1.1 * wide, 0.6 + 0.4 * chance(i), Math.cos(turn) * 1.1 * wide],
        0.5 * wide + 0.2,
        1.8,
      );
    }
  }

  /** How dark a shadow is now. There are none without a sun. */
  private get shade(): number {
    return 0.16 + 0.34 * (this.services?.sky?.daylight ?? 1);
  }

  private dig(dt: number): void {
    const { land, eye, seen, marks, colonies, prey } = this;
    const herd = this.herds.get('burrows');
    prey.length = 0;
    let shown = 0;
    colonies.forEach((home, i) => {
      const { ground, way } = home;
      const haven = way.at(-1);
      const off = Math.min(flat(ground.at, eye), haven ? flat(haven, eye) : Infinity);
      if (off > far.burrows) return;
      if (!home.colony) {
        const { at, radius } = ground;
        const known = [0, 1, 2, 3].every(
          (n) =>
            land.floor(
              at[0] + Math.sin(n * 1.571) * radius,
              at[2] + Math.cos(n * 1.571) * radius,
            ) !== null,
        );
        if (!known) return;
        home.colony = new Colony(ground, i * 1.7 + 0.4, land, way);
        this.open(home.colony);
      }
      const { colony } = home;
      colony.update(land, dt);
      if (colony.cry)
        this.sing(`skirl_${colony.cry}`, colony.middle, colony.cry === 'ask' ? 25 : 40, { who: i });
      if (colony.cry === 'alarm') this.alarm(colony.middle, 24);
      colony.each.forEach((one, n) => {
        if (one.out < 0.03) return;
        const { walker } = one;
        const { position, heading } = walker;
        if (one.mood === 'feeding') prey.push(position);
        for (const k of [0, 1, 2] as const) seen[k] = position[k];
        seen[1] -= (1 - one.out) * 0.34;
        const size = 0.9 + 0.3 * chance(n * 3.7 + i);
        herd?.put(shown++, walker.stood(seen), walker.gait, one.rise, size);
        marks?.shadow(land, position, heading, 0.27 * size, 0.13 * size, this.shade * one.out);
        this.sightings.get('burrows')?.consider(position, 0.3, 0.1);
        this.dust(one, dt);
      });
    });
    const { wayfarer } = this;
    wayfarer.update(land, dt, eye, (near, far) => this.senses.trodden?.(eye, near, far) ?? null);
    if (wayfarer.out) {
      const { walker } = wayfarer;
      herd?.put(shown++, walker.stood(), walker.gait, wayfarer.rise, 1.05);
      marks?.shadow(land, walker.position, walker.heading, 0.28, 0.14, this.shade);
      this.sightings.get('burrows')?.consider(walker.position, 0.3, 0.1);
    }
    herd?.show(shown);
  }

  /** Ways down, drawn once and for good. */
  private open(colony: Colony): void {
    const herd = this.herds.get('mouth');
    if (!herd) return;
    const { land, seen } = this;
    for (const { at, turn } of colony.mouths) {
      if (this.mouths >= herd.most) break;
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      const slope = (dx: number, dz: number) =>
        ((land.floor(at[0] + dx * 0.3, at[2] + dz * 0.3, at[1] + OVERHEAD) ?? at[1]) -
          (land.floor(at[0] - dx * 0.3, at[2] - dz * 0.3, at[1] + OVERHEAD) ?? at[1])) /
        0.6;
      const up = Math.atan(slope(sin, cos));
      for (const k of [0, 1, 2] as const) seen[k] = at[k];
      pose(
        herd.matrices,
        this.mouths,
        ...[seen, 0, sin * Math.cos(up), Math.sin(up), cos * Math.cos(up)],
        ...[0.85 + 0.4 * chance(this.mouths), -Math.atan(slope(cos, -sin))],
      );
      this.mouths++;
    }
    herd.show(this.mouths);
  }

  /** Whoever runs for home kicks some of it up. */
  private dust({ mood, walker: { speed, position: p, heading } }: Skirl, dt: number): void {
    if ((mood !== 'bolting' && mood !== 'trekking') || speed < 2 || this.land.still) return;
    if (chance(this.time.value * 7.7 + p[0]) > dt * 9) return;
    this.motes?.stir(
      'silt',
      [p[0], p[1] + 0.05, p[2]],
      [-Math.sin(heading) * 0.5, 0.35, -Math.cos(heading) * 0.5],
      0.24,
      1.1,
    );
  }

  private fly(dt: number): void {
    const { flock, land, marks, eye, overhead } = this;
    overhead.length = 0;
    if (!flock) return;
    flock.update(land, dt, this.prey);
    const herd = this.herds.get('soars');
    const day = this.services?.sky?.daylight ?? 1;
    let shown = 0;
    for (const [who, one] of flock.each.entries()) {
      const { position: p } = one;
      const off = flat(p, eye);
      if (off > far.soars || one.mood === 'gone') continue;
      const ground = land.floor(p[0], p[2]);
      const high = p[1] - Math.max(0, ground ?? 0);
      if (one.low && ground !== null && ground > 0 && high < 14) overhead.push(p);
      if (one.cry && off < 90) this.sing('kite_call', p, 70, { who });
      // Nothing of it reaches far down.
      if (one.shrieks && off < 260 && eye[1] > -8) this.sing('kite_panic', p, 70, { who });
      if (one.fled) this.alarm(p, 34);
      herd?.put(shown++, one, 0.1 + 0.55 * day, one.fold > 0.02 ? one.fold : -one.flap);
      this.sightings.get('soars')?.consider(p, 1.3);
      // Its shadow gets softer and wider with height.
      if (ground !== null && ground > 0 && off < 110 && one.mood !== 'roosting' && day > 0.05) {
        const [sx, sy, sz] = this.services?.sky?.sun ?? [0, 1, 0];
        const slant = high / Math.max(0.35, sy);
        const wide = 1.1 + high * 0.035;
        marks?.shadow(
          land,
          [p[0] - sx * slant, p[1], p[2] - sz * slant],
          Math.atan2(one.velocity[0], one.velocity[2]),
          0.5 + high * 0.03,
          wide,
          (0.62 * day) / (1 + high * 0.05),
        );
      }
      if (one.skims) this.splash(one, dt);
    }
    herd?.show(shown);
  }

  /** A line of spray where a keel cuts the surface. */
  private splash({ position: p, velocity: v }: Kite, dt: number): void {
    const drops = Math.min(6, Math.ceil(dt * 90));
    for (let i = 0; i < drops; i++) {
      const a = chance(this.time.value * 3.1 + i) - 0.5;
      const back = i / drops;
      this.motes?.stir(
        'spray',
        [p[0] - v[0] * dt * back, 0.05, p[2] - v[2] * dt * back],
        [v[0] * 0.2 + a * 2.2, 1.6 + 1.4 * chance(i + p[0]), v[2] * 0.2 - a * 1.4],
        0.05 + 0.08 * chance(i * 2.3 + p[2]),
        0.9,
      );
    }
  }

  private wade(dt: number): void {
    const { stilts, land, eye, marks, motes } = this;
    const herd = this.herds.get('wades');
    if (land.sea) this.round?.heed(land.sea.walls, this.room, dt);
    let shown = 0;
    for (const [who, one] of stilts.entries()) {
      const off = flat(one.position, eye);
      // It keeps walking out of sight, but only where there is ground to walk on.
      one.update(land, dt);
      if (off > far.wades) continue;
      const { position: p, nose, feet } = one;
      const flatly = Math.max(1e-4, Math.hypot(nose[0], nose[2]));
      const [rx, rz] = [nose[2] / flatly, -nose[0] / flatly];
      const [ux, uy, uz] = [(-nose[0] * nose[1]) / flatly, flatly, (-nose[2] * nose[1]) / flatly];
      feet.forEach(({ at, lift }, i) => {
        const dx = at[0] - p[0];
        const dy = at[1] + lift - p[1];
        const dz = at[2] - p[2];
        herd?.mesh.geometry
          .getAttribute(`foot${String(i)}`)
          .setXYZ(
            shown,
            dx * rx + dz * rz,
            dx * ux + dy * uy + dz * uz,
            dx * nose[0] + dy * nose[1] + dz * nose[2],
          );
        if (off < 45 && at[1] > -0.4 && lift < 0.05)
          marks?.shadow(land, at, 0, 0.13, 0.13, this.shade);
      });
      herd?.put(shown++, one, one.glow * (1 + 0.9 * land.pulse), one.probe);
      this.sightings.get('wades')?.consider(p, 0.7, -0.5);
      if (off < 60 && p[1] > 0.3) {
        marks?.shadow(land, p, 0, 0.42, 0.42, 0.55 * this.shade);
        motes?.halo([p[0], p[1] - 0.12, p[2]], 1.9, 0.3 * one.glow * (1 + land.pulse));
      }
      if (one.call && off < 120) this.sing('stilt_call', p, 90, { who });
      if (one.fled) this.alarm(p, 22);
      for (const { at, heading } of one.treads) {
        if (at[1] > 0.02) marks?.print(land, at, heading, 0.2, at[1] > 0.45 ? LASTS : WASHED);
        if (off > 22) continue;
        this.sing('stilt_step', at, 120);
        if (at[1] < 0.02 && at[1] > -1)
          for (let i = 0; i < 4; i++)
            land.stir(
              'spray',
              [at[0], 0.03, at[2]],
              [Math.sin(i * 1.7) * 0.6, 1 + 0.3 * i, Math.cos(i * 1.7) * 0.6],
              0.05,
              0.7,
            );
      }
    }
    herd?.show(shown);
  }

  /** Three that walked here in the wet, once, before anybody was looking. */
  private oldPrints(): void {
    const { services, land, marks } = this;
    if (this.printed || !services || !marks) return;
    const page = services.content.bundle.discoveries.find(({ id }) => id === OLD_PRINTS);
    const at = page?.location?.position;
    if (!at) {
      this.printed = true;
      return;
    }
    if (flat(at, this.eye) > 60 || land.floor(at[0], at[2], at[1] + OVERHEAD) === null) return;
    this.printed = true;
    const heading = SEAWARD;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    for (let who = 0; who < 3; who++)
      for (let step = 0; step < 6; step++)
        for (let leg = 0; leg < LEGS; leg++) {
          const turn = (leg / LEGS) * Math.PI * 2 + 0.35;
          const on = (step - 2.5) * 0.92 + leg * 0.3 + Math.cos(turn) * 0.62 + who * 0.4;
          const side = (who - 1) * 1.05 + Math.sin(turn) * 0.62 + 0.12 * Math.sin(step * 2.3 + who);
          marks.print(
            land,
            [at[0] + sin * on + cos * side, at[1], at[2] + cos * on - sin * side],
            heading + turn,
            0.2,
            0,
          );
        }
  }

  private crawl(dt: number): void {
    const { patches, land, eye, marks } = this;
    const herd = this.herds.get('comes_with_rain');
    const day = this.services?.sky?.daylight ?? 1;
    let shown = 0;
    patches.forEach((patch, i) => {
      const { ground } = patch;
      const off = flat(ground.at, eye);
      if (off > far.comes_with_rain) return;
      if (!patch.each) {
        const { at, radius } = ground;
        const wide = radius + 3;
        if (
          [-wide, wide].some(
            (by) =>
              land.floor(at[0] + by, at[2]) === null || land.floor(at[0], at[2] + by) === null,
          )
        )
          return;
        patch.each = rainbacks(ground, i * 2.1 + 0.5, land);
        const familiar = land.sea?.familiars?.of('comes_with_rain', at);
        if (familiar) for (const one of patch.each) one.manners.familiar = familiar;
        if (this.services && patch.each.length)
          patch.lines = new Lines(
            this.services.render,
            patch.each.map(({ line }) => line),
          );
        // What they have worn into the rock is something to find as well.
        if (this.services && patch.each.length && flat(at, silver) < radius) {
          const { physics } = this.services;
          this.off.push(
            hitbox(physics, 'basin_silver_lines', [at[0], at[1], at[2]], [radius, 0.35, radius]),
          );
        }
      }
      patch.lines?.update(ease(land.wet, 0.02, 0.4), day);
      for (const [who, one] of patch.each.entries()) {
        one.update(land, dt);
        const { position, heading } = one.walker;
        // Nobody can move a stone that somebody has built on.
        if (land.sea?.walls.covers(position, 0.15, 0.05)) continue;
        if (one.cry && flat(position, eye) < 12)
          this.sing(`rainback_${one.cry}`, position, 45, { who, size: one.size / 1.05 });
        herd?.put(
          ...[shown++, one.walker.stood(), 0.3 + 0.9 * land.dark + 0.8 * land.pulse],
          ...[one.out, one.size],
        );
        marks?.shadow(land, position, heading, 0.27 * one.size, 0.22 * one.size, 0.9 * this.shade);
        // Shut, it is a stone like any other. The journal wants to see what is inside.
        if (one.out > 0.5) this.sightings.get('comes_with_rain')?.consider(position, 0.4, 0.06);
      }
    });
    herd?.show(shown);
  }

  private float(dt: number): void {
    const { bells, land, eye } = this;
    const herd = this.herds.get('drifts');
    const drag = herd?.mesh.geometry.getAttribute('drag');
    let shown = 0;
    for (const one of bells) {
      if (one.mood === 'waiting' && flat(one.ground.at, eye) > far.drifts) continue;
      one.update(land, dt);
      if (one.size <= 0.01) continue;
      const off = flat(one.position, eye);
      if (one.chime) {
        this.sing('bell_touch', one.position, 30);
        for (let i = 0; i < 9; i++)
          land.stir(
            'pale',
            one.position,
            [Math.sin(i * 0.7) * 0.7, 0.3 * Math.cos(i * 2.1), Math.cos(i * 0.7) * 0.7],
            0.035,
            1.8,
          );
      }
      if (off > far.drifts) continue;
      drag?.setXYZ(shown, one.trail[0], 0, one.trail[1]);
      herd?.put(shown++, one, clamp(one.glow, 0, 2.4) * clamp(one.size * 1.6), 0, one.scale);
      if (one.size > 0.4) this.sightings.get('drifts')?.consider(one.position, 0.45);
    }
    herd?.show(shown);
  }

  dispose(): void {
    const { services } = this;
    if (!services) return;
    for (const off of this.off.splice(0).reverse()) off();
    for (const herd of this.herds.values()) herd.dispose(services.render);
    this.herds.clear();
    for (const { lines } of this.patches) lines?.dispose();
    this.shed.dispose(services);
    this.gleams?.dispose();
    this.marks?.dispose();
    this.motes?.dispose();
    this.gleams = null;
    this.marks = null;
    this.motes = null;
    this.flock = null;
    this.round = null;
    this.sightings.clear();
    this.found.clear();
    this.cells.clear();
    for (const list of [
      this.colonies,
      this.stilts,
      this.patches,
      this.swarms,
      this.bells,
      this.bulwarks,
      this.ringers,
    ])
      list.length = 0;
    this.services = null;
  }
}
