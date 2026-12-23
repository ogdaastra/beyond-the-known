import type { Vec3, WorldService } from '../contracts';

export interface CoastTracks {
  readonly air: string;
  readonly surf: string;
  readonly deep: string;
}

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

type Layer = keyof CoastTracks;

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

/** One set of phase-independent loops per active basin bed, on the existing ambience bus. */
export class Coast {
  private readonly pending = new AbortController();
  private readonly layers = new Map<Layer, { source: AudioBufferSourceNode; gain: GainNode }>();
  private readonly probe: [number, number, number] = [0, 0, 0];
  private onBank = false;
  private inTrench = false;
  private exposure = 0;
  private indoors = false;
  private abyss = 0;
  private shore = 0;
  private depth = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly output: GainNode,
    tracks: CoastTracks,
    private readonly caption: (text: string) => void,
  ) {
    for (const key of ['air', 'surf', 'deep'] as const) {
      void this.load(key, tracks[key]).catch(() => {
        // Each file is optional. The synthesised bed and gameplay cues remain available.
      });
    }
  }

  private async load(key: Layer, url: string) {
    const { signal } = this.pending;
    const response = await fetch(url, { signal });
    if (!response.ok) return;
    const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
    if (signal.aborted) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain);
    gain.connect(this.output);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    this.layers.set(key, { source, gain });
    source.start();
    this.mix(key);
  }

  sample(
    world: Pick<WorldService, 'sampleWater'>,
    position: Vec3,
    depth: number,
    exposure: number,
    indoors = false,
  ) {
    const shore = depth > 0 ? 1 : shoreLevel(world, position, this.probe);
    const abyss = Math.max(0, Math.min(1, (depth - 28) / 56));
    if (
      shore === this.shore &&
      depth === this.depth &&
      exposure === this.exposure &&
      indoors === this.indoors
    )
      return;
    if (!this.onBank && !indoors && depth === 0 && shore > 0.36) {
      this.caption('Waves break nearby.');
      this.onBank = true;
    } else if (shore < 0.15) this.onBank = false;
    if (!this.inTrench && abyss > 0.3) {
      this.caption('The rumble slows and swells.');
      this.inTrench = true;
    } else if (abyss < 0.15) this.inTrench = false;
    this.exposure = exposure;
    this.indoors = indoors;
    this.abyss = abyss;
    this.shore = shore;
    this.depth = depth;
    this.mix('air');
    this.mix('surf');
    this.mix('deep');
  }

  private mix(key: Layer) {
    const layer = this.layers.get(key);
    if (!layer) return;
    let level = layerVolume(key, this.shore, this.depth);
    let rate = 1;
    if (key === 'air') {
      level += this.exposure * 0.19;
      rate += this.exposure * 0.23;
    } else if (key === 'deep') {
      level += this.abyss * 0.16;
      rate -= this.abyss * 0.34;
    } else level *= 1 - this.abyss * 0.85;
    // Walls stop most of the wind and the surf, and little of what comes up through the ground.
    if (this.indoors && key !== 'deep') level *= 0.3;
    layer.source.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.65);
    layer.gain.gain.setTargetAtTime(level, this.ctx.currentTime, this.depth > 0 ? 0.14 : 0.32);
  }

  stop() {
    this.pending.abort();
    const now = this.ctx.currentTime;
    for (const { source, gain } of this.layers.values()) {
      gain.gain.setTargetAtTime(0, now, 0.05);
      source.stop(now + 0.3);
    }
    this.layers.clear();
  }
}
