import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  puzzleId,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { facing, level, still } from '../core/grasps';
import { ControlBank } from './control-bank';
import type { InteractionSystem } from './interaction-system';
import type { PuzzleBinding } from './puzzle-save';

interface Setting {
  readonly puzzle: string;
  /** In the order that they have to be struck in. */
  readonly bars: readonly {
    /** The middle of it, and half of how wide, long and deep it is to the hand. */
    readonly at: Vec3;
    readonly half: Vec3;
    /** What the prompt calls it. */
    readonly name: string;
    readonly cue: string;
  }[];
  readonly turn: number;
  /** Said and sounded, a moment after the last of them. */
  readonly done: { readonly text: string; readonly cue: string; readonly heart: Vec3 };
  /** One of them has been struck, counted from 0. */
  readonly struck: (bar: number) => void;
}
type Services = {
  bus: GameServices['bus'];
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  discovery: Pick<GameServices['discovery'], 'notifyPuzzleSolved'>;
};

/**
 * Bars that hang in a row and are struck one after another. What is kept is how many of them have
 * been struck in the right order. A wrong one begins it again, and there is no hurry. Once it has
 * been done they can still be struck.
 */
export class StruckBars implements GameSystem {
  readonly id: string;
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private readonly bank: ControlBank;
  private readonly targets;
  private readonly cleanup: Unsubscribe[] = [];

  constructor(
    private readonly setting: Setting,
    private readonly interactions: Pick<InteractionSystem, 'register'>,
  ) {
    this.id = setting.puzzle.replace(/^puz_/, '').replaceAll('_', '-');
    this.bank = new ControlBank(0, setting.bars.length, [setting.bars.length]);
    this.targets = setting.bars.map((_, i) => entityId(`${setting.puzzle}_${String(i + 1)}`));
  }

  get solved() {
    return this.bank.solved;
  }

  init({ bus, physics, discovery }: Services) {
    if (this.cleanup.length) throw new Error('Bars already mounted');
    const { setting, bank, targets } = this;
    const puzzle = puzzleId(setting.puzzle);
    setting.bars.forEach(({ at, half, name }, i) => {
      const target = targets[i];
      if (!target) return;
      const handle = physics.addCollider({
        group: 'static',
        position: at,
        turn: setting.turn,
        shape: { kind: 'box', halfExtents: half },
        userData: target,
      });
      this.cleanup.push(
        () => {
          physics.removeCollider(handle);
        },
        this.interactions.register(
          target,
          'use',
          undefined,
          () => ({ text: `Strike ${name}` }),
          // The flat of the hand, and off it again at once.
          (spot, eye) => ({ way: 'lay', holds: 0.04, at: still(facing(spot, level(spot, eye))) }),
        ),
      );
    });
    this.cleanup.push(
      bus.on('interaction:performed', ({ target, verb }) => {
        const i = targets.indexOf(target);
        const bar = setting.bars[i];
        if (verb !== 'use' || !bar) return;
        setting.struck(i);
        bus.emit('audio:cue', { cue: audioCueId(bar.cue), position: bar.at });
        const all = setting.bars.length;
        const before = bank.at(0);
        if (before === all) return;
        // The first of them always begins it, also in the middle of a run that has gone wrong.
        const now = i === before ? i + 1 : i === 0 ? 1 : 0;
        bank.restore([now]);
        bus.emit('puzzle:state-changed', { puzzle, state: now === all ? 'solved' : 'active' });
        if (now !== all) return;
        const { text, cue, heart } = setting.done;
        bus.emit('audio:cue', { cue: audioCueId(cue), position: heart });
        bus.emit('ui:notification', { kind: 'system', text });
        discovery.notifyPuzzleSolved(puzzle);
        bus.emit('save:requested', { reason: 'checkpoint' });
      }),
    );
  }

  binding(): PuzzleBinding {
    return {
      puzzle: puzzleId(this.setting.puzzle),
      bank: this.bank,
      // Nothing about them looks different once it has been done.
      repaint: () => undefined,
    };
  }

  dispose() {
    for (const release of this.cleanup.reverse()) release();
    this.cleanup.length = 0;
  }
}
