import type { Quaternion } from 'three';
import type { Handles, Ride, Vec3, VehicleDefinition } from '../contracts';
import type { Structure } from '../core/walls';
import type { Beam, Cab, Triple } from './cab';
import type { Launch, Vessel } from './fleet';
import type { Pose } from './strider';

/** What everybody else may ask of a kind of vehicle. How it moves is nobody's business. */
type Kind = Pick<
  Cab,
  | 'aboard'
  | 'inside'
  | 'outdoors'
  | 'driving'
  | 'hullAt'
  | 'bow'
  | 'ride'
  | 'aim'
  | 'beam'
  | 'within'
  | 'hull'
  | 'handles'
  | 'door'
  | 'under'
  | 'outlet'
  | 'recharge'
  | 'shoved'
  | 'site'
  | 'stand'
  | 'changed'
  | 'clear'
  | 'hulls'
> & {
  readonly craft: string;
  /** Busy, or free for what is in the room, or only for the scanner. */
  readonly hands: boolean | 'use' | 'scan';
};

/**
 * Every kind of vehicle that somebody climbs into, asked as if there were only one. Nobody is in
 * two of them at once, so the one that they are in speaks for all.
 */
export class Cabs {
  constructor(readonly kinds: readonly Kind[]) {}

  /** The kind that the player is in, or on the way into or out of. */
  private get now(): Kind | null {
    return this.kinds.find(({ aboard }) => aboard) ?? null;
  }
  private of(craft: string): Kind | null {
    return this.kinds.find((kind) => kind.craft === craft) ?? null;
  }

  get aboard(): Vessel | null {
    return this.now?.aboard ?? null;
  }
  get inside(): boolean {
    return this.now?.inside ?? false;
  }
  /** Inside it and out of the weather. Not everybody who is aboard is under a roof. */
  get sheltered(): boolean {
    return this.inside && !this.now?.outdoors;
  }
  /** The one that they are at the controls of. */
  get driven(): Vessel | null {
    const { now } = this;
    return now?.driving ? now.aboard : null;
  }
  /** Whether their hands are busy: at the controls and at the door, or `use` in its rooms. */
  get hands(): boolean | 'use' | 'scan' {
    return this.now?.hands ?? false;
  }
  get hullAt(): Vec3 | null {
    return this.now?.hullAt ?? null;
  }
  /** Metres from there to its bow, for one that is long enough for that to matter. */
  get bow(): number | null {
    return this.now?.bow ?? null;
  }
  readonly ride = (): Ride | null => this.now?.ride() ?? null;
  readonly aim = (): ((origin: Triple, direction: Triple) => void) | null =>
    this.now?.aim() ?? null;
  readonly beam = (): Beam | null => this.now?.beam() ?? null;
  readonly within = (): Vec3 | null => this.now?.within() ?? null;
  readonly hull = (): Quaternion | null => this.now?.hull() ?? null;
  readonly handles = (): Handles | null => this.now?.handles() ?? null;
  readonly door = (): number | null => this.now?.door() ?? null;
  /** The nearest of them all to somebody, for what grows under it. */
  readonly under = (eye: Vec3): { readonly at: Vec3; readonly heading: number } | null => {
    let best: ReturnType<Kind['under']> = null;
    let nearest = Infinity;
    for (const kind of this.kinds) {
      const found = kind.under();
      const far = found ? Math.hypot(...found.at.map((x, i) => x - (eye[i] ?? 0))) : Infinity;
      if (far >= nearest) continue;
      nearest = far;
      best = found;
    }
    return best;
  };
  /** Every one of them, driven or parked. */
  *hulls(): Generator<Structure> {
    for (const kind of this.kinds) yield* kind.hulls();
  }
  outlet(): Vessel['power'] | null {
    return this.now?.outlet() ?? null;
  }
  recharge(): string | null {
    return this.now ? this.now.recharge() : 'You are not aboard anything.';
  }
  shoved(): void {
    this.now?.shoved();
  }

  /** Where a new one could be put together, or null for a craft that nobody here looks after. */
  site(definition: VehicleDefinition, aim: { readonly eye: Vec3; readonly look: Vec3 }) {
    const plan: Launch | null = this.of(definition.craft)?.site(definition, aim) ?? null;
    return plan;
  }
  /** Somewhere that one of this craft could stand after the land has changed, or null. */
  stand(craft: string, x: number, z: number, heading: number): Pose | null {
    return this.of(craft)?.stand(x, z, heading) ?? null;
  }
  changed(): void {
    for (const kind of this.kinds) kind.changed();
  }
  clear(): void {
    for (const kind of this.kinds) kind.clear();
  }
}
