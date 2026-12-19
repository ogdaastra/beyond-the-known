import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type CollisionGroup,
  type EntityId,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Unsubscribe,
} from '../contracts';

interface InteractionServices {
  clock: Pick<GameServices['clock'], 'paused' | 'frame'>;
  render: Pick<GameServices['render'], 'camera'>;
  physics: Pick<GameServices['physics'], 'raycast'>;
  input: Pick<GameServices['input'], 'wasPressed'>;
  bus: Pick<GameServices['bus'], 'emit'>;
}

interface Target {
  readonly id: EntityId;
  readonly verb: InteractionVerb;
}

// Solid scenery must occlude targets. The player's capsule and trigger volumes must not.
const solids: readonly CollisionGroup[] = ['terrain', 'static', 'dynamic', 'creature'];

export class InteractionSystem implements GameSystem {
  readonly id = 'interaction';
  readonly order = SYSTEM_ORDER.gameplay;
  private services: InteractionServices | null = null;
  private readonly targets = new Map<string, Target>();
  private focused: Target | null = null;
  private readonly vector = new Vector3();
  private readonly origin: [number, number, number] = [0, 0, 0];
  private readonly direction: [number, number, number] = [0, 0, 0];
  private lastPerformedFrame = -1;

  constructor(private readonly reach = 3) {
    if (!(reach > 0 && Number.isFinite(reach)))
      throw new RangeError('Expected a positive finite interaction range');
  }

  init(services: InteractionServices): void {
    this.services = services;
    this.lastPerformedFrame = -1;
  }

  /** Match the solid collider's userData. Keep the returned cleanup with its owner. */
  register(id: EntityId, verb: InteractionVerb): Unsubscribe {
    if (this.targets.has(id)) throw new Error(`Duplicate interactable: ${id}`);
    const target = { id, verb };
    this.targets.set(id, target);
    return () => {
      if (this.targets.get(id) !== target) return;
      this.targets.delete(id);
      if (this.focused === target) this.focus(null);
    };
  }

  private focus(target: Target | null): void {
    if (this.focused === target) return;
    this.focused = target;
    this.services?.bus.emit('interaction:focus-changed', {
      target: target?.id ?? null,
      verb: target?.verb ?? null,
    });
  }

  update(): void {
    const services = this.services;
    if (!services) return;
    const { clock, render, physics } = services;
    if (clock.paused || !this.targets.size) {
      this.focus(null);
      return;
    }

    // Use this frame's interpolated camera, including parent transforms.
    render.camera.getWorldPosition(this.vector).toArray(this.origin);
    render.camera.getWorldDirection(this.vector).toArray(this.direction);
    const hit = physics.raycast(this.origin, this.direction, this.reach, solids);
    const target =
      hit?.userData && hit.distance <= this.reach ? (this.targets.get(hit.userData) ?? null) : null;
    this.focus(target);
    if (target && target.verb !== 'scan') this.perform(services, target);
  }

  private perform({ clock, input, bus }: InteractionServices, target: Target): void {
    // Synchronous focus listeners can unload the target or pause play.
    if (
      this.focused !== target ||
      clock.paused ||
      this.lastPerformedFrame === clock.frame ||
      !input.wasPressed('interact')
    )
      return;
    this.lastPerformedFrame = clock.frame;
    bus.emit('interaction:performed', { target: target.id, verb: target.verb });
  }

  dispose(): void {
    this.targets.clear();
    this.focus(null);
    this.services = null;
  }
}
