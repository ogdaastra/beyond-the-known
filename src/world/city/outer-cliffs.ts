import type { Vec2, Vec3 } from '../../contracts';
import { Mason, type CityServices } from './mason';

const roll = (n: number) => {
  const v = Math.sin(n * 91.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Edges of the surveyed ground that can be seen from the city, and which way is out to sea. */
const edges: readonly { readonly from: Vec2; readonly to: Vec2; readonly out: Vec2 }[] = [
  { from: [127.9, -128], to: [127.9, -0.1], out: [1, 0] },
  { from: [-128, 127.9], to: [127.9, 127.9], out: [0, 1] },
  { from: [128.1, 128.1], to: [128.1, 255.9], out: [-1, 0] },
];

/** The outer faces of the land: rough cliffs down to the sea where the ground was cut short. */
export function buildOuterCliffs(services: CityServices): () => void {
  const m = new Mason();
  const tones = [0x5b5468, 0x6d6272, 0x4a4560, 0x7a6a70];
  for (const { from, to, out } of edges) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.round(length / 4);
    const top = (t: number) =>
      services.world.heightAt(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t) ??
      -12;
    // Heights of the shelves in the face, as a fraction of the way down to the sea bed.
    const shelves = [0, 0.16, 0.4, 0.66, 1];
    const point = (i: number, k: number): Vec3 => {
      const t = i / count;
      const crown = top(t);
      const down = shelves[k] ?? 0;
      const jut = k === 0 ? 0 : 0.8 + 2.2 * down + 1.7 * roll(i * 3.1 + k * 17.3 + from[0]);
      const y =
        k === 0
          ? crown
          : crown +
            (-16 - crown) * Math.max(0, Math.min(1, down + 0.09 * (roll(i * 7.7 + k * 5.1) - 0.5)));
      return [
        from[0] + (to[0] - from[0]) * t + out[0] * jut,
        y,
        from[1] + (to[1] - from[1]) * t + out[1] * jut,
      ];
    };
    for (let i = 0; i < count; i++)
      for (let k = 1; k < shelves.length; k++) {
        const quad = [point(i, k - 1), point(i + 1, k - 1), point(i + 1, k), point(i, k)];
        const [a] = quad;
        if (!a || a[1] < -13) continue;
        const inner: Vec3 = [a[0] - out[0] * 40, a[1], a[2] - out[1] * 40];
        const colour = tones[Math.floor(roll(i * 1.7 + k * 9.1) * tones.length)] ?? 0x5b5468;
        // Two triangles each, so that every facet is flat.
        const [p, q, r, s] = quad;
        if (!p || !q || !r || !s) continue;
        const light = 0.98 - 0.1 * k;
        m.outward([p, q, r], inner, colour, light);
        m.outward([p, r, s], inner, colour, light * 0.95);
      }
  }
  return m.build('outer-cliffs', services);
}
