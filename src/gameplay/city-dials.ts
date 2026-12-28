import {
  SYSTEM_ORDER,
  audioCueId,
  entityId,
  puzzleId,
  type ContentService,
  type GameServices,
  type GameSystem,
  type Grasp,
  type Unsubscribe,
  type Vec3,
} from '../contracts';
import { facing, still } from '../core/grasps';
import { ControlBank } from './control-bank';
import type { InteractionSystem } from './interaction-system';
import type { PuzzleBinding } from './puzzle-save';

/** Metres from the first mark of a stand to its last. */
const GROOVE = 0.54;

/** What the stone does when a dial is moved. `now` leaves the movement out. */
type Show = (values: readonly number[], solved: boolean, now: boolean) => void;

interface Stand {
  /** Its foot. */
  readonly at: Vec3;
  /** Which way it faces: towards +Z if left out. */
  readonly turn?: number;
  /** What the prompt calls it. */
  readonly name: string;
}

interface Setting {
  readonly puzzle: string;
  readonly goal: readonly number[];
  /** Least and most that each one turns to. From 1 to 4 if left out. */
  readonly range?: readonly [first: number, last: number];
  /** Where they all stand at first, if that is not the least. */
  readonly start?: number;
  readonly stands: readonly Stand[];
  /** One more control, which only gives once all the others agree. */
  readonly latch?: Stand & { readonly stiff: string };
  /** What the prompt says instead of a number. */
  readonly label?: (value: number) => string;
  /** Why nothing here moves any more, or null while it still does. */
  readonly held?: () => string | null;
  /** Sounded at the stand for each position. */
  readonly cue: string;
  /** Said, and sounded at `heart`, once they agree. */
  readonly done: {
    readonly text: string;
    readonly cue: string;
    /** Heard together with it. */
    readonly also?: string;
    readonly heart: Vec3;
  };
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
  private readonly stands: Setting['stands'];
  private readonly targets;
  /** Whether all but the latch are where they have to be. */
  private readonly agree: () => number;
  private readonly cleanup: Unsubscribe[] = [];

  constructor(
    private readonly setting: Setting,
    private readonly interactions: Pick<InteractionSystem, 'register' | 'relabel'>,
  ) {
    this.id = setting.puzzle.replace(/^puz_/, '').replaceAll('_', '-');
    const { goal, range: [first, last] = [1, 4], start = first, latch } = setting;
    // A latch is at the first stop until it is thrown, and then at the next.
    this.bank = new ControlBank(first, last, latch ? [...goal, first + 1] : goal);
    this.agree = this.bank.circuit(latch ? [...goal, first] : goal);
    this.bank.restore(goal.map(() => start).concat(latch ? [first] : []));
    this.stands = latch ? [...setting.stands, latch] : setting.stands;
    this.targets = this.stands.map((_, i) => entityId(`${setting.puzzle}_${String(i + 1)}`));
  }

  get solved() {
    return this.bank.solved;
  }

  private says(i: number): { readonly text: string; readonly blocked?: boolean } {
    const { bank, setting, stands } = this;
    const { name } = stands[i] ?? { name: '' };
    if (bank.solved) return { text: `${name} · set`, blocked: true };
    const held = setting.held?.();
    if (held) return { text: held, blocked: true };
    if (setting.latch && i === stands.length - 1)
      return this.agree() < 0
        ? { text: setting.latch.stiff, blocked: true }
        : { text: `Throw ${name}` };
    const value = bank.at(i);
    const last = setting.range?.[1] ?? 4;
    return {
      text: `Turn ${name} · ${setting.label?.(value) ?? `${String(value)} of ${String(last)}`}`,
    };
  }

  /** Two fingers on the slider of a stand, which take it along to the next of its marks. */
  private slides(i: number): Grasp | undefined {
    const { bank, setting, stands } = this;
    const stand = stands[i];
    if (!stand) return undefined;
    const { at, turn = 0 } = stand;
    const [x, y, z] = at;
    const latch = !!setting.latch && i === stands.length - 1;
    const [first, end] = setting.range ?? [1, 4];
    const last = latch ? first + 1 : end;
    const along = (value: number) => ((value - first) / (last - first) - 0.5) * GROOVE;
    const value = bank.at(i);
    const from = along(value);
    // While it will not go they only try.
    const strokes = this.says(i).blocked ? 0 : along(value < last ? value + 1 : first) - from;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    const spot: Vec3 = [x + from * cos - 0.13 * sin, y + 1.215, z - from * sin - 0.13 * cos];
    return {
      ...{ way: 'pinch', strokes, holds: 0.16 + Math.abs(strokes) / 0.8 },
      at: still(facing(spot, [0.5 * sin, 1, 0.5 * cos], [cos, 0, -sin])),
    };
  }

  init({ bus, physics, discovery }: Services) {
    if (this.cleanup.length) throw new Error('Dials already mounted');
    const { setting, bank, targets, stands } = this;
    const puzzle = puzzleId(setting.puzzle);
    stands.forEach(({ at: [x, y, z], turn = 0 }, i) => {
      const target = targets[i];
      if (!target) return;
      const handle = physics.addCollider({
        group: 'static',
        position: [x, y + 0.6, z],
        turn,
        shape: { kind: 'box', halfExtents: [0.47, 0.62, 0.42] },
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
          () => this.says(i),
          () => this.slides(i),
        ),
      );
    });
    this.repaint();
    this.cleanup.push(
      bus.on('interaction:performed', ({ target, verb }) => {
        const index = targets.indexOf(target);
        const stand = stands[index];
        if (verb !== 'use' || !stand) return;
        if (this.says(index).blocked) {
          // What is finished with stays quiet.
          if (!bank.solved)
            bus.emit('audio:cue', { cue: audioCueId('held_stone'), position: stand.at });
          return;
        }
        if (!bank.advance(index)) return;
        const { solved } = bank;
        setting.show(bank.capture(), solved, false);
        this.interactions.relabel();
        bus.emit('puzzle:state-changed', { puzzle, state: solved ? 'solved' : 'active' });
        bus.emit('audio:cue', {
          cue: audioCueId(`${setting.cue}_${String(bank.at(index))}`),
          position: stand.at,
        });
        if (solved) {
          const { text, cue, also, heart } = setting.done;
          bus.emit('audio:cue', { cue: audioCueId(cue), position: heart });
          if (also) bus.emit('audio:cue', { cue: audioCueId(also), position: heart });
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
