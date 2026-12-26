/**
 * The two recordings under the story, from the best copy that there is of each.
 *
 *   npx tsx tools/sound/story.ts
 */
import { join } from 'node:path';
import { repoRoot } from '../validators/fs-utils';
import { decode, encode, fetched, RATE } from './pcm';

const stems = [
  {
    // Kimiko Ishizaka plays the Aria. It was recorded with 24 bits, 96,000 times a second.
    name: 'story-keys',
    file:
      'https://dn601704.us.archive.org/0/items/OpenGoldbergVariations/' +
      encodeURIComponent(
        'Kimiko Ishizaka - J.S. Bach- -Open- Goldberg Variations, BWV 988 (Piano) - 01 Aria.flac',
      ),
    seconds: 30,
    gain: 2,
    fades: 2,
  },
] as const;

for (const { name, file, seconds, gain, fades } of stems) {
  const [mono = new Float32Array()] = decode(fetched(file), { to: seconds });
  const loud = mono.map(
    (value, i) => value * gain * Math.min(1, (mono.length - 1 - i) / (fades * RATE)),
  );
  encode([loud], join(repoRoot, 'assets/audio', name + '.ogg'));
}
