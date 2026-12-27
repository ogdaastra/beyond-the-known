import {
  SYSTEM_ORDER,
  type CreatureDefinition,
  type Escorted,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import { Cast, type Part } from './cast';
import { Escorts, MOST } from './escort';
import { escortLook } from './escort-body';
import type { Senses } from './living-sea';
import { apart, type Sea } from './sea';

/** Metres from which one is worth drawing, and from which they can be heard to scatter. */
const SEEN = 60;
const HEARD = 14;

const whole: readonly Part[] = [
  [0.06, 0, 0.13],
  [-0.12, 0, 0.1],
];

export interface WingSenses extends Pick<Senses, 'watch'> {
  /** The hull that they would swim with, if there is one about. */
  escorted(): Escorted | null;
}

/** Draws those that swim along with a hull. They go by where it is drawn, so they come after it. */
export class WingLife implements GameSystem {
  readonly id = 'wing-life';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  readonly escorts = new Escorts();
  private services: GameServices | null = null;
  private cast: Cast<'rides_along'> | null = null;
  private off: Unsubscribe | null = null;

  constructor(
    private readonly senses: WingSenses,
    private readonly sea: Sea,
  ) {}

  init(services: GameServices): void {
    if (this.services) throw new Error('They have company already');
    const kind = services.content.bundle.creatures.find(
      (one: CreatureDefinition) => one.habit === 'rides_along' && !one.deprecated,
    );
    if (!kind) return;
    this.services = services;
    this.cast = new Cast(services, this.senses);
    this.cast.draw('rides_along', escortLook, MOST);
    this.cast.offer('rides_along', kind);
    this.off = services.bus.on('save:loaded', () => {
      this.escorts.forget();
    });
  }

  update(dt: number): void {
    const { services, cast, sea, escorts } = this;
    if (!services || !cast || services.clock.paused || dt <= 0) return;
    cast.begin(dt);
    const { eye } = cast;
    escorts.update(sea, dt, this.senses.escorted(), eye);
    const herd = cast.herd('rides_along');
    let shown = 0;
    for (const one of escorts.each) {
      const far = apart(one.position, eye);
      if (!one.here || far > SEEN) continue;
      const light =
        0.5 + 0.2 * sea.dark + (0.5 + sea.dark) * Escorts.glow(services.clock.elapsed, one.index);
      herd?.put(shown++, one, light, 1, (0.88 + 0.3 * one.nerve) * one.here);
      if (one.here > 0.8) cast.trace('rides_along', one.position, one.nose, whole);
    }
    herd?.show(shown);
    // The few of them make the sound of many, only without the words for that.
    const [first] = escorts.each;
    if (escorts.rush && first && apart(first.position, eye) < HEARD)
      cast.cue('shoal_rush_on', first.position);
    cast.end();
  }

  dispose(): void {
    this.off?.();
    this.escorts.forget();
    this.cast?.dispose();
    this.cast = this.services = this.off = null;
  }
}
