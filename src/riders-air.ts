import { Vector3 } from 'three';
import type { Running } from './audio/brook-voice';
import { SYSTEM_ORDER, type GameServices, type GameSystem, type Mount } from './contracts';
import { Bubbles } from './expedition/bubbles';

const { exp, floor, hypot, max, min, random } = Math;

/** Metres to an animal that lets out air within which that is drawn, and within which it is heard. */
const SEEN = 30;
const HEARD = 15;
/** Bubbles a second out of one hole while it breathes out, and how many there may be altogether. */
const EACH = 13;
const MOST = 460;
const FEWER = 0.3;
/** Metres behind its nose from one breath to the next, along its back, and radians of its stroke for one. */
const WAVE = 7.5;
const SLOW = 0.5;

/** How hard a hole that far back breathes out, from 0 to 1. The breath runs down its back from the head. */
export function breathing(beat: number, z: number): number {
  const turn = beat * SLOW + (z / WAVE) * Math.PI;
  const t = turn / (2 * Math.PI);
  const at = t - floor(t);
  // Out in a rush, and then only a trickle.
  return 0.09 + 0.91 * exp(-(((at - 0.16) / 0.13) ** 2));
}

/** The air that some of the very large animals let out of holes in their back. Whoever rides one lives on it. */
export class RidersAir implements GameSystem {
  readonly id = 'riders-air';
  /** Once the animal and whoever holds on to it are where they are in this frame. */
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private bubbles: Bubbles | null = null;
  private readonly due: number[] = [];
  private readonly at = new Vector3();
  private readonly push = new Vector3();
  private readonly hole: [number, number, number] = [0, 0, 0];
  private readonly from: [number, number, number] = [0, 0, 0];
  private level = 0;

  constructor(
    private readonly mounts: () => readonly Mount[],
    private readonly still: () => boolean,
  ) {}

  /** How it sounds from here, under water, as `BrookVoice` takes it. */
  readonly heard = (): Running => ({ level: this.level, from: this.from, rush: 0 });

  init(services: GameServices): void {
    this.services = services;
    this.bubbles = new Bubbles(services.render, MOST, 'riders-air');
  }

  update(dt: number): void {
    const { services, bubbles, at, push, hole, from, due } = this;
    if (!services || !bubbles || services.clock.paused) return;
    this.level = 0;
    const { position: eye } = services.render.camera;
    const one = this.mounts().find(({ air, far }) => air && far < SEEN);
    const water = services.world.sampleWater([eye.x, eye.y, eye.z]);
    const surface = water.surfaceY ?? Infinity;
    if (one?.air) {
      let [loud, nearest] = [0, Infinity];
      from.fill(0);
      one.air.forEach(([x, y, z], i) => {
        one.place(x, y, z, hole);
        if (hole[1] > surface - 0.1) return;
        const hard = breathing(one.beat, z);
        const off = hypot(hole[0] - eye.x, hole[1] - eye.y, hole[2] - eye.z);
        const near = hard * max(0, 1 - off / HEARD) ** 2;
        nearest = min(nearest, off);
        loud = max(loud, near);
        for (const [k, v] of [eye.x, eye.y, eye.z].entries())
          from[k as 0 | 1 | 2] += ((hole[k as 0 | 1 | 2] - v) / max(4, off)) * near;
        due[i] = min(4, (due[i] ?? 0) + dt * EACH * hard * (this.still() ? FEWER : 1));
        while ((due[i] ?? 0) >= 1) {
          due[i] = (due[i] ?? 1) - 1;
          const [a, b] = [random() - 0.5, random() - 0.5];
          at.set(hole[0] + 0.13 * a, hole[1] - 0.03, hole[2] + 0.13 * b);
          push.set(0.7 * a, 0.5 + 1.1 * hard * random(), 0.7 * b);
          bubbles.add(at, push, 0.005 + random() ** 2.6 * 0.045 * (0.4 + hard), 2 + 2.2 * random());
        }
      });
      if (nearest < HEARD && water.submerged) this.level = 0.85 * loud;
      const long = hypot(...from);
      if (long > 1) for (const k of [0, 1, 2] as const) from[k] /= long;
    }
    bubbles.update(dt, surface);
  }

  dispose(): void {
    this.bubbles?.dispose();
    this.bubbles = this.services = null;
  }
}
