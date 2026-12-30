import { Color } from 'three';
import {
  audioCueId,
  SYSTEM_ORDER,
  type AudioCueId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { Pane } from '../core/panes';
import { CeilingSand } from './ceiling-sand';
import type { OnGlass } from './felt-glass';

const { abs, cos, hypot, max, min, PI, random, sin } = Math;

/** Metres from which a roar shakes a home as hard as anything does, and from which it no longer does. */
const [HERE, THERE] = [14, 95];
/** Under this only the nearest window minds, and no sand comes down. */
const SLIGHT = 0.3;
/** Seconds until the same home can be shaken again. One roar can be made of several. */
const REST = 5;
/** Metres in a second that a roar goes through the sea, and the wall takes this long to answer. */
const SPEED = 1500;
const ANSWER = 0.22;
/** Windows that are heard, and how far apart in seconds. */
const PANES = 3;
const APART = 0.17;
/** How far from whoever stands there sand comes down, in metres. */
const [CLOSE, FAR] = [0.8, 2.3];
/** Seconds until somebody is told again what it is that they hear. */
const LONG = 240;

export interface House {
  shaken(): { readonly panes: readonly Pane[]; readonly light: Color } | null;
  wall(from: Vec3, way: Vec3, metres: number): OnGlass | null;
}

/** How hard a roar from so far away shakes a home, from 0 to 1. */
export function shakes(metres: number): number {
  const t = max(0, min(1, (THERE - metres) / (THERE - HERE)));
  return t * t * (3 - 2 * t);
}

/** The windows that buzz, loudest first: those that face it, and then those beside whoever listens. */
export function buzzing(
  panes: readonly Pane[],
  from: Vec3,
  ear: Vec3,
): readonly { readonly pane: Pane; readonly force: number }[] {
  return panes
    .map((pane) => {
      const [dx, dz] = [from[0] - pane.at[0], from[2] - pane.at[2]];
      const facing = (dx * pane.out[0] + dz * pane.out[1]) / max(0.1, hypot(dx, dz));
      const near = hypot(pane.at[0] - ear[0], pane.at[1] - ear[1], pane.at[2] - ear[2]);
      return { pane, force: (0.7 + 0.3 * facing) / (1 + near / 9) };
    })
    .sort((a, b) => b.force - a.force)
    .slice(0, PANES);
}

/** A roar outside goes through the walls: the windows buzz, and sand runs out of the ceiling. */
export class Shudder implements GameSystem {
  readonly id = 'shudder';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private readonly sand = new CeilingSand();
  private services: GameServices | null = null;
  private light = new Color(1, 1, 1);
  private rest = 0;
  private told = { pane_buzz: -LONG, ceiling_sand: -LONG };
  private readonly due: { wait: number; readonly run: () => void }[] = [];
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly house: House,
    private readonly roars: (cue: AudioCueId) => boolean,
    private readonly still: () => boolean,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus, render } = services;
    render.add(this.sand.root, 'world');
    this.off.push(
      bus.on('audio:cue', ({ cue, position }) => {
        if (position && this.roars(cue)) this.roar(position);
      }),
      bus.on('save:loaded', () => {
        this.sand.clear();
        this.due.length = this.rest = 0;
      }),
    );
  }

  private roar(from: Vec3): void {
    const { services } = this;
    if (!services || this.rest > 0) return;
    const ear = services.render.camera.position.toArray();
    const metres = hypot(from[0] - ear[0], from[1] - ear[1], from[2] - ear[2]);
    const hard = shakes(metres);
    if (hard < 0.04) return;
    const shaken = this.house.shaken();
    if (!shaken) return;
    this.rest = REST;
    this.light = shaken.light;
    const begins = ANSWER + metres / SPEED;
    const panes = buzzing(shaken.panes, from, ear).slice(0, hard < SLIGHT ? 1 : PANES);
    for (const [i, { pane, force }] of panes.entries())
      this.later(begins + i * APART, () => {
        this.sound('pane_buzz', pane.at, (0.25 + 0.75 * hard) * force);
      });
    if (hard < SLIGHT) return;
    this.sift(hard, begins + 0.35);
  }

  /** Something has hit the home that they are in. Sand comes out of its ceiling after so many seconds. */
  hit(hard: number): void {
    const shaken = this.house.shaken();
    if (!shaken) return;
    this.light = shaken.light;
    this.sift(hard, 0.05);
  }

  private sift(hard: number, begins: number): void {
    const seams = hard > 0.75 ? 4 : hard > 0.5 ? 3 : 2;
    const turn = random() * 2 * PI;
    for (let i = 0; i < seams; i++)
      // One look up and one down for each, and not all of them in the same frame.
      this.later(begins + 0.4 * i, () => {
        this.crack(turn + (i * 2 * PI) / seams + 0.7 * (random() - 0.5), hard, i === 0);
      });
  }

  /** Finds a place in the ceiling near them, and what is under it. */
  private crack(way: number, hard: number, heard: boolean): void {
    const { services } = this;
    if (!services) return;
    const { x, y, z } = services.render.camera.position;
    const out = CLOSE + (FAR - CLOSE) * random();
    const to: Vec3 = [cos(way), 0, sin(way)];
    // Nothing comes down behind a wall.
    const wall = this.house.wall([x, y, z], to, out + 0.3);
    const reach = wall ? wall.distance - 0.3 : out;
    if (reach < CLOSE / 2) return;
    const under: Vec3 = [x + to[0] * reach, y, z + to[2] * reach];
    const over = this.house.wall(under, [0, 1, 0], 4);
    const floor = this.house.wall(under, [0, -1, 0], 6);
    // There may be glass overhead, which holds no sand.
    if (!over || !floor || abs(floor.normal[1]) < 0.6) return;
    const at: Vec3 = [under[0], over.point[1] - 0.004, under[2]];
    const long = 1.6 + 2.2 * hard + random();
    if (!this.still()) this.sand.run({ at, floor: floor.point[1], runs: 60 + 70 * hard, long });
    if (heard) this.sound('ceiling_sand', at, 0.45 + 0.55 * hard);
  }

  private later(wait: number, run: () => void): void {
    this.due.push({ wait, run });
  }

  private sound(name: 'pane_buzz' | 'ceiling_sand', position: Vec3, volume: number): void {
    const { services } = this;
    if (!services) return;
    const now = services.clock.elapsed;
    const known = now - this.told[name] < LONG;
    this.told[name] = now;
    services.audio.play(audioCueId(known ? `${name}_on` : name), { position, volume });
  }

  update(dt: number): void {
    if (!this.services || this.services.clock.paused || dt <= 0) return;
    this.rest = max(0, this.rest - dt);
    for (const each of [...this.due]) {
      each.wait -= dt;
      if (each.wait > 0) continue;
      this.due.splice(this.due.indexOf(each), 1);
      each.run();
    }
    this.sand.update(dt, this.light);
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.services?.render.remove(this.sand.root);
    this.sand.dispose();
    this.services = null;
  }
}
