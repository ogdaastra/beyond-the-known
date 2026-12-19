import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  type AudioService,
  type AudioCueId,
  type AudioHandle,
  type GameSystem,
  type GameServices,
  type PlayOptions,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

interface Tone {
  readonly frequency: number;
  readonly seconds: number;
  readonly gain: number;
}

// Small original synthesised cues keep v0 independent of downloads and decoding.
const cues = new Map<AudioCueId, Tone>([
  [audioCueId('journal_entry'), { frequency: 523.25, seconds: 0.32, gain: 0.06 }],
  [audioCueId('range_pulse'), { frequency: 330, seconds: 0.7, gain: 0.12 }],
  [audioCueId('range_hum'), { frequency: 110, seconds: 2, gain: 0.035 }],
]);

function volume(level: number): number {
  return Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
}

export class WebAudio implements AudioService, GameSystem {
  readonly id = 'audio';
  readonly order = SYSTEM_ORDER.audio;
  private context?: AudioContext;
  private master?: GainNode;
  private ambience?: GainNode;
  private bed: AudioHandle | null = null;
  private desired: AudioCueId | null = null;
  private level = 1;
  private readonly events = new AbortController();
  private readonly subscriptions: Unsubscribe[] = [];
  private readonly voices = new Set<AudioHandle>();
  private camera?: GameServices['render']['camera'];
  private readonly vector = new Vector3();
  private readonly position: [number, number, number] = [0, 0, 0];
  private readonly forward: [number, number, number] = [0, 0, -1];
  private spatial = 0;

  get unlocked(): boolean {
    return this.context?.state === 'running' && !this.events.signal.aborted;
  }

  init({ bus, render }: GameServices): void {
    this.camera = render.camera;
    const unlock = () => {
      if (!this.unlocked)
        void this.resume().catch(() => {
          // A denied gesture can be retried. Gameplay always works without sound.
        });
    };
    const options = { signal: this.events.signal, capture: true };
    window.addEventListener('pointerdown', unlock, options);
    window.addEventListener('keydown', unlock, options);
    window.addEventListener(
      'pagehide',
      (event) => {
        if (!event.persisted) this.dispose();
      },
      options,
    );
    this.subscriptions.push(
      bus.on('audio:cue', ({ cue, position }) => {
        this.play(cue, position ? { position } : {});
      }),
      bus.on('discovery:recorded', () => {
        this.play(audioCueId('journal_entry'));
      }),
    );
  }

  async resume(): Promise<void> {
    if (this.events.signal.aborted || typeof AudioContext === 'undefined') return;
    if (!this.context) {
      const ctx = new AudioContext();
      this.master = ctx.createGain();
      this.master.gain.value = this.level;
      this.master.connect(ctx.destination);
      this.ambience = ctx.createGain();
      this.ambience.connect(this.master);
      this.context = ctx;
    }
    await this.context.resume();
    if (this.desired && !this.bed) this.setAmbience(this.desired);
  }

  setMasterVolume(value: number): void {
    this.level = volume(value);
    if (this.context)
      this.master?.gain.setTargetAtTime(this.level, this.context.currentTime, 0.015);
  }

  setAmbience(cue: AudioCueId | null): void {
    if (cue && !cues.has(cue)) return;
    if (cue === this.desired && this.bed) return;
    this.desired = cue;
    this.bed?.stop(0.3);
    this.bed = cue ? this.start(cue, { loop: true }, this.ambience) : null;
  }

  play(cue: AudioCueId, options: PlayOptions = {}): AudioHandle | null {
    return this.start(cue, options, this.master);
  }

  private start(cue: AudioCueId, options: PlayOptions, output?: GainNode): AudioHandle | null {
    const ctx = this.context;
    const tone = cues.get(cue);
    if (!ctx || !output || !tone || !this.unlocked) return null;
    const source = ctx.createOscillator();
    const envelope = ctx.createGain();
    const now = ctx.currentTime;
    source.frequency.value = tone.frequency;
    source.connect(envelope);
    let panner: PannerNode | undefined;
    if (options.position) {
      const [x, y, z] = options.position;
      panner = ctx.createPanner();
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
      envelope.connect(panner);
      panner.connect(output);
      this.spatial++;
      this.update();
    } else envelope.connect(output);

    const gain = envelope.gain;
    gain.setValueAtTime(0, now);
    gain.linearRampToValueAtTime(
      tone.gain * volume(options.volume ?? 1),
      now + (options.loop ? 0.25 : 0.015),
    );
    let stopped = false;
    const handle: AudioHandle = {
      stop: (seconds = 0) => {
        if (stopped) return;
        stopped = true;
        const at = ctx.currentTime;
        const fade = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
        gain.cancelScheduledValues(at);
        gain.setValueAtTime(gain.value, at);
        if (fade > 0) gain.linearRampToValueAtTime(0, at + fade);
        source.stop(at + fade);
      },
    };
    source.onended = () => {
      stopped = true;
      this.voices.delete(handle);
      source.disconnect();
      envelope.disconnect();
      panner?.disconnect();
      if (panner) this.spatial--;
    };
    this.voices.add(handle);
    source.start(now);
    if (!options.loop) {
      gain.linearRampToValueAtTime(0, now + tone.seconds);
      source.stop(now + tone.seconds);
    }
    return handle;
  }

  setListener([x, y, z]: Vec3, [fx, fy, fz]: Vec3): void {
    const listener = this.context?.listener;
    if (!listener) return;
    listener.positionX.value = x;
    listener.positionY.value = y;
    listener.positionZ.value = z;
    listener.forwardX.value = fx;
    listener.forwardY.value = fy;
    listener.forwardZ.value = fz;
  }

  update(): void {
    if (!this.spatial || !this.camera) return;
    this.camera.getWorldPosition(this.vector).toArray(this.position);
    this.camera.getWorldDirection(this.vector).toArray(this.forward);
    this.setListener(this.position, this.forward);
  }

  dispose(): void {
    if (this.events.signal.aborted) return;
    this.events.abort();
    for (const off of this.subscriptions) off();
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
    this.master?.disconnect();
    this.ambience?.disconnect();
    void this.context?.close().catch(() => undefined);
  }
}
