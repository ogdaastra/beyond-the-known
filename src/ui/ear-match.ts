import type { Ears } from '../contracts';

/** What somebody said about two of them. */
export type Verdict = 'one' | 'other' | 'same';

/** At most so many pairs, and at least so many before it can be sure. */
export const MOST = 20;
const LEAST = 9;
/** How sure it has to be. */
const SURE = 0.85;
/** How much of a difference counts, by the decibels between two ears. */
const TELLS = 0.5;
/** How often somebody presses the wrong button, or has no idea. */
const SLIPS = 0.08;

const { exp, log, max } = Math;

/**
 * Finds the ears that are most like somebody's own. They choose between two, and whichever they choose
 * is likelier to be like theirs, and so is every other that hears much as it does. The next two are
 * always those that would tell the most.
 */
export class EarMatch {
  /** How likely each of them is to be the one. */
  private odds: number[];
  private readonly met = new Set<string>();
  rounds = 0;

  constructor(
    readonly names: readonly Ears[],
    private readonly unlike: (one: Ears, other: Ears) => number,
    private readonly random: () => number = Math.random,
  ) {
    this.odds = names.map(() => 1 / names.length);
  }

  get best(): Ears {
    return this.names[this.odds.indexOf(max(...this.odds))] ?? this.names[0] ?? 'usual';
  }

  get done(): boolean {
    return this.rounds >= MOST || (this.rounds >= LEAST && max(...this.odds) >= SURE);
  }

  /** How far they have come, from 0 to 1. */
  get far(): number {
    return this.done ? 1 : max(this.rounds / MOST, (0.9 * max(...this.odds)) / SURE - 0.1, 0);
  }

  /** How likely somebody with the ears of `own` is to choose the first of two. */
  private prefers(one: Ears, other: Ears, own: Ears): number {
    const nearer = this.unlike(other, own) - this.unlike(one, own);
    return SLIPS / 2 + (1 - SLIPS) / (1 + exp(-TELLS * nearer));
  }

  private key(one: Ears, other: Ears): string {
    return [one, other].sort().join(' ');
  }

  /** How much there is to be learnt from these two. */
  private tells(one: Ears, other: Ears): number {
    let all = 0;
    let each = 0;
    const doubt = (p: number) => -p * log(p) - (1 - p) * log(1 - p);
    for (const [i, own] of this.names.entries()) {
      const p = this.prefers(one, other, own);
      const odds = this.odds[i] ?? 0;
      all += odds * p;
      each += odds * doubt(p);
    }
    return doubt(all) - each;
  }

  next(): readonly [one: Ears, other: Ears] {
    let pick: readonly [Ears, Ears] = [this.names[0] ?? 'usual', this.names[1] ?? 'usual'];
    let most = -1;
    for (const [i, one] of this.names.entries())
      for (const other of this.names.slice(i + 1)) {
        // The same two again tell little that is new. Among the rest a little chance keeps every test its own.
        const again = this.met.has(this.key(one, other)) ? 0.35 : 1;
        const tells = this.tells(one, other) * again * (0.9 + 0.1 * this.random());
        if (tells <= most) continue;
        most = tells;
        pick = [one, other];
      }
    return this.random() < 0.5 ? pick : [pick[1], pick[0]];
  }

  judge(one: Ears, other: Ears, verdict: Verdict): void {
    const odds = this.names.map((own, i) => {
      const p = this.prefers(one, other, own);
      const likely = verdict === 'one' ? p : verdict === 'other' ? 1 - p : 2 * p * (1 - p);
      return (this.odds[i] ?? 0) * likely;
    });
    const all = odds.reduce((sum, each) => sum + each, 0) || 1;
    this.odds = odds.map((each) => each / all);
    this.met.add(this.key(one, other));
    this.rounds++;
  }
}
