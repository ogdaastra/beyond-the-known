import { Vector3 } from 'three';
import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type SeaWaves,
  type Vec3,
} from '../contracts';
import { SEAWARD } from '../core';
import { Commotion, DROP, DUST } from './commotion';

const { cos, max, min, PI, random, sin, sqrt } = Math;
const WATER = 0xe3f0f1;
const SPRAY = 0xdfeaea;
const GRAVITY = 9.8;
/** Metres round the eye in which spray is seen to come off a crest, and in which one is heard. */
const [NEAR, HEARD] = [38, 30];
/** Places that are looked at in a second, and how hard a crest has to break there. */
const [LOOKS, BREAKS] = [110, 0.45];
/** Seconds between two of them that are heard. The storm itself is never quiet. */
const AGAIN = 3.4;
/** An eye deeper than this sees and hears none of it. */
const UNDER = 2.5;

/**
 * What flies off the waves of a storm where they break, and the sound of it. It asks the same waves
 * that throw a swimmer, so the crest that is heard coming is the one that arrives.
 */
export class Breakers implements GameSystem {
  readonly id = 'breakers';
  readonly order = SYSTEM_ORDER.gameplay + 4;
  private services: GameServices | null = null;
  private stuff: Commotion | null = null;
  private owed = 0;
  private quiet = 1;
  private known = false;
  private readonly at = new Vector3();
  private readonly way = new Vector3();

  constructor(private readonly still: () => boolean) {}

  init(services: GameServices): void {
    this.services = services;
  }

  private say(cue: string, position: Vec3 | null): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(cue), position });
  }

  /** One has gone over whoever is in the water, this hard from 0 to 1. */
  struck(hard: number, [x, y, z]: Vec3): void {
    this.quiet = AGAIN;
    this.say('wave_over', null);
    if (this.still()) return;
    for (let i = Math.round(26 + 50 * hard); i > 0; i--) {
      const round = random() * 2 * PI;
      const out = 0.6 + 1.6 * random();
      this.throw(x + cos(round) * out, y + 0.1, z + sin(round) * out, hard, 0.7);
    }
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    const { render, sky, world } = services;
    this.stuff?.update(dt, sky?.daylight ?? 1, false);
    this.quiet -= dt;
    const { waves } = world;
    const { x, y, z } = render.camera.position;
    if (!waves || waves.height < 0.3 || y < -UNDER) {
      this.owed = 0;
      return;
    }
    this.owed = min(12, this.owed + LOOKS * dt);
    for (; this.owed >= 1; this.owed--) {
      const [round, far] = [random() * 2 * PI, 3 + (NEAR - 3) * sqrt(random())];
      this.look(waves, x + cos(round) * far, z + sin(round) * far, far);
    }
  }

  private look(waves: SeaWaves, x: number, z: number, far: number): void {
    const { breaks, rise, slope } = waves.at(x, z);
    const [wx, wz] = SEAWARD;
    // It tips over in front, just under the top.
    const front = -(slope[0] * wx + slope[1] * wz);
    if (breaks < BREAKS || front < -0.12) return;
    if (this.quiet <= 0 && far < HEARD) {
      this.quiet = AGAIN * (0.8 + 0.6 * random());
      this.say(this.known ? 'wave_breaks_on' : 'wave_breaks', [x, rise, z]);
      this.known = true;
    }
    if (this.still()) return;
    const count = 2 + Math.round(5 * breaks * (1 - far / NEAR));
    for (let i = 0; i < count; i++)
      this.throw(x + (random() - 0.5) * 2.4, rise, z + (random() - 0.5) * 2.4, breaks, 0.45);
  }

  /** A few drops and a little of the white that blows off with the wind. */
  private throw(x: number, y: number, z: number, hard: number, high: number): void {
    const { at, way } = this;
    if (!this.stuff) {
      this.stuff = new Commotion('breakers');
      this.services?.render.add(this.stuff.mesh, 'effects');
    }
    const [wx, wz] = SEAWARD;
    const loose = () => (random() - 0.5) * 2.2;
    const on = 3.2 + 3.4 * random();
    at.set(x, y + 0.05, z);
    way.set(wx * on + loose(), high * (1.6 + 4.2 * random() * hard), wz * on + loose());
    const size = 0.022 + random() ** 3 * 0.08;
    const falls = max(0.25, (2 * way.y) / GRAVITY);
    this.stuff.puff(DROP, at, way, falls, [size, size], WATER, 0.8, GRAVITY);
    if (random() > 0.4) return;
    way.multiplyScalar(0.75);
    const across = 0.35 + 0.5 * random();
    this.stuff.puff(DUST, at, way, 0.9 + 0.5 * random(), [across, across * 2.8], SPRAY, 0.34, -0.3);
  }

  dispose(): void {
    if (this.stuff) {
      this.services?.render.remove(this.stuff.mesh);
      this.stuff.dispose();
    }
    this.stuff = null;
    this.services = null;
  }
}
