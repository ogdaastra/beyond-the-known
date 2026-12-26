import { Vector3, type Quaternion } from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { Commotion, DROP, DUST } from './commotion';

/** Where the water runs off: along the back of both wings, off their tips and from the keel. */
const EDGES: readonly Vec3[] = [
  [-2.1, 0.12, 1.1],
  [-1.5, 0, 1.25],
  [1.5, 0, 1.25],
  [2.1, 0.12, 1.1],
  [-2.4, 0.28, 0.8],
  [2.4, 0.28, 0.8],
  [0, -0.6, 1.2],
  [0, -0.3, 2.2],
];
const WATER = 0xe6f3f4;
/** Against a bright sky it is darker than the sky. */
const RUNNING = 0xa9c6cc;
const FOAM = 0xeaf5f5;
const GRAVITY = 9.8;
/** Drops a second off a hull that has just come out, and seconds until it has shed most of them. */
const [RUNS, DRIES] = [420, 0.95];

/** The water that a hull takes along when it breaks out of the sea, and what it throws up again. */
export class MantaSplash {
  private readonly stuff = new Commotion('manta-splash');
  private readonly at = new Vector3();
  private readonly way = new Vector3();
  private owed = 0;

  constructor(private readonly render: Pick<GameServices['render'], 'add' | 'remove'>) {
    render.add(this.stuff.mesh, 'effects');
  }

  /**
   * Through the surface at this height, on the way up or down. `hard` is from 0 to 1, and `move`
   * the hull's own speed in metres per second.
   */
  burst(place: Vector3, turn: Quaternion, move: Vec3, level: number, hard: number): void {
    const { stuff, at, way } = this;
    for (let i = Math.round(70 + 190 * hard); i > 0; i--) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const wide = 0.5 + Math.random() * 1.9;
      at.set(side * wide, 0, (Math.random() - 0.4) * 2.6)
        .applyQuaternion(turn)
        .add(place);
      at.y = level + 0.05;
      // The wings throw it out to both sides, highest close to the hull.
      const up = (1.4 + Math.random() * 4.4) * (0.45 + 1.1 * hard) * (1.25 - 0.25 * wide);
      way.set(side * (0.8 + Math.random() * 3.4) * (0.5 + 0.6 * hard), 0, 0).applyQuaternion(turn);
      way.set(way.x + move[0] * 0.35, Math.max(0.6, up), way.z + move[2] * 0.35);
      const size = 0.024 + Math.random() ** 3 * (0.075 + 0.05 * hard);
      stuff.puff(DROP, at, way, (2 * way.y) / GRAVITY, [size, size], WATER, 0.85, GRAVITY);
    }
    const rings = Math.round(16 + 20 * hard);
    for (let i = 0; i < rings; i++) {
      const round = ((i + Math.random()) / rings) * Math.PI * 2;
      // Some of it stands over the place as spray. The rest runs out over the water.
      const flies = i % 3 === 0;
      const speed = flies ? 0.8 : 1.6 + 1.8 * Math.random();
      at.set(place.x + Math.cos(round) * 1.7, level, place.z + Math.sin(round) * 1.3);
      at.y += flies ? 0.15 : 0.04;
      way.set(Math.cos(round) * speed, flies ? 1.6 + 4 * hard : 0.05, Math.sin(round) * speed);
      if (flies) way.set(way.x + move[0] * 0.25, way.y, way.z + move[2] * 0.25);
      const across = (flies ? 0.7 : 0.55) * (0.7 + 0.5 * Math.random()) * (0.75 + 0.9 * hard);
      const last = across * (flies ? 2.4 : 3);
      stuff.puff(
        DUST,
        at,
        way,
        flies ? 0.9 : 1.7,
        [across, last],
        FOAM,
        flies ? 0.5 + 0.15 * hard : 0.45,
        flies ? -0.6 : 0,
      );
    }
  }

  /** Water runs off a hull that has been out of it for so many seconds, and falls to the sea. */
  shed(dt: number, place: Vector3, turn: Quaternion, move: Vec3, level: number, out: number): void {
    const { stuff, at, way } = this;
    this.owed = Math.min(40, this.owed + dt * RUNS * Math.exp(-out / DRIES));
    for (; this.owed >= 1; this.owed--) {
      const [x, y, z] = EDGES[Math.floor(Math.random() * EDGES.length)] ?? [0, 0, 0];
      const loose = () => (Math.random() - 0.5) * 0.7;
      at.set(x + loose(), y, z + loose() * 0.5)
        .applyQuaternion(turn)
        .add(place);
      const high = at.y - level;
      if (high <= 0) continue;
      // The air holds it back at once, so it strings out behind.
      way.set(move[0] * 0.8 + loose(), move[1] * 0.7, move[2] * 0.8 + loose());
      const falls = (way.y + Math.sqrt(way.y * way.y + 2 * GRAVITY * high)) / GRAVITY;
      const size = 0.018 + Math.random() ** 2 * 0.045;
      stuff.puff(DROP, at, way, falls, [size, size], RUNNING, 0.85, GRAVITY);
    }
  }

  update(dt: number, daylight: number): void {
    this.stuff.update(dt, daylight, false);
  }

  dispose(): void {
    this.render.remove(this.stuff.mesh);
    this.stuff.dispose();
  }
}
