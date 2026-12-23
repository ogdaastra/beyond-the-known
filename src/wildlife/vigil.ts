import type { GameEventMap, Vec3 } from '../contracts';
import { clamp, type Visitor } from './sea';

export type Stage = GameEventMap['wildlife:attention']['stage'];

/**
 * How plainly somebody shows, from 0 to 1. Slow, unlit and without motors is half of it. Cover
 * hides most of what is left, and quiet clothing takes the edge off all of it.
 */
export function showing(visitor: Visitor, bright: boolean): number {
  const { speed, noise, craft, cover, quiet } = visitor;
  const loud = clamp(noise * 1.2 + Math.max(0, speed - 1.3) * 0.35) * quiet;
  const plain = clamp((craft ? 0.6 : 0.5) + 0.5 * loud + (bright ? 0.35 : 0));
  return plain * (1 - 0.8 * cover) * (0.7 + 0.3 * quiet);
}

/** Going away from `post`, and not only drifting. An animal that sees this stops counting. */
export function withdrawing({ position, velocity }: Visitor, post: Vec3): boolean {
  const dx = position[0] - post[0];
  const dy = position[1] - post[1];
  const dz = position[2] - post[2];
  const far = Math.max(0.1, Math.hypot(dx, dy, dz));
  return (dx * velocity[0] + dy * velocity[1] + dz * velocity[2]) / far > 0.45;
}

/** Looks for the explorer a few times a second. Rock and walls hide them. */
export class Sightline {
  private wait = 0;
  open = true;

  look(dt: number, sees: () => boolean): boolean {
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 0.25;
      this.open = sees();
    }
    return this.open;
  }
}

const order: readonly Stage[] = ['none', 'wary', 'warning', 'charging'];

/** Says what the most watchful animal thinks of the explorer, whenever that changes. */
export class Attention {
  private stage: Stage = 'none';
  private name = '';
  private notice = 0;
  private eased = false;
  private told = '';

  constructor(
    private readonly where: GameEventMap['wildlife:attention']['where'],
    private readonly tell: (news: GameEventMap['wildlife:attention']) => void,
  ) {}

  begin(): void {
    this.stage = 'none';
    this.name = '';
    this.notice = 0;
    this.eased = false;
  }

  /** `eased` is an animal that has seen the explorer turn to go. */
  consider(name: string, stage: Stage, notice: number, eased = false): void {
    const rank = order.indexOf(stage) - order.indexOf(this.stage);
    if (rank < 0 || stage === 'none' || (rank === 0 && notice <= this.notice)) return;
    this.stage = stage;
    this.name = name;
    this.notice = notice;
    this.eased = eased;
  }

  end(hidden: boolean): void {
    // Tenths are all that anybody can read.
    const notice = Math.round(this.notice * 10) / 10;
    const { where, stage, name, eased } = this;
    const key = `${stage} ${name} ${String(notice)} ${String(eased)} ${String(hidden)}`;
    if (key === this.told) return;
    this.told = key;
    this.tell({ where, stage, name, notice, eased, hidden });
  }
}
