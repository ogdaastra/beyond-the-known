import { Vector3 } from 'three';
import {
  SYSTEM_ORDER,
  type CollisionGroup,
  type EntityId,
  type Vec3,
  type GameServices,
  type GameSystem,
  type InteractionVerb,
  type Unsubscribe,
} from '../contracts';

/** Something solid that is looked at is met this far short of its middle. */
const THICK = 0.5;

interface InteractionServices {
  clock: Pick<GameServices['clock'], 'paused' | 'frame'>;
  render: Pick<GameServices['render'], 'camera'>;
  physics: Pick<GameServices['physics'], 'raycast'>;
  input: Pick<GameServices['input'], 'wasPressed'>;
  bus: Pick<GameServices['bus'], 'emit'>;
}

interface Site {
  readonly position: Vec3;
  readonly radius: number;
  /** Aim point above the pivot, in metres. */
  readonly aim?: number;
  /** Something that moves about, and must never take the focus from a place. */
  readonly yields?: boolean;
}

/** Replaces the bare verb in the prompt. A blocked label names what is missing. */
export interface PromptLabel {
  readonly text: string;
  readonly blocked?: boolean;
  /** Offers the scan key as well. */
  readonly scan?: string | undefined;
}

interface Target {
  readonly id: EntityId;
  readonly verb: InteractionVerb;
  readonly site?: Site;
  readonly label?: () => PromptLabel;
}

// Solid scenery must occlude targets. The player's capsule and trigger volumes must not.
const solids: readonly CollisionGroup[] = ['terrain', 'static', 'dynamic', 'creature'];

/** From inside a vessel, whose own hull is a dynamic body round the camera. */
const scenery: readonly CollisionGroup[] = ['terrain', 'static', 'creature'];

export class InteractionSystem implements GameSystem {
  readonly id = 'interaction';
  readonly order = SYSTEM_ORDER.gameplay;
  private services: InteractionServices | null = null;
  private readonly targets = new Map<string, Target>();
  private readonly sites: Target[] = [];
  private siteDistance = Infinity;
  private focused: Target | null = null;
  private readonly vector = new Vector3();
  private readonly origin: [number, number, number] = [0, 0, 0];
  private readonly direction: [number, number, number] = [0, 0, 0];
  private lastPerformedFrame = -1;

  constructor(
    private readonly reach = 3,
    /**
     * The player's hands are busy with something that uses the same key. `scan` still lets them
     * look through a canopy at things that can be scanned.
     */
    private readonly suspended: () => boolean | 'scan' = () => false,
    /** In a room that moves, the look is turned into one at the room as it stands still. */
    private readonly within: () =>
      | ((origin: [number, number, number], direction: [number, number, number]) => void)
      | null = () => null,
  ) {
    if (!(reach > 0 && Number.isFinite(reach)))
      throw new RangeError('Expected a positive finite interaction range');
  }

  init(services: InteractionServices): void {
    this.services = services;
    this.lastPerformedFrame = -1;
  }

  /** Match the solid collider's userData. Keep the returned cleanup with its owner. */
  register(
    id: EntityId,
    verb: InteractionVerb,
    site?: Site,
    label?: () => PromptLabel,
  ): Unsubscribe {
    if (this.targets.has(id)) throw new Error(`Duplicate interactable: ${id}`);
    const target: Target = { id, verb, ...(site && { site }), ...(label && { label }) };
    if (site) this.sites.push(target);
    this.targets.set(id, target);
    return () => {
      if (this.targets.get(id) !== target) return;
      this.targets.delete(id);
      if (site) this.sites.splice(this.sites.indexOf(target), 1);
      if (this.focused === target) this.focus(null);
    };
  }

  get scanInFocus(): boolean {
    return this.focused?.verb === 'scan';
  }

  private focus(target: Target | null): void {
    if (this.focused === target) return;
    this.focused = target;
    this.announce();
  }

  private announce(): void {
    const target = this.focused;
    const label = target?.label?.();
    this.services?.bus.emit('interaction:focus-changed', {
      target: target?.id ?? null,
      verb: target?.verb ?? null,
      ...(label && { label: label.text }),
      ...(label?.blocked && { blocked: true }),
      ...(label?.scan && { scan: label.scan }),
    });
  }

  /** The focused target's label depends on something that just changed. */
  relabel(): void {
    if (this.focused?.label) this.announce();
  }

  // Non-solid landmarks have ground pivots. Aim at the first metre above the
  // pivot with some tolerance for large silhouettes. Keep the ray solid-aware.
  private aimedSite(): Target | null {
    const [ox, oy, oz] = this.origin;
    const [dx, dy, dz] = this.direction;
    let best: Target | null = null;
    let nearest = Infinity;
    for (let i = 0; i < this.sites.length; i++) {
      const target = this.sites[i];
      const site = target?.site;
      if (!target || !site) continue;
      const x = site.position[0] - ox;
      const y = site.position[1] + (site.aim ?? 0.9) - oy;
      const z = site.position[2] - oz;
      const lengthSq = x * x + y * y + z * z;
      if (lengthSq > site.radius * site.radius) continue;
      const along = x * dx + y * dy + z * dz;
      const yields = !!site.yields;
      if (best && yields && !best.site?.yields) continue;
      if (
        along <= 0 ||
        (along >= nearest && yields === !!best?.site?.yields) ||
        lengthSq - along * along > Math.min(1.21, lengthSq * 0.2)
      )
        continue;
      best = target;
      nearest = along;
    }
    this.siteDistance = nearest;
    return best;
  }

  update(): void {
    const services = this.services;
    if (!services) return;
    const { clock, render, physics } = services;
    const suspended = this.suspended();
    if (clock.paused || !this.targets.size || suspended === true) {
      this.focus(null);
      return;
    }

    // Use this frame's interpolated camera, including parent transforms.
    render.camera.getWorldPosition(this.vector).toArray(this.origin);
    render.camera.getWorldDirection(this.vector).toArray(this.direction);
    this.within()?.(this.origin, this.direction);
    const site = this.aimedSite();
    const range = site ? Math.max(this.reach, this.siteDistance) : this.reach;
    const hit = physics.raycast(this.origin, this.direction, range, suspended ? scenery : solids);
    const solid =
      hit?.userData && hit.distance <= this.reach ? (this.targets.get(hit.userData) ?? null) : null;
    const aimed = solid ?? (!hit || hit.distance >= this.siteDistance - THICK ? site : null);
    const target = suspended && aimed?.verb !== 'scan' ? null : aimed;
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
    this.sites.length = 0;
    this.focus(null);
    this.services = null;
  }
}
