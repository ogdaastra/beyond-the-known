import type { WebAudio } from './audio';
import { elderCues, songCues } from './audio/who-speaks';
import { audioCueId, SYSTEM_ORDER, type GameSystem } from './contracts';
import {
  Song,
  type DeepLife,
  type ElderLife,
  type GiantLife,
  type LivingSea,
  type Singing,
} from './wildlife';
import { throat } from './world/descent/remains';
import { DAY, SUNSET } from './world/sky';

/** Whoever has a light that comes up as it speaks. */
interface Lit {
  flare: number;
  sings: boolean;
}

/** The giants, and what each of them has to sing. */
export function singers(
  sea: Pick<LivingSea, 'giants' | 'holds'>,
  large: Pick<GiantLife, 'hoopbacks' | 'overcasts' | 'underhill' | 'holds'>,
): readonly Singing[] {
  const lit = (one: Lit): Pick<Singing, 'busy' | 'note'> => ({
    busy: (on) => (one.sings = on),
    note: () => (one.flare = 1),
  });
  const { underhill } = large;
  const hoops = ['hoop_1', 'hoop_2', 'hoop_3'] as const;
  const overs = ['over_1', 'over_2'] as const;
  const part =
    <Who extends Lit & { readonly whereabouts: ReturnType<Singing['at']> }>(
      names: readonly Singing['who'][],
      holds: (one: Who) => boolean,
    ) =>
    (one: Who, i: number): Singing[] => {
      const who = names[i];
      return who ? [{ who, at: () => one.whereabouts, holds: () => holds(one), ...lit(one) }] : [];
    };
  return [
    ...sea.giants.flatMap(part(['bus'], (one) => sea.holds(one))),
    ...large.hoopbacks.flatMap(part(hoops, (one) => large.holds(one))),
    ...large.overcasts.flatMap(part(overs, (one) => large.holds(one))),
    ...(underhill
      ? [
          {
            who: 'hill' as const,
            at: () => underhill.nose,
            holds: () => large.holds(underhill),
            busy: () => undefined,
            note: () => undefined,
          },
        ]
      : []),
  ];
}

/** Once a day, when the sun goes down, the giants sing to one that is not there any more. */
export function oneSong(sea: LivingSea, large: GiantLife, deep: DeepLife): Song {
  let all: readonly Singing[] | null = null;
  return new Song(
    () => (all ??= large.hoopbacks.length ? singers(sea, large) : null) ?? [],
    () => deep.great?.throat ?? null,
    { place: throat, hour: SUNSET, day: DAY },
  );
}

/** Has the recordings ready in time, and keeps the music out of it. */
const songs = (
  audio: Pick<WebAudio, 'ready' | 'duck'>,
  names: readonly string[],
  song: { readonly heard: number; readonly near: boolean },
  id: string,
): GameSystem => {
  const cues = names.map(audioCueId);
  let here = false;
  let lookIn = 0;
  return {
    id,
    order: SYSTEM_ORDER.audio + 5,
    update(dt) {
      lookIn -= dt;
      if (lookIn > 0) return;
      lookIn = 0.5;
      if (song.heard > 0.15) audio.duck(4, 0);
      if (song.near === here) return;
      here = !here;
      audio.ready(cues, here);
    },
  };
};

export const songbook = (audio: Pick<WebAudio, 'ready' | 'duck'>, song: Song): GameSystem =>
  songs(audio, songCues, song, 'songbook');

/** The same for the one that sings alone. There is no music while it does, nor until it lies still. */
export const lastSong = (audio: Pick<WebAudio, 'ready' | 'duck'>, elder: ElderLife): GameSystem =>
  songs(audio, elderCues, elder, 'last-song');
