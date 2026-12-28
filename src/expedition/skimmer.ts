import { Vector3 } from 'three';
import {
  audioCueId,
  SYSTEM_ORDER,
  type GameEventMap,
  type GameServices,
  type GameSystem,
  type MovementMode,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { keyName } from '../core';
import { Bubbles } from './bubbles';
import type { Expedition } from './expedition';
import type { Reserve } from './reserve';
import { skimmerModel } from './skimmer-model';
import { craftOrigin } from './survey-craft';

type State = GameEventMap['drive:changed']['state'];

/** Metres from the craft at which its cradle reaches the drive. */
const DOCK = 8;
const DOCK_SECONDS = 16;
const DOCK_POWER = 10;
/** The grips are skinned with film. Open air refills a flat drive in about five minutes. */
const FILM_SECONDS = 300;
const LOW = 0.2;
const BUBBLES = 48;
/** Radians a second of the fans under their motors, and what full load adds. */
const LEAST = 2;
const FULL = 46;
/** What the water turns them at, for each metre a second that it goes past. */
const WINDMILL = 5;
/** Seconds without a word from the swimmer after which nobody is holding it out. */
const PUT_AWAY = 0.15;
/** Metres that somebody has to swim to fill it. At an easy pace that is about ten minutes. */
const DYNAMO_METRES = 1500;
/** An empty one needs this much again before its motors start, or they would only stutter. */
const RESTART = 0.05;
/** What the fans get from power that has just come back. */
const KICK = 26;
/** As much charge as this in one frame came out of a new battery, and not out of a cable. */
const BATTERY = 0.02;

/** When the old battery is out of its slot and the new one is in it, and when both hands are back. */
const SWAP = { out: 0.55, in: 1.5, done: 1.95 } as const;

/** Charge, instruments, wake and sound for whichever handheld drive is fitted. */
export class Skimmer implements GameSystem {
  readonly id = 'skimmer';
  // After the controller has run this frame's steps, and before the hands are posed.
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private model: ReturnType<typeof skimmerModel> | null = null;
  private fitted = '';
  private angle = 0;
  /** Radians a second. */
  private turning = 0;
  /** The charge that was left a frame ago, or null when that says nothing about this one. */
  private held: number | null = null;
  private load = 0;
  /** Metres per second of the water through its fans, and seconds since the swimmer said so. */
  private flow = 0;
  private quiet = 0;
  /** Metres per second of their own swimming that charge it now. */
  private legwork = 0;
  /** It ran down, and has not got enough back yet to start. */
  private spent = false;
  /** Seconds since they began to change its battery, or null. */
  private swap: number | null = null;
  private told = -1;
  private last = '';
  private warned = false;
  private emptied = false;
  private spill = 0;
  private wake: Bubbles | null = null;
  private readonly off: Unsubscribe[] = [];

  constructor(
    private readonly kit: Expedition,
    private readonly movement: () => MovementMode,
    private readonly still: () => boolean = () => false,
    /** Power for a cradle within reach, other than the craft's own. */
    private readonly cradle: (position: Vec3) => Pick<Reserve, 'draw'> | null = () => null,
  ) {}

  /** For the swimmer's controls. Null when nothing is fitted. */
  readonly hand = () => {
    const { kit } = this;
    const { driveSpeed, driveSeconds, driveHandling } = kit.loadout;
    if (!driveSpeed || !kit.driveInHand) return null;
    return {
      speed: driveSpeed,
      handling: driveHandling,
      charge: this.spent ? 0 : kit.drive,
      run: (load: number, dt: number) => {
        this.load = load;
        if (load > 0) kit.drive = Math.max(0, kit.drive - (load * dt) / driveSeconds);
      },
      stream: (flow: number, own: number, dt: number) => {
        this.flow = flow;
        this.quiet = 0;
        // Fans that the water turns make their motors into dynamos. Between two batteries there is
        // nothing to charge.
        const charging = this.load === 0 && this.swap === null && kit.drive < 1;
        this.legwork = charging ? own : 0;
        if (charging) kit.drive = Math.min(1, kit.drive + (own * dt) / DYNAMO_METRES);
      },
    };
  };

  get view() {
    const mode = this.movement();
    const swapping = this.swap !== null;
    // On foot it only comes out to have its battery changed.
    const out = this.kit.driveInHand && (mode === 'swimming' || mode === 'diving');
    if (!this.model || (!out && !swapping)) return null;
    const { legwork, kit } = this;
    const { drive } = kit;
    const load = drive > 0 ? this.load : 0;
    return { model: this.model.root, load, charge: drive, swapping, legwork };
  }

  init(services: GameServices): void {
    this.services = services;
    this.wake = new Bubbles(services.render, BUBBLES, 'drive-wake');
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.load = this.flow = this.legwork = 0;
        this.swap = null;
        this.model?.battery(true);
        this.held = null;
        this.last = '';
        this.warned = this.kit.drive < LOW;
        this.emptied = this.spent = this.kit.drive === 0;
      }),
      // The sound stops behind a menu. Say how the motor is running again afterwards.
      services.bus.on('engine:paused', () => {
        this.told = -1;
      }),
    );
  }

  private refit(): void {
    const id = this.kit.worn.get('drive') ?? '';
    if (id === this.fitted) return;
    this.fitted = id;
    this.held = null;
    this.model?.dispose();
    const effects = this.kit.items.get(id)?.equipment?.effects;
    this.model = effects?.driveSpeed ? skimmerModel(effects.driveSpeed > 6) : null;
  }

  /** Whether there is a battery in the pack that would do it good. */
  get wanting(): boolean {
    const { kit } = this;
    return !!kit.loadout.driveSpeed && (kit.bestCell()?.charge ?? 0) > kit.drive + 0.02;
  }

  /** Take the battery out and put the fullest one from the pack in. Says why when it cannot. */
  recharge(): string | null {
    const { kit } = this;
    if (!kit.loadout.driveSpeed) return 'Fit a skimmer first. It takes the same cell.';
    if (this.swap !== null) return null;
    const refusal = kit.eject('drive');
    if (refusal) return refusal;
    this.load = 0;
    this.swap = 0;
    return null;
  }
  /** Their hands go on with the battery. */
  private change(dt: number): void {
    if (this.swap === null) return;
    const before = this.swap;
    // Without the movement there is nothing to wait for.
    const now = this.still() ? SWAP.done : before + dt;
    if (before < SWAP.out && now >= SWAP.out) {
      this.cue('cell_out');
      this.model?.battery(false);
    }
    if (before < SWAP.in && now >= SWAP.in) {
      this.kit.insert();
      this.model?.battery(true);
      this.cue('cell_fit');
    }
    this.swap = now >= SWAP.done ? null : now;
  }
  private cue(name: string): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: null });
  }

  private charge(services: GameServices, wet: boolean, dt: number): State {
    const { kit } = this;
    const { camera } = services.render;
    if (this.swap !== null) return wet ? 'ready' : 'stowed';
    if (this.load > 0 && kit.drive > 0) return 'running';
    const away = Math.hypot(camera.position.x - craftOrigin[0], camera.position.z - craftOrigin[2]);
    const docked = !wet && away < DOCK;
    if (kit.drive < 1) {
      const step = Math.min(1 - kit.drive, dt / DOCK_SECONDS);
      const { x, y, z } = camera.position;
      const power = docked ? kit.craft.power : this.cradle([x, y, z]);
      if (power?.draw(step * DOCK_POWER)) {
        kit.drive = Math.min(1, kit.drive + step);
        return 'charging';
      }
      if (!wet) kit.drive = Math.min(1, kit.drive + dt / FILM_SECONDS);
    }
    return !wet ? 'stowed' : this.spent ? 'flat' : 'ready';
  }

  /** Hear it lose its power or get it back, whatever the reason was. */
  private power(services: GameServices, wet: boolean): void {
    const { drive } = this.kit;
    const { held } = this;
    this.held = drive;
    if (held === null) {
      this.spent = drive <= 0;
      return;
    }
    if (held === drive) return;
    const fresh = drive - held > BATTERY;
    const died = drive <= 0;
    const back = this.spent && (fresh || drive >= RESTART);
    if (died) this.spent = true;
    else if (back) this.spent = false;
    // Out of the water it is put away, and what trickles into it there is not to be heard.
    const woke = fresh || (wet && back);
    if (!died && !woke) return;
    if (woke) this.turning = KICK;
    services.bus.emit('audio:cue', {
      cue: audioCueId(died ? 'drive_dies' : 'drive_wakes'),
      position: null,
    });
  }

  /** Fans follow their motors at once. Without those they go as fast as the water turns them. */
  private spin(dt: number): void {
    const motor = this.kit.drive > 0 && this.load > 0 ? LEAST + FULL * this.load : 0;
    const wanted = Math.max(motor, WINDMILL * this.flow);
    if (motor >= this.turning) this.turning = motor;
    if (wanted >= this.turning) this.turning += (wanted - this.turning) * (1 - Math.exp(-dt / 0.3));
    else {
      const slowed = this.turning * Math.exp(-dt / 0.6) - 1.5 * dt;
      this.turning = Math.max(wanted, slowed);
    }
    if (!this.still()) this.angle = (this.angle + dt * this.turning) % (Math.PI * 2);
    this.model?.spin(this.angle);
  }

  private report(services: GameServices, state: State): void {
    const { kit } = this;
    const { bus } = services;
    const band = Math.ceil(kit.drive * 50);
    const now = `${state}:${String(band)}:${this.fitted}`;
    if (now !== this.last) {
      this.last = now;
      bus.emit('drive:changed', { name: kit.name(this.fitted), charge: kit.drive, state });
    }
    if (kit.drive > LOW + 0.05) this.warned = false;
    if (!this.spent) this.emptied = false;
    if (state === 'running' && kit.drive < LOW && !this.warned) {
      this.warned = true;
      bus.emit('audio:cue', { cue: audioCueId('drive_low'), position: null });
      bus.emit('ui:notification', { kind: 'system', text: 'Skimmer charge is low.' });
    }
    if (state === 'flat' && !this.emptied) {
      this.emptied = true;
      const spare = (kit.bestCell()?.charge ?? 0) > 0.02;
      const key = keyName(services.input, 'recharge');
      bus.emit('ui:notification', {
        kind: 'system',
        text: spare
          ? `Skimmer flat. Press ${key} to change its dry cell.`
          : 'Skimmer flat. Legwork charges it slowly: swim with it, and the water turns its fans.',
      });
    }
  }

  private readonly point = new Vector3();
  private readonly forward = new Vector3();
  private readonly side = new Vector3();
  private readonly shed = new Vector3();
  private foam(services: GameServices, dt: number): void {
    const { wake, forward, side, shed } = this;
    if (!wake) return;
    const { camera } = services.render;
    if (this.load > 0 && this.model && !this.still()) {
      this.spill += dt * 46 * this.load;
      camera.getWorldDirection(forward);
      side.set(1, 0, 0).applyQuaternion(camera.quaternion);
      for (; this.spill >= 1; this.spill--) {
        const across = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.1);
        this.point
          .copy(camera.position)
          .addScaledVector(forward, 0.55 + Math.random() * 0.2)
          .addScaledVector(side, across);
        this.point.y -= 0.22 + Math.random() * 0.12;
        shed
          .copy(forward)
          .multiplyScalar(-1.6 - Math.random())
          .addScaledVector(side, across * 1.4);
        wake.add(this.point, shed, 0.006 + Math.random() * 0.016);
      }
    } else this.spill = 0;
    wake.update(dt);
  }

  update(dt: number): void {
    const { services, kit } = this;
    if (!services || services.clock.paused) return;
    this.refit();
    if (!this.model) {
      if (this.told > 0) this.sound(services, 0);
      if (this.last) {
        this.last = '';
        services.bus.emit('drive:changed', { name: '', charge: 0, state: 'stowed' });
      }
      this.foam(services, dt);
      return;
    }
    const mode = this.movement();
    const wet = (mode === 'swimming' || mode === 'diving') && kit.driveInHand;
    // The swimmer only speaks to it while their hands are free for it. A giant that they hold on
    // to, a ledge or their mask can take those at full throttle, so silence lets go of it too.
    if (!wet || this.quiet > PUT_AWAY) this.load = this.flow = this.legwork = 0;
    this.quiet += dt;
    this.change(dt);
    this.report(services, this.charge(services, wet, dt));
    this.sound(services, kit.drive > 0 ? this.load : 0);
    this.power(services, wet);
    this.spin(dt);
    this.foam(services, dt);
  }

  private sound(services: GameServices, load: number): void {
    if (Math.abs(load - this.told) < 0.04 && !(load === 0 && this.told > 0)) return;
    this.told = load;
    services.bus.emit('engine:load', { engine: 'skimmer', load });
  }

  dispose(): void {
    for (const off of this.off.splice(0)) off();
    this.model?.dispose();
    this.model = null;
    this.wake?.dispose();
    this.wake = null;
    this.services = null;
  }
}
