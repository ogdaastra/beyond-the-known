import {
  SYSTEM_ORDER,
  audioCueId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';
import type { WebAudio } from './web-audio';

const { abs, exp, log, max, min } = Math;
const ramp = (n: number, from: number, to: number) => {
  const t = max(0, min(1, (n - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How far water in both ears shuts them, on the way under and on the way out. */
const UNDER = 0.9;
const OUT = 0.85;
/** Seconds that it stays there once their head is out, before it runs off. */
const STAYS = 0.45;
/** Pressure is felt as a share of what there is already: the first ten metres are as much as the next twenty. */
const FEELS = 0.16;
const HURTS = 0.52;
const PRESSED = 0.55;
/** On the way up it leaves by itself. */
const VENTS = 0.22;
/** Seconds from a swallow to the pop. */
const POPS = 0.34;
const LOOKS = 0.1;

/** Atmospheres at so many metres. */
const pressure = (depth: number): number => 1 + max(0, depth) / 10;

/**
 * What stands between the world and somebody who hears it. Water runs into both ears and out again, the
 * deep presses on them until a swallow clears them, and a blow leaves them dull for a few seconds. Their
 * own breath and heart are on the inside, and are heard as well as ever.
 */
export class Ears implements GameSystem {
  readonly id = 'ears';
  readonly order = SYSTEM_ORDER.audio - 2;
  /** How far they are shut now, from 0 to 1. */
  shut = 0;
  /** Something in their blood dulls them, from 0 to 1, for as long as it is there. */
  daze = 0;
  /** They have only just woken up, from 0 to 1. */
  drowsy = 0;
  private wet = false;
  /** Is that the water in a room, and not the sea? */
  private shared = false;
  private water = 0;
  private stays = 0;
  /** Seconds since their head last went through the surface. */
  private since = Infinity;
  private blow = 0;
  private stuns = 0;
  /** The pressure inside, which they were last used to. */
  private inside = 1;
  private press = 0;
  private popIn = Infinity;
  private lookIn = 0;
  private depth = 0;
  private known = false;
  private told = false;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly audio: Pick<WebAudio, 'ears' | 'play' | 'remark'>,
    /** A hull or a room keeps the water off, and everything that it weighs. */
    private readonly dry: () => boolean,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.off.push(
      services.bus.on('player:medium-changed', ({ medium, around }) => {
        const wet = medium === 'water';
        // In a lock or a flooded cabin the water is in there with them.
        const shared = this.shared || (wet && around !== undefined);
        this.shared = wet && around !== undefined;
        if (wet === this.wet) return;
        this.wet = wet;
        // Nothing runs into anybody's ears before they have been anywhere.
        if (!this.known || (this.dry() && !shared)) return;
        // Somebody whose head bobs in the swell has water in both ears already.
        const fresh = 0.3 + 0.7 * ramp(this.since, 0.4, 3);
        this.since = 0;
        this.water = max(this.water, (wet ? UNDER : OUT) * fresh);
        this.stays = wet ? 0 : STAYS;
      }),
      services.bus.on('save:loaded', () => {
        this.known = false;
        this.water = this.blow = this.press = this.stuns = 0;
        this.popIn = Infinity;
      }),
    );
  }

  /** A blow, from 0 to 1. */
  struck(strength: number): void {
    this.blow = max(this.blow, 0.8 * strength);
    this.stuns = max(this.stuns, 0.9 * strength);
  }

  private look({ render, world }: GameServices): void {
    const { x, y, z } = render.camera.position;
    const depth = this.dry() ? 0 : world.sampleWater([x, y, z]).depth;
    // Put down somewhere else, or behind a door that shut: they have had time to get used to it.
    if (!this.known || abs(depth - this.depth) > 4) this.inside = pressure(depth);
    this.known = true;
    this.depth = depth;
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused || dt <= 0) return;
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = LOOKS;
      this.look(services);
    }
    this.since += dt;
    if (this.stays > 0) this.stays -= dt;
    else this.water *= exp(-dt / (this.wet ? 0.42 : 0.3));
    if (this.stuns > 0) this.stuns -= dt;
    else this.blow *= exp(-dt / 1.1);

    const now = pressure(this.depth);
    const weighs = log(now / this.inside);
    if (weighs < -VENTS) this.inside += (now - this.inside) * (1 - exp(-1.5 * dt));
    if (weighs > HURTS && this.popIn === Infinity) {
      this.popIn = POPS;
      this.audio.play(audioCueId('swallow_on'), { volume: 0.8 });
    }
    this.popIn -= dt;
    if (this.popIn <= 0) {
      this.popIn = Infinity;
      this.inside = now;
      if (!this.told) this.audio.remark('You swallow, and your ears clear.');
      this.told = true;
    }
    const presses = PRESSED * ramp(log(now / this.inside), FEELS, HURTS);
    // It comes on slowly, and is gone all at once.
    this.press += (presses - this.press) * (1 - exp(-(presses < this.press ? 14 : 3) * dt));

    this.shut =
      1 -
      (1 - this.water) * (1 - this.press) * (1 - this.blow) * (1 - this.daze) * (1 - this.drowsy);
    this.audio.ears(this.shut < 0.01 ? 0 : this.shut);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services = null;
  }
}
