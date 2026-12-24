import { audioCueId, puzzleId, type ContentService, type GameSystem, type Vec3 } from './contracts';
import type { InteractionSystem } from './gameplay';
import type { PuzzleBinding } from './gameplay/puzzle-save';
import { StruckBars } from './gameplay/struck-bars';
import type { CityServices } from './world/city/mason';
import { put } from './world/city/stands';
import { mountSoundingWorks } from './world/sounding/works-mount';
import { HOOK, hung, lengths, order, stand, well } from './world/sounding/works-plan';

const ANSWER = 'puz_sounding_answer';
const names = [
  'the longest bar',
  'the second longest bar',
  'the third longest bar',
  'the shortest bar',
];
/** Seconds into the call at which each of its four notes begins. */
const NOTES = [0, 1.15, 2.3, 3.45] as const;

/** The four bars in the order of their notes, the lowest first, as somebody has to reach for them. */
export const bars = lengths.map((long, i) => ({
  at: put(
    stand.at,
    stand.turn,
    hung(order.findIndex((note) => note === i + 1)),
    HOOK - 0.06 - long / 2,
    0,
  ),
  half: [0.24, long / 2 + 0.05, 0.2] as Vec3,
  name: names[i] ?? '',
  cue: `sounding_bar_${String(i + 1)}`,
}));

/** Joins the old work in the rooms under the trench to the hands of the explorer. Only main uses it. */
export function soundingWorks(
  services: CityServices,
  content: Pick<ContentService, 'puzzle'>,
  /** Left out when nobody is there to turn anything. */
  interaction: InteractionSystem | undefined,
) {
  const works = mountSoundingWorks(services);
  const dials: (GameSystem & { binding(): PuzzleBinding })[] = [];
  const known = content.puzzle(puzzleId(ANSWER));
  if (interaction && known && !known.deprecated)
    dials.push(
      new StruckBars(
        {
          puzzle: ANSWER,
          bars,
          turn: stand.turn,
          done: {
            text: 'The four notes hang together in the water. Far below, something has stopped to listen.',
            cue: 'sounding_answer',
            heart: [well.x, -560, well.z],
          },
          struck: (bar) => {
            works.ring(bar + 1, 1);
          },
        },
        interaction,
      ),
    );
  // Each of the bars has one of the notes of the call in it, and shakes when that note goes by.
  let since = Infinity;
  const off = services.bus.on('audio:cue', ({ cue }) => {
    if (cue === audioCueId('sounding_call')) since = 0;
  });
  return {
    dials,
    update(dt: number, seconds: number, still: boolean, eye: Vec3) {
      if (since < 6) {
        const next = since + dt;
        NOTES.forEach((from, i) => {
          if (since <= from && next > from) works.ring(i + 1, 0.4);
        });
        since = next;
      }
      works.update(dt, seconds, still, eye);
    },
    dispose() {
      off();
      works.dispose();
    },
  };
}
