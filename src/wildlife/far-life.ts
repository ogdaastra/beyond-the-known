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
  type Vec3,
} from '../contracts';
import { SCAN_REACH } from '../core/scan-reach';
import { farLooks, LOOM, type FarHabit } from './far-bodies';
import { Familiar } from './familiar';
import { Herd } from './herd';
import { chance, flat, settle, type Ground, type Land } from './land';
import type { Senses } from './living-sea';
import { Manners } from './manners';
import { Round, swims, type Point } from './round';
import { apart } from './sea';
import { Sighting } from '../core/sighting';

type Grown = CreatureDefinition & { readonly habit: FarHabit };
const { cos, exp, hypot, max, min, PI, sin, sqrt } = Math;

/** The beat that everything alive here keeps. */
const CYCLE = 12;
/** 1 as it peaks, and close to 0 for all but `wide` seconds on each side of that. */
export const swell = (seconds: number, wide: number) => {
  const t = seconds % CYCLE;
  return exp(-(((t < CYCLE / 2 ? t : t - CYCLE) / wide) ** 2));
};

const far: Readonly<Record<FarHabit, number>> = {
  strains_water: 190,
  lofts: 240,
  keeps_evening: 120,
};

/** The longest curtain in the sea. It goes round and round the great trench at one depth. */
export class Loom {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  beat = 0;
  /** 0 is spread, and 1 is drawn up under the beam. */
  fold = 0;
  /** Metres that its middle is off the line from end to end, across and up. */
  bend = 0;
  rise = 0;
  /** It is afraid of nobody, and comes to nobody. A whistle only runs through its lights. */
  readonly manners = new Manners(1.2, 110, true);
  private readonly ahead: Point = [0, 0, 0];
  private readonly behind: Point = [0, 0, 0];

  constructor(
    private readonly round: Round,
    private readonly share: number,
  ) {}

  /** Its place depends on nothing but the hour, so it is always somewhere, seen or not. */
  update(hour: number, elapsed: number): void {
    const { round, position, nose, ahead, behind } = this;
    this.fold = swell(elapsed, 1.5);
    const s = hour * 1.25 + this.share * round.length;
    round.sample(s, position);
    round.sample(s + LOOM.long * 0.5, ahead);
    round.sample(s - LOOM.long * 0.5, behind);
    const long = max(0.01, apart(ahead, behind));
    const [x, y, z] = position;
    for (const k of [0, 1, 2] as const) {
      // On a bend its middle is inside the course that its two ends are on.
      position[k] = (position[k] + (ahead[k] + behind[k]) / 2) / 2;
      nose[k] = (ahead[k] - behind[k]) / long;
    }
    // So it is bent the rest of the way, and lies along the course from end to end.
    const level = max(0.01, hypot(nose[0], nose[2]));
    const [dx, dy, dz] = [2 * (x - position[0]), 2 * (y - position[1]), 2 * (z - position[2])];
    this.bend = (dx * nose[2] - dz * nose[0]) / level;
    this.rise = dy * level - (nose[1] * (dx * nose[0] + dz * nose[2])) / level;
    this.beat = (elapsed * 0.7) % (PI * 200);
  }
}

/** Metres from the middle of a full bag to the outside of it. */
const GIRTH = 1.9;

/** A bag of warm gas with an animal under it. It lets itself down to feed, and blows up to leave. */
export class Lofter {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  beat: number;
  puff = 0;
  /** How fast it goes on, how hard it is pulled up, and how hard it paddles. */
  bend = 0;
  rise = 0;
  push = 0;
  mood: 'drifting' | 'feeding' | 'leaving' = 'drifting';
  /** Set for one frame, when somebody comes too close. */
  startled = false;
  readonly manners = new Manners(0.9, 60);
  private readonly goal: Point = [0, 0, 0];
  private readonly speed: Point = [0, 0, 0];
  private wait = 0;
  private turn: number;
  private placed = false;

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.beat = index * 1.9;
    this.turn = index * 2.39996;
  }

  /** Somewhere else over its own ground, and never up against a cliff. */
  private pick(land: Land): boolean {
    const { ground, goal, index } = this;
    for (let i = 0; i < 6; i++) {
      this.turn += 2.39996;
      const out = ground.radius * sqrt(chance(this.turn + index));
      const x = ground.at[0] + sin(this.turn) * out;
      const z = ground.at[2] + cos(this.turn) * out;
      const floor = land.floor(x, z);
      if (floor === null || Math.abs(floor - ground.at[1]) > 7) continue;
      if (land.sea?.walls.holds([x, floor + 3, z], 4)) continue;
      const feeds = this.mood !== 'feeding' && chance(this.turn * 1.7) < 0.6;
      this.mood = feeds ? 'feeding' : 'drifting';
      goal[0] = x;
      goal[1] = floor + (feeds ? 2.9 : 7 + 7 * chance(this.turn * 3.1));
      goal[2] = z;
      this.wait = feeds ? 22 + 12 * chance(this.turn) : 14 + 9 * chance(this.turn);
      return true;
    }
    return false;
  }

  update(land: Land, dt: number, eye: Vec3): void {
    const { position: p, speed, goal, nose } = this;
    this.startled = false;
    if (!this.placed) {
      if (!this.pick(land)) return;
      for (const k of [0, 1, 2] as const) p[k] = goal[k];
      this.placed = true;
    }
    this.wait -= dt;
    const near = apart(p, eye);
    const { manners } = this;
    manners.meets(p, land.visitor);
    const call = manners.hear(land.around.whistles, dt, p);
    const sent = call === 'thrice' || call === 'long-short';
    const minds = near < (3.5 + 4 * land.visitor.quiet) * manners.berth;
    if ((minds || sent) && this.mood !== 'leaving') {
      this.mood = 'leaving';
      this.startled = true;
      this.wait = 9;
      const away = max(0.2, flat(p, eye));
      goal[0] = p[0] + ((p[0] - eye[0]) / away) * 7;
      goal[1] = p[1] + 13;
      goal[2] = p[2] + ((p[2] - eye[2]) / away) * 7;
    } else if (call === 'short-long' && this.mood !== 'leaving') {
      // It lets itself be blown over, and hangs a little above whoever that was.
      const off = max(0.2, flat(p, eye));
      const stop = min(off, 5.5) / off;
      this.mood = 'drifting';
      this.wait = 18;
      goal[0] = eye[0] + (p[0] - eye[0]) * stop;
      goal[1] = eye[1] + 3.2;
      goal[2] = eye[2] + (p[2] - eye[2]) * stop;
    } else if (this.wait <= 0) this.pick(land);
    const leaving = this.mood === 'leaving';
    const full = leaving ? 1 : goal[1] > p[1] + 1 ? 0.55 : 0;
    this.puff = settle(this.puff, max(full, 0.8 * manners.answer), 1.3, dt);
    const [gx, gy, gz] = [goal[0] - p[0], goal[1] - p[1], goal[2] - p[2]];
    const off = max(0.01, hypot(gx, gz));
    const pace = min(leaving ? 1.8 : 0.85, off * 0.35);
    // It has little say in where it goes while the wind is up.
    speed[0] = settle(speed[0], (gx / off) * pace + land.wind[0] * 0.07, 0.7, dt);
    const climbed = speed[1];
    speed[1] = settle(speed[1], max(-0.7, min(leaving ? 2.4 : 1, gy * 0.4)), 0.9, dt);
    const pull = (speed[1] - climbed) / max(1e-3, dt);
    this.rise = settle(this.rise, max(-0.8, min(1, pull * 0.8)), 3, dt);
    this.push = settle(this.push, min(1, hypot(gx, gy, gz) * 0.25), 1.5, dt);
    speed[2] = settle(speed[2], (gz / off) * pace + land.wind[2] * 0.07, 0.7, dt);
    land.sea?.walls.cushion(p, speed, GIRTH);
    for (const k of [0, 1, 2] as const) p[k] += speed[k] * dt;
    const floor = land.floor(p[0], p[2]);
    if (floor !== null) p[1] = max(p[1], floor + 2.7);
    land.sea?.walls.keep(p, speed, GIRTH, dt, { roof: Infinity, bed: (floor ?? p[1]) + 2.7 });
    this.beat = (this.beat + dt * (0.9 + 0.8 * hypot(...speed))) % (PI * 200);
    const flow = hypot(speed[0], speed[2]);
    this.bend = settle(this.bend, min(1, flow * 0.7), 1.2, dt);
    if (flow > 0.15) {
      nose[0] = settle(nose[0], speed[0] / flow, 0.5, dt);
      nose[2] = settle(nose[2], speed[2] / flow, 0.5, dt);
    }
    this.roll = 0.09 * sin(this.beat * 0.7 + this.index);
  }
}

/** A small light on four wings. A few of them will come and look at anybody who stands still. */
export class Vesper {
  readonly position: Point = [0, 0, 0];
  readonly nose: Point = [0, 0, 1];
  roll = 0;
  beat: number;
  /** Whether it is round somebody's head, and not round its own trees. */
  visiting = false;
  readonly manners = new Manners(0.4, 45);
  /** Seconds for which it keeps to its trees after an alarm. */
  private shy = 0;
  private readonly speed: Point = [0, 0, 0];
  private readonly way: number;
  private floor = -Infinity;
  private ask = 0;
  private placed = false;

  constructor(
    readonly ground: Ground,
    readonly index: number,
  ) {
    this.beat = index * 1.3;
    this.way = chance(index * 2.7) < 0.5 ? -1 : 1;
  }

  update(land: Land, dt: number, eye: Vec3, rise: number, calm: boolean): void {
    const { position: p, speed, nose, ground, index, way } = this;
    const n = (k: number) => chance(index * k + 0.3);
    const { manners } = this;
    manners.meets(p, land.visitor);
    const call = manners.hear(land.around.whistles, dt, p);
    if (call === 'thrice' || call === 'long-short') this.shy = 12;
    this.shy = max(0, this.shy - dt);
    // Two in nine are curious. More of them are about somebody they know, or who has called them.
    const curious = 2 + 2 * manners.familiar.known + (manners.comes > 0 ? 3 : 0);
    const quiet = calm || manners.trust > 0;
    this.visiting =
      quiet && !this.shy && index % 9 < curious && flat(ground.at, eye) < ground.radius + 14;
    const t = land.time * way * (0.16 + 0.2 * n(1.9)) + index * 2.39996;
    let [x, y, z] = eye;
    if (this.visiting) {
      const r = 1.25 + 0.8 * n(3.3);
      x += r * cos(t * 3);
      y += 0.25 * sin(t * 5) - 0.1;
      z += r * sin(t * 3);
    } else {
      // Each has its own bent ring, and all of them go up together as the note swells.
      const r = ground.radius * sqrt(0.06 + 0.94 * n(5.1));
      x = ground.at[0] + r * cos(t) + 0.7 * sin(t * 3.7);
      z = ground.at[2] + r * sin(t) + 0.7 * cos(t * 2.9);
      y = this.floor + 1 + 4.6 * n(7.3) ** 1.5 + 0.5 * sin(t * 4.1) + 2.2 * rise;
    }
    this.ask -= dt;
    if (this.ask <= 0 || !this.placed) {
      this.ask = 0.4 + 0.3 * n(9.7);
      const floor = land.floor(x, z, (this.placed ? p[1] : ground.at[1] + 4) + 5);
      if (floor !== null) this.floor = max(floor, ground.at[1] - 4);
      else if (!this.placed) return;
    }
    if (!this.placed) {
      p[0] = x;
      p[1] = this.floor + 2;
      p[2] = z;
      this.placed = true;
    }
    const pull = this.visiting ? 2.6 : 1.7;
    for (const [k, goal] of [x, y, z].entries()) {
      const i = k as 0 | 1 | 2;
      const want = max(-3.2, min(3.2, (goal - p[i]) * 1.6));
      speed[i] = settle(speed[i], want + 0.35 * sin(land.time * 5.3 + index * (3 + k)), pull, dt);
      p[i] += speed[i] * dt;
    }
    p[1] = max(p[1], this.floor + 0.35);
    land.sea?.walls.keep(p, speed, 0.3, dt, { roof: Infinity });
    this.beat = (this.beat + dt * (17 + 5 * max(0, speed[1]))) % (PI * 200);
    const flow = hypot(speed[0], speed[2]);
    const [ox, oz] = [nose[0], nose[2]];
    if (flow > 0.1)
      for (const k of [0, 2] as const) nose[k] = settle(nose[k], speed[k] / flow, 5, dt);
    nose[1] = settle(nose[1], max(-0.6, min(0.6, speed[1] * 0.3)), 5, dt);
    // It drops a wing to turn, like anything else that flies.
    const swing = (nose[0] * oz - nose[2] * ox) / max(1e-3, dt);
    this.roll = settle(this.roll, max(-0.9, min(0.9, -0.3 * swing)), 6, dt);
  }
}

/** Everything alive that belongs to the last three regions and to nowhere else. */
export class FarLife implements GameSystem {
  readonly id = 'far-life';
  /** Just after the open country, whose weather and visitor it shares. */
  readonly order = SYSTEM_ORDER.gameplay - 3;
  readonly looms: Loom[] = [];
  readonly lofters: Lofter[] = [];
  readonly vespers: Vesper[] = [];
  private services: GameServices | null = null;
  private readonly herds = new Map<FarHabit, Herd>();
  private readonly sightings = new Map<FarHabit, Sighting>();
  private readonly found = new Map<FarHabit, DiscoveryId>();
  private readonly off: Unsubscribe[] = [];
  private readonly time = { value: 0 };
  private readonly eye: Point = [0, 0, 0];
  private readonly last: Point = [0, 0, 0];
  private readonly gaze: Point = [0, 0, 1];
  private readonly facing = new Vector3();
  private readonly spot: Point = [0, 0, 0];
  private readonly said = new Map<string, number>();
  /** Seconds that somebody has stood still. */
  private calm = 0;
  /** The way that the longest of them go, and the room that they need on it. */
  private course: Round | null = null;
  private readonly room = swims(
    ...([
      { floor: (x: number, z: number, below?: number) => this.land.floor(x, z, below) },
      3.4,
      -LOOM.deep,
      1.5,
    ] as const),
  );
  private folded = false;

  constructor(
    private readonly senses: Pick<Senses, 'watch'>,
    private readonly land: Land,
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('The far country is already alive');
    this.services = services;
    const { content, render } = services;
    for (const one of content.bundle.creatures)
      if (one.habit && one.habit in farLooks && !one.deprecated) this.people(one as Grown, render);
  }

  private people(one: Grown, render: GameServices['render']): void {
    const { habit, grounds = [], round } = one;
    if (habit === 'strains_water' && round) {
      const course = (this.course = new Round(round, 2));
      for (const share of [0, 0.5]) this.looms.push(new Loom(course, share));
    }
    for (const ground of grounds) {
      const familiar = this.land.sea?.familiars?.of(habit, ground.at) ?? new Familiar();
      for (let i = 0; i < ground.count; i++) {
        const { lofters, vespers } = this;
        const own =
          habit === 'lofts'
            ? new Lofter(ground, lofters.length)
            : new Vesper(ground, vespers.length);
        own.manners.familiar = familiar;
        if (own instanceof Lofter) lofters.push(own);
        else vespers.push(own);
      }
    }
    const total = { strains_water: this.looms, lofts: this.lofters, keeps_evening: this.vespers };
    if (!total[habit].length) return;
    this.herds.set(habit, new Herd(render, farLooks[habit], total[habit].length, this.time));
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

  private sing(name: string, [x, y, z]: Vec3, again = 60, voice?: Speaker): void {
    const now = this.time.value;
    const last = this.said.get(name);
    const quiet = last !== undefined && now >= last && now - last < again;
    if (!quiet) this.said.set(name, now);
    this.services?.bus.emit('audio:cue', {
      cue: audioCueId(quiet ? `${name}_on` : name),
      position: [x, y, z],
      ...(voice && { voice }),
    });
  }

  update(dt: number): void {
    const { services, eye, last } = this;
    if (!services || services.clock.paused) return;
    this.time.value = (this.time.value + dt) % 7200;
    const { camera } = services.render;
    camera.position.toArray(eye);
    camera.getWorldDirection(this.facing).toArray(this.gaze);
    const pace = apart(eye, last) / max(0.001, dt);
    for (const k of [0, 1, 2] as const) last[k] = eye[k];
    this.calm = pace < 0.35 ? this.calm + dt : 0;
    for (const sighting of this.sightings.values()) sighting.reset();
    this.strain(services, dt);
    this.loft(dt);
    this.gather(services, dt);
    for (const [habit, discovery] of this.found)
      if (services.discovery.isRecorded(discovery)) this.sightings.get(habit)?.reset();
  }

  private strain({ sky, clock }: GameServices, dt: number): void {
    const { looms, eye, spot, land } = this;
    if (land.sea) this.course?.heed(land.sea.walls, this.room, dt);
    const herd = this.herds.get('strains_water');
    if (!herd) return;
    const hour = sky?.seconds ?? clock.elapsed;
    let shown = 0;
    let nearest: Loom | null = null;
    for (const one of looms) {
      one.update(hour, clock.elapsed);
      const off = apart(one.position, eye);
      if (land.sea) one.manners.hear(land.sea.around.whistles, dt, one.position);
      if (off > far.strains_water) continue;
      if (off < 90) nearest = one;
      herd.put(shown++, one, 0.55 + 1.1 * one.fold + 0.9 * one.manners.answer, one.fold);
      for (let i = -2; i <= 2; i++) {
        for (const k of [0, 1, 2] as const)
          spot[k] = one.position[k] + (one.nose[k] * i * LOOM.long) / 5;
        this.sightings.get('strains_water')?.consider(spot, 4, -3.2);
      }
    }
    // Heard once in each beat, as the whole curtain goes up.
    const folded = (nearest?.fold ?? 0) > 0.4;
    if (folded && !this.folded && nearest) this.sing('loom_fold', nearest.position, 90);
    this.folded = folded;
    herd.show(shown);
  }

  private loft(dt: number): void {
    const { lofters, eye, land } = this;
    const herd = this.herds.get('lofts');
    let shown = 0;
    for (const one of lofters) {
      if (flat(one.ground.at, eye) > far.lofts) continue;
      one.update(land, dt, eye);
      const size = 0.85 + 0.5 * chance(one.index * 1.7);
      if (one.startled)
        this.sing('lofter_puff', one.position, 40, { who: one.index, size: size / 1.1 });
      const light = 0.25 + 0.75 * land.dark + 0.5 * land.pulse + 0.8 * one.manners.answer;
      herd?.put(shown++, one, light, one.puff, size);
      this.sightings.get('lofts')?.consider(one.position, 1.2, 0.3);
      this.sightings.get('lofts')?.consider(one.position, 0.6, -1.7);
    }
    herd?.show(shown);
  }

  private gather({ clock }: GameServices, dt: number): void {
    const { vespers, eye, land } = this;
    const herd = this.herds.get('keeps_evening');
    const rise = swell(clock.elapsed, 1.7);
    let shown = 0;
    let company: Vesper | null = null;
    for (const one of vespers) {
      if (flat(one.ground.at, eye) > far.keeps_evening || Math.abs(one.ground.at[1] - eye[1]) > 90)
        continue;
      one.update(land, dt, eye, rise, this.calm > 3.5);
      if (one.visiting && apart(one.position, eye) < 3) company = one;
      herd?.put(
        shown++,
        one,
        0.8 + 0.9 * rise + 0.8 * one.manners.answer,
        1,
        0.55 + 0.4 * chance(one.index * 2.3),
      );
      this.sightings.get('keeps_evening')?.consider(one.position, 0.14);
    }
    herd?.show(shown, eye);
    if (company) this.sing('vesper_visit', company.position, 30);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    if (this.services) for (const herd of this.herds.values()) herd.dispose(this.services.render);
    this.herds.clear();
    this.services = null;
  }
}
