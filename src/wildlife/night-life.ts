import {
  SYSTEM_ORDER,
  type CreatureDefinition,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { shoved } from './bulk';
import { Cast, type Part } from './cast';
import { Heeler } from './heeler';
import { heelerLook } from './heeler-body';
import { flat } from './land';
import type { LivingSea, Senses } from './living-sea';
import type { Point } from './round';
import { apart, type Sea } from './sea';

/** Metres from which one that lies on the bed is drawn, and one that swims. */
const SEEN = 62;
/** Metres round its mouth in which something small is gone, and seconds until it wants another. */
const SNAPS = 3.2;
const DIGESTS = 9;
/** Nobody ever has more than one behind them, and there are never two beds in one place. */
const MOST = 2;

const whole: readonly Part[] = [[0, 0, 0.7]];

/** Whoever goes along behind others in the dark. */
export class NightLife implements GameSystem {
  readonly id = 'night-life';
  /** After those that it feeds on, and before anybody asks who is about. */
  readonly order = SYSTEM_ORDER.gameplay;
  readonly heelers: Heeler[] = [];
  private services: GameServices | null = null;
  private cast: Cast<'keeps_behind'> | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly sea: Sea;

  constructor(
    private readonly senses: Pick<Senses, 'watch'>,
    private readonly living: LivingSea,
  ) {
    this.sea = living.sea;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('They are out already');
    this.services = services;
    const { bus, content, world } = services;
    const cast = (this.cast = new Cast(services, this.senses));
    const kind = content.bundle.creatures.find(
      (one: CreatureDefinition) => one.habit === 'keeps_behind' && !one.deprecated,
    );
    if (!kind) return;
    for (const { at } of kind.grounds ?? [])
      this.heelers.push(new Heeler(at, this.heelers.length + 1.3));
    // Each lies in the dent that it has made there, and leaves it behind when it is out.
    for (const { home, turned } of this.heelers) {
      const [x, y, z] = home;
      const mark = { kind: 'print', key: `h${home.join()}`, high: y + 4, turn: turned } as const;
      this.living.hollows.push({ ...mark, x, z, size: 2.5, age: 90 });
    }
    cast.draw('keeps_behind', heelerLook, MOST);
    cast.offer('keeps_behind', kind);
    this.off.push(
      bus.on('save:loaded', () => {
        for (const one of this.heelers) one.reset();
      }),
    );
    if (world.addWaterMover) this.off.push(world.addWaterMover((at, out) => this.flow(at, out)));
  }

  /** The one that has somebody ahead of it now, if any has. */
  get behind(): Heeler | null {
    return this.heelers.find(({ following }) => following) ?? null;
  }

  /** Where that is, for whoever else wants to know, while it is out of everybody's sight. */
  readonly whereabouts = (): Vec3 | null => {
    const one = this.behind;
    return one && (one.mood === 'behind' || one.mood === 'hidden') ? one.rover.position : null;
  };

  /** All that anybody ever feels of it. */
  private flow(at: Vec3, out: Point): boolean {
    for (const { about, far, balls, rover } of this.heelers)
      if (about && far < 12) return shoved(at, balls, rover.nose, rover.speed, out);
    return false;
  }

  update(dt: number): void {
    const { services, cast, sea, heelers } = this;
    if (!services || !cast || !heelers.length || services.clock.paused || dt <= 0) return;
    cast.begin(dt);
    const { eye, gaze } = cast;
    const watched = { eye, gaze, hour: services.sky?.seconds ?? services.clock.elapsed };
    const herd = cast.herd('keeps_behind');
    const taken = this.behind;
    let shown = 0;
    for (const one of heelers) {
      // Whoever is second has to find a lamp of their own.
      if (taken && one !== taken && one.mood === 'away' && sea.night > 0.5) continue;
      one.update(sea, dt, watched);
      if (!one.about) continue;
      const { rover, far } = one;
      if (one.following) this.hunt(one);
      if (far > SEEN || !herd || shown >= herd.most) continue;
      const { position, nose, roll, rise } = rover;
      const { beat, bend, push, eyes, rest } = one;
      herd.put(shown++, { position, nose, roll, beat, bend, rise, push }, eyes, rest);
      if (far > 14) continue;
      for (const { at } of one.balls) cast.trace('keeps_behind', at, nose, whole);
    }
    herd?.show(shown);
    cast.end();
  }

  /** Small ones know that it is there long before anybody with a lamp does. */
  private hunt(one: Heeler): void {
    const { living } = this;
    const [head] = one.balls;
    if (!head) return;
    living.others.push({ position: one.rover.position, reach: 3.4, hunts: true });
    if (one.hungry > 0) return;
    const school = living.schools.find(
      ({ middle }) => apart(middle, head.at) < 14 && flat(middle, head.at) < 12,
    );
    if (!school?.lose(head.at, SNAPS)) return;
    one.hungry = DIGESTS;
    // A few scales, and not a sound.
    living.scales(head.at, 5);
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.living.hollows.length = 0;
    this.heelers.length = 0;
    this.cast?.dispose();
    this.cast = this.services = null;
  }
}
