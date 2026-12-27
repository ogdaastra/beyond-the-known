import { cue, takes, type Recorded } from './recording';

/**
 * Old gramophone records, with all of their crackle, on tapes that somebody made for the crew. How
 * long each of them is stands in `src/expedition/tapes.ts`. The gains make them equally loud.
 */
const record = (
  name: string,
  number: number,
  gain: number,
  caption: string,
): ReturnType<typeof cue> => {
  const sound: Recorded = {
    takes: takes(`records/${name}`, 1),
    gain,
    carry: 3,
    caption,
    // Music keeps its pitch, wherever it is heard.
    wet: true,
    late: true,
  };
  return cue(`tape_${String(number)}`, sound);
};

export const recordRecordings = [
  record('cello', 1, 0.63, 'A very old record: a cello and a piano, slowly.'),
  record('rag', 2, 0.43, 'A very old record: a dance band, in a hurry.'),
  record('piano', 3, 0.89, 'A very old record: a piano, by itself.'),
  record('accordion', 4, 0.44, 'A very old record: two accordions, and a waltz.'),
  record('trio', 5, 0.88, 'A very old record: a violin, a cello and a piano.'),
  cue('tape_stop', { takes: takes('tools/light-switch', 3), gain: 0.26, speed: 0.8 }),
];
