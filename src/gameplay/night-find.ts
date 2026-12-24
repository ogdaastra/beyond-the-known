import {
  SYSTEM_ORDER,
  discoveryId,
  entityId,
  type DiscoveryId,
  type EntityId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

interface Site {
  readonly position: Vec3;
  readonly radius: number;
  readonly aim: number;
  readonly yields: boolean;
  readonly girth: number;
}

/** Something to find that is there only under a clear sky at night. */
export class NightFind implements GameSystem {
  readonly id = 'night-find';
  readonly order = SYSTEM_ORDER.gameplay;
  private services: GameServices | null = null;
  private off: Unsubscribe | null = null;
  private readonly spot: [number, number, number] = [Infinity, 0, 0];
  private readonly discovery: DiscoveryId;

  constructor(
    private readonly name: string,
    private readonly at: Vec3,
    private readonly radius: number,
    private readonly watch: (id: EntityId, discovery: DiscoveryId, site: Site) => Unsubscribe,
  ) {
    this.discovery = discoveryId(name);
  }

  init(services: GameServices): void {
    const found = services.content.discovery(this.discovery);
    if (!found || found.deprecated) return;
    this.services = services;
    this.off = this.watch(entityId(this.name), this.discovery, {
      position: this.spot,
      radius: this.radius,
      // All of the water in it, and just over it, so that it comes before the pool itself.
      aim: 0.5,
      girth: 2.2,
      yields: false,
    });
  }

  update(): void {
    const { services, spot, at } = this;
    const sky = services?.sky;
    if (!sky) return;
    const out = sky.sun[1] < -0.06 && sky.cloud < 0.45 && sky.mist < 0.5;
    const show = out && !services.discovery.isRecorded(this.discovery);
    spot[0] = show ? at[0] : Infinity;
    spot[1] = at[1];
    spot[2] = at[2];
  }

  dispose(): void {
    this.off?.();
    this.off = null;
    this.services = null;
  }
}
