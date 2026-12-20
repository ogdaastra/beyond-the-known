import { z } from 'zod';

/** A physical bank of cyclic controls. No knowledge or presentation inputs. */
export class ControlBank {
  private values: number[];
  private readonly schema;
  constructor(
    private readonly first: number,
    private readonly last: number,
    goal: readonly number[],
    ...alternatives: (readonly number[])[]
  ) {
    if (
      !Number.isSafeInteger(first) ||
      !Number.isSafeInteger(last) ||
      first >= last ||
      !goal.length
    )
      throw new RangeError('Invalid control range');
    this.schema = z.array(z.number().int().min(first).max(last)).length(goal.length);
    this.solution = this.circuit(goal, ...alternatives);
    this.values = goal.map(() => first);
  }
  private readonly solution: () => number;

  /** A secondary circuit can share controls without latching the primary one.
   * Validate and copy the routes once. The returned index survives save restore
   * because it is derived from positions, never from the order of inputs. */
  circuit(first: readonly number[], ...alternatives: (readonly number[])[]) {
    const goals = [first, ...alternatives].map((goal) => this.parse(goal));
    return () => goals.findIndex((goal) => goal.every((value, i) => value === this.values[i]));
  }
  get solved() {
    return this.solution() >= 0;
  }
  at(index: number) {
    const value = this.values[index];
    if (value === undefined) throw new RangeError('Missing control');
    return value;
  }
  advance(index: number) {
    const previous = this.values[index];
    if (previous === undefined || this.solved) return false;
    this.values[index] = previous === this.last ? this.first : previous + 1;
    return true;
  }
  parse(data: unknown) {
    return this.schema.parse(data);
  }
  capture() {
    return [...this.values];
  }
  restore(data: unknown) {
    this.values = this.parse(data);
  }
}
