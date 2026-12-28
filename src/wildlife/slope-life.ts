import {
  SYSTEM_ORDER,
  type CreatureDefinition,
  type GameServices,
  type GameSystem,
  type Looming,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { footing } from '../core/walls';
import type { Visit } from './caller';
import { Cast, type Part } from './cast';
import type { Familiars } from './familiar';
import { Hangfire } from './hangfire';
import { flat, type Footing } from './land';
import { Lampline, LINKS } from './lampline';
import type { LivingSea, Senses } from './living-sea';
import { Round, type Point } from './round';
import { apart, pose, type Sea } from './sea';
import { slopeLooks, type SlopeHabit } from './slope-bodies';
import { FILE, Trudge } from './trudge';
import { Turncoat } from './turncoat';
import { Attention } from './vigil';

/** Whose kinds these are. */
const habits: Readonly<Record<SlopeHabit, true>> = {
  walks_in_line: true,
  strings_lights: true,
  turns_out: true,
  hangs_lit: true,
};

const { cos, exp, hypot, max, sin } = Math;
type Grown = CreatureDefinition & { readonly habit: SlopeHabit };

/** Metres at which the water round a chain goes quiet, and at which it can't get any quieter. */
const HUSH: Looming['hush'] = [22, 9];
/** Nobody wants more than one line of these, or a sky of those, at a time. */
const LINES = 2;
const SKIES = 2;
const SEEN = 85;
/** The furthest up that a roof is looked for. */
const UP = 60;

const parts = {
  trudge: [
    [0, 0.5, 0.45],
    [-0.9, 0.7, 0.16],
  ],
  turncoat: [
    [0.15, 0, 0.3],
    [-0.5, 0, 0.42],
  ],
} as const satisfies Record<string, readonly Part[]>;

/** Who lives on the slopes from the shelf down to the deep, and in the halls under them. */
export class SlopeLife implements GameSystem {
  readonly id = 'slope-life';
  readonly order = SYSTEM_ORDER.gameplay;
  readonly trudges: Trudge[] = [];
  readonly lamplines: Lampline[] = [];
  readonly turncoats: Turncoat[] = [];
  /** One more of those, at the window of a home. The others stay away from there meanwhile. */
  caller: Visit | null = null;
  readonly hangfires: Hangfire[] = [];
  private services: GameServices | null = null;
  private cast: Cast<SlopeHabit> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly familiars: Familiars;
  private readonly bed: Footing;
  private readonly names = new Map<SlopeHabit, string>();
  private readonly shove: Point = [0, 0, 0];
  private readonly nose: Point = [0, 0, 1];
  private readonly last = new Map<string, number>();
  private readonly attention = new Attention('sea', (news) => {
    this.services?.bus.emit('wildlife:attention', news);
  });

  constructor(
    private readonly senses: Pick<Senses, 'watch' | 'struck'>,
    { sea, familiars }: LivingSea,
  ) {
    this.sea = sea;
    this.familiars = familiars;
    this.bed = { floor: (x, z, below) => sea.floor(x, z, below), clear: footing(sea.walls) };
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('The slopes are already alive');
    this.services = services;
    this.cast = new Cast(services, this.senses);
    const { bus, content, world } = services;
    for (const one of content.bundle.creatures)
      if (one.habit && one.habit in habits && !one.deprecated) this.people(one as Grown);
    this.off.push(
      bus.on('save:loaded', () => {
        for (const one of [...this.trudges, ...this.lamplines, ...this.turncoats]) one.reset();
        this.shove.fill(0);
      }),
    );
    if (world.addWaterMover)
      this.off.push(
        world.addWaterMover((_at, out) => {
          if (hypot(...this.shove) < 0.05) return false;
          for (const k of [0, 1, 2] as const) out[k] = this.shove[k];
          return true;
        }),
      );
  }

  private people(one: Grown): void {
    const { cast } = this;
    if (!cast) return;
    const { habit, grounds = [], rounds = [] } = one;
    this.names.set(habit, one.name);
    const courses = rounds.map((marks) => new Round(marks));
    courses.forEach((round, i) => {
      if (habit === 'walks_in_line') this.trudges.push(new Trudge(round, i * 61));
      if (habit === 'strings_lights') this.lamplines.push(new Lampline(round, i * 47));
    });
    let most = habit === 'walks_in_line' ? LINES * FILE : LINES * LINKS;
    grounds.forEach(({ at, radius, count }, i) => {
      const familiar = this.familiars.of(habit, at);
      if (habit === 'turns_out') {
        const one = new Turncoat(at, radius, i * 2.3 + 0.6);
        one.familiar = familiar;
        this.turncoats.push(one);
      }
      if (habit === 'hangs_lit') {
        const one = new Hangfire(at, radius, count, i * 4.7 + 1);
        one.familiar = familiar;
        this.hangfires.push(one);
      }
    });
    // One more for a window.
    if (habit === 'turns_out') most = grounds.length + 1;
    if (habit === 'hangs_lit') most = SKIES * max(1, ...grounds.map(({ count }) => count));
    cast.draw(habit, slopeLooks[habit], most);
    cast.offer(habit, one);
  }

  /** How much the nearest one that minds somebody being there means it, from 0 to 1. */
  get menace(): number {
    let most = 0;
    for (const { temper, far } of this.lamplines) {
      const level = temper.mood === 'striking' ? 1 : temper.mood === 'warning' ? 0.6 : 0;
      if (far < 14 && level > most) most = level;
    }
    return most;
  }

  get looming(): readonly Looming[] {
    return this.lamplines
      .filter(({ far }) => far < HUSH[0] * 1.5)
      .map(({ links, nearest, far, temper }) => ({
        ...{ at: links[nearest] ?? [0, 0, 0], far, hush: HUSH, mood: temper.mood, minds: true },
      }));
  }

  get dens(): readonly Vec3[] {
    return [];
  }

  get far(): number {
    return Infinity;
  }

  /** True once in every so many seconds. */
  private due(what: string, every: number): boolean {
    const now = this.cast?.time.value ?? 0;
    const last = this.last.get(what);
    if (last !== undefined && now >= last && now - last < every) return false;
    this.last.set(what, now);
    return true;
  }

  /** Whether anybody could see it from here. */
  private seen([x, y, z]: Vec3, wide = 0): boolean {
    if (!this.cast) return false;
    const { eye, gaze } = this.cast;
    const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
    const far = hypot(dx, dy, dz);
    return far < 5 + wide || dx * gaze[0] + dy * gaze[1] + dz * gaze[2] > 0.2 * far;
  }

  update(dt: number): void {
    const { services, cast, shove } = this;
    if (!services || !cast || services.clock.paused) return;
    cast.begin(dt);
    const hour = services.sky?.seconds ?? services.clock.elapsed;
    const slow = exp(-3.2 * dt);
    for (const k of [0, 1, 2] as const) shove[k] *= slow;
    this.walk(cast, dt, hour);
    this.attention.begin();
    this.drift(cast, dt, hour);
    this.turn(cast, dt);
    this.attention.end(this.sea.visitor.near && this.sea.visitor.cover > 0.5);
    this.hang(services, cast, dt);
    cast.end();
  }

  private walk(cast: Cast<SlopeHabit>, dt: number, hour: number): void {
    const { trudges, sea, bed } = this;
    const herd = cast.herd('walks_in_line');
    let shown = 0;
    for (const [line, one] of trudges.entries()) {
      // Always on their way, so it goes by where they and somebody meet.
      if (one.far < SEEN) one.familiar = this.familiars.of('walks_in_line', cast.eye);
      one.update(sea, bed, dt, hour, cast.eye);
      if (one.far > SEEN) continue;
      const near = one.walkers[one.nearest]?.position ?? cast.eye;
      if (one.act === 'halt') cast.sing('trudge_halt', near, 60, { who: line });
      if (one.act === 'go') cast.sing('trudge_go', near, 60, { who: 32 * line + one.nearest });
      if (!one.halted && one.far < 24 && this.due('trudge steps', 2.6))
        cast.sing('trudge_steps', near, 90);
      one.walkers.forEach((walker, i) => {
        const { position: p, nose, gait } = walker;
        if (!herd || shown >= herd.most || !this.seen(p, 2)) return;
        const size = 0.92 + 0.16 * sin(i * 2.7) ** 2;
        const lamp = one.lamps[i] ?? 0;
        herd.put(shown++, walker.stood(), gait, lamp, size);
        cast.trace('walks_in_line', p, nose, parts.trudge, size);
        if (lamp > 0.2 && i % 3 === 0 && apart(p, cast.eye) < 45)
          sea.halo([p[0] - nose[0], p[1] + 0.72, p[2] - nose[2]], 0.7, 0.16 * lamp);
      });
    }
    herd?.show(shown);
  }

  private drift(cast: Cast<SlopeHabit>, dt: number, hour: number): void {
    const { lamplines, sea, nose, attention } = this;
    const herd = cast.herd('strings_lights');
    const sighting = cast.sighting('strings_lights');
    let shown = 0;
    for (const [who, one] of lamplines.entries()) {
      one.update(sea, dt, hour, cast.eye);
      const { links, lights, temper, nearest, far, threads } = one;
      if (far === Infinity) continue;
      const at = links[nearest] ?? cast.eye;
      attention.consider(
        this.names.get('strings_lights') ?? '',
        ...([temper.stage, temper.notice, temper.eased, temper.cold] as const),
      );
      if (temper.act === 'sign') cast.sing('lampline_warn', at, 18, { who });
      if (temper.act === 'strike') {
        cast.sing('lampline_sting', at, 5);
        this.strike(at);
      }
      links.forEach((link, i) => {
        if (!herd || shown >= herd.most || !this.seen(link, 3)) return;
        const [a, b] = [links[max(0, i - 1)] ?? link, links[i + 1] ?? link];
        const long = max(1e-3, apart(a, b));
        for (const k of [0, 1, 2] as const) nose[k] = (a[k] - b[k]) / long;
        pose(herd.matrices, shown, link, 0, nose[0], nose[1], nose[2], 1);
        herd.live.setXYZ(shown++, i * 0.55, lights[i] ?? 0, threads);
        sighting?.consider(link, 0.3, -0.3);
        if (i % 6 === 2) sea.halo(link, 1.3, 0.11 * (lights[i] ?? 0));
      });
    }
    herd?.show(shown);
  }

  /** Somebody has stayed too long. Once, and then they are let go. */
  private strike(from: Vec3): void {
    const { shove, sea } = this;
    const { visitor } = sea;
    const far = max(0.3, apart(from, visitor.position));
    for (const k of [0, 1, 2] as const)
      shove[k] = ((visitor.position[k] - from[k]) / far) * (visitor.craft ? 2 : 4.5);
    this.senses.struck(visitor.craft, from, 'numb');
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      sea.stir('spark', from, [0.9 * sin(a), 0.6 * cos(i * 1.7), 0.9 * cos(a)], 0.035, 1.6);
    }
  }

  private turn(cast: Cast<SlopeHabit>, dt: number): void {
    const { turncoats, sea } = this;
    const herd = cast.herd('turns_out');
    let shown = 0;
    for (const [who, one] of turncoats.entries()) {
      if (flat(one.home, cast.eye) > 75 || Math.abs(one.home[1] - cast.eye[1]) > 60) {
        if (one.temper.mood !== 'calm') one.reset();
        continue;
      }
      if (this.caller?.near(one.rover.position)) continue;
      one.update(sea, dt);
      const { rover, turned, light, temper } = one;
      const { position: p, nose } = rover;
      if (temper.act === 'sign') cast.sing('turncoat_turn', p, 40, { who });
      if (one.bursts) {
        cast.sing('turncoat_gone', p, 30, { who });
        for (let i = 0; i < 34; i++) {
          const a = i * 2.4;
          const up = 1 - (2 * (i + 0.5)) / 34;
          const out = Math.sqrt(1 - up * up) * (0.5 + 0.4 * sin(i * 5.1));
          const push: Vec3 = [out * sin(a), 0.6 * up, out * cos(a)];
          sea.stir(i % 3 ? 'spark' : 'pale', p, push, 0.03 + 0.03 * (i % 4), 6.5);
        }
      }
      if (!herd || apart(p, cast.eye) > SEEN || !this.seen(p, 2)) continue;
      herd.put(shown++, rover, light, turned, 1.15);
      cast.trace('turns_out', p, nose, parts.turncoat, 1.15);
      if (turned > 0.15) sea.halo(p, 1.9, 0.22 * turned * light);
    }
    if (this.caller) {
      const { rover, light, spread, ways } = this.caller.caller;
      herd?.put(shown++, rover, light, spread, ways.size);
      cast.trace('turns_out', rover.position, rover.nose, parts.turncoat, ways.size);
    }
    herd?.show(shown);
  }

  private hang({ physics }: GameServices, cast: Cast<SlopeHabit>, dt: number): void {
    const { hangfires, sea } = this;
    const herd = cast.herd('hangs_lit');
    const sighting = cast.sighting('hangs_lit');
    let shown = 0;
    for (const [who, one] of hangfires.entries()) {
      const off = apart(one.at, cast.eye);
      if (off > SEEN) continue;
      if (!one.seated) {
        if (!this.due(`roof ${one.at.join()}`, 1)) continue;
        const [, y] = one.at;
        one.settle((x, z) => {
          const over = physics.raycast([x, y, z], [0, 1, 0], UP, ['terrain']);
          return over ? over.point[1] : null;
        });
      }
      one.update(sea, dt, cast.eye);
      if (one.act && one.far < 32) cast.sing(`hangfire_${one.act}`, one.at, 60, { who });
      for (const { at, turn, size, light } of one.clumps) {
        if (!herd || shown >= herd.most || !this.seen(at, 4)) continue;
        if (sea.walls.covers(at, -2.4 * size, 0.2)) continue;
        pose(herd.matrices, shown, at, 0, sin(turn), 0, cos(turn), size);
        herd.live.setXYZ(shown++, turn * 3, light, 0);
        sighting?.consider([at[0], at[1] - 0.8 * size, at[2]], 0.4, 0);
      }
    }
    herd?.show(shown, cast.eye);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.cast?.dispose();
    this.cast = this.services = null;
  }
}
