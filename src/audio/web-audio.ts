import { Desk, shutOut, worldLevel, type Bus } from './desk';
import { quietToward, quietUnder, type Lid, type Lull } from './lull';
import {
  askingCues,
  beatCues,
  bodyCues,
  dangerCues,
  innerCues,
  looseCues,
  greetingCues,
  loudCues,
  roarCues,
  smallCues,
  songCues,
  suddenCues,
} from './who-speaks';
import { scorePhrases, type StoryScore } from './score';
import { EngineVoice, roomVoice, voices } from './engine-voice';
import { Rendering, type FieldSound } from './field-sounds';
import { finer, lasting, refined } from './fine';
import { computed, takes } from './computed';
import { Tape } from './tape';
import { Library } from './library';
import { everyNote } from './orchestra';
import { early, recorded } from './recorded';
import type { Speakers } from './open-mic';
import type { MadeSound, SoundOrder } from './sound.worker';
import { EDGE, greeting, listenTo, saying, throatOf, type Heard, type Throat } from './throat';
import type { Led } from './corners';
import type { Passage, SoundLayer } from './layer';
import { RainVoice, type Cover } from './rain-voice';
import { Coast, windExposure } from './coast';
import { Quaternion, Vector3 } from 'three';
import { bearing, lays } from './field';
import type { Point } from './point';
import type { Both } from './two-ears';
import { EarAudition, earsFor, USUAL } from './audition';
import { WornEars } from './worn-ears';
import {
  SYSTEM_ORDER,
  audioCueId,
  type AudioService,
  type AudioCueId,
  type AudioHandle,
  type Audition,
  type Ears,
  type GameEventMap,
  type GameSystem,
  type GameServices,
  type Listening,
  type Medium,
  type RegionId,
  type ContentService,
  type PlayOptions,
  type Speaker,
  type Presence,
  type Unsubscribe,
  type Vec3,
  type Whence,
} from '../contracts';

const up: Vec3 = [0, 1, 0];
const solid = ['static'] as const;

interface Voice {
  readonly gain: number;
  readonly caption?: string;
}

type Phase = GameEventMap['player:dive-changed']['phase'];

// Entry and exit already follow the interpolated camera. Breath updates can repeat
// within one phase, and a fresh spawn or restore can report ready directly.
export function diveCue(previous: Phase, phase: Phase, left = 1): AudioCueId | null {
  if (previous === phase) return null;
  switch (phase) {
    case 'low':
      return audioCueId('breath_low');
    case 'ascending':
      return audioCueId('breath_ascent');
    case 'recovering':
      // Whoever had none left gasps for it, which is louder (last-air.ts).
      return previous === 'ascending' && left <= 0.02 ? null : audioCueId('breath_recovery');
    case 'ready':
      return previous === 'recovering' ? audioCueId('breath_full') : null;
    case 'submerged':
      return null;
  }
}

/** Seconds of something that has no end of its own, where nobody is going to stop it. */
const LONG = 2;

/** Everything that can be heard, recorded or computed. */
const cues: ReadonlyMap<AudioCueId, Voice> = new Map<AudioCueId, Voice>([...computed, ...recorded]);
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

const songs: ReadonlySet<string> = new Set(songCues);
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
  drill: 'A drill grinds into rock.',
} as const;

/** Quiet enough that nothing small dares to say anything. */
export const SPEECHLESS = 0.45;
/** So much of a cold layer in between, and it is as good as silent. */
const MUTED = 0.6;
/** How far the music of a place draws back when one side of the world has. */
const MAKES_ROOM = 0.6;

/** What is left of the usual spread of chance, for an animal that somebody could know by its voice. */
const OWN = 0.25;
const greets: ReadonlySet<AudioCueId> = new Set([...greetingCues, ...askingCues]);

/** What is left of a sudden sound for somebody who asked for that, and the seconds it takes to come. */
const GENTLE = 0.38;
const SWELL = 0.18;
/** From closer than this a sound is simply here. */
const HERE = 2.5;

/** So many sounds at once can have a place that each ear hears in its own way. More only have a side. */
const PLACED = 28;
/** Seconds of a sound in which a way can open or close. A shorter one is over before that. */
const BRIEF = 0.8;
/** Seconds between two directions of one sound, so that it is wide and not in the middle of the head. */
const APART = 0.011;
/** Metres a second in air, and the seconds that a sound is late by at most. Water is too fast to notice. */
const SPEED = 343;
const LATEST = 1.5;
/** Water closing over the head, or falling away from it. */
const allOver: readonly Vec3[] = [bearing(300, 20), bearing(60, 20), bearing(180, 45)];

/** Hertz that come in from outside: all of them in the open, and these into a cave in a storm. */
const OPEN = 20000;
const CAVE = 1300;
/** Metres of sea above the head at which the roof is under it too. */
const ROOF = 2.5;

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

/** A sound, and where whoever makes it has got to. */
interface Moving {
  readonly along: () => Vec3;
  readonly point: Point;
  readonly led: Led | undefined;
}

export class WebAudio implements AudioService, GameSystem {
  readonly id = 'audio';
  readonly order = SYSTEM_ORDER.audio;
  private context?: AudioContext;
  private desk?: Desk;
  private tape?: Tape;
  /** The desk of whatever is heard beside the game, and is in no part of its mix. */
  private beside: Desk | null = null;
  /** How far the world has drawn back, from 0 to 1. */
  private quiet = 0;
  /** All that is left of the world for now. */
  private left: ReadonlySet<AudioCueId> | null = null;
  /** The sides that have gone quiet before the rest of it. */
  private lulls: readonly Lull[] = [];
  /** A cold layer over their head. */
  private roof: Lid = { y: Infinity, much: 0 };
  private ambience?: GainNode;
  private filter?: BiquadFilterNode;
  private library?: Library;
  /** Keyed by voice, because a sound and its uncaptioned repeat are the same samples. */
  private readonly rendered = new Map<FieldSound['voice'], AudioBuffer>();
  private readonly renderings = new Map<FieldSound['voice'], Rendering>();
  /** Makes every sound before it is wanted, away from the frame. Null once it has, or if it cannot. */
  private maker: Worker | null = null;
  /** What is left to make between frames, where there is no worker to do it. */
  private ahead: readonly FieldSound[] = [];
  /** Which way each sound that has several was made last. */
  private readonly taken = new Map<AudioCueId, number>();
  /** What a recording is like, for whoever has a voice of their own to put into it. */
  private readonly heard = new WeakMap<AudioBuffer, Heard>();
  private coast: Coast | undefined;
  private current: AudioHandle | null = null;
  /** The region has a water of its own to be heard, and none of the open sea. */
  private apart = false;
  private places: (places: readonly Presence[], at: Vec3) => readonly Presence[] = (places) =>
    places;
  private underwater = false;
  private readonly engines = new Map<keyof typeof voices, EngineVoice>();
  private readonly enginesHeard = new Set<string>();
  private room: EngineVoice | undefined;
  private roomHeard = false;
  private rain: RainVoice | undefined;
  private rainHeard = false;
  private patterHeard = false;
  /** How bad the weather is outside, from 0 to 1. */
  private foul = 0;
  private edge = 0;
  private shelter: 'none' | 'powered' | 'dark' = 'none';
  private deep = false;
  private enclosed = false;
  private sampleIn = 0;
  private placeIn = 0;
  private services?: Pick<GameServices, 'bus' | 'world' | 'clock' | 'physics' | 'sky'>;
  private bed: AudioHandle | null = null;
  /** The old record that plays in a home. */
  private record: { readonly cue: AudioCueId; readonly handle: AudioHandle | null } | null = null;
  private desired: AudioCueId | null = null;
  private level = 1;
  private gentle = false;
  private held = 0;
  private heed = 0;
  private slept = 0;
  private listening: Listening = 'inzone';
  private whose: Ears = USUAL;
  /** Those of somebody else, once they were first wanted. */
  private wearing: WornEars | null = null;
  private readonly events = new AbortController();
  private readonly subscriptions: Unsubscribe[] = [];
  private readonly voices = new Set<AudioHandle>();
  private camera?: GameServices['render']['camera'];
  private readonly vector = new Vector3();
  private readonly position: [number, number, number] = [0, 0, 0];
  private readonly forward: [number, number, number] = [0, 0, -1];
  private readonly top: [number, number, number] = [0, 1, 0];
  private readonly turn = new Quaternion();
  private spatial = 0;
  /** Sounds that are still under way while whoever makes them goes on. */
  private readonly moving = new Set<Moving>();
  private exposed = false;
  private pulseCycle = -1;
  private readonly layers: SoundLayer[] = [];
  private passage: Passage | undefined;
  private swimmers: readonly { readonly position: Vec3 }[] = [];

  /** What the game itself sounds like, for a microphone that must not take it for somebody. */
  async speakers(): Promise<Speakers | null> {
    if (!this.unlocked) await this.resume();
    const { context, desk } = this;
    return context && desk ? { context, out: desk.out } : null;
  }

  /**
   * Somebody's own voice comes back through the same ears and headphones as the game, but over a desk
   * and a context of its own. Nothing of it gets into the mix, or into what the camera keeps.
   */
  aside(context: AudioContext | null): Desk | null {
    this.beside?.dispose();
    this.beside = context && new Desk(context, this.level, this.listening);
    this.beside?.sleep(this.slept);
    return this.beside;
  }
  /** They wear headphones, as far as they have said. */
  get worn(): boolean {
    return this.listening !== 'speakers';
  }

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
    // The music of a place is on no side at all, so it leaves early, or nobody would hear one go dead.
    const side = MAKES_ROOM * Math.max(this.roof.much, ...this.lulls.map(({ much }) => much));
    this.score?.hush(Math.max(quiet, side), gloom);
  }

  /**
   * The sides that something large comes from. What lies all round stops there first, and so do the
   * small voices, while the other side still sounds as it did.
   */
  lull(lulls: readonly Lull[]) {
    this.lulls = lulls;
    this.shade();
  }

  /** There is a cold layer at some height over them, and next to nothing of what is above it is heard. */
  lid(roof: Lid) {
    this.roof = roof;
    this.shade();
  }

  private shade() {
    const { lulls, roof } = this;
    const quiet = Math.max(this.quiet, shutOut(this.held, this.heed));
    const all = worldLevel(quiet);
    this.desk
      ?.field('world')
      .shade((way) => worldLevel(quietToward(way, quietUnder(way, quiet, roof.much), lulls)) / all);
  }

  /** How quiet it is where something would be heard from, from 0 to 1. */
  quietAt([x, y, z]: Vec3): number {
    const quiet = y > this.roof.y ? Math.max(this.quiet, this.roof.much) : this.quiet;
    if (!this.lulls.length || !this.camera) return quiet;
    const { x: ex, y: ey, z: ez } = this.camera.position;
    const [dx, dy, dz] = [x - ex, y - ey, z - ez];
    const far = Math.hypot(dx, dy, dz) || 1;
    return quietToward([dx / far, dy / far, dz / far], quiet, this.lulls);
  }

  /** Have the recordings of these here before they are wanted, or let go of them again. */
  ready(names: Iterable<AudioCueId>, here: boolean) {
    for (const name of names)
      for (const take of recorded.get(name)?.takes ?? []) {
        if (here) void this.library?.load(take);
        else this.library?.release(take);
      }
  }

  /** They hold their breath, from 0 to 1, and there is nothing left but their own body. */
  hold(held: number) {
    this.held = held;
    this.desk?.hold(held);
  }

  /** They have shut their eyes to listen, that well from 0 to 1. What is far off comes forward. */
  attend(heed: number) {
    this.heed = heed;
    this.desk?.attend(heed);
  }

  /**
   * How far each ear is shut, from 0 to 1, and how much water has stayed in it. What comes from inside
   * them is as loud as ever, or louder.
   */
  ears(shut: Both, lodged: Both) {
    this.desk?.ears(shut, lodged);
    this.beside?.ears(shut, lodged);
  }

  /** How soundly they sleep, from 0 to 1. The world and the music leave them alone. */
  sleep(slept: number) {
    this.slept = slept;
    this.desk?.sleep(slept);
    this.beside?.sleep(slept);
  }

  /** Listen along, so that `overheard` has what was heard before it. Call it as often as is convenient. */
  listenAlong(on: boolean) {
    this.tape?.run(on);
  }

  /** What the world sounds like round this moment. It is there some seconds later, or null. */
  overheard(): Promise<Blob | null> {
    return this.tape?.keep().catch(() => null) ?? Promise.resolve(null);
  }

  /** Say in words what can only be heard, and which way, to somebody who has captions on. */
  remark(text: string, at?: Vec3) {
    const from = at && this.whence(at);
    if (!this.captionsEnabled()) return;
    this.services?.bus.emit('ui:notification', { kind: 'sound', text, ...(from && { from }) });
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
    // A finger only counts for the browser once it has left the glass.
    window.addEventListener('pointerup', unlock, options);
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
    let left = 1;
    this.subscriptions.push(
      bus.on('player:dive-changed', ({ phase, breath }) => {
        const cue = diveCue(previous, phase, left);
        previous = phase;
        left = breath;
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
        this.eject(0.5);
      }),
      bus.on('audio:cue', ({ cue, position, pace, voice, along }) => {
        const handle = this.play(cue, {
          ...(position && { position }),
          ...(pace && { pace }),
          ...(voice && { voice }),
          ...(along && { along }),
        });
        if (!cue.startsWith('tape_')) return;
        // One at a time. The button that stops it is a cue like the rest.
        this.eject(0.12);
        this.record = cue === 'tape_stop' ? null : { cue, handle };
      }),
      bus.on('discovery:recorded', () => {
        this.play(audioCueId('journal_entry'));
      }),
      bus.on('engine:load', ({ engine, load, noise }) => {
        if (!this.unlocked || !this.context || !this.desk || !this.library) return;
        if (load > 0 && !this.enginesHeard.has(engine)) {
          this.enginesHeard.add(engine);
          this.caption(engineWords[engine]);
        }
        let voice = this.engines.get(engine);
        if (!voice) {
          voice = new EngineVoice(
            this.context,
            this.desk.near,
            this.library,
            voices[engine],
            this.desk.field('near'),
            this.layers.map((layer) => layer.outside?.(engine)).find(Boolean),
          );
          this.engines.set(engine, voice);
        }
        voice.set(load, noise);
      }),
      bus.on('shelter:changed', ({ inside, powered }) => {
        this.shelter = inside ? (powered ? 'powered' : 'dark') : 'none';
        this.settle();
      }),
      bus.on('weather:thunder', ({ distance, away = 0, from: storm }) => {
        // Over the deep the whole sea is part of the storm. Anywhere else it is somebody else's.
        if (this.deep && (this.services?.sky?.local?.swell ?? 0) > 0.3)
          this.play(audioCueId('thunder_below'), {
            volume: 1 - 0.45 * distance,
            toward: [bearing(360 * distance, 60), bearing(360 * distance + 140, 40)],
            apart: 0.3,
          });
        if (this.deep || this.desired === 'under_hill') return;
        const { cover } = this;
        // It breaks somewhere in the sky, and rolls away from there over the rest of it.
        const from = storm
          ? (Math.atan2(storm[0], -storm[1]) * 180) / Math.PI
          : 360 * Math.random();
        // One that is still on its way only mutters along the horizon.
        const spread = storm ? [0, 14, 30] : [0, 75, 150];
        const wall = cover === 'none' ? 20000 : cover === 'rock' ? 1800 : 700;
        const dull = Math.min(wall, away ? 2600 / (1 + 0.5 * away) : wall);
        const way = Math.random() < 0.5 ? 1 : -1;
        const muffled = this.underwater
          ? 0.25
          : cover === 'none'
            ? 1
            : cover === 'rock'
              ? 0.7
              : 0.5;
        this.play(audioCueId(distance < 0.45 ? 'thunder_near' : 'thunder_far'), {
          volume: muffled * (1 - 0.4 * distance) * (1 - 0.07 * away),
          toward: spread.map((on) => bearing(from + way * on, storm ? 8 : 50 - 30 * distance)),
          apart: 0.22,
          ...(dull < 20000 && { dull }),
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
      // Somewhat more of a head start than usual. On a busy computer sound would tear without it.
      const ctx = new AudioContext({ latencyHint: 0.03 });
      const desk = new Desk(ctx, this.level, this.listening);
      this.desk = desk;
      this.tape = new Tape(ctx, desk.outside);
      desk.hush(this.quiet);
      desk.hold(this.held);
      desk.attend(this.heed);
      desk.sleep(this.slept);
      const library = new Library(ctx, this.events.signal);
      this.library = library;
      library.prepare(early);
      this.score?.connect(ctx, desk.music, this.events.signal, library);
      library.stock(everyNote());
      const { round } = desk.field('world');
      this.ambience = ctx.createGain();
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = this.edge = this.cutoff();
      this.ambience.connect(this.filter);
      this.filter.connect(round);
      this.context = ctx;
      this.makeAhead(ctx);
      for (const layer of this.layers)
        layer.connect(
          ctx,
          desk.bus(layer.bus ?? 'world'),
          this.events.signal,
          this.caption,
          library,
          desk.field(layer.bus ?? 'world'),
        );
    }
    if (this.whose !== USUAL && !this.wearing) void this.putOn();
    await this.context.resume();
    if (this.desired && !this.bed) {
      this.setAmbience(this.desired);
      if (this.desired === 'basin_air') this.caption('A light wind blows.');
    }
    if (this.underwater && !this.current) this.startCurrent();
    if (this.shelter !== 'none') this.settle();
  }

  private readonly caption = (text: string) => {
    // A held breath takes the music away, and so do shut eyes, so there is none to read about.
    if (Math.max(this.held, this.heed) > 0.5 && text.startsWith('Music')) return;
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

  /** Seconds that a sound is on its way. */
  private delay([x, y, z]: Vec3): number {
    if (this.underwater) return 0;
    const [ex, ey, ez] = this.position;
    return Math.min(LATEST, Math.hypot(x - ex, y - ey, z - ez) / SPEED);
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

  /** One of so many recordings of a sound, and never the one before again, unless it is a greeting. */
  private pick(cue: AudioCueId, ways: number, voice?: Speaker): number {
    if (ways < 2) return 0;
    const own = voice && greeting(cue, voice, ways);
    if (typeof own === 'number') return own;
    const last = this.taken.get(cue) ?? 0;
    const next = (last + 1 + Math.floor(Math.random() * (ways - 1))) % ways;
    this.taken.set(cue, next);
    return next;
  }

  private listenTo(buffer: AudioBuffer): Heard {
    let heard = this.heard.get(buffer);
    if (!heard)
      this.heard.set(buffer, (heard = listenTo(buffer.getChannelData(0), buffer.sampleRate)));
    return heard;
  }

  /** The mouth of one animal, which lets some of its voice through better than the rest. */
  private mouth(
    ctx: AudioContext,
    throat: Throat,
    middle: number,
    into: AudioNode,
  ): BiquadFilterNode {
    const [ring, dip] = [ctx.createBiquadFilter(), ctx.createBiquadFilter()];
    for (const [filter, off, much] of [
      [ring, throat.ring, throat.decibels],
      [dip, throat.dip, -throat.decibels],
    ] as const) {
      filter.type = 'peaking';
      filter.frequency.value = Math.min(OPEN, Math.max(60, middle * off));
      filter.Q.value = 0.9;
      filter.gain.value = much;
    }
    ring.connect(dip).connect(into);
    return ring;
  }

  private fieldSound(ctx: AudioContext, cue: AudioCueId): AudioBuffer | undefined {
    const sound = computed.get(cue);
    return sound && this.compute(ctx, sound);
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
    const { samples } = rendering;
    return this.keep(
      ctx,
      sound,
      sound.rate ? finer(samples, refined(sound.rate) / sound.rate, sound.loops) : samples,
    );
  }

  private keep(
    ctx: AudioContext,
    sound: FieldSound,
    samples: Float32Array<ArrayBuffer>,
  ): AudioBuffer {
    const rate = sound.rate ? refined(sound.rate) : ctx.sampleRate;
    const buffer = ctx.createBuffer(1, samples.length, rate);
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

  private get cover(): Cover {
    if (this.underwater) return 'none';
    if (this.shelter !== 'none') return 'roof';
    return this.passage?.underRock ? 'rock' : 'none';
  }

  /** Walls keep the weather out, and water keeps more out still. A cave is open at one end. */
  private cutoff(): number {
    if (this.underwater) return 180;
    const { cover } = this;
    return cover === 'roof' ? 460 : cover === 'rock' ? OPEN * (CAVE / OPEN) ** this.foul : OPEN;
  }

  /** Slide to what gets through now. */
  private muffle(seconds: number): void {
    const edge = this.cutoff();
    if (!this.context || !this.filter || Math.abs(edge - this.edge) < 0.02 * edge) return;
    this.edge = edge;
    this.filter.frequency.setTargetAtTime(edge, this.context.currentTime, seconds);
  }

  /** Being indoors: the world outside goes dull, and a powered room hums. */
  private settle(): void {
    const { context: ctx } = this;
    if (!ctx || !this.desk || !this.library || !this.unlocked) return;
    this.muffle(0.35);
    const powered = this.shelter === 'powered';
    if (powered)
      this.room ??= new EngineVoice(
        ctx,
        this.desk.near,
        this.library,
        roomVoice,
        this.desk.field('near'),
      );
    this.room?.set(powered ? 1 : 0);
    if (!powered || this.roomHeard) return;
    this.roomHeard = true;
    this.caption('Ventilation hums quietly.');
  }

  private changeMedium(medium: Medium, depth: number): void {
    const wet = medium === 'water';
    if (this.underwater === wet) return;
    this.underwater = wet;
    this.sampleIn = 0;
    // Water shuts it at once. On the way out the whole wind at once would be a burst of static.
    this.muffle(wet ? 0.045 : 0.4);
    if (wet) {
      this.startCurrent();
      this.play(audioCueId('water_entry'), { toward: allOver });
      this.checkDepth(depth);
    } else {
      this.deep = false;
      this.enclosed = false;
      this.current?.stop(0.25);
      this.current = null;
      this.play(audioCueId('water_surface'), { toward: allOver });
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

  expect(cues: readonly AudioCueId[]): void {
    this.library?.prepare(new Set(cues.flatMap((cue) => recorded.get(cue)?.takes ?? [])));
  }

  soften(on: boolean): void {
    this.gentle = on;
  }

  listenOn(listening: Listening): void {
    if (listening === this.listening) return;
    this.listening = listening;
    this.desk?.listen(listening);
    this.beside?.listen(listening);
  }

  /** Until they are here, and if they never come, it is the usual ones. */
  wear(ears: Ears): void {
    if (ears === this.whose) return;
    this.whose = ears;
    void this.putOn();
  }

  private async putOn(): Promise<void> {
    const { context, desk, whose: ears } = this;
    if (!context || !desk) return;
    if (ears === USUAL) {
      desk.wear(null);
      return;
    }
    try {
      const heard = await earsFor(ears, context.sampleRate);
      const worn = this.wearing ?? (await WornEars.make(context));
      if (this.wearing && this.wearing !== worn) worn.dispose();
      else this.wearing = worn;
      // They may have chosen others by now.
      if (ears !== this.whose || this.events.signal.aborted) return;
      this.wearing.wear(heard);
      desk.wear(this.wearing);
    } catch {
      desk.wear(null);
    }
  }

  async audition(): Promise<Audition | null> {
    if (!this.unlocked) await this.resume();
    const { context, desk, library } = this;
    if (!context || !desk || !library) return null;
    desk.compare(true);
    return new EarAudition(
      context,
      desk.trial,
      this.listening,
      (take) => library.load(take),
      () => {
        desk.compare(false);
      },
    );
  }

  setMasterVolume(value: number): void {
    this.level = volume(value);
    this.desk?.volume(this.level);
    this.beside?.volume(this.level);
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

  only(cues: ReadonlySet<AudioCueId> | null): void {
    this.left = cues;
  }

  play(cue: AudioCueId, options: PlayOptions = {}): AudioHandle | null {
    if (this.left && options.position && !this.left.has(cue)) return null;
    if (this.score && scorePhrases(cue)) return this.score.play(cue, this.caption, options.motif);
    if (smallCues.has(cue)) {
      const { position } = options;
      if ((position ? this.quietAt(position) : this.quiet) > SPEECHLESS) return null;
    }
    const text = cues.get(cue)?.caption ?? again(cue);
    const led = this.lead(cue, options);
    // Nobody is told of what doesn't come through.
    const lost = !!led && led.veil > MUTED && !led.manner.danger;
    if (text && !lost) this.describe(cue, text, led?.where(this.position) ?? options.position);
    return this.start(cue, options, undefined, undefined, undefined, led);
  }

  /** Two minutes of music take as much room as everything else that is here, so it is put away. */
  private eject(seconds: number): void {
    const { record } = this;
    this.record = null;
    if (!record) return;
    record.handle?.stop(seconds);
    for (const take of recorded.get(record.cue)?.takes ?? []) this.library?.release(take);
  }

  /** Something with a place comes the way that is open to it. */
  private lead(cue: AudioCueId, { position, direct }: PlayOptions): Led | undefined {
    if (!position || direct || !this.unlocked || beatCues.has(cue)) return undefined;
    return this.passage?.lead?.(position, {
      carry: manner(cue)?.carry ?? 1,
      danger: loudCues.has(cue) || dangerCues.has(cue),
      loose: looseCues.has(cue),
      deep: songs.has(cue),
    });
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
      if (buffer && !stopped) voice = this.start(cue, options, bed, attack, take);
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
    arrived?: string,
    known?: Led,
  ): AudioHandle | null {
    const { context: ctx, desk } = this;
    const sound = cues.get(cue);
    if (!ctx || !desk || !sound || !this.unlocked) return null;
    const real = recorded.get(cue);
    const take = arrived ?? real?.takes[this.pick(cue, real.takes.length, options.voice)];
    const caught = take ? this.library?.get(take) : null;
    if (real && !caught)
      return take && (options.loop || real.late)
        ? this.startLater(take, cue, options, bed, attack)
        : null;
    const bus: Bus =
      loudCues.has(cue) || bodyCues.has(cue)
        ? 'loud'
        : options.position
          ? 'world'
          : options.ear
            ? 'canal'
            : innerCues.has(cue)
              ? 'bones'
              : 'near';
    const output = bed ?? desk.bus(bus);
    const envelope = ctx.createGain();
    const now = ctx.currentTime + (options.position ? this.delay(options.position) : 0);
    const buffer = caught ?? this.fieldSound(ctx, cue);
    if (!buffer) return null;
    const { vary = 0, carry = 1, loops } = manner(cue) ?? {};
    // Water carries the same blow as a duller, slower one.
    const medium = (real ? !real.wet : vary) && this.underwater ? 0.7 : 1;
    // Somebody with a voice of their own keeps to it. Chance would make each of them sound like others.
    const throat = caught && options.voice ? throatOf(cue, options.voice) : null;
    const loose = throat ? OWN * vary : vary;
    const asked = (real?.speed ?? 1) * (options.pace ?? 1) * (throat?.pace ?? 1);
    const pace = asked * medium * (1 + loose * (2 * Math.random() - 1));
    const make = (speed: number) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (options.loop) source.loop = true;
      source.playbackRate.value = speed;
      return source;
    };
    const source = make(pace);
    const heardAs = throat?.decibels ? this.listenTo(buffer) : null;
    const said =
      throat && heardAs && greets.has(cue)
        ? saying(throat.habit, heardAs, buffer.duration, pace, askingCues.has(cue))
        : [];
    const wait = now + (real?.wait ?? 0);
    /** When all of it begins, and what is said before or after that. */
    let begins = wait;
    const bits: AudioBufferSourceNode[] = [];
    let ends = source;
    // The hum of a place is on every side of it: some copies, each from its own.
    const others: AudioBufferSourceNode[] = [];
    if (bed) {
      const { channels, of } = lays.horizon;
      const all = ctx.createChannelMerger(of);
      all.connect(envelope);
      for (const [i, channel] of channels.entries()) {
        const copy = i ? make(pace * (1 + 0.007 * (i % 2 ? i : -i))) : source;
        copy.connect(all, 0, channel);
        if (i) others.push(copy);
      }
    } else {
      let into: AudioNode = envelope;
      if (options.dull) {
        const wall = ctx.createBiquadFilter();
        wall.type = 'lowpass';
        wall.frequency.value = options.dull;
        wall.connect(envelope);
        into = wall;
      }
      if (throat && heardAs) into = this.mouth(ctx, throat, heardAs.middle * pace, into);
      source.connect(into);
      for (const { at, from, long, pace: speed, level } of said) {
        if (level === 1) {
          begins = wait + at;
          continue;
        }
        const bit = make(speed);
        const edge = ctx.createGain();
        const [start, end] = [wait + at, wait + at + long / speed];
        edge.gain.setValueAtTime(0, start);
        edge.gain.linearRampToValueAtTime(level, start + EDGE);
        edge.gain.setValueAtTime(level, end - EDGE);
        edge.gain.linearRampToValueAtTime(0, end);
        bit.connect(edge).connect(into);
        bit.start(start, from, lasting(long, speed));
        bits.push(bit);
        if (at > 0 && end > begins + buffer.duration / pace) ends = bit;
      }
      if (throat && throat.bend !== 1 && !options.loop) {
        source.playbackRate.setValueAtTime(pace, begins);
        source.playbackRate.linearRampToValueAtTime(
          pace * throat.bend,
          begins + buffer.duration / pace,
        );
      }
    }
    /** What has to be let go of when it is over. */
    const placed: Point[] = [];
    let moves: Moving | undefined;
    const late: AudioNode[] = [];
    const found = bed ? undefined : (known ?? this.lead(cue, options));
    const long = options.loop || buffer.duration / pace > BRIEF;
    const led = found && (long || !found.plain) ? found : undefined;
    // The room answers a blow. It leaves beds, which have their own air, alone.
    const heard =
      !bed && !options.ear
        ? (this.passage?.pass(
            envelope,
            options.position,
            carry,
            bus === 'world' ? worldLevel(this.quiet) : 1,
            led,
          ) ?? envelope)
        : envelope;
    if (options.position) {
      // The camera may have gone somewhere else since the last frame.
      this.update();
      const point = desk.field(bus).point(this.spare <= 0);
      point.refDistance = carry;
      if (led) this.passage?.follow?.(led, point);
      else point.place(options.position);
      heard.connect(point.input);
      placed.push(point);
      this.spatial++;
      if (options.along && long) this.moving.add((moves = { along: options.along, point, led }));
    } else if (options.toward?.length) {
      const { apart = APART } = options;
      for (const [i, way] of options.toward.entries()) {
        const point = desk.field(bus).point();
        point.toward(way);
        const behind = ctx.createDelay(Math.max(0.05, i * apart));
        behind.delayTime.value = i * apart;
        heard.connect(behind).connect(point.input);
        late.push(behind);
        placed.push(point);
      }
    } else if (options.ear) {
      const side = ctx.createStereoPanner();
      side.pan.value = options.ear;
      heard.connect(side).connect(output);
      late.push(side);
    } else heard.connect(output);
    // As much in all as it would be in the middle of the head.
    const share = bed
      ? Math.sqrt(2 / lays.horizon.channels.length)
      : Math.sqrt(2 / (options.toward?.length || 2));

    const gain = envelope.gain;
    const gently = this.gentle && suddenCues.has(cue);
    gain.setValueAtTime(0, now);
    gain.linearRampToValueAtTime(
      sound.gain *
        share *
        (throat?.level ?? 1) *
        volume(options.volume ?? 1) *
        (gently ? GENTLE : 1) *
        // Nobody strikes twice with quite the same force.
        (1 - loose * 2 * Math.random()),
      now + (options.loop ? (real?.rise ?? attack) : gently ? SWELL : 0.001),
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
        for (const each of [source, ...others, ...bits]) each.stop(at + fade);
      },
    };
    ends.onended = () => {
      stopped = true;
      this.voices.delete(handle);
      for (const each of [source, ...others, ...bits]) each.disconnect();
      envelope.disconnect();
      if (heard !== envelope) heard.disconnect();
      if (led) this.passage?.leave?.(led);
      if (moves) this.moving.delete(moves);
      // What was sent last is still on its way through them.
      const { apart = APART, toward: ways = [] } = options;
      const gone = () => {
        for (const node of late) node.disconnect();
        for (const point of placed) point.drop();
      };
      if (ways.length > 1) window.setTimeout(gone, 1000 * (ways.length * apart + 0.1));
      else gone();
      if (options.position) this.spatial--;
    };
    this.voices.add(handle);
    if (options.loop) source.start(begins);
    else source.start(begins, 0, lasting(buffer.duration, pace));
    for (const [i, each] of others.entries())
      each.start(now, (buffer.duration * (0.382 * (i + 1))) % buffer.duration);
    // Of a hum without an end, one breath is enough.
    if (!options.loop && loops) {
      gain.linearRampToValueAtTime(0, now + LONG);
      source.stop(now + LONG);
    }
    return handle;
  }

  /** `sky` is how much of it can be seen from here: none far down in a cave. */
  private listenForRain(rain: number, depth: number, sky: number): void {
    const { context, ambience, library, desk, cover } = this;
    if (!context || !ambience || !library || !desk) return;
    // It fades out a few metres down, and a room with the sea over it has no rain on its roof.
    const over = this.services?.world.sampleWater(this.position).around ?? 0;
    const amount =
      rain * Math.max(0, 1 - depth / 7) * Math.min(1, Math.max(0, (ROOF - over) / (ROOF - 1)));
    if (amount > 0)
      this.rain ??= new RainVoice(context, ambience, desk.field('world').round, library);
    this.rain?.set(amount, cover, cover === 'rock' ? 0.35 + 0.65 * Math.min(1, sky / 0.4) : 1);
    if (rain < 0.02) this.rainHeard = this.patterHeard = false;
    if (amount <= 0.12) return;
    if (cover !== 'none' && !this.patterHeard) {
      this.patterHeard = this.rainHeard = true;
      this.caption(
        cover === 'rock' ? 'Rain patters on the rock overhead.' : 'Rain patters on the roof.',
      );
    } else if (!this.rainHeard) {
      this.rainHeard = true;
      this.caption('Rain begins to fall.');
    }
  }

  /** How many more sounds can have a place that each ear hears in its own way. */
  get spare(): number {
    return PLACED - this.layers.reduce((sum, { placed = 0 }) => sum + placed, this.spatial);
  }

  /** A long call goes along with the mouth that it comes out of. */
  private carryOn(): void {
    for (const { along, point, led } of this.moving) {
      const [x, y, z] = along();
      // It may have gone from the world before its call was over.
      if (!Number.isFinite(x + y + z)) continue;
      led?.move([x, y, z]);
      if (led?.plain ?? true) point.place([x, y, z]);
    }
  }

  /** Where the head is. Everything with a direction is turned round it, and never the browser's own listener. */
  setListener(at: Vec3, ahead: Vec3, top: Vec3 = up): void {
    this.desk?.turn(at, ahead, top);
    this.beside?.turn(at, ahead, top);
  }

  update(dt = 0): void {
    if (dt > 0) {
      this.prepare();
      this.carryOn();
    }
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
        const blows = weather?.gust ?? weather?.wind ?? 0;
        const gale = depth === 0 ? Math.max(0, (blows - 0.25) / 0.75) : 0;
        const exposure = walls * Math.min(1.25, ridge + 0.8 * gale * (0.35 + 0.65 * sky));
        this.foul = weather
          ? Math.min(1, Math.max(0, 1.6 * weather.rain, (weather.wind - 0.35) / 0.4))
          : 0;
        this.muffle(0.35);
        if (weather) this.listenForRain(weather.rain, depth, sky);
        this.coast?.sample(
          this.services.world,
          this.position,
          depth,
          exposure,
          buried || this.shelter !== 'none',
          weather?.drift,
          weather?.sea,
        );
      }
    }
    if (!this.unlocked || !this.camera) return;
    this.camera.getWorldPosition(this.vector).toArray(this.position);
    this.camera.getWorldDirection(this.vector).toArray(this.forward);
    // Looking straight down there is still a left and a right.
    this.vector.set(0, 1, 0).applyQuaternion(this.camera.getWorldQuaternion(this.turn));
    this.vector.toArray(this.top);
    this.setListener(this.position, this.forward, this.top);
  }

  dispose(): void {
    if (this.events.signal.aborted) return;
    this.events.abort();
    this.maker?.terminate();
    this.coast?.stop();
    this.coast = undefined;
    for (const voice of this.engines.values()) voice.stop();
    this.room?.stop();
    for (const off of this.subscriptions) off();
    for (const voice of this.voices) voice.stop();
    this.voices.clear();
    this.tape?.dispose();
    this.desk?.dispose();
    this.beside?.dispose();
    this.ambience?.disconnect();
    this.filter?.disconnect();
    void this.context?.close().catch(() => undefined);
  }
}
