import { scorePhrases, type StoryScore } from './score';
import { Coast, type CoastTracks } from './coast';
import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  type AudioService,
  type AudioCueId,
  type AudioHandle,
  type GameEventMap,
  type GameSystem,
  type GameServices,
  type Medium,
  type RegionId,
  type ContentService,
  type PlayOptions,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

const up: Vec3 = [0, 1, 0];
const solid = ['static'] as const;

interface DiveTracks {
  readonly bubbles: string;
  readonly surface: string;
  readonly breath: string;
}

interface Tone {
  readonly recording?: { key: keyof DiveTracks; gain: number; caption: string; rate?: number };
  readonly attack?: number;
  readonly frequency: number;
  readonly endFrequency?: number;
  readonly caption?: string;
  readonly seconds: number;
  readonly gain: number;
}

type Phase = GameEventMap['player:dive-changed']['phase'];

// Entry and exit already follow the interpolated camera. Breath updates can repeat
// within one phase, and a fresh spawn or restore can report ready directly.
export function diveCue(previous: Phase, phase: Phase): AudioCueId | null {
  if (previous === phase) return null;
  switch (phase) {
    case 'low':
      return audioCueId('breath_low');
    case 'ascending':
      return audioCueId('breath_ascent');
    case 'recovering':
      return audioCueId('breath_recovery');
    case 'ready':
      return previous === 'recovering' ? audioCueId('breath_full') : null;
    case 'submerged':
      return null;
  }
}

// Small original synthesised cues keep v0 independent of downloads and decoding.
const cues = new Map<AudioCueId, Tone>([
  [audioCueId('journal_entry'), { frequency: 523.25, seconds: 0.32, gain: 0.06 }],
  [
    audioCueId('range_pulse'),
    { frequency: 330, seconds: 0.7, gain: 0.12, caption: 'A pulse sounds.' },
  ],
  [
    audioCueId('water_entry'),
    {
      recording: { key: 'bubbles', gain: 0.31, caption: 'Underwater · bubbles.' },
      frequency: 360,
      endFrequency: 85,
      seconds: 0.45,
      gain: 0.05,
      caption: 'Underwater · sounds soften.',
    },
  ],
  [
    audioCueId('water_surface'),
    {
      recording: { key: 'surface', gain: 0.26, caption: 'Surfacing · splash.' },
      frequency: 150,
      endFrequency: 510,
      seconds: 0.38,
      gain: 0.045,
      caption: 'Surfacing · sounds clear.',
    },
  ],
  [
    audioCueId('water_depth'),
    {
      frequency: 110,
      endFrequency: 65,
      seconds: 0.85,
      gain: 0.06,
      caption: 'Deep water · low pulse.',
    },
  ],
  [
    audioCueId('breath_low'),
    {
      frequency: 280,
      endFrequency: 125,
      seconds: 0.55,
      gain: 0.065,
      caption: 'Breath low · falling tone.',
    },
  ],
  [
    audioCueId('breath_ascent'),
    {
      frequency: 130,
      endFrequency: 620,
      seconds: 0.9,
      gain: 0.065,
      caption: 'Assisted ascent · rising tone.',
    },
  ],
  [
    audioCueId('breath_recovery'),
    {
      recording: { key: 'breath', gain: 0.57, caption: 'Catching breath · inhale.' },
      frequency: 215,
      endFrequency: 265,
      seconds: 0.65,
      gain: 0.035,
      caption: 'Catching breath · soft hum.',
    },
  ],
  [
    audioCueId('breath_full'),
    { frequency: 530, seconds: 0.26, gain: 0.035, caption: 'Breath restored · clear chime.' },
  ],
  [
    audioCueId('passage_echo'),
    {
      recording: { key: 'bubbles', gain: 0.19, rate: 0.52, caption: 'Bubbles echo overhead.' },
      frequency: 175,
      endFrequency: 110,
      seconds: 1.6,
      gain: 0.028,
      caption: 'A low echo overhead.',
    },
  ],
  [
    audioCueId('shelf_rattle'),
    {
      recording: { key: 'surface', gain: 0.12, rate: 1.75, caption: 'A muffled rattle.' },
      frequency: 155,
      endFrequency: 86,
      seconds: 0.24,
      gain: 0.03,
      caption: 'A short knock.',
    },
  ],
  [
    audioCueId('shelf_root'),
    {
      frequency: 69,
      seconds: 6.5,
      attack: 0.65,
      gain: 0.041,
      caption: 'A low chord swells and fades.',
    },
  ],
  [audioCueId('shelf_fifth'), { frequency: 103.5, seconds: 5.4, attack: 1.15, gain: 0.033 }],
  [audioCueId('shelf_octave'), { frequency: 138, seconds: 4.8, attack: 1.8, gain: 0.022 }],
  [audioCueId('shelf_water'), { frequency: 69, seconds: 2, gain: 0.016 }],
  [audioCueId('water_current'), { frequency: 92, seconds: 2, gain: 0.022 }],
  [audioCueId('basin_air'), { frequency: 82, seconds: 2, gain: 0.012 }],
  [audioCueId('range_hum'), { frequency: 110, seconds: 2, gain: 0.035 }],
]);

/** Respect authored silence outside the coastal regions. Never carry a previous bed into an unknown region. */
export function regionAmbience(content: Pick<ContentService, 'region'>, id: RegionId | null) {
  if (!id) return null;
  const region = content.region(id);
  if (!region) return null;
  const name =
    region.ambience ??
    (id === 'arrival_basin' ? 'basin_air' : id === 'submerged_ruins' ? 'shelf_water' : null);
  if (!name) return null;
  const cue = audioCueId(name);
  return cues.has(cue) ? cue : null;
}

function coastal(cue: AudioCueId | null) {
  return cue === 'basin_air' || cue === 'shelf_water';
}

function volume(level: number): number {
  return Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
}

export class WebAudio implements AudioService, GameSystem {
  readonly id = 'audio';
  readonly order = SYSTEM_ORDER.audio;
  private context?: AudioContext;
  private master?: GainNode;
  private ambience?: GainNode;
  private filter?: BiquadFilterNode;
  private readonly clips = new Map<keyof DiveTracks, AudioBuffer>();
  private coast: Coast | undefined;
  private current: AudioHandle | null = null;
  private underwater = false;
  private deep = false;
  private enclosed = false;
  private sampleIn = 0;
  private services?: Pick<GameServices, 'bus' | 'world' | 'clock' | 'physics'>;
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

  constructor(
    private readonly captionsEnabled: () => boolean = () => true,
    private readonly tracks?: CoastTracks,
    private readonly dive?: DiveTracks,
    private readonly score?: StoryScore,
  ) {}

  get unlocked(): boolean {
    return this.context?.state === 'running' && !this.events.signal.aborted;
  }

  init({ bus, render, world, clock, physics, content }: GameServices): void {
    this.services = { bus, world, clock, physics };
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
    this.setAmbience(regionAmbience(content, world.regionAt(world.spawnPoint())));
    let previous: Phase = 'ready';
    this.subscriptions.push(
      bus.on('player:dive-changed', ({ phase }) => {
        const cue = diveCue(previous, phase);
        previous = phase;
        if (cue) this.play(cue);
      }),
      bus.on('world:region-entered', ({ region, previous }) => {
        const next = regionAmbience(content, region);
        const name = content.region(region)?.name;
        if (previous && name && coastal(next) && this.desired !== next && this.captionsEnabled()) {
          const description = next === 'shelf_water' ? 'Low tones deepen.' : 'Low tones lift.';
          bus.emit('ui:notification', { kind: 'system', text: name + ' · ' + description });
        }
        this.setAmbience(next);
      }),
      bus.on('player:medium-changed', ({ medium, depth }) => {
        this.changeMedium(medium, depth);
      }),
      bus.on('puzzle:state-changed', ({ puzzle, state }) => {
        if (content.puzzle(puzzle)?.region !== 'submerged_ruins') return;
        if (state === 'active') this.play(audioCueId('shelf_rattle'));
        if (state === 'solved') {
          this.play(audioCueId('shelf_root'));
          this.play(audioCueId('shelf_fifth'));
          this.play(audioCueId('shelf_octave'));
          this.play(audioCueId('score_revelation'));
        }
      }),
      bus.on('save:loaded', () => {
        this.score?.reset();
      }),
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
      this.score?.connect(ctx, this.master, this.events.signal);
      this.ambience = ctx.createGain();
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = this.underwater ? 180 : 20000;
      this.ambience.connect(this.filter);
      this.filter.connect(this.master);
      this.context = ctx;
      if (this.dive) {
        for (const key of ['bubbles', 'surface', 'breath'] as const) {
          void this.loadClip(ctx, key, this.dive[key]).catch(() => {
            // Each cue keeps its original tone until an optional recording is ready.
          });
        }
      }
    }
    await this.context.resume();
    if (this.desired && !this.bed) this.setAmbience(this.desired);
    if (this.underwater && !this.current) this.startCurrent();
  }

  private async loadClip(ctx: AudioContext, key: keyof DiveTracks, url: string): Promise<void> {
    const { signal } = this.events;
    const response = await fetch(url, { signal });
    if (!response.ok) return;
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (!signal.aborted) this.clips.set(key, buffer);
  }

  private startCurrent(): void {
    this.current = this.start(audioCueId('water_current'), { loop: true }, this.ambience);
  }

  private changeMedium(medium: Medium, depth: number): void {
    const wet = medium === 'water';
    if (this.underwater === wet) return;
    this.underwater = wet;
    this.sampleIn = 0;
    if (this.context)
      this.filter?.frequency.setTargetAtTime(wet ? 180 : 20000, this.context.currentTime, 0.045);
    if (wet) {
      this.startCurrent();
      this.play(audioCueId('water_entry'));
      this.checkDepth(depth);
    } else {
      this.deep = false;
      this.enclosed = false;
      this.current?.stop(0.25);
      this.current = null;
      this.play(audioCueId('water_surface'));
    }
  }

  private checkDepth(depth: number): void {
    // Hysteresis prevents repeated pulses while floating near the threshold.
    if (depth < 2.5) this.deep = false;
    if (!this.deep && depth >= 3) {
      this.deep = true;
      this.play(audioCueId('water_depth'));
    }
  }

  setMasterVolume(value: number): void {
    this.level = volume(value);
    if (this.context)
      this.master?.gain.setTargetAtTime(this.level, this.context.currentTime, 0.015);
  }

  setAmbience(cue: AudioCueId | null): void {
    if (cue && !cues.has(cue)) return;
    if (cue === this.desired && this.bed) return;
    // Both mixes share the same phase-continuous coast. Only exchange the
    // sustained notes, including during quick reversals on the seam.
    const crossing = coastal(this.desired) && coastal(cue) && !!this.bed;
    if (!coastal(cue)) {
      this.coast?.stop();
      this.coast = undefined;
    }
    this.desired = cue;
    this.enclosed = false;
    this.bed?.stop(crossing ? 1.2 : 0.3);
    this.bed = cue ? this.start(cue, { loop: true }, this.ambience, crossing ? 1.2 : 0.25) : null;
    if (this.bed && coastal(cue) && !this.coast && this.tracks && this.context && this.ambience) {
      this.coast = new Coast(this.context, this.ambience, this.tracks);
      this.sampleIn = 0;
    }
  }

  play(cue: AudioCueId, options: PlayOptions = {}): AudioHandle | null {
    if (this.score && scorePhrases(cue))
      return this.score.play(cue, (text) => {
        if (this.captionsEnabled())
          this.services?.bus.emit('ui:notification', { kind: 'system', text });
      });
    const tone = cues.get(cue);
    const clip = tone?.recording;
    const text = clip && this.clips.has(clip.key) && !options.loop ? clip.caption : tone?.caption;
    if (text && this.captionsEnabled())
      this.services?.bus.emit('ui:notification', { kind: 'system', text });
    return this.start(cue, options, this.master);
  }

  private start(
    cue: AudioCueId,
    options: PlayOptions,
    output?: GainNode,
    attack = 0.25,
  ): AudioHandle | null {
    const ctx = this.context;
    const tone = cues.get(cue);
    if (!ctx || !output || !tone || !this.unlocked) return null;
    const envelope = ctx.createGain();
    const now = ctx.currentTime;
    const clip = !options.loop ? tone.recording : undefined;
    const buffer = clip && this.clips.get(clip.key);
    let source: AudioScheduledSourceNode;
    if (buffer) {
      const player = ctx.createBufferSource();
      player.buffer = buffer;
      player.playbackRate.value = clip.rate ?? 1;
      source = player;
    } else {
      const oscillator = ctx.createOscillator();
      oscillator.frequency.value = tone.frequency;
      if (tone.endFrequency) {
        oscillator.frequency.setValueAtTime(tone.frequency, now);
        oscillator.frequency.exponentialRampToValueAtTime(tone.endFrequency, now + tone.seconds);
      }
      source = oscillator;
    }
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
      (buffer ? clip.gain : tone.gain) * volume(options.volume ?? 1),
      now + (options.loop ? attack : (tone.attack ?? 0.015)),
    );
    let stopped = false;
    const handle: AudioHandle = {
      stop: (seconds = 0) => {
        if (stopped) return;
        stopped = true;
        const at = ctx.currentTime;
        const fade = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
        const level = gain.value;
        gain.cancelScheduledValues(at);
        gain.setValueAtTime(level, at);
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
    // Leave the splash transient clear before the recovery breath.
    source.start(buffer && clip.key === 'breath' ? now + 0.4 : now);
    if (!options.loop && !buffer) {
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

  update(dt = 0): void {
    // The controller emits crossings only. Share a 4 Hz sample with the coastal mix.
    if (
      (this.underwater || this.coast) &&
      this.services &&
      this.camera &&
      !this.services.clock.paused
    ) {
      this.sampleIn -= dt;
      if (this.sampleIn <= 0) {
        this.sampleIn = 0.25;
        this.camera.position.toArray(this.position);
        const depth = this.underwater ? this.services.world.sampleWater(this.position).depth : 0;
        if (this.underwater) {
          this.checkDepth(depth);
          // Use collision geometry so open water at the same depth stays quiet.
          if (this.desired === 'shelf_water') {
            const roof = this.services.physics.raycast(this.position, up, 8, solid);
            if (roof && !this.enclosed) this.play(audioCueId('passage_echo'));
            this.enclosed = !!roof;
          }
        }
        this.coast?.sample(this.services.world, this.position, depth);
      }
    }
    if (!this.spatial || !this.camera) return;
    this.camera.getWorldPosition(this.vector).toArray(this.position);
    this.camera.getWorldDirection(this.vector).toArray(this.forward);
    this.setListener(this.position, this.forward);
  }

  dispose(): void {
    if (this.events.signal.aborted) return;
    this.events.abort();
    this.clips.clear();
    this.coast?.stop();
    this.coast = undefined;
    for (const off of this.subscriptions) off();
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
    this.master?.disconnect();
    this.ambience?.disconnect();
    this.filter?.disconnect();
    void this.context?.close().catch(() => undefined);
  }
}
