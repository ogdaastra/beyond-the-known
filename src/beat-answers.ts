import {
  SYSTEM_ORDER,
  audioCueId,
  type AudioService,
  type GameServices,
  type GameSystem,
  type Vec3,
} from './contracts';
import type { Answerer, Voice } from './expedition/rock-rings';
import { breathing, court } from './world/basin/plan';
import { BEAT } from './world/city/pools';
import { rung } from './world/city/plan';
import { halls } from './world/deep/halls';
import { trails } from './world/shallows/plan';
import { within as inSounding } from './world/sounding';
import { stranger } from './world/wrecks/plan';

const { floor, hypot, min, max } = Math;

export type Answering = (ear: Vec3, metres: number) => Iterable<Answerer>;

/** How far off each of them can be heard. */
const FAR: Readonly<Record<Voice, number>> = { crystal: 42, ore: 36, metal: 60, cave: 75 };
/** The most of them after one beat, in all and of one voice. More than that is only noise. */
const MOST = 4;
const ALIKE = 2;
/** Seconds after the beat at which the first could ring, and metres of water it crosses in one. */
const AFTER = 0.15;
const CROSSES = 60;
/** The part of the pitch by which two of a kind differ at most. */
const APART = 0.16;
/** How far the world has gone quiet when nothing here makes a sound any more. */
const HUSH = 0.45;

/** Up to 0 at the first distance, and 1 from the second on. */
const beyond = (metres: number, from: number, to: number) =>
  min(1, max(0, (metres - from) / (to - from)));

/**
 * How much of it is let through here. Some places have an answer of their own, and somebody has to
 * be able to tell that one from everything else.
 */
export function room([x, y, z]: Vec3): number {
  if (inSounding([x, y, z])) return 0;
  const off = ([a, b, c]: Vec3) => hypot(x - a, y - b, z - c);
  const [px, pz] = rung.at;
  const pools =
    x < rung.west - 20 ? 1 : beyond(hypot(x - px, z - pz), rung.far - 60, rung.far + 10);
  return min(
    beyond(off(court.at), 30, 70),
    beyond(off(breathing), 14, 34),
    beyond(off(stranger.at), 60, 90),
    pools,
  );
}

interface Cave {
  readonly key: string;
  /** Where its hum could come from, and how wide and high it is there. */
  readonly rooms: readonly { readonly at: Vec3; readonly wide: number; readonly high: number }[];
}
const caves: readonly Cave[] = [
  ...halls.map(({ id, rooms }) => ({
    key: id,
    rooms: rooms.map(([x, z, wide, foot, roof]) => {
      const high = roof - foot;
      return { at: [x, foot + 0.4 * high, z] as Vec3, wide, high };
    }),
  })),
  ...Object.entries(trails).map(([key, { points }]) => ({
    key,
    rooms: points.map(([x, foot, z, wide, high]) => ({
      at: [x, foot + high / 2, z] as Vec3,
      wide,
      high,
    })),
  })),
];
/** Metres from its walls at which somebody still counts as inside. In there it does not hum. */
const INSIDE = 4;
/** The caves round somebody who is in none of them, each from the part of it that is nearest. */
export function* humming([x, y, z]: Vec3, metres: number): Generator<Answerer> {
  for (const { key, rooms } of caves) {
    let least = metres;
    let from: Vec3 | null = null;
    for (const { at, wide, high } of rooms) {
      const [across, above] = [hypot(x - at[0], z - at[2]), Math.abs(y - at[1])];
      if (across < wide + INSIDE && above < high / 2 + INSIDE) {
        from = null;
        break;
      }
      const away = hypot(across, above);
      if (away >= least) continue;
      least = away;
      from = at;
    }
    if (from) yield { key, voice: 'cave', pitch: 1, at: from };
  }
}

/** Between 0 and 1, and always the same for the same name. */
function lot(name: string): number {
  let sum = 2166136261;
  for (let i = 0; i < name.length; i++) sum = Math.imul(sum ^ name.charCodeAt(i), 16777619);
  return ((sum ^ (sum >>> 15)) >>> 0) / 2 ** 32;
}

/** Which of them ring for an ear here, how long after the beat, and how high. */
export function choose(all: Iterable<Answerer>, ear: Vec3) {
  const count: Partial<Record<Voice, number>> = {};
  return [...all]
    .map((each) => ({
      ...each,
      away: hypot(each.at[0] - ear[0], each.at[1] - ear[1], each.at[2] - ear[2]),
    }))
    .filter(({ away, voice, at }) => away < FAR[voice] && at[1] < 0 === ear[1] < 0)
    .sort((a, b) => a.away / FAR[a.voice] - b.away / FAR[b.voice])
    .filter(({ voice }) => (count[voice] = (count[voice] ?? 0) + 1) <= ALIKE)
    .slice(0, MOST)
    .map(({ away, key, pitch, ...each }) => ({
      ...each,
      after: AFTER + min(0.85, away / CROSSES),
      pace: pitch * (1 + APART * (lot(key) - 0.5)),
      // The last metres are not cut off.
      loud: (each.soft ?? 1) * beyond(FAR[each.voice] - away, 0, 6),
    }));
}

/**
 * For a second after every beat, what lies about gives itself away: crystals ring, old metal clangs
 * and caves hum. Whoever listens finds in the dark what they would have swum past.
 */
export function beatAnswers(
  audio: Pick<AudioService, 'play'>,
  { render, clock }: Pick<GameServices, 'render' | 'clock'>,
  sources: readonly Answering[],
  /** In a room that somebody has built, and how far everything has gone quiet, from 0 to 1. */
  { home, quiet }: { readonly home: (at: Vec3) => boolean; readonly quiet: () => number },
): GameSystem {
  const told = new Set<Voice>();
  let beat: number | null = null;
  let due: ReturnType<typeof choose> = [];
  return {
    id: 'beat-answers',
    order: SYSTEM_ORDER.audio + 6,
    update() {
      if (clock.paused) return;
      const now = floor(clock.elapsed / BEAT);
      const since = clock.elapsed - now * BEAT;
      if (now !== beat) {
        // After a sleep or a save that was loaded, it waits for a beat that they were there for.
        const heard = beat !== null && now === beat + 1;
        beat = now;
        const ear: Vec3 = render.camera.position.toArray();
        const share = home(ear) ? 0 : room(ear) * (1 - min(1, quiet() / HUSH));
        const all = heard && share > 0.05 ? [humming, ...sources] : [];
        due = choose(
          all.flatMap((source) => [...source(ear, max(...Object.values(FAR)))]),
          ear,
        ).map((each) => ({ ...each, loud: each.loud * share }));
      }
      if (!due.length) return;
      const rest: typeof due = [];
      for (const each of due) {
        const { voice, at, after, pace, loud } = each;
        if (since < after) rest.push(each);
        else if (quiet() < HUSH && loud > 0.02) {
          const cue = audioCueId(told.has(voice) ? `beat_${voice}_on` : `beat_${voice}`);
          audio.play(cue, { position: at, volume: loud, pace });
          told.add(voice);
        }
      }
      due = rest;
    },
  };
}
