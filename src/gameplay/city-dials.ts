import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  puzzleId,
  type ContentService,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { ControlBank } from './control-bank';
import type { InteractionSystem } from './interaction-system';
import type { PuzzleBinding } from './puzzle-save';

/** What the stone does when a dial is moved. `now` leaves the movement out. */
type Show = (values: readonly number[], solved: boolean, now: boolean) => void;

interface Setting {
  readonly puzzle: string;
  readonly goal: readonly number[];
  /** The foot of each stand, and what the prompt calls it. */
  readonly stands: readonly { readonly at: Vec3; readonly name: string }[];
  /** Sounded at the stand for each position. */
  readonly cue: string;
  /** Said, and sounded at `heart`, once they agree. */
  readonly done: { readonly text: string; readonly cue: string; readonly heart: Vec3 };
  readonly show: Show;
}
type Services = {
  bus: GameServices['bus'];
  physics: Pick<GameServices['physics'], 'addCollider' | 'removeCollider'>;
  discovery: Pick<GameServices['discovery'], 'notifyPuzzleSolved'>;
};

/**
 * A row of stands with four stops each. The save holds only where they stand: everything that
 * follows from it is worked out again. Nothing here asks what the player knows.
 */
export class CityDials implements GameSystem {
  readonly id: string;
  readonly order = SYSTEM_ORDER.gameplay + 3;
  private readonly bank: ControlBank;
  private readonly targets;
  private readonly cleanup: Unsubscribe[] = [];

  constructor(
    private readonly setting: Setting,
    private readonly interactions: Pick<InteractionSystem, 'register' | 'relabel'>,
  ) {
    this.id = setting.puzzle.replace(/^puz_/, '').replaceAll('_', '-');
    this.bank = new ControlBank(1, 4, setting.goal);
    this.targets = setting.stands.map((_, i) => entityId(`${setting.puzzle}_${String(i + 1)}`));
  }

  get solved() {
    return this.bank.solved;
  }

  init({ bus, physics, discovery }: Services) {
    if (this.cleanup.length) throw new Error('Dials already mounted');
    const { setting, bank, targets } = this;
    const puzzle = puzzleId(setting.puzzle);
    setting.stands.forEach(({ at: [x, y, z], name }, i) => {
      const target = targets[i];
      if (!target) return;
      const handle = physics.addCollider({
        group: 'static',
        position: [x, y + 0.6, z],
        shape: { kind: 'box', halfExtents: [0.47, 0.62, 0.42] },
        userData: target,
      });
      this.cleanup.push(
        () => {
          physics.removeCollider(handle);
        },
        this.interactions.register(target, 'use', undefined, () =>
          bank.solved
            ? { text: `${name} · set`, blocked: true }
            : { text: `Turn ${name} · ${String(bank.at(i))} of 4` },
        ),
      );
    });
    this.repaint();
    this.cleanup.push(
      bus.on('interaction:performed', ({ target, verb }) => {
        const index = targets.indexOf(target);
        const stand = setting.stands[index];
        if (verb !== 'use' || !stand || !bank.advance(index)) return;
        const { solved } = bank;
        setting.show(bank.capture(), solved, false);
        this.interactions.relabel();
        bus.emit('puzzle:state-changed', { puzzle, state: solved ? 'solved' : 'active' });
        bus.emit('audio:cue', {
          cue: audioCueId(`${setting.cue}_${String(bank.at(index))}`),
          position: stand.at,
        });
        if (solved) {
          const { text, cue, heart } = setting.done;
          bus.emit('audio:cue', { cue: audioCueId(cue), position: heart });
          bus.emit('ui:notification', { kind: 'system', text });
          discovery.notifyPuzzleSolved(puzzle);
        }
        bus.emit('save:requested', { reason: 'checkpoint' });
      }),
    );
  }

  private repaint() {
    this.setting.show(this.bank.capture(), this.bank.solved, true);
  }

  binding(): PuzzleBinding {
    return {
      puzzle: puzzleId(this.setting.puzzle),
      bank: this.bank,
      repaint: () => {
        this.repaint();
      },
    };
  }

  dispose() {
    for (const release of this.cleanup.reverse()) release();
    this.cleanup.length = 0;
  }
}

/** Only for a puzzle that the content still has. */
export function cityDials(
  content: Pick<ContentService, 'puzzle'>,
  interactions: Pick<InteractionSystem, 'register' | 'relabel'>,
  setting: Setting,
): CityDials | null {
  const known = content.puzzle(puzzleId(setting.puzzle));
  return known && !known.deprecated ? new CityDials(setting, interactions) : null;
}
