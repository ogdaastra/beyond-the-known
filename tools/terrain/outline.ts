import type { Vec2 } from '../../src/contracts';
import { clamp } from './noise';

const { min, sqrt } = Math;

/** Metres from the edge of an outline, below zero inside it. */
export function outline(edge: readonly Vec2[], x: number, z: number): number {
  let least = Infinity;
  let within = false;
  let [ax, az] = edge[edge.length - 1] ?? [0, 0];
  for (const [bx, bz] of edge) {
    const dx = bx - ax,
      dz = bz - az;
    const px = x - ax,
      pz = z - az;
    const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz));
    const ox = px - t * dx,
      oz = pz - t * dz;
    least = min(least, ox * ox + oz * oz);
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * dx) within = !within;
    ax = bx;
    az = bz;
  }
  return within ? -sqrt(least) : sqrt(least);
}
