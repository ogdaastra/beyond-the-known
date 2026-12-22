import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, hit, noise, ring, type FieldSound } from './field-sounds';

const arch = (t: number, seconds: number, lean: number) =>
  t <= 0 || t >= seconds ? 0 : Math.sin(Math.PI * (t / seconds) ** lean) ** 1.3;

/** Drawing air through a valve: a thin hiss that opens, and the click of it closing. */
const drawIn = (seed: number, seconds: number, hard: number): FieldSound => ({
  seconds: seconds + 0.08,
  gain: 0.07 + 0.05 * hard,
  vary: 0.06,
  voice: () => {
    const random = noise(seed);
    const valve = ring(1750 + 500 * hard, 900);
    const hose = ring(540, 260);
    const click = ring(1300, 170);
    return (t, dt) => {
      const work = random();
      const draw = arch(t, seconds, 0.85);
      return (
        valve(work * draw, dt) * 1.7 +
        hose(work * draw, dt) * (1 + hard) +
        click(work * (hit(t, 0.01, 0.004) + hit(t, seconds - 0.03, 0.004)), dt) * 3.5
      );
    };
  },
});

/** Letting it go: a rush, then bubbles of every size climbing past the ears. */
const letGo = (seed: number, seconds: number, hard: number): FieldSound => ({
  seconds,
  gain: 0.11 + 0.05 * hard,
  vary: 0.09,
  voice: () => {
    const random = noise(seed);
    const rush = ring(230, 200);
    const froth = ring(720, 620);
    const bubbles = Array.from({ length: 4 }, () => ({ phase: 0, pitch: 0, level: 0, grow: 0 }));
    return (t, dt) => {
      const work = random();
      const flow = Math.min(1, t / 0.06) * Math.max(0, 1 - t / seconds) ** (1.25 - 0.3 * hard);
      let sum = 0;
      for (const bubble of bubbles) {
        if (bubble.level < 0.02 && Math.abs(random()) < (16 + 12 * hard) * flow * dt) {
          bubble.level = 0.35 + 0.65 * Math.abs(random());
          bubble.pitch = 190 + 560 * Math.abs(random()) ** 1.6;
          bubble.grow = 1.4 + 2.4 * Math.abs(random());
          bubble.phase = 0;
        }
        if (bubble.level < 0.02) continue;
        bubble.phase += TAU * bubble.pitch * dt;
        bubble.pitch *= 1 + bubble.grow * dt;
        bubble.level *= Math.exp(-dt / 0.045);
        sum += Math.sin(bubble.phase) * bubble.level;
      }
      return rush(work * flow, dt) * 2.4 + froth(work * flow, dt) * 0.9 + sum * 0.42;
    };
  },
});

/** A breath in the open, through an open visor. Mouth and throat, and nothing mechanical. */
const pant = (seed: number, seconds: number, out: boolean): FieldSound => ({
  seconds: seconds + 0.04,
  gain: out ? 0.085 : 0.065,
  vary: 0.1,
  voice: () => {
    const random = noise(seed);
    const mouth = ring(out ? 1120 : 1720, out ? 800 : 1100);
    const throat = ring(out ? 470 : 760, 340);
    const chest = ring(170, 120);
    return (t, dt) => {
      const work = random();
      const flow = arch(t, seconds, out ? 0.6 : 1.2);
      return (
        mouth(work * flow, dt) * 1.5 +
        throat(work * flow, dt) * 1.2 +
        chest(work * flow, dt) * (out ? 0.9 : 0.2)
      );
    };
  },
});

const out = letGo(1009, 1.5, 0);

/** Only the first breath of the first dive is captioned. After that it is always there. */
export const breathSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [audioCueId('dive_out'), { ...out, caption: 'Your breath leaves in a rush of bubbles.' }],
  [audioCueId('dive_out_on'), out],
  [audioCueId('dive_out_hard'), letGo(1013, 0.95, 1)],
  [audioCueId('dive_in'), drawIn(1019, 1.5, 0)],
  [audioCueId('dive_in_hard'), drawIn(1021, 0.85, 1)],
  [audioCueId('pant_out'), pant(1031, 0.52, true)],
  [audioCueId('pant_in'), pant(1033, 0.44, false)],
  [audioCueId('sigh_out'), pant(1039, 1.25, true)],
]);
