import type { ItemAmount } from '../contracts';

export interface Stack {
  readonly item: string;
  readonly count: number;
}

export type Slot = Stack | null;

/** The largest pile of one item that fits a single slot. */
export type StackSize = (item: string) => number;

/**
 * Ordered slots shared by the pack, lockers and vehicle holds.
 * Every change either happens completely or not at all, so nothing is lost or copied.
 */
export class Inventory {
  private slots: Slot[];

  constructor(
    capacity: number,
    private readonly stackSize: StackSize,
  ) {
    this.slots = Array.from({ length: capacity }, () => null);
  }

  get capacity(): number {
    return this.slots.length;
  }

  get used(): number {
    return this.slots.reduce((sum, slot) => sum + Number(slot !== null), 0);
  }

  contents(): readonly Slot[] {
    return this.slots;
  }

  at(index: number): Slot {
    return this.slots[index] ?? null;
  }

  count(item: string): number {
    let total = 0;
    for (const slot of this.slots) if (slot?.item === item) total += slot.count;
    return total;
  }

  /** How many more of `item` would fit. */
  room(item: string): number {
    const limit = this.stackSize(item);
    let total = 0;
    for (const slot of this.slots) {
      if (!slot) total += limit;
      else if (slot.item === item) total += Math.max(0, limit - slot.count);
    }
    return total;
  }

  has(amounts: readonly ItemAmount[]): boolean {
    return tally(amounts).every(([item, count]) => this.count(item) >= count);
  }

  /** True only when all of the amounts fit together. */
  fits(amounts: readonly ItemAmount[]): boolean {
    return this.attempt(
      () => amounts.every(({ item, count }) => this.put(item, count) === 0),
      true,
    );
  }

  /** Adds everything or nothing. */
  add(amounts: readonly ItemAmount[]): boolean {
    return this.attempt(() => amounts.every(({ item, count }) => this.put(item, count) === 0));
  }

  /** Adds as many as fit and returns how many were added. */
  addUpTo(item: string, count: number): number {
    return count - this.put(item, count);
  }

  /** Removes everything or nothing. Takes from the last piles first, so full stacks stay put. */
  remove(amounts: readonly ItemAmount[]): boolean {
    if (!this.has(amounts)) return false;
    for (const [item, count] of tally(amounts)) this.take(item, count);
    return true;
  }

  /** Swaps `out` for `into` as one step, so results may use the space their ingredients leave. */
  exchange(out: readonly ItemAmount[], into: readonly ItemAmount[]): boolean {
    return this.attempt(() => this.remove(out) && this.add(into));
  }

  /** Removes from one slot and returns what was taken. */
  takeFrom(index: number, count = Infinity): Slot {
    const slot = this.at(index);
    if (!slot || count < 1) return null;
    const taken = Math.min(slot.count, Math.floor(count));
    this.slots[index] = taken === slot.count ? null : { ...slot, count: slot.count - taken };
    return { item: slot.item, count: taken };
  }

  /** Moves as much of one slot as fits into another inventory. Returns the number moved. */
  transfer(index: number, target: Inventory, count = Infinity): number {
    const slot = this.at(index);
    if (!slot || target === this) return 0;
    const moved = target.addUpTo(slot.item, Math.min(slot.count, count));
    if (moved > 0) this.takeFrom(index, moved);
    return moved;
  }

  /** Halves a pile into the first empty slot. */
  split(index: number): boolean {
    const slot = this.at(index);
    const empty = this.slots.indexOf(null);
    if (!slot || slot.count < 2 || empty < 0) return false;
    const half = Math.floor(slot.count / 2);
    this.slots[empty] = { item: slot.item, count: half };
    this.slots[index] = { item: slot.item, count: slot.count - half };
    return true;
  }

  /** Merges partial piles and orders them by `rank`, then by name. */
  sort(rank: (item: string) => number): void {
    const totals = new Map<string, number>();
    for (const slot of this.slots)
      if (slot) totals.set(slot.item, (totals.get(slot.item) ?? 0) + slot.count);
    const items = [...totals.keys()].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
    this.slots = this.slots.map(() => null);
    for (const item of items) this.put(item, totals.get(item) ?? 0);
  }

  /** Shrinking keeps every item: it stops at the number of slots in use. */
  resize(capacity: number): boolean {
    if (capacity >= this.slots.length) {
      while (this.slots.length < capacity) this.slots.push(null);
      return true;
    }
    if (this.used > capacity) return false;
    const kept = this.slots.filter((slot) => slot !== null);
    this.slots = Array.from({ length: capacity }, (_, i) => kept[i] ?? null);
    return true;
  }

  capture(): Slot[] {
    return this.slots.map((slot) => slot && { ...slot });
  }

  restore(slots: readonly Slot[], capacity = this.capacity): void {
    const size = Math.max(capacity, slots.length);
    this.slots = Array.from({ length: size }, (_, i) => {
      const slot = slots[i];
      return slot ? { ...slot } : null;
    });
  }

  private put(item: string, count: number): number {
    const limit = this.stackSize(item);
    let left = count;
    for (const matching of [true, false]) {
      for (let i = 0; i < this.slots.length && left > 0; i++) {
        const slot = this.slots[i] ?? null;
        if (matching ? slot?.item !== item : slot !== null) continue;
        const held = slot?.count ?? 0;
        const moved = Math.min(left, limit - held);
        if (moved <= 0) continue;
        this.slots[i] = { item, count: held + moved };
        left -= moved;
      }
    }
    return left;
  }

  private take(item: string, count: number): void {
    let left = count;
    for (let i = this.slots.length - 1; i >= 0 && left > 0; i--) {
      if (this.slots[i]?.item === item) left -= this.takeFrom(i, left)?.count ?? 0;
    }
  }

  private attempt(change: () => boolean, undo = false): boolean {
    const before = this.slots.slice();
    const done = change();
    if (undo || !done) this.slots = before;
    return done;
  }
}

function tally(amounts: readonly ItemAmount[]): [string, number][] {
  const totals = new Map<string, number>();
  for (const { item, count } of amounts) totals.set(item, (totals.get(item) ?? 0) + count);
  return [...totals];
}
