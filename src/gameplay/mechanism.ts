import { Group, Mesh, MeshStandardMaterial, BoxGeometry } from 'three';
import { ControlBank } from './control-bank';
import {
  audioCueId,
  entityId,
  puzzleId,
  SYSTEM_ORDER,
  type ContentService,
  type GameServices,
  type GameSystem,
  type SaveSectionProvider,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import type { InteractionSystem } from './interaction-system';

const id = puzzleId('puz_basin_upper_conduit');
const anchor: Vec3 = [-26, 1.13, -56];
const controls = [-1, 0, 1].map((offset) => entityId('basin_control_' + String(offset + 2)));
// Select executable bindings by stable ID. Never parse author-facing prose.
export function basinMechanism(
  content: Pick<ContentService, 'puzzle'>,
  interactions: Pick<InteractionSystem, 'register'>,
) {
  const definition = content.puzzle(id);
  if (!definition || definition.deprecated || definition.region !== 'arrival_basin') return null;
  return new BasinMechanism(interactions);
}
type Services = {
  bus: GameServices['bus'];
  render: Pick<GameServices['render'], 'add' | 'remove'>;
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  discovery: Pick<GameServices['discovery'], 'notifyPuzzleSolved'>;
};

/** Entirely event-driven. Only an actual transition awards evidence. */
export class BasinMechanism implements GameSystem {
  readonly id = 'basin-mechanism';
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private readonly bank = new ControlBank(1, 4, [1, 2, 3]);
  private readonly cleanup: Unsubscribe[] = [];
  private paint: Unsubscribe | null = null;
  constructor(private readonly interactions: Pick<InteractionSystem, 'register'>) {}
  init(s: Services) {
    if (this.paint) throw new Error('Mechanism already mounted');
    const root = new Group();
    root.name = this.id;
    root.position.fromArray(anchor);
    const box = new BoxGeometry();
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
      this.paint = () => {
        marks.forEach((mark, i) => {
          mark.position.y = 0.13 + 0.19 * this.bank.at(i);
        });
        strip.visible = this.bank.solved;
        panel.position.y = strip.visible ? -0.09 : 0.04;
      };
      this.paint();
      s.render.add(root);
      this.cleanup.push(
        s.bus.on('interaction:performed', ({ target, verb }) => {
          const index = controls.indexOf(target);
          if (verb !== 'use' || !this.bank.advance(index)) return;
          this.paint?.();
          const solved = this.bank.solved;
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
  saveProvider(): SaveSectionProvider<Record<string, number[]>> {
    const parse = (data: unknown) => {
      if (
        !data ||
        typeof data !== 'object' ||
        Object.keys(data).length !== 1 ||
        !Object.hasOwn(data, id)
      )
        throw new Error('Missing mechanism state');
      return { [id]: this.bank.parse((data as Record<string, unknown>)[id]) };
    };
    return {
      key: 'puzzles',
      version: 1,
      migrations: [],
      capture: () => ({ [id]: this.bank.capture() }),
      parse,
      restore: (data) => {
        const positions = parse(data)[id];
        if (positions) {
          this.bank.restore(positions);
          this.paint?.();
        }
      },
    };
  }
  dispose() {
    for (const release of this.cleanup.reverse()) release();
    this.cleanup.length = 0;
    this.paint = null;
  }
}
