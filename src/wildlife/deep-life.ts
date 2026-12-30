import { Mesh, Vector3, Vector4, type BufferGeometry, type MeshStandardMaterial } from 'three';
import {
  SYSTEM_ORDER,
  type Blow,
  type CreatureDefinition,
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
import { AT_ONCE, footing } from '../core/walls';
import { Cast, type Part } from './cast';
import { Cinderback } from './cinderback';
import { Comber } from './comber';
import type { Deep } from './deep';
import { Familiar } from './familiar';
import { deepLooks, FINGERS, LAMP, NECK, type DeepHabit } from './deep-bodies';
import { Drove } from './drove';
import { CHAMBERS, greatLook, LINKS, SPACING } from './great-body';
import { GreatOne } from './great-one';
import { Hail } from './hail';
import type { Drawn } from './herd';
import { chance, flat, type Footing, veer, type Walker } from './land';
import { Latelight } from './latelight';
import { Listener, type Call } from './listener';
import type { Senses } from './living-sea';
import { greatBody, held } from './heard-parts';
import { greatMount } from './mounts';
import type { Point } from './round';
import { Saltskate } from './saltskate';
import { apart, clamp, pose, type Sea } from './sea';
import type { Fright } from './shoal';
import { Skein } from './skein';
import { enliven } from './skin';
import type { Temper } from './temper';
import { Attention } from './vigil';
import { uneven } from '../core/uneven';

const { asin, atan2, exp, hypot, max, min, sin } = Math;
type Grown = CreatureDefinition & { readonly habit: DeepHabit };
export type DeepSenses = Pick<Senses, 'watch' | 'struck'>;

const range: Readonly<Record<DeepHabit, number>> = {
  threads_current: 110,
  climbs_sand: 75,
  browses_roof: 110,
  lies_in_wait: 80,
  guards_heat: 85,
  skates_brine: 85,
  stands_in_ooze: 90,
  calls_round: 170,
};
/** Balls that cover each body, for whoever points the scanner at any part of it. */
const parts = {
  skein: [
    [0.45, 0, 0.26],
    [0, 0, 0.26],
    [-0.5, 0, 0.24],
  ],
  comber: [[0, 0.15, 0.62]],
  hangback: [
    [2.2, 0.45, 0.75],
    [0.5, 0, 1.25],
    [-0.6, 0, 1.15],
    [-1.9, 0, 0.75],
  ],
  cinder: [
    [1.7, 0.5, 0.75],
    [0.4, 0.65, 1.2],
    [-1, 0.6, 1],
    [-2.5, 0.5, 0.6],
  ],
  saltskate: [[0, 0.22, 0.62]],
} as const satisfies Record<string, readonly Part[]>;
/** No room is as high as this, and everything further up or down is behind rock. */
const HIGH = 78;
/** Metres from which its call is heard in the open sea. */
const HEARD = 280;
/** Metres under it at which the bed still feels it go by. */
const FURROW = 36;
/** Within this many metres, a kind that keeps its ground is something to worry about. */
const THREAT = 30;

/** Everything alive in the four rooms under the trench. */
export class DeepLife implements GameSystem {
  readonly id = 'deep-life';
  /** Just after the sea, whose visitor and whose lights it shares. */
  readonly order = SYSTEM_ORDER.gameplay;
  readonly skeins: Skein[] = [];
  readonly combers: Comber[] = [];
  readonly droves: Drove[] = [];
  readonly latelights: Latelight[] = [];
  readonly cinderbacks: Cinderback[] = [];
  readonly saltskates: Saltskate[] = [];
  readonly listeners: Listener[] = [];
  great: GreatOne | null = null;
  /** Those that somebody can hold on to. */
  readonly mounts: Mount[] = [];
  /** Those that are heard part by part. */
  readonly bodies: LargeBody[] = [];
  private giant: Mesh<BufferGeometry, MeshStandardMaterial> | null = null;
  private readonly laid = {
    skinSpine: { value: Array.from({ length: LINKS }, () => new Vector3()) },
    skinSides: { value: Array.from({ length: LINKS }, () => new Vector3()) },
    skinNotes: { value: new Vector4() },
    skinBeat: { value: 0 },
    skinRun: { value: 0 },
  };
  private services: GameServices | null = null;
  private cast: Cast<DeepHabit> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly bed: Footing;
  /** The same bed, for somebody who needs more of it. */
  private readonly wide: Footing;
  private readonly names = new Map<DeepHabit, string>();
  private readonly shove: Point = [0, 0, 0];
  private readonly spot: Point = [0, 0, 0];
  private readonly frights: Fright[] = [];
  private readonly giants: Fright[] = [];
  private readonly me = { position: [0, 0, 0] as Point, reach: 0, person: true as const };
  private call: Call | null = null;
  private readonly hail = new Hail(60, 24);
  private bar = -1;
  private readonly attention = new Attention('sea', (news) => {
    this.services?.bus.emit('wildlife:attention', news);
  });

  constructor(
    private readonly senses: DeepSenses,
    sea: Sea,
    private readonly deep: Deep,
  ) {
    // It is always night here.
    this.sea = Object.create(sea, { dark: { value: 1 } }) as Sea;
    this.bed = { floor: (x, z, below) => sea.floor(x, z, below), clear: footing(sea.walls, 0.8) };
    this.wide = { floor: this.bed.floor, clear: footing(sea.walls, 2.2) };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The deep is already alive');
    this.services = services;
    this.cast = new Cast(services, this.senses);
    const { content, bus, world } = services;
    for (const one of content.bundle.creatures)
      if (one.habit && one.habit in range && !one.deprecated) this.people(one as Grown);
    this.off.push(
      bus.on('save:loaded', () => {
        this.shove.fill(0);
        this.call = null;
        this.bar = -1;
        this.great?.forget();
        this.hail.reset();
        for (const one of [...this.latelights, ...this.cinderbacks]) one.reset();
      }),
      bus.on('puzzle:state-changed', ({ puzzle, state }) => {
        if (state === 'solved' && String(puzzle) === this.deep.answer) this.great?.summon();
      }),
    );
    if (world.addWaterMover) this.off.push(world.addWaterMover((at, out) => this.flow(at, out)));
  }

  private people(one: Grown): void {
    const { cast, services, deep } = this;
    const { habit, grounds = [], round } = one;
    if (!cast || !services) return;
    this.names.set(habit, one.name);
    if (habit === 'calls_round') {
      if (round) this.hatch(one, services, round);
      cast.offer(habit, one);
      return;
    }
    let total = 0;
    grounds.forEach((ground, n) => {
      const familiar = this.sea.familiars?.of(habit, ground.at) ?? new Familiar();
      if (habit === 'threads_current') {
        const skein = new Skein(ground, n * 1.9 + 0.7);
        skein.familiar = familiar;
        this.skeins.push(skein);
      }
      if (habit === 'browses_roof') this.droves.push(new Drove(ground, n * 2.3 + 0.9));
      for (let i = 0; i < ground.count; i++, total++) {
        if (habit === 'climbs_sand') {
          const comber = new Comber(ground, total);
          comber.familiar = familiar;
          this.combers.push(comber);
        }
        if (habit === 'lies_in_wait') this.latelights.push(new Latelight(ground, total));
        if (habit === 'guards_heat') this.cinderbacks.push(new Cinderback(ground, total));
        if (habit === 'stands_in_ooze') this.listeners.push(new Listener(ground, total));
        if (habit !== 'skates_brine') continue;
        const lake = deep.lakes.find(([x, z, r]) => hypot(x - ground.at[0], z - ground.at[2]) < r);
        if (lake) this.saltskates.push(new Saltskate(lake, deep.brine, total));
      }
    });
    if (!total) return;
    const herd = cast.draw(habit, deepLooks[habit], total);
    if (habit === 'stands_in_ooze') herd.extra('mien');
    cast.offer(habit, one);
  }

  private hatch(one: Grown, { render }: GameServices, round: readonly Vec3[]): void {
    const { deep, laid, cast } = this;
    if (!cast) return;
    this.great = new GreatOne({ ...deep, round });
    const mesh = new Mesh(greatLook.body(), greatLook.material());
    mesh.name = greatLook.name;
    mesh.frustumCulled = false;
    mesh.visible = false;
    render.add(mesh, 'world');
    enliven(mesh.material, { ...greatLook.hide, uniforms: laid }, cast.time);
    this.giant = mesh;
    const mount = greatMount(one, this.great, () => mesh.geometry);
    this.mounts.push(mount);
    const { great, hail } = this;
    this.bodies.push(greatBody(great, mount, () => (hail.over ? 0 : held(great.far, hail.near))));
  }

  /** The wake of the great one, and the shove from a blow. */
  private flow(at: Vec3, out: Point): boolean {
    const moved = this.great?.wash(at, out) ?? false;
    if (!moved) out.fill(0);
    if (hypot(...this.shove) < 0.05) return moved;
    for (const k of [0, 1, 2] as const) out[k] += this.shove[k];
    return true;
  }

  /** How much the nearest one that minds somebody being there means it, from 0 to 1. */
  get menace(): number {
    let most = 0;
    for (const { temper, home } of [...this.latelights, ...this.cinderbacks]) {
      const level = temper.mood === 'striking' ? 1 : temper.mood === 'warning' ? 0.7 : 0;
      if (level > most && apart(home, this.sea.visitor.position) < THREAT) most = level;
    }
    return most;
  }

  /** Whatever shakes the ground here as it moves, for a hand that lies on rock. */
  get shakers(): readonly Shaker[] {
    const { position } = this.sea.visitor;
    const { great } = this;
    const all: Shaker[] = [];
    if (great && great.far < Infinity)
      all.push({
        ...{ at: great.throat, far: great.far, carries: 240 },
        moves: 0.65 + 0.35 * sin(great.beat),
      });
    for (const { walker, seated } of this.cinderbacks)
      if (seated)
        all.push({
          ...{ at: walker.position, far: apart(walker.position, position), carries: 70 },
          moves: walker.speed / 1.5,
        });
    return all;
  }

  /** All of them that are near enough to be felt, for the ear. */
  get looming(): readonly Looming[] {
    const { position } = this.sea.visitor;
    const { great } = this;
    const all: Looming[] = [];
    if (great && great.far < 120)
      all.push({
        ...{ at: great.throat, far: great.far, hush: [78, 30], minds: false },
        mood: this.hail.over ? 'spent' : 'calm',
      });
    for (const [list, hush] of [
      [this.latelights, [22, 9]],
      [this.cinderbacks, [34, 15]],
    ] as const)
      for (const { temper, home } of list) {
        const far = apart(home, position);
        if (far < hush[0] * 1.5) all.push({ at: home, far, hush, mood: temper.mood, minds: true });
      }
    return all;
  }

  /** Whether anything on this ground is close enough to matter. */
  private near(habit: DeepHabit, at: Vec3): boolean {
    const eye = this.cast?.eye;
    return !!eye && Math.abs(at[1] - eye[1]) < HIGH && flat(at, eye) < range[habit];
  }

  update(dt: number): void {
    const { services, cast, deep, shove } = this;
    if (!services || !cast || services.clock.paused) return;
    cast.begin(dt);
    const seconds = services.clock.elapsed;
    const slow = exp(-3.2 * dt);
    for (const k of [0, 1, 2] as const) shove[k] *= slow;
    this.pass(services, cast, dt, seconds);
    this.frighten();
    const bar = Math.floor(seconds / deep.beat);
    /** The first frame of each beat. */
    const beat = bar !== this.bar && this.bar >= 0;
    this.bar = bar;
    this.thread(cast, dt, seconds);
    this.climb(cast, dt, seconds);
    this.browse(cast, dt, seconds);
    this.attention.begin();
    this.lie(cast, dt, seconds);
    this.guard(cast, dt, seconds);
    this.attention.end(this.sea.visitor.near && this.sea.visitor.cover > 0.5);
    this.skate(cast, dt, seconds, beat);
    this.listen(cast, dt, seconds);
    cast.end();
  }

  private pass(
    { clock, sky }: GameServices,
    cast: Cast<DeepHabit>,
    dt: number,
    seconds: number,
  ): void {
    const { great, giant, laid, sea, deep, spot } = this;
    if (!great || !giant) return;
    const { eye } = cast;
    great.update(sea, dt, sky?.seconds ?? clock.elapsed, seconds, eye);
    const { far, throat, spine, sides, notes } = great;
    giant.visible = far < range.calls_round;
    if (great.call) {
      this.call = { from: [...throat], at: seconds, answered: great.call === 'answer' };
      if (deep.inside(eye) || far < HEARD)
        cast.cue(great.call === 'answer' ? 'sounding_answer' : 'sounding_call', throat);
    }
    // Said in words now and then, and not on every beat.
    const { call } = this;
    if (call && !call.answered && far < HEARD && seconds - call.at > 6 && this.due('echo', 240))
      cast.cue('sounding_echo', throat);
    // It does not talk over itself: never in the seconds after a call, nor in those before the next.
    const since = seconds % deep.beat;
    const held = since < 5.5 || since > deep.beat - 4 || great.mood !== 'round';
    const news = this.hail.meet(far, cast.time.value, held);
    if (news === 'comes') this.alarm(throat, 60);
    if (news === 'roars') this.roar('great_sigh', throat, 2.6, undefined, true);
    if (far < 32 && this.hail.spoken && this.due('passes', 45))
      cast.sing('great_passes', throat, 120, undefined, true);
    if (!giant.visible) return;
    spine.forEach((joint, i) => laid.skinSpine.value[i]?.fromArray(joint));
    sides.forEach((side, i) => laid.skinSides.value[i]?.fromArray(side));
    laid.skinNotes.value.fromArray(notes);
    laid.skinBeat.value = great.beat;
    laid.skinRun.value = great.run;
    const sighting = cast.sighting('calls_round');
    spine.forEach((joint, i) => sighting?.consider(joint, 2.6 * clamp(1.25 - i / LINKS, 0.15)));
    if (far > 100) return;
    CHAMBERS.forEach(([back, , deepest], n) => {
      const light = notes[n] ?? 0;
      if (light < 0.05) return;
      const i = back / SPACING;
      const [a, b] = [spine[Math.floor(i)] ?? throat, spine[Math.floor(i) + 1] ?? throat];
      for (const k of [0, 1, 2] as const) spot[k] = a[k] + (b[k] - a[k]) * (i % 1);
      spot[1] -= 1.6;
      sea.halo(spot, 7 + 6 * deepest, 0.42 * light, 'pale');
    });
    // The bed under it is worn into a furrow, and each time it goes by a little more is carried off.
    if (!sea.still && this.due('furrow', 0.3)) {
      const over = spine[2 + Math.floor(chance(seconds * 4.7) * (LINKS - 6))] ?? throat;
      const { heading } = great;
      const [x, z] = [
        over[0] + 5 * chance(seconds * 2.9) - 2.5,
        over[2] + 5 * chance(seconds) - 2.5,
      ];
      const floor = sea.floor(x, z, over[1]);
      if (floor !== null && over[1] - floor < FURROW)
        sea.stir(
          'silt',
          [x, floor + 0.4, z],
          [heading[0] * 1.3, 0.35, heading[2] * 1.3],
          1.6 + 1.4 * chance(seconds * 6.1),
          6,
        );
    }
    // Whatever drifts in the water lights up as it is pushed aside.
    if (far < 45 && !sea.still && this.due('wake', 0.12)) {
      const i = Math.floor(chance(seconds * 7.1) * (LINKS - 1));
      const [joint, side] = [spine[i], sides[i]];
      if (!joint || !side) return;
      const out = (chance(seconds * 3.3) < 0.5 ? -1 : 1) * (2.4 + 1.6 * chance(seconds * 5.9));
      const { heading } = great;
      sea.stir(
        'spark',
        [joint[0] + side[0] * out, joint[1] - 1 + 2.6 * chance(seconds), joint[2] + side[2] * out],
        [heading[0] * 0.8 + side[0] * out * 0.12, 0.1, heading[2] * 0.8 + side[2] * out * 0.12],
        0.06,
        3,
      );
    }
  }

  private readonly last = new Map<string, number>();
  /** True once in every so many seconds. */
  private due(what: string, every: number): boolean {
    const now = this.cast?.time.value ?? 0;
    const last = this.last.get(what);
    if (last !== undefined && now >= last && now - last < every) return false;
    this.last.set(what, now);
    return true;
  }

  /** What everything small keeps clear of in this frame. */
  private frighten(): void {
    const { frights, giants, me, sea, great } = this;
    const { visitor } = sea;
    frights.length = giants.length = 0;
    if (great && great.far < 70)
      for (let i = 0; i < LINKS; i += 3) {
        const position = great.spine[i];
        if (position) giants.push({ position, reach: 6.5 });
      }
    frights.push(...giants);
    if (!visitor.near) return;
    for (const k of [0, 1, 2] as const) me.position[k] = visitor.position[k];
    me.reach = (visitor.craft ? 3.4 : 1.6) + 0.7 * min(4, visitor.speed) + 4 * visitor.noise;
    frights.push(me);
  }

  private thread(cast: Cast<DeepHabit>, dt: number, seconds: number): void {
    const { skeins, deep, frights, spot, sea } = this;
    const herd = cast.herd('threads_current');
    let slot = 0;
    for (const one of skeins) {
      if (!herd || !this.near('threads_current', one.ground.at)) continue;
      const { body, ground, tie } = one;
      one.familiar.meets(max(0, apart(ground.at, cast.eye) - ground.radius));
      one.update(deep, dt, seconds, frights, sea);
      if (tie < 0.15 && one.tie >= 0.15 && apart(ground.at, cast.eye) < 45)
        cast.sing('skein_tie', ground.at, 90);
      for (let i = 0; i < ground.count; i++, slot++) {
        const o = i * 6;
        for (const k of [0, 1, 2] as const) spot[k] = body[o + k] ?? 0;
        const [x, y, z] = [body[o + 3] ?? 0, body[o + 4] ?? 0, body[o + 5] ?? 1];
        const size = 0.8 + 0.4 * chance(i * 1.7);
        cast.trace('threads_current', spot, [x, y, z], parts.skein, size);
        const roll = 0.35 * uneven(seconds * 0.7 + i * 0.5) * (1 - one.tie);
        pose(herd.matrices, slot, body, o, x, y, z, size, roll);
        // Each of them bends the way that the next one in front has gone.
        const f = i ? o - 6 : (ground.count - 1) * 6;
        const [fx, fy, fz] = [body[f + 3] ?? 0, body[f + 4] ?? 0, body[f + 5] ?? 1];
        const apiece = max(
          0.4,
          hypot(
            spot[0] - (body[f] ?? 0),
            spot[1] - (body[f + 1] ?? 0),
            spot[2] - (body[f + 2] ?? 0),
          ),
        );
        const round = min(2, (1.5 * size) / apiece);
        herd.move.setXYZ(
          slot,
          max(-1.4, min(1.4, veer(atan2(x, z), atan2(fx, fz)) * round)),
          max(-1, min(1, (asin(max(-1, min(1, fy))) - asin(max(-1, min(1, y)))) * round)),
          0.7 + 0.5 * one.fear,
        );
        // Light runs from the first of them to the last, and stays on while they are tied.
        const run = exp(-(((((seconds * 9 - i) % 34) + 34) % 34) ** 2) / 12);
        const light = 0.3 + 1.1 * run + 0.55 * one.tie + 0.6 * one.fear;
        herd.live.setXYZ(slot, one.beat - i * 0.5, light, 0);
      }
    }
    herd?.show(slot);
  }

  private climb(cast: Cast<DeepHabit>, dt: number, seconds: number): void {
    const { combers, deep, sea, bed } = this;
    const herd = cast.herd('climbs_sand');
    const pull = deep.draught(seconds);
    const { visitor } = sea;
    let shown = 0;
    let holding = 0;
    let nearest: Comber | null = null;
    for (const one of combers) {
      if (!this.near('climbs_sand', one.ground.at)) continue;
      const before = one.mood;
      const stood = one.seated;
      one.update(bed, dt, pull, cast.eye, visitor.near ? visitor.speed : 0);
      sea.walls.shoo(one.walker.position, 0.6, stood ? dt : AT_ONCE);
      if (!one.seated) continue;
      const { position } = one.walker;
      const far = apart(position, cast.eye);
      if (one.mood === 'holding' && before === 'climbing' && far < 14) {
        holding++;
        nearest = one;
      }
      const size = 0.75 + 0.5 * chance(one.index * 1.9);
      if (one.hid) {
        cast.sing('comber_dig', position, 45, { who: one.index, size });
        this.puff(position, 4, 0.5);
      } else if (one.mood === 'sliding' && far < 30 && chance(seconds * 9 + one.index) < dt * 3)
        this.puff(position, 1, 0.45);
      herd?.put(
        ...[shown++, this.stood(one.walker, 0.2 * one.dug * size)],
        ...[one.walker.gait, 1 - one.dug, size],
      );
      cast.trace('climbs_sand', position, one.walker.nose, parts.comber, size);
    }
    if (holding && nearest) cast.sing('comber_dig', nearest.walker.position, 45);
    herd?.show(shown);
  }

  /** One on its feet, let down by so much into whatever it stands on. */
  private stood(walker: Walker, by: number): Drawn {
    return walker.stood(this.sunk(walker.position, by));
  }

  private sunk([x, y, z]: Vec3, by: number): Vec3 {
    const { spot } = this;
    spot[0] = x;
    spot[1] = y - by;
    spot[2] = z;
    return spot;
  }

  /** Silt, all round a point on the bed. */
  private puff([x, y, z]: Vec3, count: number, size: number, speed = 0.6): void {
    for (let i = 0; i < count; i++) {
      const turn = i * 2.4 + x;
      const [s, c] = [sin(turn), Math.cos(turn)];
      this.sea.stir(
        'silt',
        [x + s * size * 0.6, y + 0.15, z + c * size * 0.6],
        [s * speed, 0.35 * speed + 0.1, c * speed],
        size,
        3.4,
      );
    }
  }

  private browse(cast: Cast<DeepHabit>, dt: number, seconds: number): void {
    const { droves, sea, giants, call } = this;
    const herd = cast.herd('browses_roof');
    let shown = 0;
    for (const [herdOf, one] of droves.entries()) {
      if (!this.near('browses_roof', one.ground.at)) continue;
      one.update(sea, dt, giants);
      const off = apart(one.middle, cast.eye);
      if (one.startled && off < 45) cast.sing('hangback_huff', one.middle, 40, { who: herdOf });
      // One of them says something of its own, once the call is over.
      if (call && off < 65 && seconds - call.at > 5.6 && this.due(`low ${String(herdOf)}`, 11)) {
        const n = Math.floor(chance(seconds) * one.each.length);
        const { rover, size = 1 } = one.each[n] ?? {};
        cast.sing('hangback_low', rover?.position ?? one.middle, 150, {
          ...{ who: 32 * herdOf + n, size },
        });
      }
      one.each.forEach(({ rover, size, reach: up }, i) => {
        // The light goes through the whole herd, from one to the next.
        const run = exp(-(((((seconds * 2.2 - i) % 13) + 13) % 13) ** 2) / 0.8);
        herd?.put(shown++, rover, 0.45 + 0.9 * run, up, size);
        cast.trace('browses_roof', rover.position, rover.nose, parts.hangback, size);
      });
    }
    herd?.show(shown);
  }

  private alarm([x, y, z]: Vec3, metres: number): void {
    this.services?.bus.emit('wildlife:alarm', { position: [x, y, z], metres });
  }

  /** Heard, and felt: everybody small leaves, and the water gives a push. */
  private roar(name: string, at: Vec3, hard: number, voice?: Speaker, live = false): void {
    const { shove, sea, cast } = this;
    const { position } = sea.visitor;
    cast?.sing(name, at, 30, voice, live);
    this.alarm(at, 30);
    const far = max(1, apart(at, position));
    for (const k of [0, 1, 2] as const)
      shove[k] += ((position[k] - at[k]) / far) * hard * max(0, 1 - far / 34);
  }

  /** Somebody has stayed too long. Once, and then they are let go. */
  private strike(from: Vec3, hard: number, how: Blow): void {
    const { shove, sea } = this;
    const { visitor } = sea;
    const far = max(0.3, apart(from, visitor.position));
    for (const k of [0, 1, 2] as const)
      shove[k] = ((visitor.position[k] - from[k]) / far) * hard * (visitor.craft ? 0.7 : 1);
    shove[1] = max(shove[1], 1.6);
    this.senses.struck(visitor.craft, from, how);
  }

  /** What both of those that keep their ground have in common. */
  private mind(
    cast: Cast<DeepHabit>,
    habit: DeepHabit,
    temper: Temper,
    at: Vec3,
    who: Speaker,
  ): void {
    this.attention.consider(
      this.names.get(habit) ?? '',
      ...[temper.stage, temper.notice, temper.eased, temper.cold],
    );
    const voice = habit === 'lies_in_wait' ? 'latelight' : 'cinder';
    if (temper.roars)
      this.roar(habit === 'lies_in_wait' ? 'latelight_scream' : 'cinder_roar', at, 1.8, who);
    if (temper.act === 'sign' && !temper.roars) cast.sing(`${voice}_warn`, at, 18, who);
    if (temper.act === 'rush') {
      cast.sing(`${voice}_rush`, at, 8, who);
      this.services?.bus.emit('wildlife:alarm', { position: [at[0], at[1], at[2]], metres: 18 });
    }
    if (temper.act === 'strike') cast.sing(`${voice}_strike`, at, 5, who);
  }

  private lie(cast: Cast<DeepHabit>, dt: number, seconds: number): void {
    const { latelights, sea, spot } = this;
    const herd = cast.herd('lies_in_wait');
    let shown = 0;
    for (const one of latelights) {
      if (!this.near('lies_in_wait', one.home) || sea.walls.holds(one.home, 2)) continue;
      one.update(sea, dt, seconds);
      if (!one.seated) continue;
      const { position, lamp, temper, light, fingers } = one;
      this.mind(cast, 'lies_in_wait', temper, position, { who: one.index });
      if (temper.act === 'rush') this.puff(position, 10, 1.3, 1.4);
      if (temper.act === 'strike') this.strike(position, 8.5, 'bite');
      herd?.put(shown++, one, light, fingers);
      // Pale and soft for as long as it only wants to be found.
      const angry = temper.mood === 'warning' || temper.mood === 'striking';
      sea.halo(lamp, angry ? 4.2 : 3.4, (angry ? 0.5 : 0.36) * light, angry ? 'warm' : 'pale');
      const sighting = cast.sighting('lies_in_wait');
      if (!sighting) continue;
      sighting.consider(position, 1.1, 0.3);
      sighting.consider(position, 0.4, LAMP * 0.5);
      sighting.consider(lamp, 0.38);
      // Its fingers, which lie a long way out when they are flat.
      const [up, over] = [min(1, fingers), max(0, fingers - 1)];
      for (let i = 0; i < FINGERS; i++) {
        const turn = (i / FINGERS) * Math.PI * 2;
        const out = 2.1 - 0.7 * up - 0.9 * over;
        spot[0] = position[0] + out * sin(turn);
        spot[1] = position[1] + 0.15 + 1.15 * up;
        spot[2] = position[2] + out * Math.cos(turn);
        sighting.consider(spot, 0.7);
      }
    }
    herd?.show(shown);
  }

  private guard(cast: Cast<DeepHabit>, dt: number, seconds: number): void {
    const { cinderbacks, sea, wide, deep } = this;
    const herd = cast.herd('guards_heat');
    let shown = 0;
    for (const one of cinderbacks) {
      if (!this.near('guards_heat', one.ground.at)) continue;
      const lay = one.seated;
      one.update(sea, wide, deep, dt, seconds);
      sea.walls.shoo(one.walker.position, 1.8, lay ? dt : AT_ONCE);
      if (!one.seated) continue;
      const { walker, temper, plates, sunk } = one;
      const { position } = walker;
      this.mind(cast, 'guards_heat', temper, position, { who: one.index });
      if (temper.act === 'sign') this.puff(position, 5, 0.9);
      if (temper.act === 'rush') this.puff(position, 9, 1.2, 1.2);
      if (temper.act === 'strike') this.strike(position, 9, 'rake');
      if (one.shuts && apart(position, cast.eye) < 45)
        cast.sing('cinder_shut', position, 40, { who: one.index });
      herd?.put(shown++, this.stood(walker, 0.16 * sunk), walker.gait, plates);
      if (plates > 0.05) sea.halo(this.sunk(position, -1.1), 5.5, 0.4 * plates ** 1.5);
      cast.trace('guards_heat', position, walker.nose, parts.cinder);
    }
    herd?.show(shown);
  }

  private skate(cast: Cast<DeepHabit>, dt: number, seconds: number, beat: boolean): void {
    const { saltskates, deep, sea } = this;
    const herd = cast.herd('skates_brine');
    let shown = 0;
    let nearest = Infinity;
    let voice: Vec3 | null = null;
    for (const one of saltskates) {
      const { position, index, stroke } = one;
      if (!this.near('skates_brine', position)) continue;
      one.update(deep, dt, seconds, cast.eye, sea.walls);
      const off = apart(position, cast.eye);
      if (off < nearest) [nearest, voice] = [off, position];
      const size = 0.8 + 0.5 * chance(index * 2.7);
      herd?.put(shown++, one, 0.35 + 1.1 * stroke, one.oars, size);
      cast.trace('skates_brine', position, one.nose, parts.saltskate, size);
    }
    if (beat && voice && nearest < 35) cast.sing('skate_push', voice, 120);
    herd?.show(shown);
  }

  private listen(cast: Cast<DeepHabit>, dt: number, seconds: number): void {
    const { listeners, sea, great, call } = this;
    const herd = cast.herd('stands_in_ooze');
    const mien = herd?.mesh.geometry.getAttribute('mien');
    let shown = 0;
    for (const one of listeners) {
      if (!this.near('stands_in_ooze', one.ground.at)) continue;
      if (!one.seated && !one.settle((x, z, below) => sea.floor(x, z, below))) continue;
      const { position, size, fold } = one;
      if (sea.walls.covers(position, 2.8 * size, 0.6)) continue;
      one.update(dt, seconds, cast.eye, great?.throat ?? position, call);
      if (fold < 0.2 && one.fold >= 0.2)
        cast.sing('listener_fold', position, 60, { who: one.index, size });
      mien?.setXYZ(shown, one.fold, one.pitch, 0);
      herd?.put(shown++, one, one.light, one.bow, size);
      // Its dish, the body behind that, and its legs all the way down.
      const tall = size * (1 - 0.6 * one.fold);
      for (const up of [NECK, 1.6, 0.8, 0.2])
        cast.sighting('stands_in_ooze')?.consider(position, 0.62 * size, up * tall);
    }
    herd?.show(shown);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.cast?.dispose();
    const { giant, services } = this;
    if (giant && services) {
      services.render.remove(giant);
      giant.geometry.dispose();
      giant.material.dispose();
    }
    this.giant = this.cast = this.services = null;
  }
}
