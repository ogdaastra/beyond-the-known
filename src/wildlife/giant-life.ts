import {
  Mesh,
  Vector3,
  type BufferGeometry,
  type IUniform,
  type MeshStandardMaterial,
} from 'three';
import {
  SYSTEM_ORDER,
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
import { shoved, type Ball } from './bulk';
import { Cast, type Part } from './cast';
import { Chorus, type Great } from './chorus';
import { BITE, Cleftjaw } from './cleftjaw';
import { burrowLook, giantLooks, HEAD_UP, LEGS, TALL, type GiantHabit } from './giant-bodies';
import type { Herd, Look } from './herd';
import { Hail } from './hail';
import { held, hoopbackBody, overcastBody, stoopBody, underhillBody } from './heard-parts';
import { Hoopback } from './hoopback';
import { chance, flat } from './land';
import type { LivingSea, Senses } from './living-sea';
import { hoopbackMount, overcastMount, underhillMount } from './mounts';
import { lay, Overcast } from './overcast';
import { STROKE as CYCLE } from './pod';
import { Round, type Point } from './round';
import { apart, pose, type Sea } from './sea';
import { enliven, JOINTS } from './skin';
import { Stoop } from './stoop';
import type { Lying, Passer } from './passer';
import type { Temper } from './temper';
import { Underhill } from './underhill';
import { Attention } from './vigil';

/** Whose kinds these are. */
const habits: Readonly<Record<GiantHabit, true>> = {
  walks_shelf: true,
  soars_under: true,
  haunts_walls: true,
  rears_up: true,
  breathes_slowly: true,
};

const { abs, cos, exp, hypot, max, min, sin } = Math;
type Grown = CreatureDefinition & { readonly habit: GiantHabit };

/** Closer than this a gentle one no longer calls to its own kind. */
const CALLS = 62;
/** How many of them share one round, spread evenly along it. */
const WALKERS = 3;
const FLIERS = 2;
/** Further off than this nothing of it is drawn. */
const SEEN = 125;
const MINDS = { haunts_walls: 130, rears_up: 60 } as const;
/** Metres that rock carries them. */
const CARRIES = { walks_shelf: 260, haunts_walls: 150, breathes_slowly: 130 } as const;
/** Metres at which the water round each begins to go quiet, and at which it can't get any quieter. */
const HUSH = {
  walks_shelf: [58, 24],
  soars_under: [56, 22],
  breathes_slowly: [44, 17],
  haunts_walls: [60, 28],
  rears_up: [15, 8],
} as const satisfies Record<GiantHabit, Looming['hush']>;
/** How far everything small gets out of the way of a roar, in metres. */
const CLEARED = 34;
/** Within this many metres, a kind that keeps its ground is something to worry about. */
const THREAT = { haunts_walls: 60, rears_up: 14 } as const;
const jaw: readonly Part[] = [
  [0, 0.5, 0.45],
  [0.2, HEAD_UP, 0.45],
];

/** One large body, with numbers of its own for the graphics card to lay it out by. */
class Body<Laid extends Record<string, IUniform>> {
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;

  constructor(
    private readonly render: GameServices['render'],
    look: Look,
    readonly laid: Laid,
    time: { value: number },
  ) {
    this.mesh = new Mesh(look.body(), look.material?.());
    this.mesh.name = look.name;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.matrixAutoUpdate = false;
    render.add(this.mesh, 'world');
    enliven(this.mesh.material, { ...look.hide, uniforms: laid }, time);
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const spine = () => ({ value: Array.from({ length: JOINTS }, () => new Vector3()) });
const feet = () => ({
  skinFeet: { value: Array.from({ length: LEGS }, () => new Vector3()) },
  skinBeat: { value: 0 },
  skinSeam: { value: 0 },
  skinSweep: { value: 0 },
});
const hunter = () => ({
  skinSpine: spine(),
  ...{
    skinBeat: { value: 0 },
    skinPush: { value: 0 },
    skinFold: { value: 0 },
    skinGape: { value: 0 },
  },
  ...{ skinRun: { value: 0 }, skinAnger: { value: 0 } },
});
const sleeper = () => ({
  skinSpine: spine(),
  ...{ skinBeat: { value: 0 }, skinBreath: { value: 0 }, skinWake: { value: 0 } },
});

/** Whatever is large, and whatever is dangerous, in the open sea of the older regions. */
export class GiantLife implements GameSystem {
  readonly id = 'giant-life';
  /** After the small ones, who are told every frame where all of these are. */
  readonly order = SYSTEM_ORDER.gameplay;
  readonly hoopbacks: Hoopback[] = [];
  readonly overcasts: Overcast[] = [];
  readonly stoops: Stoop[] = [];
  readonly cleftjaws: Cleftjaw[] = [];
  underhill: Underhill | null = null;
  /** Those that somebody can hold on to. */
  readonly mounts: Mount[] = [];
  /** Those that are heard part by part. */
  readonly bodies: LargeBody[] = [];
  private readonly walking: Body<ReturnType<typeof feet>>[] = [];
  /** One that has come to look in at the window of a home. */
  passer: Passer | null = null;
  private hunting: Body<ReturnType<typeof hunter>> | null = null;
  private sleeping: Body<ReturnType<typeof sleeper>> | null = null;
  private burrows: Herd | null = null;
  private services: GameServices | null = null;
  private cast: Cast<GiantHabit> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly names = new Map<GiantHabit, string>();
  private readonly shove: Point = [0, 0, 0];
  private readonly spot: Point = [0, 0, 0];
  private readonly last = new Map<string, number>();
  private readonly hails = new Map<object, Hail>();
  private shading = false;
  /** What those that mean no harm have to say to somebody who whistles. */
  private readonly chorus = new Chorus(
    () => this.great,
    (who, at, metres) => this.cast?.sing(this.call(who, metres), at, 120, this.voice(who)),
  );
  private readonly great: Great[] = [];
  private readonly shade: [Point, Point, Point] = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  private readonly attention = new Attention('sea', (news) => {
    this.services?.bus.emit('wildlife:attention', news);
  });

  constructor(
    private readonly senses: Pick<Senses, 'watch' | 'struck'>,
    private readonly living: LivingSea,
  ) {
    this.sea = living.sea;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The giants are already here');
    this.services = services;
    this.cast = new Cast(services, this.senses);
    const { content, bus, world } = services;
    const blooms = content.bundle.creatures
      .filter(({ habit }) => habit === 'blooms')
      .flatMap(({ grounds = [] }) => grounds.map(({ at }) => at));
    for (const one of content.bundle.creatures)
      if (one.habit && one.habit in habits && !one.deprecated)
        this.people(one as Grown, services, blooms);
    this.great.push(...this.living.giants, ...this.hoopbacks, ...this.overcasts);
    this.off.push(
      bus.on('save:loaded', () => {
        for (const one of [...this.hoopbacks, ...this.stoops, ...this.cleftjaws]) one.reset();
        for (const hail of this.hails.values()) hail.reset();
        this.chorus.reset();
        this.shove.fill(0);
      }),
    );
    if (world.addWaterMover) this.off.push(world.addWaterMover((at, out) => this.flow(at, out)));
  }

  private people(one: Grown, { render }: GameServices, blooms: readonly Vec3[]): void {
    const { cast } = this;
    if (!cast) return;
    const { habit, grounds = [], round: marks } = one;
    const { time } = cast;
    this.names.set(habit, one.name);
    if (marks) {
      const round = new Round(marks);
      if (habit === 'walks_shelf')
        for (let i = 0; i < WALKERS; i++) {
          const walker = new Hoopback(round, (i * round.length) / WALKERS);
          const body = new Body(render, giantLooks.walks_shelf, feet(), time);
          this.hoopbacks.push(walker);
          this.walking.push(body);
          const mount = hoopbackMount(one, walker, () => body.mesh.geometry);
          this.mounts.push(mount);
          this.bodies.push(hoopbackBody(walker, mount, () => this.stillness(walker)));
        }
      if (habit === 'soars_under') {
        for (let i = 0; i < FLIERS; i++)
          this.overcasts.push(new Overcast(round, (i * round.length) / FLIERS, blooms));
        const { mesh } = cast.draw(habit, giantLooks.soars_under, FLIERS);
        for (const flier of this.overcasts) {
          const mount = overcastMount(one, flier, () => mesh.geometry);
          this.mounts.push(mount);
          this.bodies.push(overcastBody(flier, mount, () => this.stillness(flier)));
        }
      }
      if (habit === 'breathes_slowly') {
        const body = new Body(render, giantLooks.breathes_slowly, sleeper(), time);
        const hill = (this.underhill = new Underhill(round));
        this.sleeping = body;
        const mount = underhillMount(one, hill, () => body.mesh.geometry);
        this.mounts.push(mount);
        this.bodies.push(underhillBody(hill, mount, () => this.stillness(hill)));
      }
    } else if (habit === 'haunts_walls') {
      grounds.forEach((ground, i) => {
        const one = new Stoop(ground, i);
        this.stoops.push(one);
        this.bodies.push(stoopBody(one));
      });
      this.hunting = new Body(render, giantLooks.haunts_walls, hunter(), time);
    } else if (habit === 'rears_up') {
      grounds.forEach((ground, i) => this.cleftjaws.push(new Cleftjaw(ground, i)));
      cast.draw(habit, giantLooks.rears_up, grounds.length);
      this.burrows = cast.crowd(burrowLook, grounds.length);
    }
    cast.offer(habit, one);
  }

  /** Somebody comes closer, and it has not opened its mouth yet. Until then it says nothing. */
  holds(one: { readonly far: number }): boolean {
    return one.far < CALLS && !this.hails.get(one)?.over;
  }

  /** How far one of them holds itself still for somebody whom it has not hailed yet. */
  private stillness(one: { readonly far: number }): number {
    const hail = this.hails.get(one);
    return hail && !hail.over ? held(one.far, hail.near) : 0;
  }

  /** Each has a voice of its own. */
  private call(who: Great, metres: number): string {
    if (who instanceof Hoopback) return 'hoop_call';
    if (who instanceof Overcast) return 'over_call';
    return metres > 34 ? 'giant_far' : 'giant_near';
  }

  /** Which of its kind it is. There is only one of each of the others. */
  private voice(who: Great): Speaker | undefined {
    if (who instanceof Hoopback) return { who: this.hoopbacks.indexOf(who) };
    if (who instanceof Overcast) return { who: this.overcasts.indexOf(who) };
    return undefined;
  }

  /** How much the nearest one that minds somebody being there means it, from 0 to 1. */
  get menace(): number {
    let most = 0;
    const { position } = this.sea.visitor;
    const all = [
      ...this.stoops.map(({ temper, rover }) => [temper, rover.position, 'haunts_walls'] as const),
      ...this.cleftjaws.map(({ temper, home }) => [temper, home, 'rears_up'] as const),
    ];
    for (const [{ mood }, at, habit] of all) {
      const level = mood === 'striking' ? 1 : mood === 'warning' ? 0.7 : 0;
      if (level > most && apart(at, position) < THREAT[habit]) most = level;
    }
    return most;
  }

  /** Whatever shakes the ground here as it moves, for a hand that lies on rock. */
  get shakers(): readonly Shaker[] {
    const { position } = this.sea.visitor;
    const { underhill } = this;
    const all: Shaker[] = this.hoopbacks.map(({ far, whereabouts, speed, treads }) => ({
      at: whereabouts,
      far: far < Infinity ? far : apart(whereabouts, position),
      carries: CARRIES.walks_shelf,
      moves: speed > 0 ? 1 : 0,
      feet: far < Infinity ? treads : null,
    }));
    for (const { rover, far } of this.stoops)
      if (far < Infinity)
        all.push({
          ...{ at: rover.position, far, carries: CARRIES.haunts_walls },
          moves: rover.speed / 3.2,
        });
    if (underhill && underhill.far < Infinity)
      all.push({
        ...{ at: underhill.nose, far: underhill.far, carries: CARRIES.breathes_slowly },
        // Asleep it still breathes, and all of the hill with it.
        moves: max(underhill.speed / 0.7, 0.6 * abs(underhill.breath)),
      });
    return all;
  }

  /** All of them that are near enough to be felt, for the ear. */
  get looming(): readonly Looming[] {
    const { position } = this.sea.visitor;
    const all: Looming[] = [];
    const add = (one: object, habit: GiantHabit, at: Vec3, far: number) => {
      const hush = HUSH[habit];
      if (far > hush[0] * 1.5) return;
      const mood = this.hails.get(one)?.over ? 'spent' : 'calm';
      all.push({ at, far, hush, mood, minds: false });
    };
    for (const one of this.hoopbacks) add(one, 'walks_shelf', one.position, one.far);
    for (const one of this.overcasts) add(one, 'soars_under', one.position, one.far);
    if (this.underhill)
      add(this.underhill, 'breathes_slowly', this.underhill.nose, this.underhill.far);
    for (const { temper, rover, far } of this.stoops)
      if (far < HUSH.haunts_walls[0] * 1.5)
        all.push({
          ...{ at: rover.position, far, hush: HUSH.haunts_walls, mood: temper.mood, minds: true },
        });
    for (const { temper, head, seated } of this.cleftjaws) {
      const far = seated ? apart(head, position) : Infinity;
      if (far < HUSH.rears_up[0] * 1.5)
        all.push({ at: head, far, hush: HUSH.rears_up, mood: temper.mood, minds: true });
    }
    return all;
  }

  /** Where the large ones are, or have their ground. */
  get dens(): readonly Vec3[] {
    return [
      ...this.stoops.map(({ home }) => home),
      ...this.hoopbacks.map(({ position }) => position),
      ...this.overcasts.map(({ position }) => position),
    ];
  }

  /** Metres to the nearest of those that mean no harm. */
  get far(): number {
    return min(
      this.underhill?.far ?? Infinity,
      ...[...this.hoopbacks, ...this.overcasts].map(({ far }) => far),
    );
  }

  /** The water that they move, and the shove from a blow. */
  private flow(at: Vec3, out: Point): boolean {
    out.fill(0);
    let moved = false;
    const by = (far: number, balls: Iterable<Ball>, way: Vec3, speed: number) => {
      if (!moved && far < 40) moved = shoved(at, balls, way, speed, out);
    };
    for (const one of this.hoopbacks) by(one.far, one.balls, one.nose, one.speed);
    for (const one of this.overcasts) by(one.far, one.balls, one.nose, 3);
    // Not in the moment that it strikes, or it would push away what it is falling on.
    for (const { far, balls, rover, temper } of this.stoops)
      if (temper.mood !== 'striking') by(far, balls, rover.nose, rover.speed);
    if (this.underhill) by(this.underhill.far, this.underhill.balls, this.underhill.way, 1.2);
    if (hypot(...this.shove) < 0.05) return moved;
    for (const k of [0, 1, 2] as const) out[k] += this.shove[k];
    return true;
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
    const { services, cast, shove } = this;
    if (!services || !cast || services.clock.paused) return;
    cast.begin(dt);
    const { clock, sky } = services;
    const hour = sky?.seconds ?? clock.elapsed;
    /** Seconds of this beat that are over. */
    const at = clock.elapsed % CYCLE;
    const slow = exp(-3.2 * dt);
    for (const k of [0, 1, 2] as const) shove[k] *= slow;
    this.walk(cast, dt, hour, at);
    this.soar(services, cast, dt, hour);
    this.sleep(cast, dt, hour, at);
    this.chorus.update(this.sea.around.whistles, dt, this.sea.visitor.position);
    this.attention.begin();
    this.hunt(cast, dt);
    this.rear(cast, dt);
    this.attention.end(this.sea.visitor.near && this.sea.visitor.cover > 0.5);
    cast.end();
  }

  /** Everything small is gone before one of these is there, and it speaks only from close by. */
  private greet(
    cast: Cast<GiantHabit>,
    one: object,
    roar: string,
    near: number,
    at: Vec3,
    voice?: Speaker,
  ): void {
    const { far } = one as { far: number };
    let hail = this.hails.get(one);
    if (!hail) this.hails.set(one, (hail = new Hail(48, near)));
    const news = hail.meet(far, cast.time.value);
    if (news === 'comes') this.alarm(at, 52);
    if (news === 'roars') this.roar(cast, roar, at, 2.4, voice);
  }

  private alarm([x, y, z]: Vec3, metres: number): void {
    this.services?.bus.emit('wildlife:alarm', { position: [x, y, z], metres });
  }

  /** It can be felt as well: a push in the chest, and whatever lies on the bed gets up. */
  private roar(
    cast: Cast<GiantHabit>,
    name: string,
    at: Vec3,
    hard: number,
    voice?: Speaker,
  ): void {
    const { shove, sea } = this;
    const { visitor } = sea;
    cast.sing(name, at, 30, voice, true);
    this.alarm(at, CLEARED);
    const far = max(1, apart(at, visitor.position));
    if (far < CLEARED)
      for (const k of [0, 1, 2] as const)
        shove[k] += ((visitor.position[k] - at[k]) / far) * hard * (1 - far / CLEARED);
    const [x, y, z] = visitor.position;
    const bed = sea.floor(x, z, y);
    if (bed !== null && y - bed < 9) this.puff([x, bed, z], 7, 2.2, 0.5, 6);
  }

  /** Everything small gives way to these. */
  private tell(balls: readonly Ball[], hunts: boolean): void {
    for (const { at, girth } of balls)
      this.living.others.push({ position: at, reach: girth + 2, hunts });
  }

  private puff([x, y, z]: Vec3, count: number, size: number, speed: number, life = 5): void {
    for (let i = 0; i < count; i++) {
      const turn = i * 2.4 + x;
      const [s, c] = [sin(turn), cos(turn)];
      const push: Vec3 = [s * speed, 0.3 * speed + 0.1, c * speed];
      this.sea.stir('silt', [x + s * size * 0.7, y + 0.25, z + c * size * 0.7], push, size, life);
    }
  }

  private walk(cast: Cast<GiantHabit>, dt: number, hour: number, at: number): void {
    const { hoopbacks, walking, sea } = this;
    const sighting = cast.sighting('walks_shelf');
    hoopbacks.forEach((one, i) => {
      const body = walking[i];
      if (!body) return;
      one.update(sea, dt, hour, at, CYCLE, cast.eye);
      const { position: p, nose, far, balls, treads } = one;
      const { mesh, laid } = body;
      mesh.visible = far < SEEN;
      if (far === Infinity) return;
      // Each foot is heard long before there is anything to see.
      for (const foot of treads) {
        cast.sing('hoop_step', foot, 90);
        if (far < 60) this.puff(foot, 7, 0.75, 0.9);
      }
      this.greet(cast, one, 'hoop_roar', 15, one.mouth, { who: i });
      // Close by, there is nothing but its feet.
      if (far > CALLS && !one.sings && !one.flare && this.due(`hoop ${String(i)}`, 58))
        cast.sing('hoop_call', one.mouth, 100, { who: i }, true);
      if (far < 70) this.tell(balls, false);
      if (!mesh.visible) return;
      pose(mesh.matrix.elements, 0, p, 0, nose[0], nose[1], nose[2], 1);
      mesh.matrixWorldNeedsUpdate = true;
      const flatly = max(1e-4, hypot(nose[0], nose[2]));
      const side: Vec3 = [nose[2] / flatly, 0, -nose[0] / flatly];
      one.feet.forEach(({ at: foot, lift }, n) => {
        // From the sea into its own frame, where the graphics card lays its legs.
        const [x, y, z] = [foot[0] - p[0], foot[1] + lift - p[1], foot[2] - p[2]];
        const top = [-side[2] * nose[1], flatly, side[0] * nose[1]] as const;
        laid.skinFeet.value[n]?.set(
          x * side[0] + z * side[2],
          x * top[0] + y * top[1] + z * top[2],
          x * nose[0] + y * nose[1] + z * nose[2],
        );
        sighting?.consider(foot, 0.6, TALL * 0.4);
      });
      laid.skinBeat.value = one.beat;
      laid.skinSeam.value = one.seam + 0.9 * one.flare;
      laid.skinSweep.value = one.sweep;
      for (const { at: ball, girth } of balls) sighting?.consider(ball, girth);
      if (one.sweep > 0.5 && far < 40 && this.due(`comb ${String(i)}`, 0.5)) {
        const out = 2 * chance(hour * 3.1) - 1;
        const [x, z] = [p[0] + nose[0] * 7 + side[0] * out, p[2] + nose[2] * 7 + side[2] * out];
        const bed = sea.floor(x, z, p[1]);
        if (bed !== null) sea.stir('silt', [x, bed + 0.2, z], [0, 0.25, 0], 0.6, 4);
      }
    });
  }

  private soar(
    { render, sky }: GameServices,
    cast: Cast<GiantHabit>,
    dt: number,
    hour: number,
  ): void {
    const { overcasts, sea, spot } = this;
    const herd = cast.herd('soars_under');
    const sighting = cast.sighting('soars_under');
    let shown = 0;
    let over: Overcast | null = null;
    overcasts.forEach((one, i) => {
      one.update(sea, dt, hour, cast.eye);
      const { far, position: p } = one;
      if (far === Infinity || !herd) return;
      this.greet(cast, one, 'over_roar', 15, one.mouth, { who: i });
      if (far > CALLS && !one.sings && !one.flare && this.due(`over ${String(i)}`, 74))
        cast.sing('over_call', one.mouth, 120, { who: i }, true);
      if (far < 80) this.tell(one.balls, false);
      if (!over || far < over.far) over = one;
      if (far > SEEN) return;
      lay(herd.matrices, shown, p, one.nose, one.top);
      herd.live.setXYZ(shown++, one.beat, 0.12 + 0.95 * sea.dark + 1.1 * one.flare, one.feeds);
      for (const { at, girth } of one.balls) sighting?.consider(at, girth);
      if (one.feeds > 0.5 && far < 60 && this.due(`feed ${String(i)}`, 0.12)) {
        const a = hour * 7;
        for (const k of [0, 1, 2] as const) spot[k] = p[k] + one.nose[k] * 3 + 1.8 * sin(a + k * 2);
        sea.stir('spark', spot, [0.2 * sin(a), 0.2, 0.2 * cos(a)], 0.05, 2.5);
      }
    });
    herd?.show(shown);
    // Before anybody sees it, it gets dark.
    const near = over as Overcast | null;
    const shades = !!near && near.far < 70 && sea.dark < 0.95;
    if (near && shades) {
      if (near.shades(cast.eye) > 0.5 && this.due('shade', 14))
        cast.sing('over_shade', near.position, 90, undefined, true);
      const sun = sky?.sun ?? [0, 1, 0];
      const fall = min(14, max(0, near.position[1] - cast.eye[1]) + 4);
      const slant = (fall * 0.55) / max(0.6, sun[1]);
      const { shade } = this;
      near.across.forEach(([x, y, z], i) => {
        const to = shade[i];
        if (!to) return;
        to[0] = x - sun[0] * slant;
        to[1] = y;
        to[2] = z - sun[2] * slant;
      });
      render.setSeaShade?.(shade, 3.4, 0.66 * (1 - sea.dark));
    } else if (this.shading && !this.living.giants.some(({ far }) => far < 60))
      render.setSeaShade?.(null);
    this.shading = shades;
  }

  private sleep(cast: Cast<GiantHabit>, dt: number, hour: number, at: number): void {
    const { underhill: one, sleeping: body, sea } = this;
    if (!one || !body) return;
    one.update(sea, dt, hour, at, CYCLE, cast.eye);
    const { mesh, laid } = body;
    const { far, spine: joints, balls, act } = one;
    mesh.visible = far < SEEN;
    if (far === Infinity) return;
    const { nose } = one;
    this.greet(cast, one, 'under_groan', 13, nose);
    if (act === 'out') {
      cast.sing('under_breath', nose, 100, undefined, true);
      if (far < 50) {
        this.puff([nose[0], nose[1] - 0.6, nose[2]], 6, 0.8, 0.7);
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4;
          const push: Vec3 = [0.25 * sin(a), 0.7 + 0.5 * chance(i), 0.25 * cos(a)];
          sea.stir('pale', [nose[0] + 0.5 * sin(a), nose[1] + 0.3, nose[2]], push, 0.05, 5);
        }
      }
    }
    if (act === 'rise') {
      cast.sing('under_rise', nose, 60);
      for (const { at: ball, girth } of balls)
        this.puff([ball[0], ball[1] - 1, ball[2]], 6, girth * 0.6, 1.1, 8);
    }
    if (one.wake > 0.2) this.tell(balls, false);
    if (!mesh.visible) return;
    joints.forEach((joint, i) => laid.skinSpine.value[i]?.fromArray(joint));
    laid.skinBeat.value = one.beat;
    laid.skinBreath.value = one.breath;
    laid.skinWake.value = one.wake;
    const sighting = cast.sighting('breathes_slowly');
    for (const { at: ball, girth } of balls) sighting?.consider(ball, girth);
  }

  /** Somebody has stayed too long. Once, and then they are let go. */
  private strike(from: Vec3, hard: number): void {
    const { shove, sea } = this;
    const { visitor } = sea;
    const far = max(0.3, apart(from, visitor.position));
    for (const k of [0, 1, 2] as const)
      shove[k] = ((visitor.position[k] - from[k]) / far) * hard * (visitor.craft ? 0.7 : 1);
    shove[1] = max(shove[1], 1.2);
    this.senses.struck(visitor.craft, from, 'bite');
  }

  /** What both of those that keep their ground have in common. */
  private mind(
    cast: Cast<GiantHabit>,
    habit: 'haunts_walls' | 'rears_up',
    temper: Temper,
    at: Vec3,
    who: Speaker,
  ): void {
    const { stage, notice, eased, cold, act } = temper;
    this.attention.consider(this.names.get(habit) ?? '', stage, notice, eased, cold);
    const voice = habit === 'rears_up' ? 'cleft' : 'stoop';
    if (temper.roars) this.roar(cast, `${voice}_roar`, at, habit === 'rears_up' ? 2.2 : 4, who);
    else if (act === 'sign') cast.sing(`${voice}_warn`, at, 18, who, true);
    if (act === 'rush') {
      cast.sing(`${voice}_rush`, at, 8, who, true);
      this.services?.bus.emit('wildlife:alarm', { position: [at[0], at[1], at[2]], metres: 20 });
    }
    if (act === 'strike') cast.sing(`${voice}_strike`, at, 5, who);
  }

  private hunt(cast: Cast<GiantHabit>, dt: number): void {
    const { stoops, hunting: body, sea } = this;
    if (!body) return;
    const { mesh } = body;
    mesh.visible = false;
    let drawn = false;
    for (const one of stoops) {
      if (apart(one.home, cast.eye) > MINDS.haunts_walls) {
        one.far = Infinity;
        continue;
      }
      const { mood } = one.temper;
      one.update(sea, dt, cast.eye);
      const { rover, temper, balls } = one;
      const { position: p } = rover;
      const who = { who: one.index };
      this.mind(cast, 'haunts_walls', temper, one.mouth, who);
      if (mood === 'calm' && temper.mood === 'wary') {
        cast.sing('stoop_far', one.mouth, 60, who, true);
        this.alarm(p, 45);
      }
      if (temper.act === 'strike') this.strike(p, 10);
      this.tell(balls, true);
      if (one.far > SEEN) continue;
      this.lay(cast, body, one);
      drawn = true;
    }
    const { passer } = this;
    if (!passer) return;
    this.tell(passer.balls, true);
    if (!drawn) this.lay(cast, body, passer);
  }

  /** Draw the one hunter that is here. */
  private lay(
    cast: Cast<GiantHabit>,
    { mesh, laid }: Body<ReturnType<typeof hunter>>,
    { spine: joints, beat, push, fold, gape, run, anger, balls }: Lying,
  ): void {
    mesh.visible = true;
    joints.forEach((joint, i) => laid.skinSpine.value[i]?.fromArray(joint));
    laid.skinBeat.value = beat;
    laid.skinPush.value = push;
    laid.skinFold.value = fold;
    laid.skinGape.value = gape;
    laid.skinRun.value = run;
    laid.skinAnger.value = anger;
    const sighting = cast.sighting('haunts_walls');
    for (const { at, girth } of balls) sighting?.consider(at, girth);
    if (anger > 0.2)
      for (const n of [2, 5, 8]) {
        const joint = joints[n];
        if (joint) this.sea.halo(joint, 3.4, 0.13 * min(1.3, anger));
      }
  }

  /** The fish nearest to its mouth, whichever school it belongs to. */
  private fish({ head, home }: Cleftjaw): Vec3 | null {
    const { spot } = this;
    let least = BITE + 1;
    let found = false;
    for (const school of this.living.schools) {
      if (apart(school.middle, home) > 16) continue;
      const i = school.nearest(head, least);
      if (i < 0) continue;
      found = true;
      for (const k of [0, 1, 2] as const) spot[k] = school.body[i * 6 + k] ?? 0;
      least = apart(spot, head);
    }
    return found ? spot : null;
  }

  private rear(cast: Cast<GiantHabit>, dt: number): void {
    const { cleftjaws, sea, living, burrows } = this;
    const herd = cast.herd('rears_up');
    let shown = 0;
    for (const one of cleftjaws) {
      if (flat(one.home, cast.eye) > MINDS.rears_up || this.sea.walls.holds(one.home, 0.6))
        continue;
      one.update(sea, dt, this.fish(one));
      if (!one.seated) continue;
      const { position: p, temper, head, nose, out, gape, index, size } = one;
      const who = { who: index, size: size / 1.5 };
      this.mind(cast, 'rears_up', temper, head, who);
      if (temper.act === 'rush') this.puff(p, 8, 0.6, 1.1);
      if (temper.act === 'strike') this.strike(p, 7.5);
      if (one.snaps) cast.sing('cleft_snap', head, 60, who);
      if (one.shuts) {
        // As often as not there is nothing in there.
        const fed =
          chance(sea.time * 1.3 + index) < 0.65 &&
          living.schools.some((school) => school.lose(head, 1.5 * size));
        if (fed) {
          one.fed();
          living.scales(head, 7);
        }
        this.puff(p, 4, 0.5, 0.6, 4);
      }
      if (temper.mood !== 'spent')
        living.others.push({ position: head, reach: one.lunges ? 3.4 : 1.2, hunts: true });
      herd?.put(shown, one, out, gape, size);
      const { rim, lies } = one;
      pose(burrows?.matrices ?? [], shown++, rim, 0, lies[0], lies[1], lies[2], size);
      if (gape > 0.1) sea.halo(head, 1.6, 0.35 * gape);
      if (out > 0.2) cast.trace('rears_up', p, nose, jaw, size);
    }
    herd?.show(shown);
    burrows?.show(shown);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    if (this.shading) this.services?.render.setSeaShade?.(null);
    this.cast?.dispose();
    for (const body of [...this.walking.splice(0), this.hunting, this.sleeping]) body?.dispose();
    this.hunting = this.sleeping = this.cast = this.services = this.burrows = null;
  }
}
