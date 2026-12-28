import {
  CapsuleGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
} from 'three';
import {
  SYSTEM_ORDER,
  audioCueId,
  discoveryId,
  entityId,
  puzzleId,
  type ColliderHandle,
  type ContentService,
  type GameServices,
  type GameSystem,
  type Grasp,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { facing, riding } from '../core/grasps';
import { ventPlumes } from './vent';
import { ControlBank } from './control-bank';
import { haul } from '../core';
import type { InteractionSystem } from './interaction-system';
import type { PuzzleBinding } from './puzzle-save';

const puzzle = puzzleId('puz_ruins_resonance_sluice');
const controls = [entityId('ruins_sluice_valve_outer'), entityId('ruins_sluice_valve_inner')];
type Services = {
  bus: GameServices['bus'];
  render: Pick<GameServices['render'], 'add' | 'remove' | 'camera'>;
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  discovery: Pick<GameServices['discovery'], 'notifyPuzzleSolved'>;
  clock: Pick<GameServices['clock'], 'paused'>;
};

/** What closes the opening, round the middle of its foot. */
type Shutter = () => { readonly mesh: Mesh; readonly dispose: () => void };

export function shelfMechanism(
  content: Pick<ContentService, 'puzzle' | 'discovery'>,
  interactions: Pick<InteractionSystem, 'register'>,
  reducedMotion: () => boolean,
  shutter: Shutter,
) {
  const def = content.puzzle(puzzle);
  const site = content.discovery(discoveryId('ruins_flooded_sluice_gate'));
  if (
    !def ||
    def.deprecated ||
    def.region !== 'submerged_ruins' ||
    !site?.location ||
    site.deprecated ||
    site.region !== def.region ||
    site.trigger !== 'interact'
  )
    return null;
  return new ShelfControl(site.location.position, interactions, reducedMotion, shutter);
}

/** The save is authoritative even while the physical response is in flight. */
export class ShelfControl implements GameSystem {
  readonly id = 'shelf-control';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private readonly bank = new ControlBank(0, 1, [1, 1]);
  private readonly cleanup: Unsubscribe[] = [];
  private repaint: Unsubscribe | null = null;
  private animateAir: ((dt: number) => void) | null = null;
  private slide: ((dt: number) => void) | null = null;
  private turn: ((dt: number) => void) | null = null;

  constructor(
    private readonly anchor: Vec3,
    private readonly interactions: Pick<InteractionSystem, 'register'>,
    private readonly reducedMotion: () => boolean,
    private readonly buildShutter: Shutter,
  ) {}

  /** In the lee of the uprights the flow is still and the diver can refill. */
  inAirStream([x, y, z]: Vec3) {
    const [a, b, c] = this.anchor;
    return x - a > 0.5 && x - a < 2.35 && y - b >= -0.6 && y - b < 3 && Math.abs(z - c) < 2.14;
  }

  init(s: Services) {
    if (this.repaint) throw new Error('Already mounted');
    const [x, y, z] = this.anchor;
    const root = new Group();
    root.position.fromArray(this.anchor);
    root.name = this.id;
    const torus = new TorusGeometry(0.31, 0.046, 12, 48);
    // The seat of a valve: a ring of metal let into the post, and a hub under its bar.
    const seat = new LatheGeometry(
      [
        [0.42, -0.03],
        [0.42, 0.03],
        [0.4, 0.05],
        [0.37, 0.035],
        [0.22, 0.012],
        [0.1, 0.012],
        [0.085, 0.045],
        [0.001, 0.05],
      ].map(([r = 0, up = 0]) => new Vector2(r, up)),
      40,
    );
    const grip = new CapsuleGeometry(0.036, 0.5, 6, 12);
    const metal = new MeshStandardMaterial({
      color: 0xb78962,
      emissive: 0x5a3a24,
      metalness: 0.35,
      roughness: 0.5,
    });
    const light = new MeshStandardMaterial({
      color: 0xd5ffce,
      emissive: 0xcaffd8,
      emissiveIntensity: 3.5,
    });
    let barrier: ColliderHandle | null = null;
    const clear = () => {
      if (barrier) s.physics.removeCollider(barrier);
      barrier = null;
    };
    this.cleanup.push(() => {
      clear();
      s.render.remove(root);
      for (const resource of [torus, seat, grip, metal, light]) resource.dispose();
    });
    try {
      const air = ventPlumes();
      root.add(air.mesh);
      this.cleanup.push(air.dispose);
      this.animateAir = (dt) => {
        air.mesh.visible = s.render.camera.position.distanceToSquared(root.position) < 32 * 32;
        if (air.mesh.visible && !s.clock.paused && !this.reducedMotion()) air.update(dt);
      };
      const shutter = this.buildShutter();
      this.cleanup.push(shutter.dispose);
      const panel = new Group();
      panel.name = 'shelf-panel';
      panel.add(shutter.mesh);
      root.add(panel);
      const handles = controls.map((target, i) => {
        const offset = i === 0 ? -1.62 : 1.62;
        const put = (geometry: BufferGeometry, material: MeshStandardMaterial, out: number) => {
          const mesh = new Mesh(geometry, material);
          mesh.position.set(out, 1.55, offset);
          root.add(mesh);
          return mesh;
        };
        put(seat, metal, 0.39).rotation.z = -Math.PI / 2;
        put(torus, metal, 0.45).rotation.y = Math.PI / 2;
        const bar = put(grip, light, 0.47);
        bar.name = target;
        const handle = s.physics.addCollider({
          group: 'static',
          position: [x, y + 1.2, z + offset],
          shape: { kind: 'box', halfExtents: [0.5, 1.86, 0.45] },
          userData: target,
        });
        this.cleanup.push(() => {
          s.physics.removeCollider(handle);
        });
        // By one end of the bar, which takes the hand round with it.
        const hold: Grasp = {
          ...{ way: 'grip', thick: 0.036, holds: 0.55 },
          at: riding(bar, facing([0, 0.16, 0], [1, 0, 0])),
        };
        this.cleanup.push(
          this.interactions.register(target, 'use', undefined, undefined, (_spot, [ex]) =>
            ex > x ? hold : undefined,
          ),
        );
        return bar;
      });
      const lintel = s.physics.addCollider({
        group: 'static',
        position: [x, y + 3.22, z],
        shape: { kind: 'box', halfExtents: [0.4, 0.16, 2.14] },
      });
      this.cleanup.push(() => {
        s.physics.removeCollider(lintel);
      });
      const wheels = handles.map((bar) => ({ bar, at: 0, goal: 0 }));
      const paint = () => {
        wheels.forEach((wheel, i) => {
          wheel.goal = (this.bank.at(i) * Math.PI) / 2;
        });
      };
      this.turn = (dt) => {
        const still = this.reducedMotion();
        for (const wheel of wheels)
          if (haul(wheel, dt, 4.2, 0.22, still)) wheel.bar.rotation.x = wheel.at;
      };
      this.repaint = () => {
        this.slide = null;
        paint();
        for (const wheel of wheels) wheel.bar.rotation.x = wheel.at = wheel.goal;
        panel.visible = !this.bank.solved;
        panel.position.y = 0;
        if (!panel.visible) clear();
        else if (!barrier)
          barrier = s.physics.addCollider({
            group: 'static',
            position: [x, y + 1.38, z],
            shape: { kind: 'box', halfExtents: [0.11, 1.68, 1.17] },
          });
      };
      this.repaint();
      s.render.add(root);
      this.cleanup.push(
        s.bus.on('interaction:performed', ({ target, verb }) => {
          if (verb !== 'use' || !this.bank.advance(controls.indexOf(target))) return;
          paint();
          const solved = this.bank.solved;
          s.bus.emit('puzzle:state-changed', { puzzle, state: solved ? 'solved' : 'active' });
          s.bus.emit('audio:cue', { cue: audioCueId('water_current'), position: this.anchor });
          if (solved) {
            let t = 0;
            this.slide = (dt) => {
              if (s.clock.paused) return;
              t = this.reducedMotion() ? 1 : Math.min(1, t + dt / 1.2);
              // Retract into the sill while keeping the base below the floor.
              const travel = t * t * (3 - 2 * t);
              panel.position.y = -3.16 * travel;
              if (t === 1) this.repaint?.();
            };
            s.bus.emit('audio:cue', { cue: audioCueId('water_entry'), position: this.anchor });
            s.bus.emit('ui:notification', {
              kind: 'system',
              text: 'The chamber is flooded. The way through is open.',
            });
            s.discovery.notifyPuzzleSolved(puzzle);
          }
          s.bus.emit('save:requested', { reason: 'checkpoint' });
        }),
      );
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  update(dt: number) {
    this.animateAir?.(dt);
    this.turn?.(dt);
    this.slide?.(dt);
  }
  binding(): PuzzleBinding {
    return {
      puzzle,
      bank: this.bank,
      repaint: () => {
        this.repaint?.();
      },
    };
  }
  dispose() {
    this.slide = null;
    this.turn = null;
    this.animateAir = null;
    this.repaint = null;
    for (const release of this.cleanup.reverse()) release();
    this.cleanup.length = 0;
  }
}
