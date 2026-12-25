import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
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
  type Unsubscribe,
  type Vec3,
} from '../contracts';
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

export function shelfMechanism(
  content: Pick<ContentService, 'puzzle' | 'discovery'>,
  interactions: Pick<InteractionSystem, 'register'>,
  reducedMotion: () => boolean,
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
  return new ShelfControl(site.location.position, interactions, reducedMotion);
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
    const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.072);
    const torus = new TorusGeometry(0.31, 0.046, 16, 72);
    const ring = torus.toNonIndexed();
    torus.dispose();
    const stone = new MeshStandardMaterial({
      color: 0x254954,
      roughness: 0.86,
      emissive: 0x284c51,
    });
    const metal = new MeshStandardMaterial({ color: 0xc99370, emissive: 0xef9559 });
    const light = new MeshStandardMaterial({
      color: 0xd5ffce,
      emissive: 0xcaffd8,
      emissiveIntensity: 3.5,
    });
    const part = (parent: Group, mat: MeshStandardMaterial, position: Vec3, scale: Vec3) => {
      const mesh = new Mesh(box, mat);
      mesh.position.fromArray(position);
      mesh.scale.fromArray(scale);
      parent.add(mesh);
      return mesh;
    };
    // Bake repeated static trim once. Keep moving and named handles separate.
    const bake = (parent: Group, material: MeshStandardMaterial) => {
      const pieces = parent.children.filter(
        (child): child is Mesh => child instanceof Mesh && child.material === material,
      );
      const copies = pieces.map((piece) => {
        piece.updateMatrix();
        return piece.geometry.clone().applyMatrix4(piece.matrix);
      });
      const combined = mergeGeometries(copies);
      for (const copy of copies) copy.dispose();
      parent.remove(...pieces);
      parent.add(new Mesh(combined, material));
      this.cleanup.push(() => {
        combined.dispose();
      });
    };
    let barrier: ColliderHandle | null = null;
    const clear = () => {
      if (barrier) s.physics.removeCollider(barrier);
      barrier = null;
    };
    this.cleanup.push(() => {
      clear();
      s.render.remove(root);
      for (const resource of [box, ring, stone, metal, light]) resource.dispose();
    });
    try {
      const air = ventPlumes();
      root.add(air.mesh);
      this.cleanup.push(air.dispose);
      this.animateAir = (dt) => {
        air.mesh.visible = s.render.camera.position.distanceToSquared(root.position) < 32 * 32;
        if (air.mesh.visible && !s.clock.paused && !this.reducedMotion()) air.update(dt);
      };
      const panel = new Group();
      panel.name = 'shelf-panel';
      root.add(panel);
      part(panel, stone, [0, 1.38, 0], [0.22, 3.36, 2.34]);
      for (const offset of [-0.64, 0, 0.64])
        part(panel, metal, [0.11, 1.45, offset], [0.04, 2.94, 0.055]);
      part(root, stone, [0, 3.22, 0], [0.8, 0.32, 4.28]);
      const indicator = part(root, light, [0.41, 3.22, 0], [0.04, 0.055, 2.32]);
      const handles = controls.map((target, i) => {
        const offset = i === 0 ? -1.62 : 1.62;
        part(root, stone, [0, 1.2, offset], [0.74, 3.72, 0.9]);
        const rim = new Mesh(ring, metal);
        rim.rotation.y = Math.PI / 2;
        rim.position.set(0.45, 1.55, offset);
        root.add(rim);
        // Static teeth and a recessed backing sit behind the full handle sweep.
        for (let j = 0; j < 24; j++) {
          const a = (j * Math.PI) / 12;
          part(
            root,
            metal,
            [0.421, 1.55 + 0.359 * Math.cos(a), offset + 0.359 * Math.sin(a)],
            [0.06, j % 3 === 0 ? 0.11 : 0.063, 0.027],
          ).rotation.x = a;
        }
        for (const side of [-1, 1]) {
          for (let j = 0; j < 4; j++) {
            const y = 1.55 + side * (0.57 + j * 0.111);
            part(root, metal, [0.378, y, offset], [0.042, 0.024, 0.68 - 0.095 * j]);
          }
        }
        const bar = part(root, light, [0.46, 1.55, offset], [0.07, 0.56, 0.067]);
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
        this.cleanup.push(this.interactions.register(target, 'use'));
        return bar;
      });
      for (const side of [-1, 1]) {
        part(root, metal, [0.38, 1.53, side * 2], [0.04, 3.04, 0.03]);
        for (const height of [0.4, 2.7]) {
          part(root, stone, [0, height, side * 1.66], [0.89, 0.32, 0.94]);
          part(root, metal, [0.45, height, side * 1.66], [0.025, 0.045, 0.7]);
        }
        for (const height of [0.45, 2.47])
          part(panel, metal, [0.12, height, side * 0.49], [0.05, 0.05, 1.03]).rotation.x =
            side * 0.35;
      }
      bake(root, stone);
      bake(root, metal);
      bake(panel, metal);
      const lintel = s.physics.addCollider({
        group: 'static',
        position: [x, y + 3.22, z],
        shape: { kind: 'box', halfExtents: [0.4, 0.16, 2.14] },
      });
      this.cleanup.push(() => {
        s.physics.removeCollider(lintel);
      });
      // Inset lights continue around the opening. They trace the travel of
      // the shutter and stay lit on restore without replaying the transition.
      const reveal = new Group();
      reveal.name = 'shelf-reveal';
      root.add(reveal);
      for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          const y = 0.19 + i * 0.36;
          const z = side * (1.08 - 0.03 * i);
          part(reveal, light, [0.14, y, z], [0.085, 0.18, 0.045]).rotation.x = -side * 0.28;
          part(reveal, metal, [0.09, y, z], [0.08, 0.25, 0.105]).rotation.x = -side * 0.28;
        }
      }
      bake(reveal, light);
      bake(reveal, metal);
      const stage = (progress: number) => {
        reveal.visible = progress > 0;
        // Retract the unlit length below the threshold.
        reveal.position.y = -3 * (1 - progress);
      };
      const wheels = handles.map((bar) => ({ bar, at: 0, goal: 0 }));
      const paint = () => {
        wheels.forEach((wheel, i) => {
          wheel.goal = (this.bank.at(i) * Math.PI) / 2;
        });
        indicator.visible = this.bank.solved;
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
        stage(Number(this.bank.solved));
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
              stage(travel);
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
