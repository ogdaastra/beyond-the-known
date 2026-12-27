import { z } from 'zod';
import type { SaveSectionProvider } from '../contracts';

/** What can go wrong out there, and be put right again. */
export const troubles = [
  'air',
  'cold',
  'hurt',
  'flat',
  'leak',
  'breach',
  'drive',
  'dark',
  'fall',
] as const;
export type TroubleKind = (typeof troubles)[number];

const tripSchema = z.object({
  number: z.number().int().min(1),
  /** Seconds of play since the explorer left home. */
  seconds: z.number().min(0).default(0),
  metres: z.number().min(0).default(0),
  farthest: z.number().min(0).default(0),
  deepest: z.number().min(0).default(0),
  found: z.number().int().min(0).default(0),
  gathered: z.number().int().min(0).default(0),
  made: z.number().int().min(0).default(0),
  built: z.number().int().min(0).default(0),
  /** Metres travelled at the controls of something. */
  piloted: z.number().min(0).default(0),
  discovered: z.number().int().min(0).default(0),
  /** Every way it went wrong, and whether they got out of it by themselves. */
  troubles: z
    .array(z.object({ kind: z.enum(troubles), over: z.boolean(), seconds: z.number().min(0) }))
    .max(60)
    .default([]),
});
const saveSchema = z.object({
  trip: tripSchema,
  log: z.array(tripSchema).max(40).default([]),
});
export type OutingSave = z.infer<typeof saveSchema>;
export type Trip = z.infer<typeof tripSchema>;

/** Metres from every home before anybody counts as out. */
export const AWAY = 40;
/** Seconds out before it is worth a line in the logbook. */
export const WORTH = 120;
const LOG = 30;

const fresh = (number: number): Trip => tripSchema.parse({ number });

/** The trip under way, from the first step out to the last step home, and those before it. */
export class Outing {
  trip: Trip = fresh(1);
  /** Newest first. */
  log: Trip[] = [];

  get started(): boolean {
    return this.trip.farthest >= AWAY;
  }

  struck(kind: TroubleKind): boolean {
    const { troubles: list } = this.trip;
    if (list.some((entry) => entry.kind === kind && !entry.over) || list.length >= 60) return false;
    list.push({ kind, over: false, seconds: 0 });
    return true;
  }
  eased(kind: TroubleKind): boolean {
    const open = this.trip.troubles.find((entry) => entry.kind === kind && !entry.over);
    if (!open) return false;
    open.over = true;
    return true;
  }
  /** Loading a save ends whatever was going on without anybody getting out of it. */
  forget(): void {
    this.trip.troubles = this.trip.troubles.filter(({ over, kind }) => over || kind === 'fall');
  }

  step(dt: number, metres: number, from: number, depth: number, riding: boolean): void {
    const { trip } = this;
    trip.farthest = Math.max(trip.farthest, from);
    if (!this.started) return;
    trip.seconds += dt;
    trip.metres += metres;
    trip.deepest = Math.max(trip.deepest, depth);
    if (riding) trip.piloted += metres;
    for (const entry of trip.troubles) if (!entry.over) entry.seconds += dt;
  }

  /** Through the door again. Returns the trip that this ended, if it was one worth keeping. */
  arrive(): Trip | null {
    if (!this.started) return null;
    const { trip } = this;
    const kept = trip.seconds >= WORTH;
    if (kept) this.log = [trip, ...this.log].slice(0, LOG);
    this.trip = fresh(trip.number + (kept ? 1 : 0));
    return kept ? trip : null;
  }

  reset(): void {
    this.trip = fresh(1);
    this.log = [];
  }

  saveProvider(): SaveSectionProvider<OutingSave> {
    return {
      key: 'outing',
      version: 1,
      migrations: [],
      parse: (data) => saveSchema.parse(data),
      capture: () => structuredClone({ trip: this.trip, log: this.log }),
      restore: ({ trip, log }) => {
        this.trip = structuredClone(trip);
        this.log = structuredClone(log);
        this.forget();
      },
      reset: () => {
        this.reset();
      },
    };
  }
}

export function clockwork(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${String(Math.max(1, minutes))} min`;
  return `${String(Math.floor(minutes / 60))} h ${String(minutes % 60)} min`;
}
export function distance(metres: number): string {
  return metres < 1000 ? `${String(Math.round(metres))} m` : `${(metres / 1000).toFixed(1)} km`;
}

const tales: Readonly<Record<TroubleKind, readonly [over: string, not: string]>> = {
  air: ['ran short of air and reached some', 'ran out of air'],
  cold: ['got dangerously cold and warmed up again', 'was beaten by the cold'],
  hurt: ['was badly hurt and recovered', 'was badly hurt'],
  flat: ['ran a cell flat and got it going again', 'ran a cell flat'],
  leak: ['sprang a leak and stopped it', 'lost a hull to a leak'],
  breach: ['breached a hull and mended it', 'left a breached hull behind'],
  drive: ['ran the skimmer flat and charged it', 'ran the skimmer flat'],
  dark: ['lost power at home and brought it back', 'lost power at home'],
  fall: ['fell and got up again', 'fell, and the suit walked you home'],
};
/** What went wrong, in one sentence. */
export function tale(trip: Trip): string {
  const told = new Map<string, number>();
  for (const { kind, over } of trip.troubles) {
    const line = tales[kind][over ? 0 : 1];
    told.set(line, (told.get(line) ?? 0) + 1);
  }
  if (!told.size) return 'Nothing went wrong.';
  const lines = [...told].map(([line, n]) => (n > 1 ? `${line} (${String(n)} times)` : line));
  const last = lines.pop() ?? '';
  return `You ${lines.length ? `${lines.join(', ')}, then ` : ''}${last}.`;
}
