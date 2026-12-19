import {
  SYSTEM_ORDER,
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

/** Uses the visible, in-range target selected by InteractionSystem this frame. */
export class ScannerSystem implements GameSystem {
  readonly id = 'scanner';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: ScannerServices | null = null;
  private readonly targets = new Map<EntityId, { discovery: DiscoveryId; acoustic: boolean }>();
  private focus: EntityId | null = null;
  private held = 0;
  private offFocus?: Unsubscribe;
  private offLoad?: Unsubscribe;

  get progress(): number {
    return this.held / HOLD_SECONDS;
  }

  init(services: ScannerServices): void {
    if (this.services) throw new Error('Scanner already active');
    this.services = services;
    this.offFocus = services.bus.on('interaction:focus-changed', ({ target }) => {
      this.focus = target;
      this.held = 0;
    });
    this.offLoad = services.bus.on('save:loaded', () => {
      this.held = 0;
    });
  }

  register(id: EntityId, discovery: DiscoveryId, acoustic = false): Unsubscribe {
    if (this.targets.has(id)) throw new Error(`Duplicate scan target: ${id}`);
    const entry = { discovery, acoustic };
    this.targets.set(id, entry);
    return () => {
      if (this.targets.get(id) !== entry) return;
      this.targets.delete(id);
      if (this.focus === id) this.held = 0;
    };
  }

  update(dt: number): void {
    const services = this.services;
    const target = this.focus;
    if (!services || !target || services.clock.paused || !services.input.isDown('scan')) {
      this.held = 0;
      return;
    }
    // Latch until release or focus change, even if recording triggers synchronous events.
    if (this.held >= HOLD_SECONDS) return;
    const entry = this.targets.get(target);
    if (!entry) return;
    this.held += dt;
    if (this.held + 1e-9 < HOLD_SECONDS) return;
    this.held = HOLD_SECONDS;
    const definition = services.content.discovery(entry.discovery);
    const recorded =
      (definition?.trigger === 'scan' || (entry.acoustic && definition?.trigger === 'listen')) &&
      !definition.deprecated &&
      services.discovery.record(entry.discovery);
    services.bus.emit('scanner:scan-completed', {
      target,
      discovery: recorded ? entry.discovery : null,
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
