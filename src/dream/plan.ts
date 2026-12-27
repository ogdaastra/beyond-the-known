/** What something that they saw was to them. */
export const feelings = ['fear', 'awe', 'fond', 'place'] as const;
export type Feeling = (typeof feelings)[number];

/** Something that they really saw, as a small picture that knows how far off everything in it was. */
export interface Memory {
  /** What it was of. There is never more than one of the same. */
  readonly of: string;
  readonly feeling: Feeling;
  /** Nights slept before it. */
  readonly night: number;
  /** The colours, and how far off they were, each as the address of a picture. */
  readonly look: string;
  readonly far: string;
  /** Degrees from the bottom to the top of it, and its width for every unit of height. */
  readonly fov: number;
  readonly wide: number;
  /** The last voice that was heard there, and how the animal in it lives, when there was one. */
  readonly voice?: string;
  readonly habit?: string;
  /** Times that it has been dreamt of. */
  readonly dreamt: number;
}

export interface Dream {
  /** One turns into the next. */
  readonly scenes: readonly Memory[];
  /** It does not end well. */
  readonly bad: boolean;
  /** The animal that goes by, far too large. */
  readonly visitor: string | null;
  readonly voice: string | null;
}

/** How many of them are kept, and how many of those can be only places. */
export const KEPT = 6;
const PLACES = 4;
/** Seconds awake before sleep is more than letting time go by. */
export const TIRED = 240;
/** How often such a sleep has a dream in it, and after how many without one there always is one. */
const OFTEN = 0.45;
const DUE = 3;

const weights: Readonly<Record<Feeling, number>> = { fear: 5, awe: 4, fond: 3, place: 1 };

/** How much it is still on their mind after so many nights. What was dreamt of has been dealt with. */
export function weightOf({ feeling, night, dreamt }: Memory, nights: number): number {
  return (weights[feeling] * 0.72 ** Math.max(0, nights - night)) / (1 + 2.5 * dreamt);
}

/** Take a new one in, and let go of whatever matters least. */
export function remember(
  all: readonly Memory[],
  fresh: Memory,
  nights: number,
  kept = KEPT,
): readonly Memory[] {
  const next = [...all.filter(({ of }) => of !== fresh.of), fresh];
  const least = (some: readonly Memory[]) =>
    some.reduce((low, one) => (weightOf(one, nights) < weightOf(low, nights) ? one : low));
  const places = next.filter(({ feeling }) => feeling === 'place');
  if (places.length > PLACES) next.splice(next.indexOf(least(places)), 1);
  if (next.length > kept) next.splice(next.indexOf(least(next)), 1);
  return next;
}

export interface Sleeper {
  readonly memories: readonly Memory[];
  /** Nights slept so far, and how many of the last ones had no dream in them. */
  readonly nights: number;
  readonly since: number;
  /** Seconds that they were up. */
  readonly awake: number;
  /** Animals that they know, by how they live. */
  readonly known: readonly string[];
}

/** What they dream tonight, or null when they simply sleep. The first time that they can, they do. */
export function dreamOf(
  { memories, nights, since, awake, known }: Sleeper,
  random: () => number = Math.random,
): Dream | null {
  if (awake < TIRED || memories.length < 2) return null;
  const first = memories.every(({ dreamt }) => !dreamt);
  if (!first && since < DUE && random() > OFTEN) return null;
  const left = [...memories];
  const draw = (): Memory | undefined => {
    const all = left.reduce((sum, one) => sum + weightOf(one, nights), 0);
    let at = random() * all;
    const i = left.findIndex((one) => (at -= weightOf(one, nights)) <= 0);
    return left.splice(i < 0 ? left.length - 1 : i, 1)[0];
  };
  // What moved them the most today is what it is about, and it comes last.
  const heart = left.reduce((top, one) =>
    weightOf(one, nights) > weightOf(top, nights) ? one : top,
  );
  left.splice(left.indexOf(heart), 1);
  const scenes = [heart];
  const others = memories.length > 2 && random() < 0.6 ? 2 : 1;
  for (let i = 0; i < others; i++) {
    const one = draw();
    if (one) scenes.unshift(one);
  }
  const met = [...new Set([...scenes.flatMap(({ habit }) => habit ?? []), ...known])];
  const visitor = heart.habit ?? met[Math.floor(random() * met.length)] ?? null;
  return {
    scenes,
    bad: heart.feeling === 'fear' && weightOf(heart, nights) > 1.5,
    visitor,
    voice: heart.voice ?? scenes.find(({ voice }) => voice)?.voice ?? null,
  };
}
