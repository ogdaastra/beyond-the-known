import { Color, Euler, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../contracts';
import type { Berth, Vessel } from './fleet';
import { CLAMPS, POOLSIDE } from './horizon-plan';
import type { Reserve } from './reserve';

/** Seconds that the leaves under the pool take, and the clamps. */
const LEAVES = 1.6;
const GRIP = 0.7;
/** Seconds for which the leaves stay open after whatever has gone through them. */
const LINGER = 5;

/** Light that falls on what is held: the lamps over the pool, and the red ones that need no power. */
const LAMPS = new Color(1, 0.95, 0.86);
const EMERGENCY = new Color(0.4, 0.05, 0.03);

const DOWN: Vec3 = [0, -1, 0];

/** What the bay has to be told by whoever minds the rest of her. */
interface Bay {
  readonly vessel: Vessel;
  /** Power for what is held, or nothing while its breaker is out. */
  readonly power: () => Reserve;
  /** She lies still, and there is water enough under her for something to come and go. */
  readonly open: () => boolean;
  readonly cue: (name: string) => void;
  /** The pilot of whatever was caught has left the seat. */
  readonly welcome: () => void;
  readonly changed: () => void;
  /** Something hangs in the clamps that did not a moment ago, as after a save was read. */
  readonly taken: () => void;
}

/** The pool under her, its doors, and the berth in it that goes wherever she does. */
export class HorizonBay {
  /** 0 is shut and 1 is open. */
  doors = 0;
  clamps = 0;
  /** Seconds that the leaves are still wanted open. */
  private wanted = 0;
  private gripping: boolean;
  private readonly spot = new Vector3();
  private readonly lie = new Quaternion();
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly at: [number, number, number] = [0, 0, 0];
  private readonly step: [number, number, number] = [0, 0, 0];
  private readonly berth: Berth & { heading: number };

  constructor(private readonly host: Bay) {
    const { vessel } = host;
    this.gripping = vessel.held !== null;
    this.clamps = this.gripping ? 1 : 0;
    this.berth = {
      key: `bay_${String(vessel.id)}`,
      at: this.at,
      step: this.step,
      heading: 0,
      out: DOWN,
      get power() {
        return host.power();
      },
      afloat: {
        seen: new Vector3(),
        turn: new Quaternion(),
        lamps: new Color(0),
        hail: (craft) => {
          this.call();
          // It lets go of what it holds a moment before the thing itself goes.
          if (vessel.held === craft.id) this.release();
        },
        caught: (craft) => {
          vessel.held = craft.id;
          this.gripping = true;
          host.cue('ship_clamps');
          host.changed();
        },
        welcome: host.welcome,
      },
    };
    this.follow();
  }

  /** Where something can be held, or null while she cannot take it. */
  get free(): Berth | null {
    this.follow();
    return this.host.vessel.held !== null || this.host.open() ? this.berth : null;
  }

  /** Open the leaves, and keep them so for a while. */
  call(): void {
    if (this.wanted <= 0 && this.doors < 0.5) this.host.cue('ship_bay');
    this.wanted = LINGER;
  }
  private release(): void {
    this.host.vessel.held = null;
    this.gripping = false;
    this.host.cue('ship_clamps');
    this.host.changed();
  }

  /** The berth goes with her. What a save remembers of her is enough to know where it is. */
  private follow(): void {
    const { spot, lie, euler, at, step, berth, host } = this;
    const { position, heading, tilt } = host.vessel;
    lie.setFromEuler(euler.set(tilt[0], heading, tilt[1]));
    const [x, y, z] = position;
    spot
      .set(...CLAMPS)
      .applyQuaternion(lie)
      .toArray(at);
    at[0] += x;
    at[1] += y;
    at[2] += z;
    spot
      .set(...POOLSIDE)
      .applyQuaternion(lie)
      .toArray(step);
    step[0] += x;
    step[1] += y;
    step[2] += z;
    berth.heading = heading;
  }

  /** One step: whatever is held is carried along. */
  carry(held: Vessel | null): void {
    this.follow();
    const { vessel } = this.host;
    if (!held || held.piloted) {
      // It was taken apart, or somebody has flown it out.
      if (vessel.held !== null && !held) this.release();
      return;
    }
    for (const i of [0, 1, 2] as const) held.position[i] = this.at[i];
    held.heading = vessel.heading;
    if (held.berth === this.berth) return;
    held.berth = this.berth;
    this.host.taken();
  }

  update(dt: number, still: boolean): void {
    this.wanted -= dt;
    const ease = (now: number, goal: number, seconds: number) =>
      still ? goal : now + Math.max(-dt / seconds, Math.min(dt / seconds, goal - now));
    this.doors = ease(this.doors, this.wanted > 0 ? 1 : 0, LEAVES);
    this.clamps = ease(this.clamps, this.gripping ? 1 : 0, GRIP);
  }
  /** Where what is held is drawn, with her drawn here, and what her lamps make of it by night. */
  show(position: Vector3, turn: Quaternion, lit: boolean, daylight: number): void {
    const { afloat } = this.berth;
    if (!afloat) return;
    afloat.lamps.copy(lit ? LAMPS : EMERGENCY).multiplyScalar(1 - 0.75 * daylight);
    afloat.turn.copy(turn);
    afloat.seen
      .set(...CLAMPS)
      .applyQuaternion(turn)
      .add(position);
  }
}
