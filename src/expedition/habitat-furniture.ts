import { BufferGeometry, Float32BufferAttribute } from 'three';

/** What stands and shines on the furniture of a home, and moves or grows there. */

/** Where salad grows: two trays, five plants in each. */
export const greensAt = Array.from({ length: 10 }, (_, i) => ({
  at: [-0.06 + (i % 2) * 0.1, i < 5 ? 0.62 : 1.32, -0.58 + (i % 5) * 0.29] as const,
  turn: i * 2.1,
  size: 0.8 + ((i * 5) % 4) * 0.1,
}));

/** The dish on a laboratory, and where whatever is being tried hangs over it. */
export const dishAt = [0.08, 0.98, 0.4] as const;
export const trialAt = [0.08, 1.2, 0.4] as const;

/** Light that stands up out of something: brightest at its foot, and gone at the top. */
function pillar(foot: number, top: number, high: number, level: number): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const steps = 24;
  const put = (step: number, up: boolean, inner: number) => {
    const angle = (step / steps) * Math.PI * 2;
    const r = (up ? top : foot) * inner;
    const l = up ? 0 : level;
    positions.push(Math.cos(angle) * r, up ? high : 0, Math.sin(angle) * r);
    colours.push(l, l, l);
  };
  for (const inner of [1, 0.55])
    for (let i = 0; i < steps; i++) {
      put(i, false, inner);
      put(i + 1, false, inner);
      put(i + 1, true, inner);
      put(i, false, inner);
      put(i + 1, true, inner);
      put(i, true, inner);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}
/** Over the dish of a laboratory. */
export const shaft = () => pillar(0.07, 0.12, 0.46, 0.13);
/** Over a hologram table. */
export const holoLight = () => pillar(0.06, 0.4, 0.5, 0.075);

/** The middle of whatever is on show in a display case. */
export const showAt = [-0.02, 1.32, 0] as const;

/** Light on the floor around a lamp, fading to nothing at its edge. */
export function lampPool(): BufferGeometry {
  const positions: number[] = [];
  const colours: number[] = [];
  const steps = 24;
  const rings = [0, 0.35, 0.8, 1.35];
  const level = [0.3, 0.22, 0.08, 0];
  const put = (ring: number, step: number) => {
    const angle = (step / steps) * Math.PI * 2;
    const r = rings[ring] ?? 0;
    const l = level[ring] ?? 0;
    positions.push(Math.cos(angle) * r, 0, Math.sin(angle) * r);
    colours.push(l, l, l);
  };
  for (let ring = 0; ring < rings.length - 1; ring++)
    for (let i = 0; i < steps; i++) {
      put(ring, i);
      put(ring + 1, i + 1);
      put(ring + 1, i);
      put(ring, i);
      put(ring, i + 1);
      put(ring + 1, i + 1);
    }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  return geometry;
}
