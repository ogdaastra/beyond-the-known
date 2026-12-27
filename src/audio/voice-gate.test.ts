import { expect, it } from 'vitest';
import { VoiceGate, type Sounding } from './voice-gate';

const DT = 0.02;
const silence: Sounding = { decibels: -70, level: 0, heard: null, key: 9 };
const voice = (decibels: number): Sounding => ({ decibels, level: 0.5, heard: 'voice', key: 9 });
/** Syllables, five in a second. */
const talk = (gate: VoiceGate, seconds: number, decibels = -34, from = 0) => {
  for (let t = from; t < from + seconds; t += DT)
    gate.hear(voice(decibels - (t % 0.2 > 0.13 ? 14 : 0)), DT);
};

it('lets a voice out at once, and shuts again after it', () => {
  const gate = new VoiceGate();
  gate.hear({ ...voice(-34), heard: null }, DT);
  expect(gate.open).toBe(true);
  for (let t = 0; t < 0.5; t += DT) gate.hear(silence, DT);
  expect(gate.open).toBe(false);
});

it('keeps the keys of the keyboard out of the caves', () => {
  const gate = new VoiceGate();
  gate.hear({ ...voice(-30), heard: 'knock', key: 0.05 }, DT);
  expect(gate.open).toBe(false);
  gate.hear({ ...voice(-30), key: 0.05 }, DT);
  expect(gate.open).toBe(true);
});

it('makes a faint microphone as loud as a strong one, and leaves a shout a shout', () => {
  const [faint, strong] = [new VoiceGate(), new VoiceGate()];
  talk(faint, 30, -46);
  talk(strong, 30, -20);
  expect(Math.abs(-46 + faint.gain - (-20 + strong.gain))).toBeLessThan(3);
  const before = strong.gain;
  talk(strong, 0.6, -6);
  expect(before - strong.gain).toBeLessThan(4);
});

it('goes on for as long as somebody talks, and stops what goes round and round', () => {
  const gate = new VoiceGate();
  talk(gate, 60);
  expect(gate.open).toBe(true);
  for (let t = 0; t < 1.7; t += DT) gate.hear(voice(-8), DT);
  expect(gate.open).toBe(false);
  for (let t = 0; t < 1.2; t += DT) gate.hear(silence, DT);
  talk(gate, 0.1);
  expect(gate.open).toBe(true);
});
