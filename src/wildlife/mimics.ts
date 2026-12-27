import {
  SYSTEM_ORDER,
  audioCueId,
  type AudioHandle,
  type CreatureDefinition,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { InstancedBufferAttribute } from 'three';
import { Cast, type Part } from './cast';
import { chance, flat } from './land';
import type { Senses } from './living-sea';
import { Mimic, type Voice } from './mimic';
import { mimicLook } from './mimic-body';
import { DAY, Repertoire, type Turn } from './repertoire';
import { apart, type Sea } from './sea';

const { exp, floor, max } = Math;

/** Metres from which one is drawn, and in which it is looked after at all. */
const SEEN = 72;
const NEAR = 190;
const MOST = 2;

/** Metres from which each is picked up, and seconds of something that goes on until one has it. */
const HEARD: Readonly<Record<Turn, readonly [reach: number, takes: number]>> = {
  rising: [45, 0],
  falling: [45, 0],
  manta: [75, 6],
  skimmer: [32, 7],
  shutter: [24, 0],
  cutter: [36, 3],
};
/** How much of an engine there has to be. */
const RUNS = 0.2;

/** How dark it is before any of them has something to say, and when they stop. */
const DARK = 0.72;
const LIGHT = 0.5;
/** Metres to whoever it is for. Any closer and they would be there already. */
const SOONEST = 30;
const FARTHEST = 150;
const LOST = 185;
/** Seconds of quiet that it takes, and that it goes on for, and goes on for when somebody comes to look. */
const WAITS = [40, 130] as const;
const LASTS = 300;
const STAYS = 60;
/** Out of so many nights. The first time does not depend on luck. */
const NIGHTS = 0.5;
/** Motors that nobody could hear it over. */
const DROWNS = 0.35;
/** Metres in which one that is still learning is overheard, and how still they have to be. */
const OVERHEARD = [6, 19] as const;
const CREEPS = 1.3;
/** Seconds until the words for a sound are worth saying again. */
const SAYS = 75;

const whole: readonly Part[] = [
  [0.12, 0.1, 0.24],
  [-0.25, 0.08, 0.14],
];

/** Whoever does impressions, and what they have to go on. */
export class Mimics implements GameSystem {
  readonly id = 'mimics';
  readonly order = SYSTEM_ORDER.gameplay;
  readonly each: Mimic[] = [];
  readonly repertoire = new Repertoire();
  private services: GameServices | null = null;
  private cast: Cast<'does_impressions'> | null = null;
  private show: InstancedBufferAttribute | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly said = new Map<string, number>();
  /** Engines that are running, and for how long somebody has listened to each. */
  private readonly loads = new Map<Turn, number>();
  private readonly heard = new Map<Turn, number>();
  private now = 0;
  private waited = 0;
  /** The last night on which somebody was performed to, and on which one was heard to practise. */
  private night = -1;
  private rehearsed = -1;
  private star: Mimic | null = null;
  private counted = false;

  constructor(
    private readonly senses: Pick<Senses, 'watch'>,
    private readonly sea: Sea,
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('They are listening already');
    this.services = services;
    const { bus, content } = services;
    const cast = (this.cast = new Cast(services, this.senses));
    const kind = content.bundle.creatures.find(
      (one: CreatureDefinition) => one.habit === 'does_impressions' && !one.deprecated,
    );
    if (!kind) return;
    for (const { at } of kind.grounds ?? [])
      this.each.push(new Mimic(at, this.each.length * 1.7 + 2.3));
    this.show = cast.draw('does_impressions', mimicLook, MOST).extra('show');
    cast.offer('does_impressions', kind);
    this.off.push(
      bus.on('player:whistled', ({ call, position, open, under }) => {
        if (open && under) this.listen(call, position);
      }),
      bus.on('player:photographed', ({ position }) => {
        this.listen('shutter', position);
        for (const one of this.each) if (one.about) one.flashed(position);
      }),
      bus.on('player:cutting', ({ burning }) => {
        this.loads.set('cutter', burning ? 1 : 0);
      }),
      bus.on('engine:load', ({ engine, load, noise = load }) => {
        if (engine === 'manta' || engine === 'skimmer') this.loads.set(engine, noise);
      }),
      bus.on('save:loaded', () => {
        for (const one of this.each) one.reset();
        this.star = null;
        this.night = this.rehearsed = -1;
        this.waited = 0;
        this.loads.clear();
        this.heard.clear();
      }),
    );
  }

  /** Whoever sits close enough has this from now on. */
  private listen(turn: Turn, at: Vec3): void {
    const [reach] = HEARD[turn];
    for (const { home } of this.each)
      if (apart(home, at) < reach) this.repertoire.hear(turn, home, this.now);
  }

  private overhear(dt: number): void {
    const { visitor } = this.sea;
    for (const [turn, load] of this.loads) {
      if (load < RUNS || !visitor.under) continue;
      const [reach, takes] = HEARD[turn];
      if (!this.each.some(({ home }) => apart(home, visitor.position) < reach)) {
        this.heard.set(turn, 0);
        continue;
      }
      const long = (this.heard.get(turn) ?? 0) + dt;
      this.heard.set(turn, long > takes ? 0 : long);
      if (long > takes) this.listen(turn, visitor.position);
    }
  }

  update(dt: number): void {
    const { services, cast, sea, show } = this;
    if (!services || !cast || !show || services.clock.paused || dt <= 0) return;
    this.now = services.sky?.seconds ?? services.clock.elapsed;
    cast.begin(dt);
    const { eye } = cast;
    this.overhear(dt);
    if (sea.night > 0.4) this.direct(dt);
    else if (this.star) this.end();
    const herd = cast.herd('does_impressions');
    let shown = 0;
    for (const one of this.each) {
      if (apart(one.home, eye) > NEAR) {
        if (one.about) one.reset();
        continue;
      }
      one.update(sea, dt, eye, this.voice);
      if (one.far > SEEN || !herd || shown >= herd.most) continue;
      const { position, nose, roll, pose, shut, beat } = one;
      // Somebody has built right over it.
      if (sea.walls.covers(position, 0.5, 0.4)) continue;
      show.setXYZ(shown, pose.tips, pose.lure, pose.sac);
      const { up, open, push, shake } = pose;
      if (pose.tips > 0.03 || pose.lure > 0.03) this.shine(one);
      herd.put(shown++, { position, nose, roll, beat, bend: shut, rise: up, push }, shake, open);
      if (one.far < 14) cast.trace('does_impressions', position, nose, whole);
    }
    herd?.show(shown);
    cast.end();
  }

  /** What anybody sees of it from afar. */
  private shine(one: Mimic): void {
    const { sea } = this;
    const { far, pose } = one;
    for (const [side, hue] of [
      [-1, 'teal'],
      [1, 'amber'],
    ] as const)
      sea.halo(one.tip(side), 0.14 + 0.028 * far, 1.1 * pose.tips, hue);
    // Somebody close by gets the full force of it.
    sea.halo(one.crown([0, 0, 0]), 0.7 + 0.035 * far, 1.6 * pose.lure, 'white');
  }

  /** Who has a go tonight, and at what. */
  private direct(dt: number): void {
    const { sea, repertoire, now, star } = this;
    const { visitor, around, night: dark } = sea;
    const p = visitor.position;
    const night = floor(now / DAY);
    if (star) {
      const far = apart(star.home, p);
      star.face(p, dt);
      if (!this.counted && star.calls > 1 && far < FARTHEST) {
        this.counted = true;
        if (star.piece) repertoire.performed(star.piece);
      }
      // Nobody walks out on somebody who has come this far.
      if (far < STAYS && star.performing && star.lasting < 20 && star.calls < 40) star.extend(20);
      if (!star.performing || far > LOST || dark < LIGHT) this.end();
      return;
    }
    if (dark < DARK || !visitor.under || repertoire.empty) return;
    this.rehearse(night);
    if (this.night === night) return;
    if (!repertoire.debut && chance(night * 1.93 + 0.4) > NIGHTS) return;
    if (
      visitor.noise > DROWNS ||
      around.storm > 0.6 ||
      around.giants.some((g) => apart(g.position, p) < 60)
    )
      return;
    this.waited += dt;
    if (this.waited < WAITS[0] + (WAITS[1] - WAITS[0]) * chance(night * 0.77)) return;
    // Not every frame, if there is nobody.
    this.waited -= 5;
    let [best, turn, least]: [Mimic | null, Turn | null, number] = [null, null, Infinity];
    for (const one of this.each) {
      const far = apart(one.home, p);
      if (!one.about || far < SOONEST || far > FARTHEST || one.mood !== 'flat') continue;
      if (sea.walls.covers(one.position, 0.5, 0.4)) continue;
      const knows = repertoire.best(one.home, now);
      if (!knows) continue;
      // Rather something new than somebody close.
      const cost = far + 80 * repertoire.times(knows);
      if (cost < least) [best, turn, least] = [one, knows, cost];
    }
    if (!best || !turn) return;
    this.star = best;
    this.counted = false;
    this.night = night;
    this.waited = 0;
    best.perform(turn, LASTS, p);
  }

  /** Somebody who keeps still beside one that has only just heard something may hear it try. */
  private rehearse(night: number): void {
    const { sea, repertoire, now } = this;
    const { visitor } = sea;
    if (this.rehearsed === night || !visitor.near || visitor.speed > CREEPS) return;
    const p = visitor.position;
    const one = this.each.find(({ about, home, mood }) => {
      const far = flat(home, p);
      return about && mood === 'flat' && far > OVERHEARD[0] && far < OVERHEARD[1];
    });
    const turn = one && repertoire.practises(one.home, now);
    if (!turn) return;
    this.rehearsed = night;
    one.perform(turn, 34, p, true);
  }

  private end(): void {
    this.star?.finish();
    this.star = null;
  }

  private readonly voice: Voice = (sound, at, volume): AudioHandle | null => {
    const { services, now } = this;
    if (!services) return null;
    const name = `copy_${sound}`;
    const last = this.said.get(name);
    const again = last !== undefined && now >= last && now - last < SAYS;
    if (!again) this.said.set(name, now);
    const far = apart(at, this.cast?.eye ?? at);
    // Water keeps the top of it for itself.
    const dull = max(2200, 16000 * exp(-far / 45));
    const cue = audioCueId(again && sound !== 'gulp' ? `${name}_on` : name);
    return services.audio.play(cue, { position: at, dull, volume });
  };

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    for (const one of this.each.splice(0)) one.reset();
    this.star = null;
    this.cast?.dispose();
    this.cast = this.services = this.show = null;
  }
}
