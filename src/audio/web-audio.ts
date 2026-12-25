import { Desk, worldLevel, type Bus } from './desk';
import { dangerCues, loudCues, roarCues, smallCues, suddenCues } from './who-speaks';
import { scorePhrases, type StoryScore } from './score';
import { EngineVoice, voices } from './engine-voice';
import { Rendering, type FieldSound } from './field-sounds';
import { computed, takes } from './computed';
import { Library } from './library';
import { early, recorded } from './recorded';
import type { MadeSound, SoundOrder } from './sound.worker';
import type { Passage, SoundLayer } from './layer';
import { RainVoice } from './rain-voice';
import { RoomVoice } from './room-voice';
import { Coast, windExposure } from './coast';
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
  type Presence,
  type Unsubscribe,
  type Vec3,
  type Whence,
} from '../contracts';

const up: Vec3 = [0, 1, 0];
const solid = ['static'] as const;

interface DiveTracks {
  readonly bubbles: string;
  readonly surface: string;
  readonly breath: string;
  readonly hum: string;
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

/** Seconds of something that has no end of its own, where nobody is going to stop it. */
const LONG = 2;

// Small original synthesised cues keep v0 independent of downloads and decoding.
const cues = new Map<AudioCueId, Tone>([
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
    audioCueId('water_hum'),
    {
      recording: { key: 'hum', gain: 0.72, rate: 0.58, caption: 'Soft rhythmic hum in the water.' },
      frequency: 174,
      seconds: 3,
      attack: 0.32,
      gain: 0.065,
      caption: 'Soft rhythmic hum in the water.',
    },
  ],
  // Work with materials and machines. `start` plays the computed sound, never the tone.
  ...[...computed].map(([cue, { seconds, gain, caption }]): [AudioCueId, Tone] => [
    cue,
    { frequency: 220, seconds, gain, ...(caption && { caption }) },
  ]),
  ...[...recorded].map(([cue, { gain, caption }]): [AudioCueId, Tone] => [
    cue,
    { frequency: 220, seconds: LONG, gain, ...(caption && { caption }) },
  ]),
]);
/** How a cue behaves, however it was made. */
const manner = (cue: AudioCueId) => recorded.get(cue) ?? computed.get(cue);

const beds = new Map([
  ['arrival_basin', 'basin_air'],
  ['submerged_ruins', 'shelf_water'],
  ['silent_city', 'high_wind'],
  ['drowned_expanse', 'trench_water'],
  ['the_fracture', 'red_wind'],
  ['the_hollow', 'under_hill'],
]);
/** Respect authored silence outside the coastal regions. Never carry a previous bed into an unknown region. */
export function regionAmbience(content: Pick<ContentService, 'region'>, id: RegionId | null) {
  if (!id) return null;
  const region = content.region(id);
  if (!region) return null;
  const name = region.ambience ?? beds.get(id);
  if (!name) return null;
  const cue = audioCueId(name);
  return cues.has(cue) ? cue : null;
}

/** Under a floor of rock, where the hum of the open sea does not come. */
const apart: ReadonlySet<string> = new Set(['the_sounding']);

const shores: ReadonlySet<string> = new Set([...beds.values()]);
function coastal(cue: AudioCueId | null) {
  return cue !== null && shores.has(cue);
}

const engineWords = {
  skimmer: 'Twin motors whirr.',
  manta: 'Deep fans thrum.',
  strider: 'Six wheels hum over the ground.',
  atlas: 'Heavy hydraulics drone.',
  horizon: 'Great engines throb below.',
} as const;

/** Quiet enough that nothing small dares to say anything. */
const SPEECHLESS = 0.45;

/** What is left of a sudden sound for somebody who asked for that, and the seconds it takes to come. */
const GENTLE = 0.38;
const SWELL = 0.18;
/** From closer than this a sound is simply here. */
const HERE = 2.5;

/** Seconds for the sea and wind of one place to become those of the next. */
const CROSSING = 12;

/**
 * The second time that most things are heard, they have no words. What hunts somebody has them every
 * time, or whoever cannot hear it would be told once.
 */
function again(cue: AudioCueId): string | undefined {
  return dangerCues.has(cue) ? cues.get(audioCueId(cue.replace(/_on$/, '')))?.caption : undefined;
}

function volume(level: number): number {
  return Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0;
}

export class WebAudio implements AudioService, GameSystem {
  readonly id = 'audio';
  readonly order = SYSTEM_ORDER.audio;
  private context?: AudioContext;
  private desk?: Desk;
  /** How far the world has drawn back, from 0 to 1. */
  private quiet = 0;
  private ambience?: GainNode;
  private filter?: BiquadFilterNode;
  private library?: Library;
  private readonly clips = new Map<keyof DiveTracks, AudioBuffer>();
  /** Keyed by voice, because a sound and its uncaptioned repeat are the same samples. */
  private readonly rendered = new Map<FieldSound['voice'], AudioBuffer>();
  private readonly renderings = new Map<FieldSound['voice'], Rendering>();
  /** Makes every sound before it is wanted, away from the frame. Null once it has, or if it cannot. */
  private maker: Worker | null = null;
  /** What is left to make between frames, where there is no worker to do it. */
  private ahead: readonly FieldSound[] = [];
  /** Which way each sound that has several was made last. */
  private readonly taken = new Map<AudioCueId, number>();
  private coast: Coast | undefined;
  private current: AudioHandle | null = null;
  /** The region has a water of its own to be heard, and none of the open sea. */
  private apart = false;
  private places: (places: readonly Presence[], at: Vec3) => readonly Presence[] = (places) =>
    places;
  private underwater = false;
  private readonly engines = new Map<keyof typeof voices, EngineVoice>();
  private readonly enginesHeard = new Set<string>();
  private room: RoomVoice | undefined;
  private roomHeard = false;
  private rain: RainVoice | undefined;
  private rainHeard = false;
  private shelter: 'none' | 'powered' | 'dark' = 'none';
  private deep = false;
  private enclosed = false;
  private sampleIn = 0;
  private placeIn = 0;
  private services?: Pick<GameServices, 'bus' | 'world' | 'clock' | 'physics' | 'sky'>;
  private bed: AudioHandle | null = null;
  private desired: AudioCueId | null = null;
  private level = 1;
  private gentle = false;
  private readonly events = new AbortController();
  private readonly subscriptions: Unsubscribe[] = [];
  private readonly voices = new Set<AudioHandle>();
  private camera?: GameServices['render']['camera'];
  private readonly vector = new Vector3();
  private readonly position: [number, number, number] = [0, 0, 0];
  private readonly forward: [number, number, number] = [0, 0, -1];
  private spatial = 0;
  private exposed = false;
  private pulseCycle = -1;
  private readonly layers: SoundLayer[] = [];
  private passage: Passage | undefined;
  private swimmers: readonly { readonly position: Vec3 }[] = [];

  /** Add a part of the mix before the first sound. A passage also stands in front of short ones. */
  attach(layer: SoundLayer, passage?: Passage) {
    this.layers.push(layer);
    if (passage) this.passage = passage;
  }

  /** Lets a place be several to the music, by where in it the explorer is. */
  divide(places: (places: readonly Presence[], at: Vec3) => readonly Presence[]) {
    this.places = places;
  }

  /** The music makes room, for so many seconds and down to so much of itself. */
  duck(seconds: number, to: number) {
    this.score?.makeRoom(seconds, to);
  }

  /**
   * The world draws back, from 0 to 1. What is small stops talking, and so does the music. Only the
   * explorer, and whatever it is that the world is listening to, are as loud as before.
   */
  hush(quiet: number, gloom: number) {
    this.quiet = quiet;
    this.desk?.hush(quiet);
    this.score?.hush(quiet, gloom);
  }

  /** Say in words what can only be heard, to somebody who has captions on. */
  remark(text: string) {
    this.caption(text);
  }

  followSwimmers(members: readonly { readonly position: Vec3 }[]) {
    this.swimmers = members;
  }

  private listenForSwimmers(elapsed: number) {
    const cycle = Math.floor(elapsed / 12);
    if (this.pulseCycle === cycle || elapsed - cycle * 12 > 0.5) return;
    this.pulseCycle = cycle;
    const [x, y, z] = this.position;
    let closest = 100;
    let source: Vec3 | undefined;
    for (const member of this.swimmers) {
      const pos = member.position;
      const distance = (pos[0] - x) ** 2 + (pos[1] + 0.9 - y) ** 2 + (pos[2] - z) ** 2;
      if (distance >= closest) continue;
      closest = distance;
      source = pos;
    }
    if (source)
      this.play(audioCueId('water_hum'), { position: [source[0], source[1] + 0.9, source[2]] });
  }

  constructor(
    private readonly captionsEnabled: () => boolean = () => true,
    private readonly dive?: DiveTracks,
    private readonly score?: StoryScore,
  ) {}

  get unlocked(): boolean {
    return this.context?.state === 'running' && !this.events.signal.aborted;
  }

  init({ bus, render, world, clock, physics, content, sky }: GameServices): void {
    this.services = { bus, world, clock, physics, ...(sky && { sky }) };
    this.camera = render.camera;
    const unlock = () => {
      if (!this.unlocked)
        void this.resume().catch(() => {
          // A denied gesture can be retried. Gameplay always works without sound.
        });
    };
    const options = { signal: this.events.signal, capture: true };
    // Nobody has the game before them, so it has nothing to say.
    document.addEventListener(
      'visibilitychange',
      () => {
        const { context } = this;
        if (document.hidden) void context?.suspend().catch(() => undefined);
        else void context?.resume().catch(() => undefined);
      },
      options,
    );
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
      bus.on('world:region-entered', ({ region }) => {
        this.setAmbience(regionAmbience(content, region));
        this.shutOff(apart.has(region));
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
        }
      }),
      bus.on('revelation:staged', () => {
        this.play(audioCueId('score_revelation'));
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
      bus.on('engine:load', ({ engine, load, noise }) => {
        if (!this.unlocked || !this.context || !this.desk) return;
        if (load > 0 && !this.enginesHeard.has(engine)) {
          this.enginesHeard.add(engine);
          this.caption(engineWords[engine]);
        }
        let voice = this.engines.get(engine);
        if (!voice) {
          voice = new EngineVoice(this.context, this.desk.near, voices[engine]);
          this.engines.set(engine, voice);
        }
        voice.set(load, noise);
      }),
      bus.on('shelter:changed', ({ inside, powered }) => {
        this.shelter = inside ? (powered ? 'powered' : 'dark') : 'none';
        this.settle();
      }),
      bus.on('weather:thunder', ({ distance }) => {
        // Over the deep the whole sea is part of the storm. Anywhere else it is somebody else's.
        if (this.deep && (this.services?.sky?.local?.swell ?? 0) > 0.3)
          this.play(audioCueId('thunder_below'), { volume: 1 - 0.45 * distance });
        if (this.deep || this.desired === 'under_hill') return;
        const muffled = this.underwater ? 0.25 : this.shelter === 'none' ? 1 : 0.5;
        this.play(audioCueId(distance < 0.45 ? 'thunder_near' : 'thunder_far'), {
          volume: muffled * (1 - 0.4 * distance),
        });
      }),
      // A menu stops the world, so nothing should be left running behind it.
      bus.on('engine:paused', ({ paused }) => {
        if (paused) for (const voice of this.engines.values()) voice.set(0);
        this.score?.pause(paused);
      }),
    );
  }

  async resume(): Promise<void> {
    if (this.events.signal.aborted || typeof AudioContext === 'undefined') return;
    if (!this.context) {
      const ctx = new AudioContext();
      const desk = new Desk(ctx, this.level);
      this.desk = desk;
      desk.hush(this.quiet);
      this.score?.connect(ctx, desk.music, this.events.signal);
      this.ambience = ctx.createGain();
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = this.cutoff();
      this.ambience.connect(this.filter);
      this.filter.connect(desk.world);
      this.context = ctx;
      const library = new Library(ctx, this.events.signal);
      this.library = library;
      library.prepare(early);
      this.makeAhead(ctx);
      for (const layer of this.layers)
        layer.connect(
          ctx,
          desk.bus(layer.bus ?? 'world'),
          this.events.signal,
          this.caption,
          library,
        );
      if (this.dive) {
        for (const key of ['bubbles', 'surface', 'breath', 'hum'] as const) {
          void this.loadClip(ctx, key, this.dive[key]).catch(() => {
            // Each cue keeps its original tone until an optional recording is ready.
          });
        }
      }
    }
    await this.context.resume();
    if (this.desired && !this.bed) {
      this.setAmbience(this.desired);
      if (this.desired === 'basin_air') this.caption('A light wind blows.');
    }
    if (this.underwater && !this.current) this.startCurrent();
    if (this.shelter !== 'none') this.settle();
  }

  private async loadClip(ctx: AudioContext, key: keyof DiveTracks, url: string): Promise<void> {
    const { signal } = this.events;
    const response = await fetch(url, { signal });
    if (!response.ok) return;
    const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    if (!signal.aborted) this.clips.set(key, buffer);
  }

  private readonly caption = (text: string) => {
    if (this.captionsEnabled()) this.services?.bus.emit('ui:notification', { kind: 'sound', text });
  };

  /** What somebody would hear, and which way they would turn their head. */
  private describe(cue: AudioCueId, text: string, at?: Vec3): void {
    if (!this.captionsEnabled()) return;
    const from = at && this.whence(at);
    this.services?.bus.emit('ui:notification', {
      kind: 'sound',
      text,
      ...(from && { from }),
      ...(roarCues.has(cue) && { loud: true }),
    });
  }

  private whence([x, y, z]: Vec3): Whence | null {
    const { camera, vector } = this;
    if (!camera) return null;
    camera.getWorldPosition(vector);
    const [dx, dy, dz] = [x - vector.x, y - vector.y, z - vector.z];
    if (Math.hypot(dx, dy, dz) < HERE) return null;
    camera.getWorldDirection(vector);
    const ahead = dx * vector.x + dz * vector.z;
    const right = dz * vector.x - dx * vector.z;
    if (Math.abs(ahead) >= Math.abs(right)) return ahead > 0 ? 'ahead' : 'behind';
    return right > 0 ? 'right' : 'left';
  }

  /** One of so many ways to make a sound, and never the one before again. */
  private pick(cue: AudioCueId, ways: number): number {
    if (ways < 2) return 0;
    const last = this.taken.get(cue) ?? 0;
    const next = (last + 1 + Math.floor(Math.random() * (ways - 1))) % ways;
    this.taken.set(cue, next);
    return next;
  }

  private fieldSound(ctx: AudioContext, cue: AudioCueId): AudioBuffer | undefined {
    const sound = computed.get(cue);
    if (!sound?.takes) return sound && this.compute(ctx, sound);
    const ways = [sound.voice, ...sound.takes];
    const voice = ways[this.pick(cue, ways.length)] ?? sound.voice;
    return this.compute(ctx, { ...sound, voice });
  }

  private compute(
    ctx: AudioContext,
    sound: FieldSound,
    spent?: () => boolean,
  ): AudioBuffer | undefined {
    const { voice } = sound;
    const ready = this.rendered.get(voice);
    if (ready) return ready;
    const rate = sound.rate ?? ctx.sampleRate;
    const rendering = this.renderings.get(voice) ?? new Rendering(sound, rate);
    this.renderings.set(voice, rendering);
    if (!rendering.work(spent)) return undefined;
    this.renderings.delete(voice);
    return this.keep(ctx, sound, rendering.samples);
  }

  private keep(
    ctx: AudioContext,
    sound: FieldSound,
    samples: Float32Array<ArrayBuffer>,
  ): AudioBuffer {
    const buffer = ctx.createBuffer(1, samples.length, sound.rate ?? ctx.sampleRate);
    buffer.copyToChannel(samples, 0);
    this.rendered.set(sound.voice, buffer);
    return buffer;
  }

  /** Have every sound made in good time. The first of them are wanted at once. */
  private makeAhead(ctx: AudioContext): void {
    const instead = () => {
      this.maker?.terminate();
      this.maker = null;
      if (!this.events.signal.aborted)
        this.ahead = takes.filter(({ voice }) => !this.rendered.has(voice));
    };
    if (typeof Worker === 'undefined') {
      instead();
      return;
    }
    const maker = new Worker(new URL('./sound.worker.ts', import.meta.url), { type: 'module' });
    this.maker = maker;
    let left = takes.length;
    maker.onmessage = ({ data: { take, samples } }: MessageEvent<MadeSound>) => {
      const sound = takes[take];
      // Whatever could not wait has been made here since.
      if (sound && !this.rendered.has(sound.voice)) this.keep(ctx, sound, samples);
      if (--left) return;
      maker.terminate();
      this.maker = null;
    };
    maker.onerror = maker.onmessageerror = instead;
    maker.postMessage({ rate: ctx.sampleRate } satisfies SoundOrder);
  }

  /** Two milliseconds of a frame, for as long as something is left to make here. */
  private prepare(): void {
    const [sound] = this.ahead;
    if (!sound || !this.context || !this.unlocked) return;
    const until = performance.now() + 2;
    if (this.compute(this.context, sound, () => performance.now() >= until))
      this.ahead = this.ahead.slice(1);
  }

  private shutOff(now: boolean): void {
    if (now === this.apart) return;
    this.apart = now;
    if (now) {
      this.current?.stop(3);
      this.current = null;
    } else if (this.underwater) this.startCurrent();
  }

  private startCurrent(): void {
    if (this.apart || this.current) return;
    const cue = audioCueId('water_current');
    this.current = this.start(cue, { loop: true }, this.ambience);
    const text = cues.get(cue)?.caption;
    if (this.current && text) this.caption(text);
  }

  /** Walls keep the weather out, and water keeps more out still. */
  private cutoff(): number {
    return this.underwater ? 180 : this.shelter === 'none' ? 20000 : 460;
  }

  /** Being indoors: the world outside goes dull, and a powered room hums. */
  private settle(): void {
    const { context: ctx } = this;
    if (!ctx || !this.desk || !this.unlocked) return;
    this.filter?.frequency.setTargetAtTime(this.cutoff(), ctx.currentTime, 0.12);
    const powered = this.shelter === 'powered';
    if (powered) this.room ??= new RoomVoice(ctx, this.desk.near);
    this.room?.set(powered);
    if (!powered || this.roomHeard) return;
    this.roomHeard = true;
    this.caption('Ventilation hums quietly.');
  }

  private changeMedium(medium: Medium, depth: number): void {
    const wet = medium === 'water';
    if (this.underwater === wet) return;
    this.underwater = wet;
    this.sampleIn = 0;
    if (this.context)
      this.filter?.frequency.setTargetAtTime(this.cutoff(), this.context.currentTime, 0.045);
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

  soften(on: boolean): void {
    this.gentle = on;
  }

  setMasterVolume(value: number): void {
    this.level = volume(value);
    this.desk?.volume(this.level);
  }

  setAmbience(cue: AudioCueId | null): void {
    if (cue && !cues.has(cue)) return;
    if (cue === this.desired && this.bed) return;
    // Both mixes share the same phase-continuous coast. Only exchange the
    // sustained notes, too slowly for the line between two places to be heard.
    const crossing = coastal(this.desired) && coastal(cue) && !!this.bed;
    if (!coastal(cue)) {
      this.coast?.stop();
      this.coast = undefined;
    }
    this.desired = cue;
    this.enclosed = false;
    this.bed?.stop(crossing ? CROSSING : 0.3);
    this.bed = cue
      ? this.start(cue, { loop: true }, this.ambience, crossing ? CROSSING : 0.25)
      : null;
    const { context, ambience, library } = this;
    if (this.bed && coastal(cue) && !this.coast && context && ambience && library) {
      this.coast = new Coast(context, ambience, library, this.caption);
      this.sampleIn = 0;
    }
  }

  play(cue: AudioCueId, options: PlayOptions = {}): AudioHandle | null {
    if (this.score && scorePhrases(cue)) return this.score.play(cue, this.caption, options.motif);
    if (this.quiet > SPEECHLESS && smallCues.has(cue)) return null;
    const tone = cues.get(cue);
    const clip = tone?.recording;
    const text =
      clip && this.clips.has(clip.key) && !options.loop
        ? clip.caption
        : (tone?.caption ?? again(cue));
    if (text) this.describe(cue, text, options.position);
    return this.start(cue, options);
  }

  /** What goes on, or is far away, can begin when its recording comes. For a footstep that is too late. */
  private startLater(
    take: string,
    cue: AudioCueId,
    options: PlayOptions,
    bed: GainNode | undefined,
    attack: number,
  ): AudioHandle {
    let voice: AudioHandle | null = null;
    let stopped = false;
    void this.library?.load(take).then((buffer) => {
      if (buffer && !stopped) voice = this.start(cue, options, bed, attack, buffer);
    });
    return {
      stop: (fade) => {
        stopped = true;
        voice?.stop(fade);
      },
    };
  }

  private start(
    cue: AudioCueId,
    options: PlayOptions,
    bed?: GainNode,
    attack = 0.25,
    /** The recording to play, for whoever has waited for one. Another may not be here yet. */
    awaited?: AudioBuffer,
  ): AudioHandle | null {
    const { context: ctx, desk } = this;
    const tone = cues.get(cue);
    if (!ctx || !desk || !tone || !this.unlocked) return null;
    const real = recorded.get(cue);
    const take = awaited ? undefined : real?.takes[this.pick(cue, real.takes.length)];
    const caught = awaited ?? (take ? this.library?.get(take) : null);
    if (real && !caught)
      return take && (options.loop || real.late)
        ? this.startLater(take, cue, options, bed, attack)
        : null;
    const bus: Bus = loudCues.has(cue) ? 'loud' : options.position ? 'world' : 'near';
    const output = bed ?? desk.bus(bus);
    const envelope = ctx.createGain();
    const now = ctx.currentTime;
    const clip = !options.loop ? tone.recording : undefined;
    const recording = clip && this.clips.get(clip.key);
    const buffer = recording ?? caught ?? this.fieldSound(ctx, cue);
    const { vary = 0, carry = 1, loops } = manner(cue) ?? {};
    let source: AudioScheduledSourceNode;
    if (buffer) {
      const player = ctx.createBufferSource();
      player.buffer = buffer;
      if (options.loop) player.loop = true;
      // Water carries the same blow as a duller, slower one.
      const medium = (real ? !real.wet : vary) && this.underwater ? 0.7 : 1;
      player.playbackRate.value =
        (recording && clip.rate) ??
        (real?.speed ?? 1) * medium * (1 + vary * (2 * Math.random() - 1));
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
    // The room answers a blow. It leaves tones and recordings, which have their own air, alone.
    const heard =
      !bed && buffer && !recording
        ? (this.passage?.pass(
            envelope,
            options.position,
            carry,
            bus === 'world' ? worldLevel(this.quiet) : 1,
          ) ?? envelope)
        : envelope;
    if (options.position) {
      const [x, y, z] = options.position;
      panner = ctx.createPanner();
      panner.refDistance = carry;
      // Whoever wears headphones can tell whether it is behind them.
      if (bus === 'loud') panner.panningModel = 'HRTF';
      panner.positionX.value = x;
      panner.positionY.value = y;
      panner.positionZ.value = z;
      heard.connect(panner);
      panner.connect(output);
      this.spatial++;
      this.update();
    } else heard.connect(output);

    const gain = envelope.gain;
    const gently = this.gentle && suddenCues.has(cue);
    gain.setValueAtTime(0, now);
    gain.linearRampToValueAtTime(
      (recording ? clip.gain : tone.gain) *
        volume(options.volume ?? 1) *
        (gently ? GENTLE : 1) *
        // Nobody strikes twice with quite the same force.
        (1 - vary * 2 * Math.random()),
      now +
        (options.loop
          ? attack
          : gently
            ? SWELL
            : (tone.attack ?? (buffer && !recording ? 0.001 : 0.015))),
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
      if (heard !== envelope) heard.disconnect();
      panner?.disconnect();
      if (panner) this.spatial--;
    };
    this.voices.add(handle);
    // Leave the splash transient clear before the recovery breath.
    source.start(recording && clip.key === 'breath' ? now + 0.4 : now);
    // Of a hum without an end, one breath is enough.
    const most = !buffer ? tone.seconds : loops ? LONG : 0;
    if (!options.loop && most) {
      gain.linearRampToValueAtTime(0, now + most);
      source.stop(now + most);
    }
    return handle;
  }

  private listenForRain(rain: number, depth: number): void {
    const { context, ambience, library } = this;
    if (!context || !ambience || !library) return;
    // It fades out a few metres down.
    const amount = rain * Math.max(0, 1 - depth / 7);
    if (amount > 0) this.rain ??= new RainVoice(context, ambience, library);
    const roofed = this.shelter !== 'none';
    this.rain?.set(amount, roofed);
    if (!this.rainHeard && amount > 0.12) {
      this.rainHeard = true;
      this.caption(roofed ? 'Rain drums on the roof.' : 'Rain begins to fall.');
    } else if (rain < 0.02) this.rainHeard = false;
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
    if (dt > 0) this.prepare();
    if (
      this.score &&
      this.services &&
      this.camera &&
      this.unlocked &&
      !this.services.clock.paused
    ) {
      this.placeIn -= dt;
      if (this.placeIn <= 0) {
        this.placeIn = 0.25;
        this.camera.position.toArray(this.position);
        this.score.follow(
          this.places(this.services.world.presenceAt?.(this.position) ?? [], this.position),
        );
      }
    }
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
            this.listenForSwimmers(this.services.clock.elapsed);
            const roof = this.services.physics.raycast(this.position, up, 8, solid);
            if (roof && !this.enclosed) this.play(audioCueId('passage_echo'));
            this.enclosed = !!roof;
          }
        }
        // A whole hill overhead keeps more out than any roof.
        const buried = this.desired === 'under_hill';
        const walls = buried ? 0 : this.shelter === 'none' ? 1 : 0.15;
        const [x, y, z] = this.position;
        const sky = this.services.world.groundAt?.(x, z, y)?.open ?? 1;
        const ridge = windExposure(this.position, depth, sky);
        if (!this.exposed && walls * ridge > 0.7) {
          this.exposed = true;
          this.caption('Wind rises over the ridge.');
        } else if (walls * ridge < 0.35) this.exposed = false;
        // Weather finds the sheltered places too.
        const weather = this.services.sky;
        const gale = weather && depth === 0 ? Math.max(0, (weather.wind - 0.25) / 0.75) : 0;
        const exposure = walls * Math.min(1.25, ridge + 0.8 * gale * (0.35 + 0.65 * sky));
        if (weather) this.listenForRain(weather.rain, depth);
        this.coast?.sample(
          this.services.world,
          this.position,
          depth,
          exposure,
          buried || this.shelter !== 'none',
        );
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
    this.maker?.terminate();
    this.clips.clear();
    this.coast?.stop();
    this.coast = undefined;
    for (const voice of this.engines.values()) voice.stop();
    this.room?.stop();
    for (const off of this.subscriptions) off();
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
    this.desk?.dispose();
    this.ambience?.disconnect();
    this.filter?.disconnect();
    void this.context?.close().catch(() => undefined);
  }
}
