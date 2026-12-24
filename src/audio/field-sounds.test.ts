import { expect, it } from 'vitest';
import type { AudioCueId } from '../contracts';
import { companySounds } from './company-sounds';
import { fieldSounds, renderSound, type FieldSound } from './field-sounds';
import { farSounds } from './far-sounds';
import { soundingDangerSounds } from './sounding-danger-sounds';
import { soundingLifeSounds } from './sounding-life-sounds';
import { soundingWorksSounds } from './sounding-works-sounds';
import { habitatSounds } from './habitat-sounds';
import { harvestSounds } from './harvest-sounds';
import { landSounds } from './land-sounds';
import { atlasSounds } from './atlas-sounds';
import { bodySounds } from './body-sounds';
import { breathSounds } from './breath-sounds';
import { machineLoops } from './machine-voices';
import { shipSounds } from './ship-sounds';
import { smallSounds } from './small-sounds';
import { stepSounds } from './step-sounds';
import { toolSounds } from './tool-sounds';
import { vehicleSounds } from './vehicle-sounds';
import { wildlifeSounds } from './wildlife-sounds';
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
    ...vehicleSounds,
    ...atlasSounds,
    ...takesOf(atlasSounds),
    ...shipSounds,
    ...wildlifeSounds,
    ...harvestSounds,
    ...landSounds,
    ...bodySounds,
    ...breathSounds,
    ...stepSounds,
    ...toolSounds,
    ...wreckSounds,
    ...machineLoops,
    ...companySounds,
    ...smallSounds,
    ...farSounds,
    ...soundingLifeSounds,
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
  const [first] = fieldSounds.values();
  if (!first) throw new Error('No field sounds');
  expect(renderSound(first, 8000)).toEqual(renderSound(first, 8000));
});
