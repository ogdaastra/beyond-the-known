import {
  SYSTEM_ORDER,
  type DiscoveryDefinition,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
} from '../contracts';

interface ScannerServices {
  clock: Pick<GameServices['clock'], 'paused'>;
  input: Pick<GameServices['input'], 'isDown'>;
  content: Pick<GameServices['content'], 'discovery'>;
  discovery: Pick<GameServices['discovery'], 'record'>;
  bus: GameServices['bus'];
}

const HOLD_SECONDS = 1;

/**
 * Whatever is studied is scanned. The trigger only says how the journal words it: the scanner
 * reads what is written, and hears what sounds.
 */
export const scannable = (trigger: DiscoveryDefinition['trigger']): boolean =>
  trigger === 'scan' || trigger === 'listen' || trigger === 'read';

/** Uses the visible, in-range target selected by InteractionSystem this frame. */
export class ScannerSystem implements GameSystem {
  readonly id = 'scanner';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: ScannerServices | null = null;
  private readonly targets = new Map<EntityId, { discovery: DiscoveryId | (() => boolean) }>();
  private focus: EntityId | null = null;
  private held = 0;
  private offFocus?: Unsubscribe;
  private offLoad?: Unsubscribe;

  get progress(): number {
    return this.held / HOLD_SECONDS;
  }

  private get done(): boolean {
    return this.held >= HOLD_SECONDS;
  }

  init(services: ScannerServices): void {
    if (this.services) throw new Error('Scanner already active');
    this.services = services;
    this.offFocus = services.bus.on('interaction:focus-changed', ({ target }) => {
      // The same thing under other words, as after a scan, does not begin it again.
      const other = target !== this.focus;
      this.focus = target;
      // What has been read is not offered again. The scanner still says so until the key is let go.
      if (target ? other : !this.done) this.held = 0;
    });
    this.offLoad = services.bus.on('save:loaded', () => {
      this.held = 0;
    });
  }

  /** `discovery` is a find, or what a scan does. That returns whether it told anything new. */
  register(id: EntityId, discovery: DiscoveryId | (() => boolean)): Unsubscribe {
    if (this.targets.has(id)) throw new Error(`Duplicate scan target: ${id}`);
    const entry = { discovery };
    this.targets.set(id, entry);
    return () => {
      if (this.targets.get(id) !== entry) return;
      this.targets.delete(id);
      if (this.focus === id && !this.done) this.held = 0;
    };
  }

  /** What a scan of this would tell. */
  find(id: EntityId): DiscoveryId | null {
    const discovery = this.targets.get(id)?.discovery;
    return typeof discovery === 'string' ? discovery : null;
  }

  update(dt: number): void {
    const services = this.services;
    const target = this.focus;
    if (!services || services.clock.paused || !services.input.isDown('scan')) {
      this.held = 0;
      return;
    }
    // Latch until release or another target, even if recording triggers synchronous events.
    if (this.done) return;
    if (!target) {
      this.held = 0;
      return;
    }
    const entry = this.targets.get(target);
    if (!entry) return;
    this.held += dt;
    if (this.held + 1e-9 < HOLD_SECONDS) return;
    this.held = HOLD_SECONDS;
    const { discovery } = entry;
    if (typeof discovery === 'function') {
      const fresh = discovery() && { fresh: true as const };
      services.bus.emit('scanner:scan-completed', { target, discovery: null, ...fresh });
      return;
    }
    const definition = services.content.discovery(discovery);
    const recorded =
      !!definition &&
      scannable(definition.trigger) &&
      !definition.deprecated &&
      services.discovery.record(discovery);
    services.bus.emit('scanner:scan-completed', {
      target,
      discovery: recorded ? discovery : null,
    });
  }

  dispose(): void {
    this.offFocus?.();
    this.offLoad?.();
    this.services = null;
    this.targets.clear();
    this.focus = null;
    this.held = 0;
  }
}
