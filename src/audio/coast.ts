import type { Vec3, WorldService } from '../contracts';
import type { Library } from './library';
import { Strand } from './strand';

// Sample the actual banks, not the rectangular bounds used by the renderer.
// Precompute a small radial stencil once. Closer water contributes more.
const probes = [4, 12, 24].flatMap((radius) =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    return [radius * Math.cos(angle), radius * Math.sin(angle), 4 / radius] as const;
  }),
);

// A straight shoreline covers half the stencil. Cap concave banks at the
// same level as open water at that elevation.
const bankWeight = probes.reduce((sum, probe) => sum + probe[2], 0) / 2;

export function shoreLevel(
  world: Pick<WorldService, 'sampleWater'>,
  position: Vec3,
  probe: [number, number, number],
): number {
  const [x, y, z] = position;
  const surface = world.sampleWater(position).surfaceY;
  if (surface !== null) return Math.max(0, 1 - Math.abs(y - surface) / 24);
  let level = 0;
  let ceiling = 0;
  for (const [dx, dz, weight] of probes) {
    probe[0] = x + dx;
    probe[1] = y;
    probe[2] = z + dz;
    const height = world.sampleWater(probe).surfaceY;
    if (height === null) continue;
    const proximity = Math.max(0, 1 - Math.abs(y - height) / 24);
    ceiling = Math.max(ceiling, proximity);
    level += weight * proximity;
  }
  return Math.min(ceiling, level / bankWeight);
}

/**
 * How much of the wind finds somebody. It blows hardest on high open ground, and hardly at all in a
 * gully, under a ledge or down in a cave. `open` is how much of the sky the ground there can see.
 */
export function windExposure([, y]: Vec3, depth: number, open: number) {
  if (depth > 0) return 0;
  const high = Math.max(0, Math.min(1, (y - 9) / 21));
  const swept = Math.max(0, Math.min(1, (open - 0.62) / 0.34));
  return swept * high;
}

type Layer = 'air' | 'surf' | 'deep';

export function layerVolume(key: Layer, shore: number, depth: number): number {
  const immersion = Math.min(1, depth / 12);
  switch (key) {
    case 'air':
      return depth > 0 ? 0 : 0.21 - 0.12 * shore;
    case 'surf':
      return depth > 0 ? 0.17 - 0.13 * immersion : 0.32 * shore;
    case 'deep':
      return depth > 0 ? 0.21 + 0.12 * immersion : 0;
  }
}

/** Brings each recording to where the others are. */
const LOUD = { air: 0.62, gale: 0.21, surf: 0.46, deep: 1.9, abyss: 0.3 } as const;

/** What is heard all along the coast: wind, a gale on high ground, surf, and the deep under water. */
export class Coast {
  private readonly strands: Readonly<Record<Layer | 'gale', Strand>>;
  private readonly probe: [number, number, number] = [0, 0, 0];
  private onBank = false;
  private inTrench = false;

  constructor(
    ctx: AudioContext,
    output: AudioNode,
    library: Library,
    private readonly caption: (text: string) => void,
  ) {
    const strand = (name: string, wide: number) =>
      new Strand(ctx, library, `world/${name}-1`, output, { wide });
    this.strands = {
      air: strand('wind-light', 0.8),
      gale: strand('wind-strong', 0.8),
      surf: strand('surf', 0.8),
      deep: strand('sea-deep', 0.7),
    };
  }

  /** Call a few times a second. */
  sample(
    world: Pick<WorldService, 'sampleWater'>,
    position: Vec3,
    depth: number,
    exposure: number,
    indoors = false,
  ) {
    const shore = depth > 0 ? 1 : shoreLevel(world, position, this.probe);
    const abyss = Math.max(0, Math.min(1, (depth - 28) / 56));
    if (!this.onBank && !indoors && depth === 0 && shore > 0.36) {
      this.caption('Waves break nearby.');
      this.onBank = true;
    } else if (shore < 0.15) this.onBank = false;
    if (!this.inTrench && abyss > 0.3) {
      this.caption('The rumble slows and swells.');
      this.inTrench = true;
    } else if (abyss < 0.15) this.inTrench = false;
    // Walls stop most of the wind and the surf, and little of what comes up through the ground.
    const walls = indoors ? 0.3 : 1;
    const seconds = depth > 0 ? 0.14 : 0.32;
    const { air, gale, surf, deep } = this.strands;
    const level = (key: Layer) => layerVolume(key, shore, depth);
    air.set(LOUD.air * level('air') * walls, seconds);
    gale.set(depth > 0 ? 0 : LOUD.gale * exposure * walls, 0.65, 0.95 + 0.12 * exposure);
    surf.set(LOUD.surf * level('surf') * (1 - 0.85 * abyss) * walls, seconds);
    deep.set(LOUD.deep * level('deep') + LOUD.abyss * abyss, seconds, 1 - 0.34 * abyss);
  }

  stop() {
    for (const strand of Object.values(this.strands)) strand.stop();
  }
}
