import { Vector3 } from 'three';
import { z } from 'zod';
import {
  SYSTEM_ORDER,
  type AudioCueId,
  type CreatureDefinition,
  type GameServices,
  type GameSystem,
  type Looming,
  type SaveSectionProvider,
  type Unsubscribe,
} from '../contracts';
import { pack } from './keep';
import { dreamOf, feelings, KEPT, remember, TIRED, type Dream, type Memory } from './plan';
import { telling } from './relief';

const { floor, hypot, max } = Math;

/** Seconds between two pictures. Fear does not wait as long. */
const APART = 20;
const FEAR_APART = 6;
/** Seconds in which a moment has to be seen, or it has gone by. */
const LASTS = 4;
/** Seconds without anything worth it, after which they only remember being here. */
const DULL = 150;
const FIRST = 40;
/** Metres and seconds from which a voice still belongs to what they see. */
const [HEARD, RINGS] = [55, 14];
/** Metres to something harmless that is large enough to stand in awe of. */
const GRAND = 45;

const picture = (kind: string) => z.string().startsWith(`data:image/${kind};base64,`).max(900_000);
const section = z.object({
  nights: z.number().int().min(0),
  since: z.number().int().min(0),
  awake: z.number().min(0),
  memories: z
    .array(
      z.object({
        of: z.string().max(120),
        feeling: z.enum(feelings),
        night: z.number().int().min(0),
        look: picture('jpeg'),
        far: picture('png'),
        fov: z.number().min(10).max(170),
        wide: z.number().min(0.2).max(6),
        voice: z.string().max(80).optional(),
        habit: z.string().max(80).optional(),
        dreamt: z.number().int().min(0),
      }),
    )
    .max(KEPT),
});
type DreamSave = z.infer<typeof section>;

export interface Mind {
  /** They look out of their own eyes, at the world and at nothing else. */
  readonly free: () => boolean;
  /** Walls that somebody built are round them. Nobody dreams of those. */
  readonly housed: () => boolean;
  readonly looming: () => readonly Looming[];
  /** An animal has its head in their hand, and how such a one lives. */
  readonly strokes: () => boolean;
  readonly strokedHabit?: string;
  /** Is this sound the voice of an animal? */
  readonly voices: (cue: AudioCueId) => boolean;
  /** Can this animal be drawn on its own? */
  readonly drawable: (creature: CreatureDefinition) => boolean;
}

interface Moment extends Pick<Memory, 'of' | 'feeling'> {
  readonly habit?: string;
  /** Seconds until it is worth looking, which count down to below zero while they can't. */
  wait: number;
}

/**
 * What stays with them of a day: a few small pictures of what they really had before their eyes, from
 * the moments that meant something. Dreams are made of these and of nothing else.
 */
export class Memories implements GameSystem {
  readonly id = 'memories';
  readonly order = SYSTEM_ORDER.gameplay + 60;
  private all: readonly Memory[] = [];
  private nights = 0;
  private since = 0;
  /** Seconds that they have been up. */
  private awake = 0;
  private moment: Moment | null = null;
  private last = 0;
  private dull = DULL - FIRST;
  private stroked = 0;
  private lookIn = 0;
  /** Raised by whatever makes a picture that is still being packed worthless. */
  private round = 0;
  private voice: { readonly cue: string; readonly at: number } | null = null;
  private readonly look = new Vector3();
  private readonly to = new Vector3();
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(private readonly mind: Mind) {}

  init(services: GameServices): void {
    this.services = services;
    const { bus, content, clock, render } = services;
    if (!render.takeGlimpse) return;
    const { creatures } = content.bundle;
    const habitOf = (creature: CreatureDefinition | undefined) =>
      creature && this.mind.drawable(creature) ? creature.habit : undefined;
    this.off.push(
      bus.on('scanner:scan-completed', ({ discovery }) => {
        if (!discovery) return;
        const habit = habitOf(creatures.find((one) => one.scanDiscovery === discovery));
        this.want({ of: discovery, feeling: 'place', wait: 0.6, ...(habit && { habit }) });
      }),
      bus.on('wildlife:attention', ({ stage, name }) => {
        if (stage !== 'charging') return;
        const habit = habitOf(creatures.find((one) => one.name === name));
        this.want({ of: name, feeling: 'fear', wait: 0.25, ...(habit && { habit }) });
      }),
      bus.on('world:region-entered', ({ region }) => {
        this.want({ of: region, feeling: 'place', wait: 4 });
      }),
      bus.on('sky:phase-changed', ({ phase, slept }) => {
        if (!slept && (phase === 'dawn' || phase === 'dusk'))
          this.want({ of: phase, feeling: 'place', wait: 8 });
      }),
      bus.on('audio:cue', ({ cue, position }) => {
        if (!position || !this.mind.voices(cue)) return;
        const { x, y, z } = render.camera.position;
        if (hypot(position[0] - x, position[1] - y, position[2] - z) < HEARD)
          this.voice = { cue, at: clock.elapsed };
      }),
      bus.on('save:loaded', () => {
        this.forget();
      }),
    );
  }

  private forget(): void {
    this.round++;
    this.moment = this.voice = null;
    this.last = this.stroked = 0;
    this.dull = DULL - FIRST;
  }

  private want(moment: Moment): void {
    const strong = { fear: 3, awe: 2, fond: 2, place: 1 };
    if (this.moment && strong[this.moment.feeling] > strong[moment.feeling]) return;
    this.moment = moment;
  }

  update(dt: number): void {
    const { services, mind } = this;
    if (!services?.render.takeGlimpse || services.clock.paused || dt <= 0) return;
    this.awake += dt;
    this.last += dt;
    this.dull += dt;
    this.stroked = mind.strokes() ? this.stroked + dt : 0;
    if (this.stroked > 1.5 && this.stroked - dt <= 1.5) {
      const { strokedHabit: habit } = mind;
      this.want({ of: 'friend', feeling: 'fond', wait: 0, ...(habit && { habit }) });
    }
    this.lookIn -= dt;
    if (this.lookIn <= 0) {
      this.lookIn = 0.5;
      this.watch(services);
    }
    const { moment } = this;
    if (!moment) return;
    moment.wait -= dt;
    if (moment.wait > 0) return;
    if (moment.wait < -LASTS) {
      this.moment = null;
      return;
    }
    if (this.last < (moment.feeling === 'fear' ? FEAR_APART : APART) || !mind.free()) return;
    if (moment.feeling === 'place' && !moment.habit && mind.housed()) return;
    this.moment = null;
    this.last = 0;
    void this.keep(services, moment);
  }

  /** Something large and gentle goes by, or nothing has happened for a long time. */
  private watch({ render, world }: GameServices): void {
    const { camera } = render;
    camera.getWorldDirection(this.look);
    for (const { at, far, minds } of this.mind.looming()) {
      if (minds || far > GRAND) continue;
      this.to.fromArray(at).sub(camera.position).normalize();
      if (this.to.dot(this.look) < 0.72) continue;
      const { x, y, z } = camera.position;
      this.want({ of: `giant ${world.regionAt([x, y, z]) ?? ''}`, feeling: 'awe', wait: 0 });
      return;
    }
    if (this.dull < DULL || this.moment || this.mind.housed()) return;
    this.dull = 0;
    const { x, z } = camera.position;
    this.want({
      of: `${String(floor(x / 70))} ${String(floor(z / 70))}`,
      feeling: 'place',
      wait: 0,
    });
  }

  private async keep({ render, clock }: GameServices, moment: Moment): Promise<void> {
    const { round, voice } = this;
    const { of, feeling, habit } = moment;
    const heard = voice && clock.elapsed - voice.at < RINGS ? voice.cue : null;
    // A picture that can't be had is one that nobody dreams of, and that is all.
    try {
      const sight = await render.takeGlimpse?.();
      if (!sight || !telling(sight) || round !== this.round) return;
      const pictures = await pack(sight);
      if (round !== this.round) return;
      const fresh: Memory = {
        ...{ of, feeling, night: this.nights, dreamt: 0, ...pictures },
        ...(heard && { voice: heard }),
        ...(habit && { habit }),
      };
      this.all = remember(this.all, fresh, this.nights);
      this.dull = 0;
    } catch {
      return;
    }
  }

  /** How many there are. */
  get size(): number {
    return this.all.length;
  }

  /** They lie down. What they dream tonight, or null. Once it is asked, that night is over. */
  sleep(known: readonly string[], random?: () => number): Dream | null {
    const { all: memories, nights, since, awake } = this;
    const dream = dreamOf({ memories, nights, since, awake, known }, random);
    if (awake >= TIRED) {
      this.nights++;
      this.since = dream ? 0 : since + 1;
    }
    this.awake = 0;
    if (dream)
      this.all = memories.map((one) =>
        dream.scenes.includes(one) ? { ...one, dreamt: one.dreamt + 1 } : one,
      );
    return dream;
  }

  /** Seconds that they have been up since they last slept. */
  get up(): number {
    return max(0, this.awake);
  }

  saveProvider(): SaveSectionProvider<DreamSave> {
    const reset = () => {
      this.all = [];
      this.nights = this.since = this.awake = 0;
      this.forget();
    };
    return {
      key: 'dreams',
      version: 1,
      migrations: [],
      parse: (data) => section.parse(data),
      capture: () => ({
        nights: this.nights,
        since: this.since,
        awake: this.awake,
        memories: [...this.all],
      }),
      restore: ({ nights, since, awake, memories }) => {
        reset();
        Object.assign(this, { nights, since, awake });
        this.all = memories.map(({ voice, habit, ...rest }) => ({
          ...rest,
          ...(voice && { voice }),
          ...(habit && { habit }),
        }));
      },
      reset,
    };
  }

  dispose(): void {
    for (const stop of this.off.splice(0)) stop();
    this.round++;
    this.services = null;
  }
}
