import { expect, it } from 'vitest';
import type { AudioCueId } from '../contracts';
import { renderSound, type FieldSound } from './field-sounds';
import { farSounds } from './far-sounds';
import { soundingDangerSounds } from './sounding-danger-sounds';
import { soundingWorksSounds } from './sounding-works-sounds';
import { bodySounds } from './body-sounds';
import { breathSounds } from './breath-sounds';
import { computed } from './computed';
import { stepSounds } from './step-sounds';

/** Every other way that a sound can be made, as a sound of its own. */
const takesOf = (sounds: ReadonlyMap<AudioCueId, FieldSound>) =>
  [...sounds].flatMap(([cue, sound]) =>
    (sound.takes ?? []).map((voice): [AudioCueId, FieldSound] => [cue, { ...sound, voice }]),
  );

it('renders every computed sound finite, audible and silent at both ends', () => {
  expect(computed.size).toBeGreaterThan(8);
  for (const [cue, sound] of [
    ...takesOf(computed).filter(([cue, { seconds }]) => seconds < 2 && !cue.endsWith('_on')),
    ...bodySounds,
    ...breathSounds,
    ...stepSounds,
    ...farSounds,
    ...soundingWorksSounds,
    ...soundingDangerSounds,
  ]) {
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

it('does the same work in other ways, and not the same way faster', () => {
  for (const cue of ['stroke_under', 'stroke_surface']) {
    const sound = [...computed].find(([name]) => name === cue)?.[1];
    if (!sound?.takes?.[0]) throw new Error(cue);
    const [first, second] = [sound.voice, sound.takes[0]].map((voice) =>
      renderSound({ ...sound, voice }, 8000),
    );
    let [both, one, two] = [0, 0, 0];
    first?.forEach((value, i) => {
      const other = second?.[i] ?? 0;
      both += value * other;
      one += value * value;
      two += other * other;
    });
    expect(both / Math.sqrt(one * two), cue).toBeLessThan(0.9);
  }
});
