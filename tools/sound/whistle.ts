import type { Blend, Layer } from './source';
import { usc } from './source';

const horns = 'ia600404.us.archive.org/6/items/Red_Library_Bells_Horns_Whistles';
const slides = usc(horns, 'R15-38-Wolf Whistles', []);
const holds = usc(horns, 'R21-45-High-Pitched Whistle', []);

type Span = readonly [from: number, to: number];
type Voice = Pick<Layer, 'above' | 'below'>;

const open: Voice = { above: 380, below: 9000 };
/** Behind the glass there is less of the air in it, and nothing of its edge. */
const masked: Voice = { above: 380, below: 2100 };

/** One breath through pursed lips, slower than on the tape, because that one was a boast. */
const lips = (
  from: Layer['from'],
  at: Span,
  speed: Layer['speed'] & {},
  fade: Span,
): ((voice: Voice) => readonly Layer[]) => {
  return (voice) => [{ from, at, speed, fade, ...voice }];
};

/** Up, and held for a moment, like a question. */
const rising = [
  lips(slides, [0.53, 1], 0.6, [0.02, 0.12]),
  lips(slides, [4.27, 4.96], 0.66, [0.02, 0.12]),
  lips(holds, [4.13, 4.75], [0.5, 0.74], [0.03, 0.1]),
];
/** One long note that sinks, as somebody would talk to a horse. */
const falling = [
  lips(holds, [1.72, 3], [0.68, 0.42], [0.06, 0.3]),
  lips(holds, [4.13, 5.46], [0.7, 0.44], [0.06, 0.3]),
];

/** The explorer whistles: two calls, in the open air and behind the mask. */
export const whistle: readonly Blend[] = [
  { name: 'whistle-rising', takes: rising.map((take) => take(open)) },
  { name: 'whistle-rising-mask', takes: rising.map((take) => take(masked)) },
  { name: 'whistle-falling', takes: falling.map((take) => take(open)) },
  { name: 'whistle-falling-mask', takes: falling.map((take) => take(masked)) },
];
