import { z } from 'zod';
import type { Reserve } from './reserve';

/** What lies in each bay of a charger: how full that battery is, or null for an empty bay. */
export type Cells = readonly (number | null)[];
export const BAYS = 4;
export const emptyBays: Cells = Array.from({ length: BAYS }, () => null);
export const cellsSchema = z.array(z.number().min(0).max(1).nullable()).length(BAYS).readonly();

/** Seconds that a bay takes to fill an empty battery. */
const SECONDS = 60;
/** What a full battery holds, in the terms of a home and of the craft. */
export const CELL_POWER = 12;
/** The share of its own charge that whatever feeds a charger keeps for air, light and making. */
const KEEPS = 0.3;

const FULL = 0.995;
/** How full a battery is, in words. Only an empty one is at 0, and only a full one at 100. */
export const percent = (charge: number): string =>
  `${String(isFull(charge) ? 100 : Math.min(99, Math.ceil(charge * 100)))}%`;

export const isFull = (cell: number | null): boolean => cell !== null && cell >= FULL;

/** Whether there is enough power to go on charging. */
export const feeds = ({ charge, capacity }: Pick<Reserve, 'charge' | 'capacity'>): boolean =>
  charge > capacity * KEEPS;

/** The bays some time later. Gives back the same list when nothing has changed. */
export function topUp(cells: Cells, power: Reserve, seconds: number): Cells {
  const wanting = cells.filter((cell) => cell !== null && cell < 1).length;
  if (!wanting || !feeds(power)) return cells;
  const spare = (power.charge - power.capacity * KEEPS) / CELL_POWER;
  // A long night is shared out evenly, and only as far as the power goes.
  const each = Math.min(seconds / SECONDS, spare / wanting);
  let used = 0;
  const after = cells.map((cell) => {
    if (cell === null || cell >= 1) return cell;
    const next = Math.min(1, cell + each);
    used += next - cell;
    return next > FULL ? 1 : next;
  });
  power.draw(used * CELL_POWER);
  return after;
}
