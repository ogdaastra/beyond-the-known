import { z } from 'zod';
import type { ItemAmount } from '../contracts';

export interface Stack {
  readonly item: string;
  readonly count: number;
  /** What is left in each battery of the pile, or in the battery inside a tool. Left out, it is full. */
  readonly charge?: number | undefined;
}

export type Slot = Stack | null;

/** A slot as every save holds it. Saves from before batteries kept a charge have none. */
export const slotSchema = z
  .object({
    item: z.string(),
    count: z.number().int().min(1).max(999),
    charge: z.number().min(0).max(1).optional(),
  })
  .nullable();

/** The largest pile of one item that fits a single slot. */
export type StackSize = (item: string) => number;

/** A charge as a pile keeps it: in whole hundredths, so that spent ones lie together. */
export function kept(charge: number | undefined): number | undefined {
  const level = Math.max(0, Math.round((charge ?? 1) * 100) / 100);
  return level < 1 ? level : undefined;
}
const pile = (item: string, count: number, charge: number | undefined): Stack => ({
  item,
  count,
  ...(charge !== undefined && { charge }),
});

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
  fits(amounts: readonly (ItemAmount | Stack)[]): boolean {
    return this.attempt(() => this.putAll(amounts), true);
  }

  /** Adds everything or nothing. */
  add(amounts: readonly (ItemAmount | Stack)[]): boolean {
    return this.attempt(() => this.putAll(amounts));
  }
  private putAll(amounts: readonly (ItemAmount | Stack)[]): boolean {
    return amounts.every(
      (one) => this.put(one.item, one.count, 'charge' in one ? one.charge : undefined) === 0,
    );
  }

  /** Adds as many as fit and returns how many were added. */
  addUpTo(item: string, count: number, charge?: number): number {
    return count - this.put(item, count, charge);
  }

  /**
   * Removes everything or nothing. The emptiest batteries go first. Otherwise it takes from the
   * last piles, so full stacks stay put.
   */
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
    return { ...slot, count: taken };
  }

  /** Moves as much of one slot as fits into another inventory. Returns the number moved. */
  transfer(index: number, target: Inventory, count = Infinity): number {
    const slot = this.at(index);
    if (!slot || target === this) return 0;
    const moved = target.addUpTo(slot.item, Math.min(slot.count, count), slot.charge);
    if (moved > 0) this.takeFrom(index, moved);
    return moved;
  }

  /** One of an item from its fullest pile, or from its emptiest, and what is left in that one. */
  pickOne(item: string, which: 'fullest' | 'emptiest'): { index: number; charge: number } | null {
    let best: { index: number; charge: number } | null = null;
    for (const [index, slot] of this.slots.entries()) {
      if (slot?.item !== item) continue;
      const charge = slot.charge ?? 1;
      if (!best || (which === 'fullest' ? charge > best.charge : charge < best.charge))
        best = { index, charge };
    }
    return best;
  }

  /** Halves a pile into the first empty slot. */
  split(index: number): boolean {
    const slot = this.at(index);
    const empty = this.slots.indexOf(null);
    if (!slot || slot.count < 2 || empty < 0) return false;
    const half = Math.floor(slot.count / 2);
    this.slots[empty] = { ...slot, count: half };
    this.slots[index] = { ...slot, count: slot.count - half };
    return true;
  }

  /** Merges partial piles and orders them by `rank`, then by name. */
  sort(rank: (item: string) => number): void {
    const piles = new Map<string, Stack>();
    for (const slot of this.slots) {
      if (!slot) continue;
      const key = `${slot.item} ${String(slot.charge ?? 1)}`;
      piles.set(key, { ...slot, count: slot.count + (piles.get(key)?.count ?? 0) });
    }
    const sorted = [...piles.values()].sort(
      (a, b) =>
        rank(a.item) - rank(b.item) ||
        a.item.localeCompare(b.item) ||
        (b.charge ?? 1) - (a.charge ?? 1),
    );
    this.slots = this.slots.map(() => null);
    for (const { item, count, charge } of sorted) this.put(item, count, charge);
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

  private put(item: string, count: number, level?: number): number {
    const limit = this.stackSize(item);
    const charge = kept(level);
    let left = count;
    for (const matching of [true, false]) {
      for (let i = 0; i < this.slots.length && left > 0; i++) {
        const slot = this.slots[i] ?? null;
        if (matching ? slot?.item !== item || slot.charge !== charge : slot !== null) continue;
        const held = slot?.count ?? 0;
        const moved = Math.min(left, limit - held);
        if (moved <= 0) continue;
        this.slots[i] = pile(item, held + moved, charge);
        left -= moved;
      }
    }
    return left;
  }

  private take(item: string, count: number): void {
    let left = count;
    const piles = this.slots.flatMap((slot, i) =>
      slot?.item === item ? [{ i, charge: slot.charge ?? 1 }] : [],
    );
    piles.sort((a, b) => a.charge - b.charge || b.i - a.i);
    for (const { i } of piles) if (left > 0) left -= this.takeFrom(i, left)?.count ?? 0;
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
