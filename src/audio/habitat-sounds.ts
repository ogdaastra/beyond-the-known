import { audioCueId, type AudioCueId } from '../contracts';
import { crumbs, hit, noise, partials, ring, TAU, type FieldSound } from './field-sounds';

/** Rises over `attack` seconds, holds, then falls away before `end`. */
const swell = (t: number, attack: number, end: number, release: number) =>
  Math.min(1, t / attack) * Math.max(0, Math.min(1, (end - t) / release));

/** A motor whose pitch slides from one speed to another. */
const motor = (from: number, to: number, seconds: number) => {
  let turn = 0;
  return (t: number, dt: number) => {
    const along = Math.min(1, t / seconds);
    turn += (from + (to - from) * along * (2 - along)) * dt;
    return (
      0.6 * Math.sin(TAU * turn) + 0.25 * Math.sin(TAU * turn * 2) + 0.12 * Math.sin(TAU * turn * 5)
    );
  };
};

/** Building a home, and what a home sounds like when it works. */
export const habitatSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [
    // Panels folding out of a flat pack: a run of light latches over a rising winch.
    audioCueId('build_start'),
    {
      seconds: 2.1,
      gain: 0.26,
      vary: 0.04,
      voice: () => {
        const random = noise(201);
        const latch = ring(1250, 420);
        const panel = ring(310, 120);
        const winch = motor(74, 148, 1.8);
        const steps = [0, 0.28, 0.52, 0.72, 0.9, 1.07, 1.24, 1.42, 1.62];
        return (t, dt) => {
          let blow = 0;
          for (const at of steps) if (t >= at && t < at + 0.05) blow = hit(t, at, 0.007);
          const work = random() * blow;
          return (
            latch(work, dt) * 7 +
            panel(work, dt) * 9 +
            winch(t, dt) * 0.34 * swell(t, 0.12, 2.0, 0.35)
          );
        };
      },
    },
  ],
  [
    // Bolts pulled up tight, then a small settled chord.
    audioCueId('build_done'),
    {
      seconds: 1.7,
      gain: 0.28,
      voice: () => {
        const random = noise(211);
        const body = ring(96, 34);
        const bolt = ring(820, 300);
        const chord = partials([
          [294, 0.2, 0.42, 0.24],
          [440, 0.15, 0.4, 0.3],
          [587, 0.1, 0.36, 0.36],
        ]);
        return (t, dt) => {
          const thud = random() * (hit(t, 0, 0.012) + 0.55 * hit(t, 0.13, 0.01));
          return body(thud, dt) * 17 + bolt(thud, dt) * 5 + chord(t);
        };
      },
    },
  ],
  [
    audioCueId('build_undo'),
    {
      seconds: 1.15,
      gain: 0.26,
      vary: 0.05,
      voice: () => {
        const random = noise(221);
        const latch = ring(980, 360);
        const panel = ring(240, 90);
        const winch = motor(150, 62, 0.9);
        const steps = [0, 0.14, 0.25, 0.38, 0.55, 0.78];
        return (t, dt) => {
          let blow = 0;
          for (const at of steps) if (t >= at && t < at + 0.05) blow = hit(t, at, 0.008);
          const work = random() * blow;
          return (
            latch(work, dt) * 6 +
            panel(work, dt) * 10 +
            winch(t, dt) * 0.3 * swell(t, 0.05, 1.1, 0.4)
          );
        };
      },
    },
  ],
  [
    // Seals let go with a sigh, and two leaves fold back against their stops.
    audioCueId('lock_door'),
    {
      seconds: 0.85,
      gain: 0.24,
      vary: 0.05,
      voice: () => {
        const random = noise(231);
        const air = ring(2300, 1900);
        const stop = ring(140, 60);
        const hinge = motor(88, 122, 0.5);
        return (t, dt) =>
          air(random() * swell(t, 0.03, 0.42, 0.36), dt) * 1.5 +
          hinge(t, dt) * 0.22 * swell(t, 0.08, 0.6, 0.12) +
          stop(random() * hit(t, 0.56, 0.014), dt) * 16;
      },
    },
  ],
  [
    // A pump under load with the chamber's water rushing past it.
    audioCueId('lock_pump'),
    {
      seconds: 2.3,
      gain: 0.27,
      voice: () => {
        const random = noise(241);
        const rush = ring(620, 700);
        const gurgle = ring(260, 90);
        const pump = motor(52, 96, 0.7);
        return (t, dt) => {
          const on = swell(t, 0.18, 2.25, 0.5);
          const lap = 0.6 + 0.4 * Math.sin(TAU * (3.1 * t + 0.7 * Math.sin(TAU * 0.9 * t)));
          return (
            rush(random() * on, dt) * 1.7 +
            gurgle(random() * on * lap, dt) * 3.4 +
            pump(t, dt) * 0.3 * on
          );
        };
      },
    },
  ],
  [
    // The same job done with a lever: a creak out, a creak back, and a slosh each time.
    audioCueId('lock_crank'),
    {
      seconds: 2.2,
      gain: 0.25,
      caption: 'A hand pump creaks.',
      voice: () => {
        const random = noise(251);
        const slosh = ring(480, 420);
        const joint = ring(1020, 110);
        return (t, dt) => {
          const stroke = (t / 1.1) % 1;
          const push = Math.sin(Math.PI * stroke) ** 2;
          // A dry joint sticks and slips rather than sliding.
          const slip = Math.sin(TAU * (26 + 16 * push) * t) > 0.86 ? 1 : 0;
          const end = swell(t, 0.05, 2.15, 0.2);
          return (
            (slosh(random() * push * push, dt) * 2.4 + joint(random() * slip * push, dt) * 5) * end
          );
        };
      },
    },
  ],
  [
    audioCueId('glass_tap'),
    {
      seconds: 0.5,
      gain: 0.2,
      vary: 0.06,
      voice: () => {
        const random = noise(261);
        const nail = ring(3300, 1500);
        const pane = partials([
          [1180, 0.4, 0.05],
          [2060, 0.22, 0.03],
          [1180, 0.34, 0.07, 0.16],
          [2060, 0.18, 0.04, 0.16],
        ]);
        return (t, dt) =>
          nail(random() * (hit(t, 0, 0.003) + hit(t, 0.16, 0.003)), dt) * 5 + pane(t);
      },
    },
  ],
  [
    // Cloth, a mattress taking weight, and a long breath out.
    audioCueId('rest_down'),
    {
      seconds: 2.4,
      gain: 0.22,
      voice: () => {
        const random = noise(271);
        const cloth = ring(1500, 1500);
        const frame = ring(170, 60);
        const breath = ring(680, 620);
        return (t, dt) =>
          cloth(random() * swell(t, 0.12, 0.7, 0.45), dt) * 1.5 +
          frame(random() * hit(t, 0.34, 0.03), dt) * 8 +
          (t > 0.95 ? breath(random() * swell(t - 0.95, 0.22, 1.4, 1.1), dt) * 1.4 : 0);
      },
    },
  ],
  [
    audioCueId('power_low'),
    {
      seconds: 1.1,
      gain: 0.2,
      voice: () =>
        partials([
          [494, 0.4, 0.13],
          [988, 0.12, 0.06],
          [392, 0.4, 0.22, 0.3],
          [784, 0.12, 0.09, 0.3],
        ]),
    },
  ],
  [
    // A breaker opens and everything that was turning coasts down.
    audioCueId('power_out'),
    {
      seconds: 2.6,
      gain: 0.28,
      voice: () => {
        const random = noise(281);
        const breaker = ring(560, 240);
        const body = ring(110, 40);
        const fans = motor(132, 18, 2.4);
        return (t, dt) =>
          breaker(random() * hit(t, 0, 0.006), dt) * 8 +
          body(random() * hit(t, 0, 0.012), dt) * 14 +
          fans(t, dt) * 0.42 * swell(t, 0.02, 2.5, 2.2);
      },
    },
  ],
  [
    audioCueId('power_on'),
    {
      seconds: 1.9,
      gain: 0.25,
      caption: 'Fans spin up.',
      voice: () => {
        const random = noise(291);
        const breaker = ring(640, 260);
        const fans = motor(24, 118, 1.5);
        const ticks = crumbs(292, 0.06, 26, 0.4);
        return (t, dt) =>
          breaker(random() * hit(t, 0, 0.006), dt) * 8 +
          fans(t, dt) * 0.36 * swell(t, 0.7, 1.85, 0.7) +
          ticks(t, dt) * 0.4;
      },
    },
  ],
]);
