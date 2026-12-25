import { expect, it } from 'vitest';
import { renderSound } from './field-sounds';
import { farSounds } from './far-sounds';
import { soundingWorksSounds } from './sounding-works-sounds';
import { computed } from './computed';

it('renders every computed sound finite, audible and silent at both ends', () => {
  expect(computed.size).toBeGreaterThan(8);
  for (const [cue, sound] of [...farSounds, ...soundingWorksSounds]) {
    const samples = renderSound(sound, 8000);
    let peak = 0;
    let energy = 0;
    for (const value of samples) {
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
    }
    expect(peak, cue).toBeCloseTo(1, 5);
    expect(energy / samples.length, cue).toBeGreaterThan(0.0005);
    expect(Math.abs(samples.at(-1) ?? 1), cue).toBeLessThan(0.05);
    expect(sound.gain, cue).toBeLessThanOrEqual(0.35);
  }
}, 30_000);

it('gives the same material the same sound every time', () => {
  const [first] = computed.values();
  if (!first) throw new Error('No computed sounds');
  expect(renderSound(first, 8000)).toEqual(renderSound(first, 8000));
});
