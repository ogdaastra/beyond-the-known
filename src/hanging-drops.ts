import type { Vec3 } from './contracts';
import type { Well } from './core';
import { DROPS, type WellLook } from './rendering/well-wall';
import { uneven } from './core/uneven';

const { cos, exp, hypot, max, min, PI, random, sin, sqrt } = Math;

interface Drop {
  readonly at: [number, number, number];
  readonly speed: [number, number, number];
  /** Half of its width, now and once it has gathered. */
  size: number;
  readonly full: number;
  readonly own: number;
}

/** Metres from somebody's eyes at which they walk right into one, on top of its own size. */
const REACH = 0.34;
/** Metres from the wall in which nothing hangs. */
const [CLEAR, ABOVE] = [2.2, 0.35];

/**
 * Drops that stay behind in the air where the sea has just been. They hang there as if somebody had
 * told them to wait. Whoever walks into one bursts it, and once the beat is back all of them fall.
 */
export class HangingDrops {
  private readonly all: Drop[] = [];
  /** Those that burst since anybody asked: where, how large, and whether it was over a face. */
  readonly burst: { readonly at: Vec3; readonly size: number; readonly face: boolean }[] = [];
  private falls = false;
  private next = 0;

  get count(): number {
    return this.all.length;
  }

  clear(): void {
    this.all.length = 0;
    this.falls = false;
  }

  /** All of them jump, and then nothing holds them any longer. */
  fall(): void {
    if (this.falls) return;
    this.falls = true;
    for (const { speed } of this.all) speed[1] = 1.5 + 0.8 * random();
  }

  private hang(well: Well, bed: (x: number, z: number) => number | null, wide: number): void {
    const turn = random() * 2 * PI;
    const far = sqrt(random()) * max(0, wide - CLEAR);
    const [x, z] = [well.x + far * cos(turn), well.z + far * sin(turn)];
    const floor = bed(x, z);
    if (floor === null) return;
    // Most are small, a few are as wide as a head, and now and then there is one to walk round.
    const lot = random();
    const full =
      lot < 0.72
        ? 0.018 + 0.05 * random()
        : lot < 0.95
          ? 0.08 + 0.13 * random()
          : 0.26 + 0.2 * random();
    const y = floor + ABOVE + full + random() ** 1.5 * min(9, -floor * 0.55);
    if (!well.holds([x, y, z])) return;
    this.all.push({ at: [x, y, z], speed: [0, 0, 0], size: 0.002, full, own: random() * 100 });
  }

  update(
    dt: number,
    {
      well,
      wide,
      time,
      ring,
    }: { readonly well: Well; readonly wide: number; readonly time: number; readonly ring: number },
    eye: Vec3,
    bed: (x: number, z: number) => number | null,
    look: Pick<WellLook, 'drops'> & { hanging: number; quiver: number },
  ): void {
    const { all } = this;
    if (!this.falls && wide > 7) {
      this.next -= dt;
      const wanted = min(DROPS, 0.24 * wide * wide);
      for (let i = 0; i < 4 && this.next <= 0 && all.length < wanted; i++)
        this.hang(well, bed, wide);
      if (this.next <= 0) this.next = 0.05;
    }
    for (let i = all.length - 1; i >= 0; i--) {
      const drop = all[i];
      if (!drop) continue;
      const { at, speed, own } = drop;
      drop.size += (drop.full - drop.size) * (1 - exp(-1.1 * dt));
      if (this.falls) speed[1] -= 9.81 * dt;
      else {
        speed[0] += (0.05 * uneven(time * 0.31 + own) - speed[0]) * dt;
        speed[1] += (0.07 * uneven(time * 0.52 + own * 2) - speed[1]) * dt;
        speed[2] += (0.05 * cos(time * 0.27 + own) - speed[2]) * dt;
      }
      for (const k of [0, 1, 2] as const) at[k] += speed[k] * dt;
      const off = hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]);
      const met = off < drop.size + REACH;
      const landed = this.falls && at[1] < (bed(at[0], at[2]) ?? -1e3) + drop.size * 0.4;
      if (met || landed) this.burst.push({ at: [...at], size: drop.size, face: met });
      if (met || landed || !well.holds(at)) all.splice(i, 1);
    }
    look.hanging = all.length;
    look.quiver = ring;
    all.forEach(({ at, size }, i) => {
      look.drops.set(at, 4 * i);
      look.drops[4 * i + 3] = size;
    });
  }
}
