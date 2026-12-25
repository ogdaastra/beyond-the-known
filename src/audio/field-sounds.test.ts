import { expect, it } from 'vitest';
import type { AudioCueId } from '../contracts';
import { companySounds } from './company-sounds';
import { fieldSounds, renderSound, type FieldSound } from './field-sounds';
import { farSounds } from './far-sounds';
import { waterSounds } from './water-sounds';
import { soundingDangerSounds } from './sounding-danger-sounds';
import { soundingWorksSounds } from './sounding-works-sounds';
import { habitatSounds } from './habitat-sounds';
import { harvestSounds } from './harvest-sounds';
import { atlasSounds } from './atlas-sounds';
import { bodySounds } from './body-sounds';
import { breathSounds } from './breath-sounds';
import { machineLoops } from './machine-voices';
import { shipSounds } from './ship-sounds';
import { signalSounds } from './signal-sounds';
import { smallSounds } from './small-sounds';
import { computed } from './computed';
import { stepSounds } from './step-sounds';
import { toolSounds } from './tool-sounds';
import { vehicleSounds } from './vehicle-sounds';
import { wreckSounds } from './wreck-sounds';

/** Every other way that a sound can be made, as a sound of its own. */
const takesOf = (sounds: ReadonlyMap<AudioCueId, FieldSound>) =>
  [...sounds].flatMap(([cue, sound]) =>
    (sound.takes ?? []).map((voice): [AudioCueId, FieldSound] => [cue, { ...sound, voice }]),
  );

it('renders every computed sound finite, audible and silent at both ends', () => {
  expect(fieldSounds.size).toBeGreaterThan(8);
  for (const [cue, sound] of [
    ...fieldSounds,
    ...habitatSounds,
    ...[...signalSounds].filter(([, { loops }]) => !loops),
    ...takesOf(computed).filter(([cue, { seconds }]) => seconds < 2 && !cue.endsWith('_on')),
    ...vehicleSounds,
    ...atlasSounds,
    ...takesOf(atlasSounds),
    ...shipSounds,
    ...harvestSounds,
    ...bodySounds,
    ...breathSounds,
    ...stepSounds,
    ...toolSounds,
    ...wreckSounds,
    ...machineLoops,
    ...companySounds,
    ...smallSounds,
    ...farSounds,
    ...soundingWorksSounds,
    ...soundingDangerSounds,
    ...waterSounds,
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
  const [first] = fieldSounds.values();
  if (!first) throw new Error('No field sounds');
  expect(renderSound(first, 8000)).toEqual(renderSound(first, 8000));
});

it('hums on without a seam', () => {
  for (const [cue, sound] of signalSounds) {
    if (!sound.loops) continue;
    const rate = 8000;
    const samples = renderSound(sound, rate);
    const end = samples.length - 1;
    const step = Math.abs((samples[0] ?? 0) - (samples[end] ?? 0));
    let widest = 0;
    for (let i = 1; i < end; i++)
      widest = Math.max(widest, Math.abs((samples[i] ?? 0) - (samples[i - 1] ?? 0)));
    expect(step, cue).toBeLessThanOrEqual(widest);
  }
});

it('does the same work in other ways, and not the same way faster', () => {
  for (const cue of ['gather_stone', 'stroke_under', 'gather_plant']) {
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
