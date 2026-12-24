import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Group, Mesh, MeshStandardMaterial, InstancedMesh, Matrix4 } from 'three';
import type { PuzzleBinding } from './puzzle-save';
import { ControlBank } from './control-bank';
import {
  audioCueId,
  entityId,
  puzzleId,
  SYSTEM_ORDER,
  type ContentService,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { haul, type Hauled } from '../core';
import type { InteractionSystem } from './interaction-system';

const id = puzzleId('puz_basin_upper_conduit');
const controls = [-1, 0, 1].map((offset) => entityId('basin_control_' + String(offset + 2)));
// Select executable bindings by stable ID. Never parse author-facing prose.
export function basinMechanism(
  content: Pick<ContentService, 'puzzle'>,
  interactions: Pick<InteractionSystem, 'register'>,
  at: Vec3,
  reducedMotion?: () => boolean,
) {
  const definition = content.puzzle(id);
  if (!definition || definition.deprecated || definition.region !== 'arrival_basin') return null;
  return new BasinMechanism(interactions, at, reducedMotion);
}
type Services = {
  bus: GameServices['bus'];
  render: Pick<GameServices['render'], 'add' | 'remove'>;
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  discovery: Pick<GameServices['discovery'], 'notifyPuzzleSolved'>;
};

/** A part that is on its way somewhere, and what that does to it. */
interface Moving extends Hauled {
  readonly pace: number;
  readonly gather: number;
  goal: number;
  show(at: number): void;
}

/** The state is entirely event-driven. Only an actual transition awards evidence. */
export class BasinMechanism implements GameSystem {
  readonly id = 'basin-mechanism';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private readonly bank = new ControlBank(1, 4, [1, 2, 3]);
  // Independent reversible calibration. The authored latch remains exact.
  private readonly tuning = this.bank.circuit([1, 2, 3], [3, 2, 1]);
  get calibrated() {
    return this.tuning() >= 0;
  }
  private readonly cleanup: Unsubscribe[] = [];
  /** Says where everything should be. `now` puts it there without the way. */
  private paint: ((now: boolean) => void) | null = null;
  private readonly parts: Moving[] = [];
  constructor(
    private readonly interactions: Pick<InteractionSystem, 'register'>,
    /** The foot of the middle pillar. */
    private readonly at: Vec3,
    private readonly reducedMotion: () => boolean = () => false,
  ) {}
  init(s: Services) {
    if (this.paint) throw new Error('Mechanism already mounted');
    const anchor = this.at;
    const root = new Group();
    root.name = this.id;
    root.position.fromArray(anchor);
    const box = new RoundedBoxGeometry(1, 1, 1, 2, 0.072);
    const stone = new MeshStandardMaterial({ color: 0x48606a });
    const light = new MeshStandardMaterial({ color: 0xf7ffd6, emissive: 0x9cb296 });
    const part = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      lit = false,
    ) => {
      const mesh = new Mesh(box, lit ? light : stone);
      mesh.scale.set(w, h, d);
      mesh.position.set(x, y, z);
      root.add(mesh);
      return mesh;
    };
    this.cleanup.push(() => {
      s.render.remove(root);
      box.dispose();
      stone.dispose();
      light.dispose();
    });
    try {
      const marks = controls.map((target, index) => {
        const x = (index - 1) * 1.1;
        part(x, 0.45, 0, 0.52, 1.1, 0.5);
        const mark = part(x, 0.3, 0.255, 0.16, 0.1, 0.02, true);
        mark.name = target;
        const handle = s.physics.addCollider({
          group: 'static',
          position: [anchor[0] + x, anchor[1] + 0.45, anchor[2]],
          shape: { kind: 'box', halfExtents: [0.26, 0.55, 0.25] },
          userData: target,
        });
        this.cleanup.push(() => {
          s.physics.removeCollider(handle);
        });
        this.cleanup.push(this.interactions.register(target, 'use'));
        return mark;
      });
      const panel = part(0, 0.04, 1, 1.6, 0.08, 1);
      const strip = part(0, 1.04, 0, 2.7, 0.055, 0.15, true);
      const trim = new MeshStandardMaterial({ color: 0x96704f, emissive: 0x342118 });
      const ticks = new InstancedMesh(box, trim, 12);
      const matrix = new Matrix4().makeScale(0.115, 0.025, 0.023);
      for (let i = 0; i < 12; i++) {
        matrix.setPosition((Math.floor(i / 4) - 1) * 1.1 - 0.158, 0.32 + 0.19 * (i % 4), 0.257);
        ticks.setMatrixAt(i, matrix);
      }
      root.add(ticks);
      // Stacked bronze casings enclose each slider. Leave both the four
      // fixed marks and the entire travel of the moving insert uncovered.
      const casings = new InstancedMesh(box, trim, 3 * 17);
      let count = 0;
      for (const x of [-1.1, 0, 1.1]) {
        const edge = (dx: number, y: number, z: number, w: number, h: number, d: number) => {
          matrix.makeScale(w, h, d).setPosition(x + dx, y, z);
          casings.setMatrixAt(count++, matrix);
        };
        for (const side of [-1, 1]) {
          edge(side * 0.236, 0.49, 0.23, 0.034, 0.89, 0.054);
          for (let j = 0; j < 6; j++) edge(side * 0.26, 0.16 + j * 0.137, 0, 0.028, 0.035, 0.426);
        }
        edge(0, 0.053, 0, 0.552, 0.052, 0.52);
        edge(0, 0.125, 0, 0.539, 0.018, 0.514);
        edge(0, 0.957, 0, 0.534, 0.043, 0.52);
      }
      root.add(casings);
      const tuned = new MeshStandardMaterial({
        color: 0xa8fff2,
        emissive: 0x48eee8,
        emissiveIntensity: 1.6,
      });
      const line = new Mesh(box, tuned);
      line.name = 'calibration-line';
      line.position.set(0, 1.025, 0.265);
      line.scale.set(2.7, 0.052, 0.035);
      root.add(line);
      this.cleanup.push(() => {
        ticks.dispose();
        casings.dispose();
        trim.dispose();
        tuned.dispose();
      });
      const moving = (pace: number, gather: number, show: (at: number) => void) => {
        const each: Moving = { at: 0, goal: 0, pace, gather, show };
        this.parts.push(each);
        return each;
      };
      const sliders = marks.map((mark) =>
        moving(0.7, 0.14, (y) => {
          mark.position.y = y;
        }),
      );
      const plate = moving(0.09, 0.4, (y) => {
        panel.position.y = y;
      });
      // Light runs out from the middle to both ends.
      const [calibration, engaged] = [line, strip].map((mesh) =>
        moving(2.4, 0.25, (lit) => {
          mesh.visible = lit > 0;
          mesh.scale.x = 2.7 * Math.max(lit, 0.001);
        }),
      ) as [Moving, Moving];
      this.paint = (now) => {
        const { solved } = this.bank;
        sliders.forEach((slider, i) => {
          slider.goal = 0.13 + 0.19 * this.bank.at(i);
        });
        calibration.goal = Number(this.calibrated);
        engaged.goal = Number(solved);
        plate.goal = solved ? -0.09 : 0.04;
        if (!now) return;
        for (const each of this.parts) each.show((each.at = each.goal));
      };
      this.paint(true);
      s.render.add(root);
      this.cleanup.push(
        s.bus.on('interaction:performed', ({ target, verb }) => {
          const index = controls.indexOf(target);
          if (verb !== 'use' || !this.bank.advance(index)) return;
          this.paint?.(false);
          const solved = this.bank.solved;
          if (this.calibrated && !solved)
            s.bus.emit('ui:notification', { kind: 'system', text: 'Receiver calibrated.' });
          s.bus.emit('puzzle:state-changed', { puzzle: id, state: solved ? 'solved' : 'active' });
          s.bus.emit('audio:cue', {
            cue: audioCueId('range_pulse'),
            position: [anchor[0] + (index - 1) * 1.1, anchor[1] + 0.45, anchor[2]],
          });
          if (solved) {
            s.bus.emit('ui:notification', { kind: 'system', text: 'Mechanism engaged.' });
            s.discovery.notifyPuzzleSolved(id);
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
    const still = this.reducedMotion();
    for (const each of this.parts)
      if (haul(each, dt, each.pace, each.gather, still)) each.show(each.at);
  }
  binding(): PuzzleBinding {
    return {
      puzzle: id,
      bank: this.bank,
      requiredInV1: true,
      repaint: () => {
        this.paint?.(true);
      },
    };
  }
  dispose() {
    for (const release of this.cleanup.reverse()) release();
    this.cleanup.length = this.parts.length = 0;
    this.paint = null;
  }
}
