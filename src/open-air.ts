import { EarWind, type WebAudio } from './audio';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Vec3 } from './contracts';
import type { Sky } from './world/sky';

interface Around {
  /** In a room, a cabin or a cave. */
  readonly walls: (at: Vec3) => boolean;
  /** Somebody who asked for less movement. */
  readonly still: () => boolean;
}

const { cos, exp, min, sin } = Math;
/** Metres upwind at which something still keeps the wind off. */
const LEE = 11;
/** Radians to either side of it that are looked at, one after the other, and how much each counts. */
const looks = [
  { aside: 0, up: 0.02, counts: 0.5 },
  { aside: 0.4, up: 0.02, counts: 0.25 },
  { aside: -0.4, up: 0.02, counts: 0.25 },
] as const;
const AGAIN = 0.09;
/** Less of the sky than this can be seen from under a ledge or in a cave. */
const COVERED = 0.3;

/**
 * What the weather does to whoever is out in it: the wind in their ears, which any rock between them
 * and it keeps off, and storm waves, which only reach so far down.
 */
export class OpenAir implements GameSystem {
  readonly id = 'open-air';
  readonly order = SYSTEM_ORDER.audio + 6;
  private readonly ears = new EarWind();
  private readonly eye: [number, number, number] = [0, 0, 0];
  /** How far off the nearest thing is that each look met, as a share of what it keeps off. */
  private readonly behind = [0, 0, 0];
  private next = 0;
  private lookIn = 0;
  private open = 1;
  private lee = 0;
  private wet = false;
  private indoors = false;

  constructor(
    private readonly sky: Sky,
    audio: WebAudio,
    private readonly services: Pick<GameServices, 'world' | 'physics' | 'render' | 'clock'>,
    private readonly around: Around,
  ) {
    audio.attach(this.ears);
  }

  /** For the swimmer. Waves do not get into a cave. */
  toss(at: Vec3, depth: number, out: [number, number, number]): boolean {
    if (this.open < COVERED) return false;
    return this.sky.tossAt(at, depth, this.around.still(), out);
  }

  update(dt: number): void {
    const { eye, services, sky } = this;
    if (services.clock.paused) {
      this.blow(dt, 0);
      return;
    }
    services.render.camera.position.toArray(eye);
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = AGAIN;
      this.look();
    }
    const kept = looks.reduce((sum, { counts }, i) => sum + counts * (this.behind[i] ?? 0), 0);
    this.lee += (kept - this.lee) * (1 - exp(-dt / 0.35));
    const out = this.wet || this.indoors || sky.sheltered ? 0 : min(1, this.open / 0.6);
    this.blow(dt, sky.gust * out * (1 - 0.85 * this.lee));
  }

  private look(): void {
    const { behind, eye, next, services, sky } = this;
    const { world, physics } = services;
    const water = world.sampleWater(eye);
    this.wet = water.submerged || water.around !== undefined;
    this.indoors = this.around.walls(eye);
    this.open = world.groundAt?.(eye[0], eye[2], eye[1])?.open ?? 1;
    this.next = (next + 1) % looks.length;
    const way = looks[next];
    if (!way || this.wet || this.indoors) return;
    const { aside, up } = way;
    const [x, z] = [-sky.drift[0], -sky.drift[1]];
    const to: Vec3 = [x * cos(aside) - z * sin(aside), up, z * cos(aside) + x * sin(aside)];
    const met = physics.raycast(eye, to, LEE, ['terrain', 'built']);
    // Right behind a rock there is hardly any wind, and a few metres on it closes in again.
    behind[next] = met ? 1 - (met.distance / LEE) ** 2 : 0;
  }

  private blow(dt: number, force: number): void {
    const { elements } = this.services.render.camera.matrixWorld;
    const [x, z] = [-elements[8], -elements[10]];
    // Whoever looks straight down still has a face in front.
    const flat = Math.hypot(x, z);
    const face =
      flat > 0.05 ? ([x / flat, z / flat] as const) : ([elements[4], elements[6]] as const);
    this.ears.update(dt, { force, drift: this.sky.drift, face });
  }
}
