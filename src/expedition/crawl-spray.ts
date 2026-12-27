import { Vector3 } from 'three';
import { SYSTEM_ORDER, type GameServices, type GameSystem } from '../contracts';
import { Commotion, DROP, DUST } from './commotion';

const WATER = 0xe6f3f4;
const FOAM = 0xeaf5f5;
const GRAVITY = 9.8;
/** Metres from the eye to where a hand goes in: out to its side, and ahead. */
const [ASIDE, AHEAD] = [0.14, 0.74];

/** What their hands do. */
export interface Strokes {
  readonly pulls: number;
  /** The arm that went in last in a front crawl: -1 is the left one, and 0 is both at once. */
  readonly arm: number;
  readonly crawl: number;
}

/** The little water that each hand throws up where it goes in, in a front crawl. */
export class CrawlSpray implements GameSystem {
  readonly id = 'crawl-spray';
  readonly order = SYSTEM_ORDER.ui;
  private readonly stuff = new Commotion('crawl-spray');
  private readonly at = new Vector3();
  private readonly way = new Vector3();
  private seen = 0;
  private services: GameServices | null = null;

  constructor(
    private readonly strokes: () => Strokes,
    private readonly daylight: () => number,
    private readonly still: () => boolean,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    services.render.add(this.stuff.mesh, 'effects');
  }

  update(dt: number): void {
    const { services, stuff } = this;
    if (!services) return;
    const { pulls, arm, crawl } = this.strokes();
    if (pulls !== this.seen) {
      this.seen = pulls;
      if (arm && crawl > 0.5 && !this.still()) this.enter(services, arm);
    }
    stuff.update(dt, this.daylight(), false);
  }

  private enter({ render, world }: GameServices, arm: number): void {
    const { stuff, at, way } = this;
    const { position, rotation } = render.camera;
    const { x, y, z } = position;
    const [sin, cos] = [Math.sin(rotation.y), Math.cos(rotation.y)];
    const [px, pz] = [x + arm * ASIDE * cos - AHEAD * sin, z - arm * ASIDE * sin - AHEAD * cos];
    const { surfaceY } = world.sampleWater([px, y - 1, pz]);
    // A wave stands over them, and nobody sees what their hands do up there.
    if (surfaceY === null || surfaceY > y) return;
    const loose = (n: number) => (Math.random() - 0.5) * n;
    for (let i = 0; i < 16; i++) {
      at.set(px + loose(0.14), surfaceY + 0.01, pz + loose(0.14));
      const [out, on] = [arm * (0.15 + Math.random() * 0.7), 0.5 + Math.random() * 1.5];
      way.set(out * cos - on * sin, 0.5 + Math.random() * 1.3, -out * sin - on * cos);
      const size = 0.006 + Math.random() ** 3 * 0.016;
      stuff.puff(DROP, at, way, (2 * way.y) / GRAVITY, [size, size], WATER, 0.75, GRAVITY);
    }
    at.set(px, surfaceY + 0.02, pz);
    stuff.puff(DUST, at, way.set(0, 0, 0), 0.9, [0.16, 0.5], FOAM, 0.3);
  }

  dispose(): void {
    this.services?.render.remove(this.stuff.mesh);
    this.stuff.dispose();
    this.services = null;
  }
}
