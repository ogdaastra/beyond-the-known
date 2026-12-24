import {
  audioCueId,
  discoveryId,
  entityId,
  puzzleId,
  SYSTEM_ORDER,
  type DiscoveryDefinition,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { eyeSubmerged } from './dive-feedback';
import type { InteractionSystem } from './interaction-system';
import { scannable, type ScannerSystem } from './scanner-system';

interface Services {
  world: Pick<GameServices['world'], 'sampleWater'>;
  input: Pick<GameServices['input'], 'isDown'>;
  bus: GameServices['bus'];
  content: Pick<GameServices['content'], 'bundle'>;
  discovery: Pick<GameServices['discovery'], 'record' | 'isRecorded'>;
  clock: Pick<GameServices['clock'], 'paused'>;
  render: Pick<GameServices['render'], 'camera'>;
}
/** One find with several bodies that move. The focus goes with them instead of staying in empty water. */
export interface MovingSite {
  readonly site: string;
  readonly members: readonly {
    readonly target: EntityId;
    readonly position: Vec3;
    readonly radius: number;
    readonly girth: number;
  }[];
}
const cue = audioCueId('range_pulse');
// Reuse the soft 92 Hz underwater voice for the short confirmation.
const submergedCue = audioCueId('water_current');
const controls = new Map([
  [puzzleId('puz_basin_upper_conduit'), discoveryId('basin_sealed_aperture')],
  [puzzleId('puz_ruins_resonance_sluice'), discoveryId('ruins_flooded_sluice_gate')],
  [puzzleId('puz_city_counterweight_shaft'), discoveryId('city_counterweight_lock')],
  [puzzleId('puz_city_observatory_shutter'), discoveryId('city_meridian_shutter')],
  [puzzleId('puz_expanse_pressure_bell'), discoveryId('expanse_pressure_bell_valves')],
  [puzzleId('puz_expanse_abyssal_gate'), discoveryId('expanse_abyssal_harmonic_gate')],
  [puzzleId('puz_fracture_nodal_bridge'), discoveryId('fracture_nodal_trim_vanes')],
  [puzzleId('puz_fracture_seam_descent'), discoveryId('fracture_damper_descent_lock')],
  [puzzleId('puz_hollow_calibration_bridge'), discoveryId('hollow_calibration_bridge')],
  [puzzleId('puz_hollow_release_conduit'), discoveryId('hollow_release_conduit')],
  [puzzleId('puz_sounding_answer'), discoveryId('sounding_answer_bars')],
]);
/** The largest things of all are meant to be seen from the far end of the place they are in. */
const sights = new Map<string, number>([
  ['hollow_anchor_first_sight', 260],
  ['hollow_accreted_ceiling_roots', 140],
]);
/** The regions that have been built. Any other holds plans, not places. */
const open = new Set([
  'arrival_basin',
  'submerged_ruins',
  'silent_city',
  'drowned_expanse',
  'the_fracture',
  'the_hollow',
  'the_sounding',
]);

/** Bind location data to focus without adding invisible walls or journal gates. */
export class FocusSites implements GameSystem {
  readonly id = 'focus-sites';
  readonly order = SYSTEM_ORDER.gameplay + 4;
  private services: Services | null = null;
  private readonly cleanup: Unsubscribe[] = [];
  private readonly sites = new Map<EntityId, DiscoveryDefinition>();
  /** Finds that are animals. */
  private readonly bodies = new Map<DiscoveryId, DiscoveryDefinition>();
  private readonly nearby: DiscoveryDefinition[] = [];
  private wet = false;
  private elapsed = 0;
  private listening: DiscoveryDefinition | null = null;
  private held = 0;
  constructor(
    private readonly interactions: Pick<InteractionSystem, 'register'>,
    private readonly scanner: Pick<ScannerSystem, 'register' | 'find'>,
    private readonly pod: MovingSite | null = null,
  ) {}

  init(s: Services) {
    if (this.services) throw new Error('Sites already active');
    this.services = s;
    this.wet = eyeSubmerged(s);
    try {
      const alive = new Set(s.content.bundle.creatures.map(({ scanDiscovery }) => scanDiscovery));
      for (const def of s.content.bundle.discoveries) {
        if (def.deprecated || !def.location) continue;
        if (!open.has(def.region)) continue;
        const { trigger } = def;
        const discovery = discoveryId(def.id);
        const known = () => s.discovery.isRecorded(discovery);
        const sight = sights.get(def.id);
        // An animal has a body of its own, and whoever moves that has it scanned.
        if (alive.has(def.id) && def.id !== this.pod?.site) {
          this.bodies.set(discovery, def);
          continue;
        }
        const places =
          def.id === this.pod?.site
            ? this.pod.members
            : [{ target: entityId(def.id), ...def.location, ...(sight && { sight }), known }];
        for (const place of places) {
          this.sites.set(place.target, def);
          if (trigger === 'proximity') this.nearby.push(def);
          if (!scannable(trigger)) continue;
          this.cleanup.push(
            this.interactions.register(place.target, 'scan', place),
            this.scanner.register(place.target, discovery),
          );
        }
      }
      this.cleanup.push(
        s.bus.on('player:medium-changed', ({ medium }) => {
          this.wet = medium === 'water';
        }),
        s.bus.on('interaction:focus-changed', ({ target }) => {
          const site = target && this.told(target);
          this.listening = site && site.trigger === 'listen' ? site : null;
          this.held = 0;
        }),
        s.bus.on('scanner:scan-completed', ({ target, discovery }) => {
          const def = this.told(target);
          if (def) {
            if (this.listening === def && s.input.isDown('use_equipment')) this.held = 1;
            this.respond(s, def, discovery !== null);
          } else if (discovery) s.bus.emit('save:requested', { reason: 'checkpoint' });
        }),
        s.bus.on('puzzle:state-changed', ({ puzzle, state }) => {
          // The mechanism owns the checkpoint after this synchronous event.
          const record = controls.get(puzzle);
          const site = record && this.sites.get(entityId(record));
          if (state === 'solved' && record && site?.trigger === 'interact')
            this.present(s, site, s.discovery.record(record));
        }),
        s.bus.on('save:loaded', () => {
          this.held = 0;
          this.elapsed = 0;
        }),
      );
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  /** The find that this is, or is part of. */
  private told(target: EntityId): DiscoveryDefinition | undefined {
    const find = this.scanner.find(target);
    return this.sites.get(target) ?? (find ? this.bodies.get(find) : undefined);
  }

  private present(s: Services, def: DiscoveryDefinition, fresh: boolean) {
    const discovery = discoveryId(def.id);
    if (!fresh && !s.discovery.isRecorded(discovery)) return;
    const { trigger, title, observation, storyMoment } = def;
    s.bus.emit('story:moment-experienced', {
      discovery,
      kind: storyMoment?.kind ?? (trigger === 'read' || trigger === 'listen' ? trigger : 'witness'),
      title: storyMoment?.heading ?? title,
      text: storyMoment?.body ?? observation,
      replay: !fresh,
    });
  }

  private respond(s: Services, def: DiscoveryDefinition, fresh: boolean) {
    this.present(s, def, fresh);
    s.bus.emit('audio:cue', {
      cue: this.wet ? submergedCue : cue,
      position: def.location?.position ?? null,
    });
    if (fresh) s.bus.emit('save:requested', { reason: 'checkpoint' });
    else s.bus.emit('ui:notification', { kind: 'answer', text: 'Already in your PDA.' });
  }

  update(dt: number) {
    const s = this.services;
    if (!s || s.clock.paused) {
      this.held = 0;
      return;
    }
    // A sustained, focused receiver reading is an alternative to a scan of
    // something that sounds. The receiver already supplies the sound.
    if (!this.listening || !s.input.isDown('use_equipment')) this.held = 0;
    else if (this.held < 1) {
      this.held += dt;
      if (this.held + 1e-9 >= 1) {
        this.held = 1;
        const fresh = s.discovery.record(discoveryId(this.listening.id));
        if (this.wet) this.respond(s, this.listening, fresh);
        else {
          this.present(s, this.listening, fresh);
          if (fresh) s.bus.emit('save:requested', { reason: 'checkpoint' });
        }
      }
    }
    this.elapsed += dt;
    if (this.elapsed < 0.2) return;
    this.elapsed = 0;
    const eye = s.render.camera.position;
    for (const def of this.nearby) {
      const site = def.location;
      if (!site) continue;
      const [x, y, z] = site.position;
      if ((eye.x - x) ** 2 + (eye.y - y) ** 2 + (eye.z - z) ** 2 > site.radius ** 2) continue;
      const id = discoveryId(def.id);
      if (!s.discovery.isRecorded(id) && s.discovery.record(id)) this.respond(s, def, true);
    }
  }

  dispose() {
    for (const off of this.cleanup.reverse()) off();
    this.nearby.length = this.cleanup.length = 0;
    this.listening = null;
    this.held = 0;
    this.sites.clear();
    this.bodies.clear();
    this.wet = false;
    this.elapsed = 0;
    this.services = null;
  }
}
