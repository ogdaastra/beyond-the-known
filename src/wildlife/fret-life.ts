import type { InstancedBufferAttribute } from 'three';
import {
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { through, type Pane } from '../core/panes';
import { Cast, type Part } from './cast';
import type { Familiars } from './familiar';
import { Fret, KEEPS, rightOf, type FretMood, type Hand, type Owner } from './fret';
import { fretLook } from './fret-body';
import type { LivingSea, Senses } from './living-sea';
import type { Point } from './round';
import { apart, type Sea } from './sea';

const { abs, atan2, cos, min, PI, sin } = Math;
const AXES = [0, 1, 2] as const;
const HABIT = 'touches_glass';

export interface FretSenses extends Pick<Senses, 'watch'> {
  /** The windows of the dry home that the explorer is in, or null anywhere else. */
  outlook(): { readonly panes: readonly Pane[] } | null;
  /** The hand that lies still on a window, and which of the two that is. */
  hand(): (Hand & { readonly which: -1 | 1 }) | null;
  /** Leave it there for so many seconds more. */
  stay(seconds: number): void;
  /** Somebody else is at the window already. */
  taken(): boolean;
}

/** How likely one is to come to the first hand on a window, to the next one, and so on. */
const ODDS = [0.3, 0.5, 0.7, 1] as const;
/** Seconds from one visit until there may be another. */
const NEXT = [240, 660] as const;
/** Seconds for which a hand has to lie there first. */
const NOTICED = [0.6, 2.4] as const;
/** Seconds that somebody leaves their hand where it is once they see what is coming. */
const WAITS = 4;
/** Too rough for anybody so small. */
const ROUGH = 0.5;
/** Metres of water that it is at home in. */
const DEPTHS = [1.6, 230] as const;
/** Metres from the window at which it comes out of the blue. */
const COMES = [8.5, 13] as const;
/** Metres to the side of a hand between which it is, while its fin is there. */
const BODY = [0.1, 0.24] as const;
/** How much it is drawn larger than it was made. */
const SIZE = 1.08;

const still: readonly FretMood[] = ['daring', 'touching', 'fleeing'];
const parts: readonly Part[] = [
  [0.07, 0, 0.08],
  [-0.07, 0, 0.07],
];

/** The small fish that lays a fin against a hand on a window, now and then. */
export class FretLife implements GameSystem {
  readonly id = 'fret-life';
  /** After the sea, whose floor, walls and hunters it goes by. */
  readonly order = SYSTEM_ORDER.gameplay;
  fret: Fret | null = null;
  /** Seconds until one may come again. */
  rest = 0;
  /** Hands on a window since the last one came. */
  private tries = 0;
  /** Seconds until it comes to this hand, or null if it does not. */
  private due: number | null = null;
  private on = false;
  private services: GameServices | null = null;
  private cast: Cast<typeof HABIT> | null = null;
  private extra: Readonly<Record<'reach' | 'palm', InstancedBufferAttribute>> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;
  private readonly familiars: Familiars;
  private readonly was: Point = [0, 0, 0];
  private readonly faced: Point = [0, 0, 1];
  private watched = false;
  private readonly owner = { eye: [0, 0, 0] as Point, speed: 0, turn: 0 } satisfies Owner;

  constructor(
    private readonly senses: FretSenses,
    living: Pick<LivingSea, 'sea' | 'familiars'>,
    private readonly random: () => number = Math.random,
  ) {
    this.sea = living.sea;
    this.familiars = living.familiars;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('One of them is there already');
    this.services = services;
    const cast = (this.cast = new Cast(services, this.senses));
    const kind = services.content.bundle.creatures.find(
      ({ habit, deprecated }) => habit === HABIT && !deprecated,
    );
    if (kind) {
      const herd = cast.draw(HABIT, fretLook, 1);
      this.extra = { reach: herd.extra('reach'), palm: herd.extra('palm') };
      herd.show(0);
      cast.offer(HABIT, kind);
    }
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.forget();
        this.rest = this.tries = 0;
      }),
    );
  }

  private forget(): void {
    this.fret = this.due = null;
    this.cast?.begin(0);
    this.cast?.herd(HABIT)?.show(0);
  }

  private some([least, most]: readonly [number, number]): number {
    return least + (most - least) * this.random();
  }

  update(dt: number): void {
    const { services, cast, sea } = this;
    if (!services || !cast || !this.extra || services.clock.paused || dt <= 0) return;
    this.rest -= dt;
    const view = this.senses.outlook();
    if (!view && !this.fret) {
      this.on = this.watched = false;
      this.due = null;
      return;
    }
    const hand = view && this.senses.hand();
    cast.begin(dt);
    this.watch(cast, dt);
    if (hand && !this.on) this.due = this.fret ? null : this.asks();
    if (!hand) this.due = null;
    this.on = !!hand;
    if (hand && this.due !== null && (this.due -= dt) <= 0) {
      this.due = null;
      if (!this.senses.taken()) this.send(hand, view.panes);
    }
    const { fret } = this;
    if (!fret) return;
    if (sea.around.storm > ROUGH) fret.leave();
    fret.update(sea, dt, hand, view ? this.owner : null);
    if (hand && fret.here) this.senses.stay(WAITS);
    if (fret.act === 'tap') cast.cue('glass_tap', fret.meets);
    if (fret.gone) this.forget();
    else this.draw(cast, fret);
    cast.end();
  }

  /** Whether one comes to this hand, and how soon. */
  private asks(): number | null {
    if (this.rest > 0) return null;
    const odds = ODDS[min(this.tries++, ODDS.length - 1)] ?? 1;
    return this.random() < odds ? this.some(NOTICED) : null;
  }

  private watch({ eye, gaze }: Cast<typeof HABIT>, dt: number): void {
    const { was, faced, owner } = this;
    const by = min(1, dt * 7);
    const speed = this.watched ? apart(eye, was) / dt : 0;
    const turn = this.watched ? apart(gaze, faced) / dt : 0;
    this.watched = true;
    owner.speed += (speed - owner.speed) * by;
    owner.turn += (turn - owner.turn) * by;
    for (const k of AXES) {
      owner.eye[k] = was[k] = eye[k];
      faced[k] = gaze[k];
    }
  }

  /** Let it come to that hand. False if there is no room for it out there. */
  send(hand: Hand & { readonly which: -1 | 1 }, panes: readonly Pane[]): boolean {
    const { sea } = this;
    const { at, out } = hand;
    if (abs(out[1]) > 0.35 || -at[1] < DEPTHS[0] || -at[1] > DEPTHS[1]) return false;
    if (sea.around.storm > ROUGH) return false;
    // Open water behind the glass, and not the next room or a bank of sand.
    for (const far of [0.45, 0.9]) {
      const p: Vec3 = [at[0] + out[0] * far, at[1], at[2] + out[2] * far];
      const bed = sea.floor(p[0], p[2], p[1] + 2);
      if (bed === null || p[1] < bed + KEEPS.clear + 0.1 || sea.walls.gap(p, 1) < 0.12)
        return false;
    }
    const from = this.start(hand, panes);
    if (!from) return false;
    const fret = new Fret(hand, this.side(hand, panes), from, this.random);
    fret.familiar = this.familiars.of(HABIT, at);
    this.fret = fret;
    this.due = null;
    this.tries = 0;
    this.rest = this.some(NEXT);
    return true;
  }

  /**
   * To which side of a hand it keeps: where their eyes are, or else to the thumb. A window ends
   * somewhere, and nobody sees a fish behind the wall beside it.
   */
  private side(hand: Hand & { readonly which: -1 | 1 }, panes: readonly Pane[]): -1 | 1 {
    const { eye } = this.owner;
    const { at, out, which } = hand;
    const right = rightOf(hand);
    const off = AXES.reduce<number>((sum, k) => sum + (eye[k] - at[k]) * right[k], 0);
    const way = abs(off) > 0.06 ? off > 0 : which < 0;
    const seen = (side: number) =>
      BODY.every((far) =>
        through(panes, eye, [
          at[0] + right[0] * side * far + out[0] * 0.2,
          at[1] + 0.05,
          at[2] + right[2] * side * far + out[2] * 0.2,
        ]),
      );
    const best = way ? 1 : -1;
    return !seen(best) && seen(-best) ? (best === 1 ? -1 : 1) : best;
  }

  /** Where it comes from: off to one side, where nobody in the room can see it if that is possible. */
  private start({ at, out }: Hand, panes: readonly Pane[]): Vec3 | null {
    const { sea, random, owner } = this;
    let seen: Vec3 | null = null;
    for (let i = 0; i < 14; i++) {
      const turn = atan2(out[0], out[2]) + (random() - 0.5) * 0.85 * PI;
      const far = this.some(COMES);
      const [x, z] = [at[0] + sin(turn) * far, at[2] + cos(turn) * far];
      const bed = sea.floor(x, z);
      if (bed === null) continue;
      const y = min(-KEEPS.top - 0.2, Math.max(bed + 0.6, at[1] - 0.8 + 1.6 * random()));
      const from: Vec3 = [x, y, z];
      if (y < bed + KEEPS.clear + 0.1 || sea.walls.gap(from, 2) < 0.8) continue;
      if (!through(panes, owner.eye, from)) return from;
      seen ??= from;
    }
    return seen;
  }

  private draw(cast: Cast<typeof HABIT>, fret: Fret): void {
    const { extra } = this;
    const herd = cast.herd(HABIT);
    if (!herd || !extra) return;
    const { rover, light, sail, press, meets, hand } = fret;
    const { position: p, nose } = rover;
    herd.put(0, rover, light, sail, SIZE);
    // Where the glass is, as it sees that itself.
    const m = herd.matrices;
    const own = (v: Vec3, column: number) =>
      (v[0] * (m[column] ?? 0) + v[1] * (m[column + 1] ?? 0) + v[2] * (m[column + 2] ?? 0)) / SIZE;
    const to: Vec3 = [meets[0] - p[0], meets[1] - p[1], meets[2] - p[2]];
    extra.reach.setXYZ(0, own(to, 0) / SIZE, own(to, 4) / SIZE, own(to, 8) / SIZE);
    const { out } = hand;
    extra.palm.setXYZ(0, own(out, 0) * press, own(out, 4) * press, own(out, 8) * press);
    herd.show(1);
    // It would light up for the scanner, and nobody wants that while it has a fin on their hand.
    if (!still.includes(fret.mood)) cast.trace(HABIT, p, nose, parts, SIZE);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.fret = null;
    this.cast?.dispose();
    this.cast = this.services = this.extra = null;
  }
}
