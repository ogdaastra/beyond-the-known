import {
  FIXED_TIMESTEP_SECONDS,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type RayGroup,
  type Vec3,
} from './contracts';
import { CHART, heightOf, Waves } from './core';
import type { ThreeRenderService } from './rendering';
import type { Sky } from './world/sky';

const { exp, hypot, max, min } = Math;
/** Seconds in which the sea follows a change of the weather. Longer ones are up to the sky. */
const SETTLES = 1.2;
/** Seconds of sky by which the clock has to be off before it has been moved on by somebody. */
const JUMPED = 0.5;
/** How much of it there is for whoever asked for less motion. */
const CALMER = 0.3;
/** Faster than this, in metres a second, the way ahead is looked at before anybody is thrown there. */
const LOOKS = 1.4;
/** Metres that are looked at, what is kept clear of anything solid, and how fast they stop for it. */
const [AHEAD, CLEAR, STOPS] = [7, 0.9, 1.3];
const SOLID: readonly RayGroup[] = ['terrain', 'static', 'built', 'dynamic'];
/** From this much on a wave has broken over them, and seconds before the next one is worth a word. */
const [STRUCK, AGAIN] = [0.3, 2.6];

interface Around {
  /** Somebody who asked for less movement. */
  readonly still: () => boolean;
  /** Something so large at the surface that the sea is calmer round it, or null. */
  readonly lee: () => { readonly at: Vec3; readonly long: number } | null;
  /** How far something has told all of it to stand still, from 0 to 1. */
  readonly hushed?: () => number;
  /** A wave has broken over them, this hard from 0 to 1, going this way. */
  readonly struck: (hard: number, at: Vec3, way: Vec3) => void;
}

/**
 * Raises the waves of a storm. There is one set of them: the picture, the world and the swimmer are
 * all asked about the same crest. This keeps their time, so that all of them mean the same moment.
 */
export class StormSea implements GameSystem {
  readonly id = 'storm-sea';
  /** Before the explorer moves, and before anything asks where the water stands. */
  readonly order = SYSTEM_ORDER.input + 10;
  readonly waves = new Waves();
  private services: Pick<GameServices, 'clock' | 'physics' | 'world'> | null = null;
  /** Seconds of sky at this frame, and at the last step of the explorer. */
  private now = 0;
  private step = 0;
  private height = 0;
  private quiet = 0;

  constructor(
    private readonly sky: Sky,
    private readonly around: Around,
    private readonly source = '/streamed/waves.bin',
  ) {}

  init(services: GameServices): void {
    this.services = services;
    services.world.raiseSea?.(this.waves);
    (services.render as ThreeRenderService).raiseSea(this.waves);
    // What drifts in the water goes the same way as whoever is in it.
    this.sky.toss = (at, depth, out) => {
      this.waves.flow(at, depth, out);
    };
    void this.read().catch((error: unknown) => {
      console.warn('The sea stays flat', error);
    });
  }

  private async read(): Promise<void> {
    const response = await fetch(this.source);
    if (!response.ok || !response.body) throw new Error('No chart of the open sea');
    const plain = response.body.pipeThrough(new DecompressionStream('gzip'));
    const points = new Uint8Array(await new Response(plain).arrayBuffer());
    if (points.length !== 2 * CHART.size ** 2) throw new Error('Unexpected chart of the open sea');
    this.waves.chart = { points, size: CHART.size };
  }

  fixedUpdate(dt: number): void {
    this.step += dt;
    this.quiet = max(0, this.quiet - dt);
    this.waves.set(this.height, this.step);
  }

  update(dt: number, alpha: number): void {
    const { around, services, sky, waves } = this;
    if (!services || services.clock.paused) return;
    // The sky only moves on later in this frame.
    const due = sky.seconds + dt;
    const jumped = Math.abs(due - dt - this.now) > JUMPED;
    this.now = due;
    const wanted = sky.sheltered
      ? 0
      : heightOf(sky.sea) * (around.still() ? CALMER : 1) * (1 - (around.hushed?.() ?? 0));
    this.height = jumped ? wanted : this.height + (wanted - this.height) * (1 - exp(-dt / SETTLES));
    if (wanted === 0 && this.height < 0.005) this.height = 0;
    const calm = this.height > 0 ? around.lee() : null;
    waves.lee.outer = calm ? 1.7 * calm.long : 0;
    if (calm) {
      waves.lee.x = calm.at[0];
      waves.lee.z = calm.at[2];
      waves.lee.inner = 0.6 * calm.long;
    }
    this.step = this.now - alpha * FIXED_TIMESTEP_SECONDS;
    // The view is always one step behind the explorer.
    waves.set(this.height, this.now - FIXED_TIMESTEP_SECONDS);
  }

  /**
   * How the sea moves a swimmer whose eye is here, under so many metres of water. Returns how hard
   * a wave is breaking over them, or null where there are none.
   */
  readonly toss = (at: Vec3, depth: number, out: [number, number, number]): number | null => {
    const { services, waves } = this;
    if (!services || !waves.height) return null;
    const thrown = waves.flow(at, depth, out);
    const speed = hypot(out[0], out[2]);
    if (speed > LOOKS) {
      const way: Vec3 = [out[0] / speed, 0, out[2] / speed];
      const met = services.physics.raycast(at, way, AHEAD, SOLID);
      if (met) {
        // The water piles up before a rock, and nobody is thrown onto it.
        const most = max(0, met.distance - CLEAR) * STOPS;
        for (const i of [0, 2] as const) out[i] *= min(1, most / speed);
      }
    }
    if (thrown > STRUCK && !this.quiet) {
      this.quiet = AGAIN;
      this.around.struck(min(1, thrown), at, out);
    }
    return thrown;
  };

  dispose(): void {
    this.sky.toss = undefined;
    this.services = null;
  }
}
