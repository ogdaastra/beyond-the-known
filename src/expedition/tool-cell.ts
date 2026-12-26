import {
  audioCueId,
  SYSTEM_ORDER,
  type GameServices,
  type GameSystem,
  type ToolNeed,
  type Unsubscribe,
} from '../contracts';
import { keyName } from '../core';
import type { Expedition } from './expedition';

const LOW = 0.2;
/** When the old battery is out of the grip and the new one is in it, and when that is over. */
export const RELOAD = { out: 0.55, in: 1.5, done: 1.95 } as const;

/** Why a job cannot be done, if all that is missing is charge in the tool for it. */
export function emptyWords(
  kit: Expedition,
  input: GameServices['input'],
  tier: number,
  need?: ToolNeed,
): string | null {
  const tool = kit.emptyFor(tier, need);
  if (!tool) return null;
  const spare = (kit.bestCell()?.charge ?? 0) > 0.01;
  return `${tool.name} empty, ${spare ? `press ${keyName(input, 'recharge')}` : 'no charged power cell'}`;
}

/** The battery in a cutting tool: says when it runs out, and is changed by hand. */
export class ToolCell implements GameSystem {
  readonly id = 'tool-cell';
  // After the work of this frame, and before the hands are posed.
  readonly order = SYSTEM_ORDER.gameplay + 2;
  private services: GameServices | null = null;
  /** Seconds since they began to change it, or null. */
  private swap: number | null = null;
  /** What was in the hand a frame ago, and how much was left in it. */
  private last: { readonly item: string; readonly charge: number } | null = null;
  private off: Unsubscribe | null = null;

  constructor(
    private readonly kit: Expedition,
    private readonly still: () => boolean = () => false,
  ) {}

  init(services: GameServices): void {
    this.services = services;
    this.off = services.bus.on('save:loaded', () => {
      this.swap = this.last = null;
    });
  }

  get swapping(): boolean {
    return this.swap !== null;
  }
  /** The battery is out of the grip. */
  get open(): boolean {
    return this.swap !== null && this.swap >= RELOAD.out && this.swap < RELOAD.in;
  }
  /** What is left in the one that a swap would change, from 0 to 1. */
  get charge(): number {
    return this.kit.handCell()?.charge ?? 1;
  }
  /** Whether there is a battery in the pack that would do it good. */
  get wanting(): boolean {
    const cell = this.kit.handCell();
    return !!cell && this.kit.pointless(cell.tool.id, cell.charge) === null;
  }

  /** Take the battery out and put the fullest one from the pack in. Says why when it cannot. */
  recharge(): string | null {
    const { kit } = this;
    if (this.swap !== null) return null;
    const cell = kit.handCell();
    const pointless = cell && kit.pointless(cell.tool.id, cell.charge);
    if (pointless) return pointless;
    if (cell && cell.index !== null && !kit.equip(cell.index))
      return `Make room in your pack to take out the ${cell.tool.name.toLowerCase()}.`;
    const refusal = kit.eject('hand');
    if (refusal) return refusal;
    this.swap = 0;
    return null;
  }

  private cue(name: string): void {
    this.services?.bus.emit('audio:cue', { cue: audioCueId(name), position: null });
  }

  update(dt: number): void {
    const { services, kit } = this;
    if (!services || services.clock.paused) return;
    if (this.swap !== null) {
      const before = this.swap;
      // Without the movement there is nothing to wait for.
      const now = this.still() ? RELOAD.done : before + dt;
      if (before < RELOAD.out && now >= RELOAD.out) this.cue('cell_out');
      if (before < RELOAD.in && now >= RELOAD.in) {
        kit.insert();
        this.cue('cell_fit');
      }
      this.swap = now >= RELOAD.done ? null : now;
      this.last = null;
      return;
    }
    const cell = kit.handCell();
    const now = cell?.index === null ? { item: cell.tool.id, charge: cell.charge } : null;
    const { last } = this;
    this.last = now;
    if (!now || last?.item !== now.item || now.charge >= last.charge) return;
    const passed = (level: number) => last.charge > level && now.charge <= level;
    const say = (text: string) => {
      services.bus.emit('ui:notification', { kind: 'system', text });
    };
    const name = kit.name(now.item);
    if (passed(0)) {
      const spare = (kit.bestCell()?.charge ?? 0) > 0.01;
      say(
        spare
          ? `${name} empty. Press ${keyName(services.input, 'recharge')} to change its power cell.`
          : `${name} empty. Charge a power cell for it at your craft or at home.`,
      );
    } else if (passed(LOW)) {
      this.cue('drive_low');
      say(`${name} charge is low.`);
    }
  }

  dispose(): void {
    this.off?.();
    this.off = this.services = null;
  }
}
