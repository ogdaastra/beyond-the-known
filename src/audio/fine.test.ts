import { expect, it } from 'vitest';
import { finer, lasting } from './fine';

it('puts samples between others without adding anything to the tone', () => {
  const tone = (hertz: number, rate: number, length: number) =>
    Float32Array.from({ length }, (_, i) => Math.sin((2 * Math.PI * hertz * i) / rate));
  const made = finer(tone(3000, 16000, 1600), 3);
  const right = tone(3000, 48000, 4800);
  let most = 0;
  // Away from the ends, where the tone begins and stops.
  for (let i = 100; i < 4700; i++)
    most = Math.max(most, Math.abs((made[i] ?? 0) - (right[i] ?? 0)));
  expect(most).toBeLessThan(0.002);
});

it('asks for all of a sound that is slowed down, and for no less of a quick one', () => {
  expect(lasting(2, 0.5)).toBeGreaterThan(4);
  expect(lasting(2, 1.3)).toBeGreaterThan(2);
});
