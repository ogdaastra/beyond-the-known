/** Seconds for a door to shut, and for the pump to move a full chamber of water. */
const DOOR_SECONDS = 0.55;
const PUMP_SECONDS = 2.1;
/** With the power out, both are cranked by hand. */
const CRANKED = 3;

export type LockSound = 'door' | 'pump' | 'crank';

/**
 * Two doors with a chamber between them. Under water only one is ever open, and the water level
 * always agrees with it. On land there is nothing to keep out, so both follow whoever walks up.
 */
export class Airlock {
  /** 0 shut, 1 open. */
  inner: number;
  outer: number;
  /** 0 dry, 1 full. */
  water: number;
  /** Which side it is open to, or on its way to. */
  private wet: boolean;

  constructor(
    /** Is there sea outside? */
    readonly submerged: boolean,
    flooded = submerged,
  ) {
    this.wet = submerged && flooded;
    this.water = this.wet ? 1 : 0;
    this.outer = this.wet ? 1 : 0;
    this.inner = submerged && !this.wet ? 1 : 0;
  }

  get moving(): boolean {
    if (!this.submerged) return false;
    return this.wet ? this.outer < 1 : this.inner < 1;
  }
  get flooded(): boolean {
    return this.wet && this.outer > 0;
  }

  /** The door that closes first, whichever way it is going. */
  get shutting(): 'inner' | 'outer' {
    return this.wet ? 'inner' : 'outer';
  }

  /** Dry and shut at once, for somebody who has just been set down in here. */
  settle(): void {
    if (!this.submerged) return;
    this.wet = false;
    this.water = this.outer = 0;
    this.inner = 1;
  }

  /** Go through the other way. Ignored while it is still working. */
  cycle(): boolean {
    if (!this.submerged || this.moving) return false;
    this.wet = !this.wet;
    return true;
  }

  /**
   * `inDoorway` is whoever stands where a door would close: it waits for them. On land, `near`
   * says which doors somebody is walking up to.
   */
  step(
    dt: number,
    {
      powered,
      inDoorway = false,
      near = { inner: false, outer: false },
    }: {
      readonly powered: boolean;
      readonly inDoorway?: boolean;
      readonly near?: { readonly inner: boolean; readonly outer: boolean };
    },
  ): LockSound | null {
    const pace = dt / (powered ? 1 : CRANKED);
    const door = pace / DOOR_SECONDS;
    const toward = (value: number, open: boolean) =>
      open ? Math.min(1, value + door) : Math.max(0, value - door);
    if (!this.submerged) {
      const { inner, outer } = this;
      this.inner = toward(inner, near.inner);
      this.outer = toward(outer, near.outer);
      return (inner === 0 && this.inner > 0) || (outer === 0 && this.outer > 0) ? 'door' : null;
    }
    if (!this.moving) return null;
    const { water } = this;
    const { shutting } = this;
    const opening = this.wet ? 'outer' : 'inner';
    if (this[shutting] > 0) {
      if (inDoorway) return null;
      const first = this[shutting] === 1;
      this[shutting] = toward(this[shutting], false);
      return first ? 'door' : null;
    }
    const full = this.wet ? 1 : 0;
    if (water !== full) {
      const step = pace / PUMP_SECONDS;
      this.water = this.wet ? Math.min(1, water + step) : Math.max(0, water - step);
      if (water !== 1 - full) return null;
      return powered ? 'pump' : 'crank';
    }
    const first = this[opening] === 0;
    this[opening] = toward(this[opening], true);
    return first ? 'door' : null;
  }
}
