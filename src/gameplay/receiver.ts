import { Vector3 } from 'three';
import {
  audioCueId,
  discoveryId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type Vec3,
  type AudioHandle,
} from '../contracts';

interface Source {
  readonly position: Vec3;
  readonly submerged: boolean;
}
const anchors: readonly Source[] = [
  { position: [0, 1.5, 12], submerged: false },
  { position: [-48, -7, -32], submerged: true },
];
const pulse = audioCueId('range_pulse');
const offshore = discoveryId('basin_seabed_resonator');
type Services = {
  content?: Pick<GameServices['content'], 'discovery'>;
  clock: Pick<GameServices['clock'], 'elapsed' | 'paused'>;
  input: Pick<GameServices['input'], 'isDown' | 'wasPressed'>;
  render: Pick<GameServices['render'], 'camera'>;
  world: Pick<GameServices['world'], 'sampleWater'>;
  audio: Pick<GameServices['audio'], 'play'>;
};

export interface Reading {
  readonly strength: number;
  /** Unit direction in camera coordinates. Negative Z is straight ahead. */
  readonly direction: Vec3;
}

/** Poll at 10 Hz. Pulse cadence conveys strength without requiring a HUD. */
export class Receiver implements GameSystem {
  readonly id = 'receiver';
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: Services | null = null;
  private readonly eye: [number, number, number] = [0, 0, 0];
  private readonly local = new Vector3();
  private nextSample = 0;
  private nextPulse = 0;
  private sound: AudioHandle | null = null;
  private enabled = false;
  private current: Reading | null = null;
  private pending: { probe: Vec3; source: Source } | null = null;
  private offshoreSource: Source | null = null;
  constructor(
    private readonly toggle = false,
    private readonly sources: readonly Source[] = anchors,
  ) {}
  get reading() {
    return this.current;
  }
  init(services: Services) {
    this.services = services;
    this.offshoreSource = null;
    const site = this.sources === anchors ? services.content?.discovery(offshore) : undefined;
    if (site?.location && !site.deprecated) {
      const [x, y, z] = site.location.position;
      // The height field may differ slightly from the authored ground pivot.
      this.pending = {
        probe: [x, y + 0.5, z],
        source: { position: site.location.position, submerged: true },
      };
    } else this.pending = null;
  }
  update() {
    const s = this.services;
    if (!s) return;
    const {
      input,
      clock,
      render: { camera },
    } = s;
    if (clock.paused) {
      this.stop();
      return;
    }
    if (this.toggle) {
      if (input.wasPressed('use_equipment')) this.enabled = !this.enabled;
    } else this.enabled = input.isDown('use_equipment');
    if (!this.enabled) {
      if (this.current) this.stop();
      return;
    }
    const now = clock.elapsed;
    if (now < this.nextSample) return;
    this.nextSample = now + 0.1;
    camera.getWorldPosition(this.local).toArray(this.eye);
    const wet = s.world.sampleWater(this.eye).depth > 1;
    // An unloaded tile cannot confirm water. Retry at the sample rate until its
    // terrain is live. Once confirmed, eviction must not change the bearing.
    if (this.pending && s.world.sampleWater(this.pending.probe).submerged) {
      this.offshoreSource = this.pending.source;
      this.pending = null;
    }
    let best = 0;
    let selected: Source | undefined;
    for (const anchor of this.sources) {
      const source = anchor.submerged && this.offshoreSource ? this.offshoreSource : anchor;
      camera.worldToLocal(this.local.fromArray(source.position));
      const range = this.local.length();
      const aim = range === 0 ? 1 : Math.max(0, -this.local.z / range);
      const gain = source.submerged ? (wet ? 1.5 : 1) : 0.8 + 0.2 * Math.cos((now * Math.PI) / 6);
      const strength = (gain * (0.12 + 0.88 * aim ** 4)) / (1 + (range / 24) ** 2);
      if (strength > best) {
        best = strength;
        selected = source;
      }
    }
    if (!selected) {
      this.stop();
      return;
    }
    const strength = best / 1.5;
    const direction = camera.worldToLocal(this.local.fromArray(selected.position)).normalize();
    this.current = { strength, direction: [direction.x, direction.y, direction.z] };
    if (now >= this.nextPulse) {
      this.nextPulse = now + 1.5 - strength;
      // Strength already includes range. Place the audible bearing at the ear's
      // reference distance to avoid a second inverse-distance falloff in Web Audio.
      const bearing = this.local.fromArray(selected.position);
      const [x, y, z] = this.eye;
      bearing.set(bearing.x - x, bearing.y - y, bearing.z - z).clampLength(0, 1);
      this.sound?.stop(0.02);
      this.sound = s.audio.play(pulse, {
        position: [x + bearing.x, y + bearing.y, z + bearing.z],
        volume: Math.sqrt(strength),
      });
    }
  }
  private stop() {
    this.enabled = false;
    this.current = null;
    this.sound?.stop(0.02);
    this.sound = null;
    this.nextSample = this.nextPulse = 0;
  }
  dispose() {
    this.stop();
    this.services = null;
  }
}
