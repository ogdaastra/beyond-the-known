import type { GameServices, Vec3 } from '../contracts';
import { spin } from './habitat-shapes';
import type { Ground, KeepOut } from './habitats';

const LANES = [-0.92, -0.46, 0, 0.46, 0.92];
const LEVELS = [-0.8, -0.1, 0.7];

/** What the builder can find out about the real world where it is aimed. */
export function habitatGround({
  world,
  physics,
  content,
}: Pick<GameServices, 'world' | 'physics' | 'content'>): Ground {
  const sites = new Map(
    (content.bundle.deposits ?? []).map((deposit) => [
      deposit.id,
      deposit.deprecated ? [] : deposit.sites.map(([x, z]) => [x, z] as const),
    ]),
  );
  return {
    heightAt: (x, z, below) => world.heightAt(x, z, below),
    depthAt(position) {
      const water = world.sampleWater(position, true);
      return water.around ?? water.depth;
    },
    blocked([x, y, z], [hx, hy, hz], angle, clears = false) {
      const solid = clears ? 'built' : 'static';
      // The physics service answers rays, so the box is swept with a coarse net of them.
      // The lowest of them skims the floor, where a slope is allowed for on its own.
      const hit = (
        from: Vec3,
        along: readonly [number, number, number],
        length: number,
        low: boolean,
      ) => physics.raycast(from, along, length, low ? [solid] : [solid, 'terrain']) !== null;
      for (const [reach, side, turn] of [
        [hx, hz, 0],
        [hz, hx, Math.PI / 2],
      ] as const) {
        const [dx, dz] = spin(1, 0, angle + turn);
        const [sx, sz] = spin(0, 1, angle + turn);
        for (const lane of LANES)
          for (const level of LEVELS) {
            const across = lane * side;
            const from: Vec3 = [
              x - dx * reach + sx * across,
              y + level * hy,
              z - dz * reach + sz * across,
            ];
            if (hit(from, [dx, 0, dz], reach * 2, level < -0.5)) return true;
          }
      }
      return false;
    },
    sites: (deposit) => sites.get(deposit) ?? [],
  };
}

/** Places that a habitat must leave open: finds, wreckage, gathering sites and ways through. */
export function keepOpen(
  content: GameServices['content']['bundle'],
  others: readonly KeepOut[] = [],
): KeepOut[] {
  return [
    ...others,
    ...content.discoveries.flatMap(({ location, deprecated }) => {
      if (!location || deprecated) return [];
      const [x, y, z] = location.position;
      return [{ at: [x, z] as const, y, radius: 2.6 }];
    }),
    ...(content.salvage ?? []).map(({ at, below }) => ({
      at,
      ...(below !== undefined && { y: below }),
      radius: 3.4,
      reason: 'The equipment sled is in the way.',
    })),
    ...(content.fragments ?? []).flatMap(({ pieces, deprecated }) =>
      deprecated
        ? []
        : pieces.map(({ at: [x, y, z], model }) => ({
            at: [x, z] as const,
            y,
            radius: /^horizon/.test(model) ? 4.4 : /^(manta|strider|atlas)/.test(model) ? 2 : 1.2,
            reason: 'Broken equipment is in the way.',
          })),
    ),
    ...(content.deposits ?? []).flatMap(({ sites, deprecated }) =>
      deprecated
        ? []
        : sites.map(([x, z, , below]) => ({
            at: [x, z] as const,
            ...(below !== undefined && { y: below }),
            radius: 0.7,
            reason: 'That would bury a gathering site.',
            under: true,
          })),
    ),
  ];
}
