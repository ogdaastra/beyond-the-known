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
  readonly gain?: number;
}
const anchors: readonly Source[] = [
  { position: [0, 1.5, 12], submerged: false },
  { position: [-48, -7, -32], submerged: true },
];
const pulse = audioCueId('range_pulse');
const offshore = discoveryId('basin_seabed_resonator');
const crest = discoveryId('city_steady_fundamental_bar');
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
  private dial: HTMLElement | null = null;
  private current: Reading | null = null;
  private pending: { probe: Vec3; source: Source } | null = null;
  private active: Source[] = [];
  private deep: Source | null = null;
  constructor(
    private readonly toggle = false,
    private readonly sources: readonly Source[] = anchors,
    private readonly display?: {
      root: HTMLElement;
      calibrated: () => boolean;
      extended?: () => boolean;
    },
  ) {}
  get reading() {
    return this.current;
  }
  init(services: Services) {
    this.services = services;
    if (this.display) {
      const dial = this.display.root.ownerDocument.createElement('div');
      dial.className = 'field-bearing';
      dial.style.cssText =
        'position:fixed;bottom:9%;left:50%;transform:translateX(-50%);pointer-events:none;white-space:pre;padding:.52em .94em;background:#051721da;border:1px solid #aee5d65c;border-radius:6px;color:#baffec;font:600 clamp(11px,1.7vh,16px) monospace;letter-spacing:.08em';
      dial.hidden = true;
      this.display.root.append(dial);
      this.dial = dial;
    }
    this.active = [...this.sources];
    const lower =
      this.sources === anchors
        ? services.content?.discovery(discoveryId('ruins_deep_signal_clarity'))
        : undefined;
    const bar = this.sources === anchors ? services.content?.discovery(crest) : undefined;
    if (
      bar?.location &&
      !bar.deprecated &&
      bar.trigger === 'listen' &&
      bar.region === 'silent_city'
    )
      this.active.push({ position: bar.location.position, submerged: false });
    this.deep =
      lower?.location &&
      !lower.deprecated &&
      lower.trigger === 'listen' &&
      lower.region === 'submerged_ruins'
        ? { position: lower.location.position, submerged: true, gain: 2 }
        : null;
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
      this.active[1] = this.pending.source;
      this.pending = null;
    }
    if (this.deep && s.world.sampleWater(this.deep.position).submerged) {
      this.active.push(this.deep);
      this.deep = null;
    }
    const reach = this.display?.extended?.() ? 60 : 24;
    let best = 0;
    let selected: Source | undefined;
    for (const source of this.active) {
      camera.worldToLocal(this.local.fromArray(source.position));
      const range = this.local.length();
      const aim = range === 0 ? 1 : Math.max(0, -this.local.z / range);
      const gain = source.submerged
        ? wet
          ? (source.gain ?? 1.5)
          : 1
        : 0.8 + 0.2 * Math.cos((now * Math.PI) / 6);
      const strength = (gain * (0.12 + 0.88 * aim ** 4)) / (1 + (range / reach) ** 2);
      if (strength > best) {
        best = strength;
        selected = source;
      }
    }
    if (!selected) {
      this.stop();
      return;
    }
    const strength = Math.min(1, best / 1.5);
    const direction = camera.worldToLocal(this.local.fromArray(selected.position)).normalize();
    this.current = { strength, direction: [direction.x, direction.y, direction.z] };
    if (this.dial && this.display) {
      const calibrated = this.display.calibrated();
      this.dial.hidden = !calibrated && !wet;
      if (!this.dial.hidden) {
        const bars = Math.round(strength * 8);
        const signal = wet ? 'RX  ' + '▮'.repeat(bars) + '·'.repeat(8 - bars) : '';
        const text = calibrated ? signal + (wet ? '   ' : '') + bearingLabel(this.current) : signal;
        if (text !== this.dial.textContent) this.dial.textContent = text;
      }
    }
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
    if (this.dial) this.dial.hidden = true;
    this.sound?.stop(0.02);
    this.sound = null;
    this.nextSample = this.nextPulse = 0;
  }
  dispose() {
    this.stop();
    this.dial?.remove();
    this.dial = null;
    this.services = null;
  }
}

/** Relative azimuth and elevation, without naming or marking any destination. */
export function bearingLabel({ direction: [x, y, z] }: Reading) {
  const degrees = 180 / Math.PI;
  const horizontal = Math.hypot(x, z);
  const yaw = horizontal < 1e-6 ? 0 : Math.round(Math.atan2(x, -z) * degrees);
  const pitch = Math.round(Math.atan2(y, horizontal) * degrees);
  const turn =
    Math.abs(yaw) < 3 ? 'CENTRE' : (yaw < 0 ? 'L ' : 'R ') + Math.abs(yaw).toString() + '°';
  const tilt =
    Math.abs(pitch) < 3
      ? 'LEVEL'
      : (pitch < 0 ? 'DOWN ' : 'UP ') + Math.abs(pitch).toString() + '°';
  return turn + '  ·  ' + tilt;
}
