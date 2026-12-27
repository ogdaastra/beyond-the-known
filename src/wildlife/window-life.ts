import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { through, type Pane } from '../core/panes';
import { beyond, Caller, manners, type CallerHabit, type Host, type Post } from './caller';
import { Cast } from './cast';
import type { Familiars } from './familiar';
import type { GiantLife } from './giant-life';
import { flat } from './land';
import type { LivingSea, Senses } from './living-sea';
import type { OpenLife } from './open-life';
import { Passer } from './passer';
import type { Point } from './round';
import { apart, type Rover, type Sea } from './sea';
import type { SlopeLife } from './slope-life';

const { abs, cos, hypot, max, min, PI, sin } = Math;
const AXES = [0, 1, 2] as const;

/** What the windows of a home let whoever swims outside know. */
export interface WindowSenses extends Pick<Senses, 'watch'> {
  /** The windows of the dry home that the explorer is in, and whether its lights are low. */
  outlook(): { readonly panes: readonly Pane[]; readonly dim: boolean } | null;
  /** Where they look from while they sit. Otherwise it is the camera. */
  seat(): Vec3 | null;
  /** A torch is on. */
  torch(): boolean;
}

/** Seconds at home before the first of them comes, and between one and the next. */
const FIRST = [80, 200] as const;
const NEXT = [330, 900] as const;
/** Where there was no window to look in at, it is not so long until somebody tries again. */
const AGAIN = [25, 60] as const;
/** Time goes this much faster for somebody who keeps still. */
const QUIET = 2;
/** Metres a second of somebody who gets up. */
const RISES = 2;
/** Too rough for anybody to hang about at a window. */
const ROUGH = 0.5;
/** Metres from the eye at which a face at a window can still be made out. */
const NEAR = 7;
/** Metres round a home in which one of a kind stays out of the way while another looks in. */
const OWN = 85;
/** Out of so many visits at night one is the large one's, with the lights low and with them on. */
const LARGE = { dim: 1 / 5, lit: 1 / 14 } as const;
const NIGHT = 0.7;
/** So many others come in between, at the least. */
const SELDOM = 6;
/** Metres of water that it comes to, and from which a real one would be in the way. */
const DEPTHS = [6, 230] as const;
const HUNTS = 130;
const SPARKS = 34;

/** What goes on right outside the windows, for as long as somebody is at home. */
export class WindowLife implements GameSystem {
  readonly id = 'window-life';
  /** After all of those that it borrows from. */
  readonly order = SYSTEM_ORDER.gameplay;
  caller: Caller | null = null;
  passer: Passer | null = null;
  /** Seconds at home until somebody comes. */
  wait: number;
  /** How many have come since the game was started or loaded. */
  visits = 0;
  /** How many of them there have to be before the large one comes again. */
  private after = 1;
  private services: GameServices | null = null;
  private cast: Cast<CallerHabit> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly familiars: Familiars;
  private readonly eye: Point = [0, 0, 0];
  private readonly gaze: Point = [0, 0, 1];
  private readonly was: Point = [0, 0, 0];
  private readonly faced: Point = [0, 0, 1];
  private readonly spot: Point = [0, 0, 0];
  private speed = 0;
  private turn = 0;
  private inside = false;
  private asks = 0;
  private clear = true;
  private built = 0;

  constructor(
    private readonly senses: WindowSenses,
    living: LivingSea,
    private readonly open: OpenLife,
    private readonly giants: GiantLife,
    private readonly slopes: SlopeLife,
    private readonly random: () => number = Math.random,
  ) {
    this.sea = living.sea;
    this.familiars = living.familiars;
    this.wait = this.some(FIRST);
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Somebody is at the window already');
    this.services = services;
    this.cast = new Cast(services, this.senses);
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.forget();
        this.visits = 0;
        this.after = 1;
        this.wait = this.some(FIRST);
      }),
    );
  }

  private some([least, most]: readonly [number, number]): number {
    return least + (most - least) * this.random();
  }

  private forget(): void {
    this.caller = this.passer = null;
    this.open.caller = this.slopes.caller = this.giants.passer = null;
  }

  update(dt: number): void {
    const { services, cast, sea } = this;
    if (!services || !cast || services.clock.paused || dt <= 0) return;
    const view = this.senses.outlook();
    if (!view && !this.caller && !this.passer) {
      this.inside = false;
      return;
    }
    cast.begin(dt);
    this.watch(cast, dt);
    if (view && !this.caller && !this.passer) {
      this.wait -= dt * (this.speed < 0.35 ? QUIET : 1);
      if (this.wait <= 0) this.call(view);
    }
    const host = view && this.host(view, dt);
    if (this.caller) this.visit(cast, this.caller, host, dt);
    if (this.passer) this.pass(cast, this.passer, host, dt);
    if (sea.around.storm > ROUGH) this.caller?.leave();
  }

  /** How they move and look about. */
  private watch(cast: Cast<CallerHabit>, dt: number): void {
    const { eye, gaze, was, faced } = this;
    const seat = this.senses.seat();
    for (const k of AXES) {
      eye[k] = seat?.[k] ?? cast.eye[k];
      gaze[k] = cast.gaze[k];
    }
    // Somebody who has only just come in was somewhere else a moment ago.
    const step = this.inside ? apart(eye, was) : 0;
    // Down into a chair, or up out of it, and nothing in between.
    const leapt = step > 0.6;
    const speed = leapt ? RISES : step / dt;
    const turn = this.inside ? apart(gaze, faced) / dt : 0;
    this.inside = true;
    const by = min(1, dt * 7);
    this.speed += (speed - this.speed) * (leapt ? 1 : by);
    this.turn += (turn - this.turn) * by;
    for (const k of AXES) {
      was[k] = eye[k];
      faced[k] = gaze[k];
    }
  }

  private host(view: { panes: readonly Pane[]; dim: boolean }, dt: number): Host {
    const { eye, gaze, speed, turn, caller } = this;
    this.asks -= dt;
    if (caller && this.asks <= 0) {
      this.asks = 0.4;
      this.clear = this.sees(caller.post.pane);
    }
    const dim = view.dim && !this.senses.torch();
    return { eye, gaze, speed, turn, panes: view.panes, dim, clear: this.clear };
  }

  /** Whether they could look out of it from where they are. */
  private sees({ at, out }: Pane): boolean {
    const { eye, services } = this;
    const to: Point = [at[0] - out[0] * 0.5, at[1], at[2] - out[1] * 0.5];
    const ahead = (to[0] - eye[0]) * out[0] + (to[2] - eye[2]) * out[1];
    const far = apart(eye, to);
    if (ahead < 0.05 || far > NEAR || abs(at[1] - eye[1]) > 2) return false;
    for (const k of AXES) to[k] = (to[k] - eye[k]) / far;
    return !services?.physics.raycast(eye, to, far, ['static']);
  }

  /** Somebody is about to come. Who that is depends on the light, on the depth and on luck. */
  private call(view: { panes: readonly Pane[]; dim: boolean }): void {
    const { sea, random } = this;
    this.wait = this.some(AGAIN);
    if (sea.around.storm > ROUGH) return;
    const { panes } = view;
    const depth = -(panes[0]?.at[1] ?? 0);
    const dim = view.dim && !this.senses.torch();
    const large = dim ? LARGE.dim : LARGE.lit;
    if (
      this.visits >= this.after &&
      sea.dark > NIGHT &&
      random() < large &&
      this.bring(panes, depth)
    )
      return;
    const kinds = (Object.keys(manners) as CallerHabit[]).filter((habit) => {
      const { shy, depth: range } = manners[habit];
      return (dim || !shy) && depth > range[0] && depth < range[1] && this.absent(habit, panes);
    });
    // The shy ones have waited all day for this.
    const shy = kinds.filter((habit) => manners[habit].shy);
    const from = shy.length && random() < 0.75 ? shy : kinds;
    const habit = from[Math.floor(random() * from.length)];
    if (habit) this.send(habit, panes);
  }

  /** All of a kind that could come to a window. */
  private those(habit: CallerHabit): readonly { readonly rover: Rover }[] {
    if (habit === 'turns_out') return this.slopes.turncoats;
    return habit === 'keeps_step' ? this.open.tagalongs : this.open.burbles;
  }

  /** The one that is closest to a window, which is the one that has come to it. */
  private nearest(habit: CallerHabit, at: Vec3): number {
    let [who, least] = [0, Infinity];
    this.those(habit).forEach(({ rover }, i) => {
      const off = flat(rover.position, at);
      if (off < least) [who, least] = [i, off];
    });
    return who;
  }

  /** None of that kind is in sight, so that the one at the window can be any of them. */
  private absent(habit: CallerHabit, panes: readonly Pane[]): boolean {
    return this.those(habit).every(
      ({ rover: { position: p } }) => apart(p, this.eye) > 45 || !through(panes, this.eye, p),
    );
  }

  /** Let one of them come. False if there is no window that it could look in at. */
  send(habit: CallerHabit, panes: readonly Pane[]): boolean {
    const post = this.post(habit, panes);
    const from = post && this.start(habit, post, panes);
    if (!post || !from) return false;
    const caller = new Caller(habit, post, from, this.random);
    // One of them has a memory of its own, for whoever has stroked it.
    if (habit !== 'asks_for_touch') caller.familiar = this.familiars.of(habit, post.pane.at);
    caller.who = this.nearest(habit, post.pane.at);
    this.caller = caller;
    this.clear = true;
    const around = { caller, near: (at: Vec3) => flat(at, post.pane.at) < OWN };
    if (habit === 'turns_out') this.slopes.caller = around;
    else this.open.caller = around;
    this.counted();
    return true;
  }

  /** Let the large one come. False if there is no room for it anywhere. */
  bring(panes: readonly Pane[], depth = -(panes[0]?.at[1] ?? 0)): boolean {
    const { sea, eye, giants, random } = this;
    if (depth < DEPTHS[0] || depth > DEPTHS[1]) return false;
    if (giants.stoops.some(({ home }) => apart(home, eye) < HUNTS)) return false;
    const seen = panes.filter((pane) => !pane.high && this.sees(pane));
    seen.sort((a, b) => this.worth(b) - this.worth(a));
    const side = random() < 0.5 ? 1 : -1;
    for (const pane of seen)
      for (const way of [side, -side]) {
        const passer = Passer.at(sea, pane, way);
        if (!passer) continue;
        this.passer = giants.passer = passer;
        this.built = sea.walls.version;
        this.counted();
        this.after = this.visits + SELDOM;
        return true;
      }
    return false;
  }

  private counted(): void {
    this.visits++;
    this.wait = this.some(NEXT);
  }

  /** Best is what they have in the corner of their eye, and not too far off. */
  private worth({ at }: Pane): number {
    const { eye, gaze } = this;
    const [dx, dz] = [at[0] - eye[0], at[2] - eye[2]];
    const far = max(0.1, hypot(dx, dz));
    const on = (gaze[0] * dx + gaze[2] * dz) / far / max(0.1, hypot(gaze[0], gaze[2]));
    const corner = on > 0.85 ? 0.4 : on > -0.2 ? 1.6 : 0.6;
    return corner - 0.12 * far;
  }

  /** A window, and an edge of it that there is room to hide behind. */
  private post(habit: CallerHabit, panes: readonly Pane[], not?: Post): Post | null {
    const { random } = this;
    let best: Post | null = null;
    let most = -Infinity;
    for (const pane of panes) {
      if (pane.high || !this.sees(pane)) continue;
      const worth = this.worth(pane) + (pane === not?.pane ? 0 : 0.5) + 0.5 * random();
      for (const edge of [
        [1, 0],
        [-1, 0],
        [0, -1],
      ] as const) {
        const slide = (random() - 0.5) * (edge[0] ? 0.4 : 0.7) * pane.half[edge[0] ? 1 : 0];
        const post: Post = { pane, edge, slide };
        const rank = worth + 0.4 * random();
        if (rank <= most || !this.hides(habit, post, panes)) continue;
        [best, most] = [post, rank];
      }
    }
    return best;
  }

  private hides(habit: CallerHabit, post: Post, panes: readonly Pane[]): boolean {
    const { sea, eye, spot } = this;
    const { hides, shows, off, build, clear, top } = manners[habit];
    // Room to look in, and room to be gone from there.
    for (const inset of [shows, -hides]) {
      const [x, y, z] = beyond(post, eye, inset, off, spot);
      const bed = sea.floor(x, z, y + 2);
      if (bed === null || y < bed + clear || y > -top) return false;
      if (sea.walls.gap(spot, 2) < build.girth + 0.05) return false;
    }
    return !through(panes, eye, spot);
  }

  /** Where it comes from: open water that nobody can see from the room. */
  private start(habit: CallerHabit, { pane }: Post, panes: readonly Pane[]): Vec3 | null {
    const { sea, eye, random } = this;
    const { clear, top } = manners[habit];
    for (let i = 0; i < 16; i++) {
      const turn = random() * 2 * PI;
      const far = 21 + 9 * random();
      const [x, z] = [pane.at[0] + sin(turn) * far, pane.at[2] + cos(turn) * far];
      const bed = sea.floor(x, z);
      if (bed === null || abs(bed - pane.at[1]) > 14) continue;
      const y = min(-top - 0.4, max(bed + clear + 1 + 2 * random(), pane.at[1] - 1));
      const at: Vec3 = [x, y, z];
      if (y < bed + clear || sea.walls.holds(at, 2) || through(panes, eye, at)) continue;
      return at;
    }
    return null;
  }

  private visit(cast: Cast<CallerHabit>, one: Caller, host: Host | null, dt: number): void {
    const { sea } = this;
    one.update(sea, dt, host);
    const { position: p } = one.rover;
    if (one.act === 'dart') this.startle(cast, one);
    // A small sound, for somebody who has kept still for it.
    if (one.act === 'hello' && one.trusts === 1 && one.habit === 'asks_for_touch')
      cast.sing('burble_peep', p, 60, { who: one.who });
    if (one.restless && host) {
      const post = one.darts > 2 ? null : this.post(one.habit, host.panes, one.post);
      if (post) one.move(post);
      else one.leave();
    }
    if (one.gone) this.forget();
  }

  /** What it leaves behind in the water. */
  private startle(cast: Cast<CallerHabit>, { habit, darts, rover, who }: Caller): void {
    const { sea } = this;
    const { position: p } = rover;
    if (habit === 'keeps_step')
      for (let i = 0; i < 6; i++)
        sea.stir('silt', p, [0.3 * sin(i * 2.4), 0.3 * cos(i), 0.3 * cos(i * 2.4)], 0.35, 4);
    // Once it has been found out for good, everything it has goes into one cloud of light.
    if (habit === 'turns_out' && darts === 2) {
      cast.sing('turncoat_gone', p, 30, { who });
      for (let i = 0; i < SPARKS; i++) {
        const up = 1 - (2 * (i + 0.5)) / SPARKS;
        const out = Math.sqrt(1 - up * up) * (0.5 + 0.4 * sin(i * 5.1));
        const push: Vec3 = [out * sin(i * 2.4), 0.6 * up, out * cos(i * 2.4)];
        sea.stir(i % 3 ? 'spark' : 'pale', p, push, 0.03 + 0.03 * (i % 4), 6.5);
      }
    }
  }

  private pass(cast: Cast<CallerHabit>, one: Passer, host: Host | null, dt: number): void {
    const { sea, eye, gaze } = this;
    const far = apart(one.eye, eye);
    const on =
      AXES.reduce<number>((sum, k) => sum + gaze[k] * (one.eye[k] - eye[k]), 0) / max(0.1, far);
    one.update(dt, !!host && on > 0.92 && through(host.panes, eye, one.eye), !host);
    if (one.parts) cast.sing('stoop_far', one.eye, 60);
    if (this.built !== sea.walls.version) {
      this.built = sea.walls.version;
      if (!one.fits(sea)) one.gone = true;
    }
    if (one.gone) this.forget();
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.forget();
    this.cast?.dispose();
    this.cast = this.services = null;
  }
}
