import type { Vec3 } from '../contracts';

/**
 * A hollow in the open sea that is full of air. Water that turns stands like this in a bucket: the
 * surface is lowest in the middle and gets steeper all the way out. So it is still one surface, and
 * anybody can ask how high it stands over a point.
 *
 * `seaWell` in `src/rendering/sea-light.ts` is the same shape for the graphics card.
 */
export class Well {
  x = 0;
  z = 0;
  /** How wide it opens. The square of its radius grows by this with every metre over its foot. */
  wide = 0;
  /** Metres from the level of the sea down to its foot, which may well be under the bed. 0 is shut. */
  foot = 0;

  get open(): boolean {
    return this.foot > 0 && this.wide > 0;
  }

  /** Where the surface of the sea stands over this point, seen from its usual level. */
  level(x: number, z: number): number {
    if (!this.open) return 0;
    const [dx, dz] = [x - this.x, z - this.z];
    return Math.min(0, (dx * dx + dz * dz) / this.wide - this.foot);
  }

  /** Metres from the middle to the water, at this height. */
  radius(y: number): number {
    return Math.sqrt(Math.max(0, this.wide * (Math.min(0, y) + this.foot)));
  }

  /** Whether there is air at a point that the sea would be over. */
  holds([x, y, z]: Vec3): boolean {
    return y < 0 && this.open && y >= this.level(x, z);
  }

  /** So wide on a bed this deep, and so wide at the top. */
  shape(deep: number, below: number, above: number): void {
    this.wide = Math.max(0.01, (above * above - below * below) / Math.max(1, deep));
    this.foot = deep + (below * below) / this.wide;
  }

  shut(): void {
    this.wide = this.foot = 0;
  }
}
