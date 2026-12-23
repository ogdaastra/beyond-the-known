import { Color } from 'three';
import {
  audioCueId,
  discoveryId,
  entityId,
  SYSTEM_ORDER,
  type CreatureDefinition,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { LivingLand, LivingSea } from '../wildlife';
import { Chips } from './chips';
import { missingTool } from './deposits';
import type { Expedition } from './expedition';

const REACH = 2.9;
/** How far off one is still thought about, in metres. */
const NEAR = 4;

interface Label {
  readonly text: string;
  readonly blocked?: boolean;
}

interface Registrar {
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: {
      readonly position: Vec3;
      readonly radius: number;
      readonly aim?: number;
      readonly yields?: boolean;
    },
    label?: () => Label,
  ): Unsubscribe;
  relabel(): void;
}

/** One animal, as somebody holding a sample kit sees it. */
interface Subject {
  /** Always the same number for the same animal. */
  readonly id: number;
  readonly at: Vec3;
  /** Metres from its place to the part that is touched. */
  readonly lift: number;
  /** It is out, grown or calm enough to be touched without harm. */
  readonly willing: boolean;
  /** What it does about it afterwards. */
  after?(): void;
}

/** The animals of one kind near a place, which may leave out any that are plainly too far. */
type Herd = (near: Vec3) => Iterable<Subject>;

/** The animals that can be sampled, by habit. Where each one is belongs to the wildlife. */
export function sampledHerds(sea: LivingSea, land: LivingLand): Partial<Record<string, Herd>> {
  return {
    *furls([x, , z]) {
      for (const [i, bed] of sea.beds.entries()) {
        // The list has gaps until each bed has ground to stand on.
        const { middle, radius, each } = (bed as typeof bed | undefined) ?? noBed;
        if (Math.hypot(middle[0] - x, middle[2] - z) > radius + NEAR + 2) continue;
        for (const [n, one] of each.entries())
          yield {
            id: i * 100 + n,
            at: one.at,
            lift: 0.35 * one.size * Math.max(0.4, one.out),
            willing: one.out > 0.4,
            after: () => {
              one.shy = 6;
            },
          };
      }
    },
    *comes_to_light() {
      for (const [id, { rover, mood }] of sea.wicks.entries())
        if (mood !== 'away') yield { id, at: rover.position, lift: 0, willing: mood === 'drawn' };
    },
    *comes_with_rain() {
      for (const [i, { each }] of land.patches.entries())
        for (const [n, { walker, out }] of (each ?? []).entries())
          yield { id: i * 100 + n, at: walker.position, lift: 0.14, willing: out > 0.5 };
    },
    *drifts() {
      for (const [id, { position, size }] of land.bells.entries())
        if (size > 0.3) yield { id, at: position, lift: 0, willing: size > 0.9 };
    },
  };
}
const noBed = { middle: [0, 0, 0], radius: 0, each: [] } as const;

interface Kind {
  readonly definition: CreatureDefinition;
  readonly sample: NonNullable<CreatureDefinition['sample']>;
  readonly herd: Herd;
  readonly target: EntityId;
  /** Follows the nearest one. The interaction system reads it where it stands. */
  readonly spot: [number, number, number];
  readonly colour: number;
  /** Which animal is nearest, or -1. */
  index: number;
  willing: boolean;
  subject: Subject | null;
  release: Unsubscribe | null;
}

/**
 * Samples from living things. One is only offered when the animal is in the journal, awake and
 * holding still for it, and each one is left alone for a while afterwards.
 */
export class LivingSamples implements GameSystem {
  readonly id = 'living-samples';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly kinds: Kind[] = [];
  private readonly off: Unsubscribe[] = [];
  private motes: Chips | null = null;
  private focus: Kind | null = null;
  private worked = 0;
  private drawn = 0;
  private refused = false;

  constructor(
    private readonly interactions: Registrar,
    private readonly kit: Expedition,
    /** Asked for when the content is ready, because the wildlife is made later. */
    private readonly herds: () => Partial<Record<string, Herd>>,
  ) {}

  get progress(): number {
    return Math.min(1, this.worked);
  }

  /** A sample kit is held out steadily, and pressed once near the end. */
  get pose(): number | null {
    return this.worked > 0 ? 0.16 + 0.2 * Math.min(1, this.worked) ** 3 : null;
  }

  init(services: GameServices): void {
    if (this.services) throw new Error('Living samples already active');
    this.services = services;
    this.motes = new Chips(services.render);
    const herds = this.herds();
    for (const definition of services.content.bundle.creatures) {
      const { sample, habit = '' } = definition;
      const herd = herds[habit];
      if (!sample || !herd) continue;
      const item = this.kit.items.get(sample.item);
      const kind: Kind = {
        definition,
        sample,
        herd,
        target: entityId(`${definition.id}_sample`),
        spot: [0, 0, 0],
        colour: new Color(item?.tint ?? '#ffffff').getHex(),
        index: -1,
        willing: false,
        subject: null,
        release: null,
      };
      this.kinds.push(kind);
    }
    this.off.push(
      services.bus.on('interaction:focus-changed', ({ target }) => {
        const next = this.kinds.find((kind) => kind.target === target) ?? null;
        if (next === this.focus) return;
        this.focus = next;
        this.worked = this.drawn = 0;
        this.refused = false;
      }),
      services.bus.on('loadout:changed', () => {
        this.interactions.relabel();
      }),
      services.bus.on('save:loaded', () => {
        this.worked = this.drawn = 0;
      }),
    );
  }

  private key(kind: Kind): string {
    return `${kind.definition.id}:${String(kind.index)}`;
  }

  private label(kind: Kind): Label {
    const { sample, definition } = kind;
    if (!this.kit.canWork(0, 'sampling'))
      return {
        text: `${definition.name} · needs ${missingTool(this.kit.items.values(), 0, 'sampling')}`,
        blocked: true,
      };
    if (!kind.willing) return { text: `${definition.name} · not while it is wary`, blocked: true };
    return { text: sample.label };
  }

  /** The nearest one that has not been asked lately. */
  private seek(kind: Kind, services: GameServices): void {
    const { x, y, z } = services.render.camera.position;
    const now = services.clock.elapsed;
    let best: Subject | null = null;
    let index = -1;
    let least = NEAR;
    for (const one of kind.herd([x, y, z])) {
      const far = Math.hypot(one.at[0] - x, one.at[1] + one.lift - y, one.at[2] - z);
      // Stay with one that is being sampled, unless it goes out of reach.
      const keep = this.focus === kind && this.worked > 0 && one.id === kind.index;
      if (!keep && far >= least) continue;
      const until = this.kit.resting.get(`${kind.definition.id}:${String(one.id)}`);
      if (until !== undefined && until > now) continue;
      best = one;
      index = one.id;
      least = far;
      if (keep) break;
    }
    if (index !== kind.index && this.focus === kind) this.worked = this.drawn = 0;
    kind.index = index;
    kind.subject = best;
    if (!best) return;
    kind.spot[0] = best.at[0];
    kind.spot[1] = best.at[1] + best.lift;
    kind.spot[2] = best.at[2];
    if (kind.willing === best.willing) return;
    kind.willing = best.willing;
    if (this.focus === kind) this.interactions.relabel();
  }

  private cue(name: string, at: Vec3): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: [...at] });
  }

  private work(services: GameServices, kind: Kind, dt: number): void {
    const { sample, spot, subject } = kind;
    const down = services.input.isDown('interact');
    if (!down || this.refused) {
      if (!down) this.refused = false;
      this.worked = Math.max(0, this.worked - dt * 2.5);
      if (this.worked === 0) this.drawn = 0;
      return;
    }
    const yields = [{ item: sample.item, count: sample.count }];
    if (!subject || !kind.willing || (this.worked === 0 && !this.kit.takeUpTool(0, 'sampling'))) {
      this.refused = true;
      this.worked = this.drawn = 0;
      this.cue('denied', spot);
      return;
    }
    if (!this.kit.pack.fits(yields)) {
      this.refused = true;
      this.kit.gather(yields);
      return;
    }
    this.worked += dt / sample.seconds;
    const beat = Math.floor(this.worked * sample.seconds * 1.6);
    if (beat > this.drawn || this.drawn === 0) {
      this.drawn = Math.max(1, beat);
      this.cue('sample_draw', spot);
      this.motes?.burst(spot, kind.colour, 3, spot[1] < 0, true);
    }
    if (this.worked < 1) return;
    this.worked = this.drawn = 0;
    if (!this.kit.gather(yields)) return;
    this.motes?.burst(spot, kind.colour, 10, spot[1] < 0, true);
    this.cue('sample_done', spot);
    services.bus.emit('audio:cue', { cue: audioCueId('item_gained'), position: null });
    this.kit.resting.set(this.key(kind), services.clock.elapsed + sample.restSeconds);
    subject.after?.();
    // It will not be asked again until it has rested. Hold the key again for the next one.
    this.refused = true;
  }

  private withdraw(kind: Kind): void {
    const { release } = kind;
    kind.release = null;
    release?.();
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    for (const kind of this.kinds) {
      const { scanDiscovery } = kind.definition;
      const known = !scanDiscovery || services.discovery.isRecorded(discoveryId(scanDiscovery));
      if (known) this.seek(kind, services);
      const offered = known && kind.subject !== null;
      if (offered && !kind.release)
        kind.release = this.interactions.register(
          kind.target,
          'take',
          { position: kind.spot, radius: REACH, aim: 0, yields: true },
          () => this.label(kind),
        );
      else if (!offered && kind.release) this.withdraw(kind);
    }
    if (this.focus?.release) this.work(services, this.focus, dt);
    else this.worked = 0;
    this.motes?.update(dt);
  }

  dispose(): void {
    if (!this.services) return;
    for (const off of this.off.splice(0)) off();
    for (const kind of this.kinds.splice(0)) this.withdraw(kind);
    this.motes?.dispose();
    this.motes = null;
    this.focus = null;
    this.services = null;
  }
}
