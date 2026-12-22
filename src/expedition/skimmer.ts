import { IcosahedronGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3 } from 'three';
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

/** Charge, instruments, wake and sound for whichever handheld drive is fitted. */
export class Skimmer implements GameSystem {
  readonly id = 'skimmer';
  // After the controller has run this frame's steps, and before the hands are posed.
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  private model: ReturnType<typeof skimmerModel> | null = null;
  private fitted = '';
  private angle = 0;
  private load = 0;
  private told = -1;
  private last = '';
  private warned = false;
  private emptied = false;
  private readonly wake: Wake[] = [];
  private spill = 0;
  private bubbles: InstancedMesh<IcosahedronGeometry, MeshBasicMaterial> | null = null;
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
    if (!driveSpeed) return null;
    return {
      speed: driveSpeed,
      handling: driveHandling,
      charge: kit.drive,
      run: (load: number, dt: number) => {
        this.load = load;
        if (load > 0) kit.drive = Math.max(0, kit.drive - (load * dt) / driveSeconds);
      },
    };
  };

  get view() {
    const mode = this.movement();
    if (!this.model || (mode !== 'swimming' && mode !== 'diving')) return null;
    return { model: this.model.root, load: this.kit.drive > 0 ? this.load : 0 };
  }

  init(services: GameServices): void {
    this.services = services;
    const bubbles = new InstancedMesh(
      new IcosahedronGeometry(1, 1),
      new MeshBasicMaterial({
        color: 0xc9f7f4,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
      BUBBLES,
    );
    bubbles.name = 'drive-wake';
    bubbles.frustumCulled = false;
    bubbles.visible = false;
    bubbles.count = 0;
    this.bubbles = bubbles;
    services.render.add(bubbles, 'effects');
    this.off.push(
      services.bus.on('save:loaded', () => {
        this.load = 0;
        this.last = '';
        this.warned = this.kit.drive < LOW;
        this.emptied = this.kit.drive === 0;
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
    this.model?.dispose();
    const effects = this.kit.items.get(id)?.equipment?.effects;
    this.model = effects?.driveSpeed ? skimmerModel(effects.driveSpeed > 6) : null;
  }

  /** Fit a spare cell. Says why when it cannot. */
  recharge(amount: number): string | null {
    if (!this.kit.loadout.driveSpeed) return 'Fit a skimmer first. It takes the same cell.';
    if (this.kit.drive > 0.95) return 'The skimmer is already charged.';
    this.kit.drive = Math.min(1, this.kit.drive + amount);
    this.services?.bus.emit('audio:cue', { cue: audioCueId('cell_fit'), position: null });
    return null;
  }

  private charge(services: GameServices, wet: boolean, dt: number): State {
    const { kit } = this;
    const { camera } = services.render;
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
    return !wet ? 'stowed' : kit.drive > 0 ? 'ready' : 'flat';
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
    if (kit.drive > 0) this.emptied = false;
    if (state === 'running' && kit.drive < LOW && !this.warned) {
      this.warned = true;
      bus.emit('audio:cue', { cue: audioCueId('drive_low'), position: null });
      bus.emit('ui:notification', { kind: 'system', text: 'Skimmer charge is low.' });
    }
    if (state === 'flat' && !this.emptied) {
      this.emptied = true;
      const spare = [...kit.items.values()].some(
        ({ id, use }) => use?.charge && kit.pack.count(id),
      );
      const key = services.input.bindings().recharge[0]?.replace(/^Key/, '') ?? 'B';
      bus.emit('ui:notification', {
        kind: 'system',
        text: spare
          ? `Skimmer flat. Press ${key} to fit a power cell.`
          : 'Skimmer flat. It charges slowly in open air, and quickly beside the craft.',
      });
    }
  }

  private readonly point = new Vector3();
  private readonly forward = new Vector3();
  private readonly side = new Vector3();
  private readonly matrix = new Matrix4();
  private foam(services: GameServices, dt: number): void {
    const { bubbles, wake } = this;
    if (!bubbles) return;
    const { camera } = services.render;
    if (this.load > 0 && this.model && !this.still()) {
      this.spill += dt * 46 * this.load;
      camera.getWorldDirection(this.forward);
      this.side.set(1, 0, 0).applyQuaternion(camera.quaternion);
      for (; this.spill >= 1; this.spill--) {
        if (wake.length >= BUBBLES) wake.shift();
        const across = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.1);
        this.point
          .copy(camera.position)
          .addScaledVector(this.forward, 0.55 + Math.random() * 0.2)
          .addScaledVector(this.side, across);
        this.point.y -= 0.22 + Math.random() * 0.12;
        wake.push({
          at: this.point.clone(),
          velocity: this.forward
            .clone()
            .multiplyScalar(-1.6 - Math.random())
            .addScaledVector(this.side, across * 1.4),
          size: 0.006 + Math.random() * 0.016,
          age: 0,
        });
      }
    } else this.spill = 0;
    for (let i = wake.length - 1; i >= 0; i--) {
      const bubble = wake[i];
      if (!bubble) continue;
      bubble.age += dt;
      if (bubble.age > 1.3) {
        wake.splice(i, 1);
        continue;
      }
      bubble.velocity.multiplyScalar(Math.exp(-2.6 * dt));
      bubble.velocity.y += 1.1 * dt;
      bubble.at.addScaledVector(bubble.velocity, dt);
    }
    bubbles.visible = wake.length > 0;
    bubbles.count = wake.length;
    for (const [i, { at, size, age }] of wake.entries()) {
      const grow = size * Math.min(1, age * 9 + 0.3) * Math.min(1, (1.3 - age) * 4);
      bubbles.setMatrixAt(i, this.matrix.makeScale(grow, grow, grow).setPosition(at));
    }
    bubbles.instanceMatrix.needsUpdate = true;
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
    const wet = mode === 'swimming' || mode === 'diving';
    if (!wet) this.load = 0;
    this.report(services, this.charge(services, wet, dt));
    this.sound(services, kit.drive > 0 ? this.load : 0);
    if (!this.still()) this.angle = (this.angle + dt * (2 + 46 * this.load)) % (Math.PI * 2);
    this.model.spin(this.angle);
    this.model.meter(kit.drive);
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
    if (this.bubbles) {
      this.services?.render.remove(this.bubbles);
      this.bubbles.geometry.dispose();
      this.bubbles.material.dispose();
      this.bubbles.dispose();
      this.bubbles = null;
    }
    this.services = null;
  }
}

interface Wake {
  readonly at: Vector3;
  readonly velocity: Vector3;
  readonly size: number;
  age: number;
}
