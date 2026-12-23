import type { SampleHerd } from '../contracts';
import type { LivingLand } from './living-land';
import type { LivingSea } from './living-sea';

/** How far off a bed is still thought about, in metres past its edge. */
const NEAR = 6;

/** The animals that can be sampled, by habit. Where each one is belongs to the wildlife. */
export function sampledHerds(
  sea: LivingSea,
  land: LivingLand,
): Partial<Record<string, SampleHerd>> {
  return {
    *furls([x, , z]) {
      for (const [i, bed] of sea.beds.entries()) {
        // The list has gaps until each bed has ground to stand on.
        const { middle, radius, each } = (bed as typeof bed | undefined) ?? noBed;
        if (Math.hypot(middle[0] - x, middle[2] - z) > radius + NEAR) continue;
        for (const [n, one] of each.entries())
          yield {
            id: i * 100 + n,
            at: one.at,
            lift: 0.35 * one.size * Math.max(0.4, one.out),
            willing: one.out > 0.4,
            after: () => {
              one.shy = 6;
            },
          };
      }
    },
    *comes_to_light() {
      for (const [id, one] of sea.wicks.entries())
        if (one.mood !== 'away')
          yield {
            id,
            at: one.rover.position,
            lift: 0,
            willing: one.mood === 'drawn',
            during: () => {
              one.still = 0.4;
            },
          };
    },
    *comes_with_rain() {
      for (const [i, { each }] of land.patches.entries())
        for (const [n, { walker, out }] of (each ?? []).entries())
          // Shut, it is a stone like any other, and nothing should say otherwise.
          if (out > 0.2)
            yield { id: i * 100 + n, at: walker.position, lift: 0.14, willing: out > 0.5 };
    },
    *drifts() {
      for (const [id, { position, size }] of land.bells.entries())
        if (size > 0.3) yield { id, at: position, lift: 0, willing: size > 0.9 };
    },
  };
}
const noBed = { middle: [0, 0, 0], radius: 0, each: [] } as const;
