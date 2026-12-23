import { solidAt, topOf, type Columns } from './join';

/** Directions spread evenly over the whole sphere. */
const rays: readonly (readonly [number, number, number])[] = Array.from({ length: 72 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 72;
  const a = i * 2.399963;
  const r = Math.sqrt(1 - y * y);
  return [r * Math.cos(a), y, r * Math.sin(a)] as const;
});
const REACH = 46;

/** Light that comes back from this direction: 1 is open sky. */
function light(land: Columns, x: number, y: number, z: number, i: number): number {
  const [dx, dy, dz] = rays[i] ?? [0, 1, 0];
  let t = 0.7;
  while (t < REACH) {
    const px = x + dx * t,
      py = y + dy * t,
      pz = z + dz * t;
    if (solidAt(land, px, py, pz)) {
      // Lit ground gives some of it back, if it is far enough off to be in the light itself.
      const top = topOf(land, px, pz);
      const open = top !== null && py > top - 2;
      return open ? 0.28 * Math.min(1, t / 5) : 0.02;
    }
    t += 0.7 + t * 0.07;
  }
  return dy > -0.05 ? 1 : 0.28;
}

/** How much of the light that this side of a rock could get still reaches it. */
export function openTo(
  land: Columns,
  [x, y, z]: readonly [number, number, number],
  [nx, ny, nz]: readonly [number, number, number],
): number {
  const px = x + nx * 0.9,
    py = y + ny * 0.9 + 0.2,
    pz = z + nz * 0.9;
  let got = 0,
    could = 0;
  for (let i = 0; i < rays.length; i++) {
    const [dx, dy, dz] = rays[i] ?? [0, 1, 0];
    const facing = dx * nx + dy * ny + dz * nz;
    if (facing <= 0.05) continue;
    got += facing * light(land, px, py, pz, i);
    could += facing * (dy > -0.05 ? 1 : 0.28);
  }
  return Math.min(1, got / could);
}

/** The same for a point in the air, whichever way anything there is facing. */
export function openAir(land: Columns, x: number, y: number, z: number): number {
  let got = 0,
    could = 0;
  for (let i = 0; i < rays.length; i++) {
    const dy = rays[i]?.[1] ?? 0;
    if (dy < -0.1) continue;
    const weight = 0.35 + Math.max(0, dy);
    got += weight * light(land, x, y, z, i);
    could += weight;
  }
  return Math.min(1, got / could);
}
