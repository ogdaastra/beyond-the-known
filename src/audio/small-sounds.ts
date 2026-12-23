import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, ring, type FieldSound } from './field-sounds';
import { arch } from './wildlife-sounds';

/** Leaves and stems pushed aside, and falling back behind whoever pushed. */
const leavesPart: FieldSound = {
  seconds: 0.62,
  gain: 0.16,
  vary: 0.22,
  voice: () => {
    const random = noise(1301);
    const leaf = ring(2300, 1900);
    const stem = ring(900, 700);
    const ticks = crumbs(1302, 0.06, 70, 0.2);
    return (t, dt) => {
      const brush = arch(t, 0, 0.09, 0.3, 0.2) + 0.45 * arch(t, 0.26, 0.08, 0.6, 0.24);
      const rough = brush * (0.6 + 0.4 * Math.sin(TAU * 23 * t + 3 * Math.sin(TAU * 7 * t)));
      return (
        leaf(random() * rough, dt) * 2.2 + stem(random() * rough, dt) * 1.5 + ticks(t, dt) * 0.4
      );
    };
  },
};

/** Many small hard feet, and then the scrape of something digging itself in. */
const smallPatter: FieldSound = {
  seconds: 0.95,
  gain: 0.13,
  vary: 0.2,
  carry: 2.5,
  voice: () => {
    const random = noise(1311);
    const claw = ring(2650, 480);
    const shell = ring(1240, 260);
    const sand = ring(3100, 2200);
    let next = 0.01;
    let blow = 0;
    return (t, dt) => {
      if (t >= next && t < 0.6) {
        next += 0.026 + 0.014 * Math.abs(random());
        blow = 0.5 + 0.5 * Math.abs(random());
      } else blow *= Math.exp(-dt / 0.0022);
      const feet = blow * (1 - 0.5 * t);
      const dig = arch(t, 0.55, 0.08, 0.93, 0.2) * (0.5 + 0.5 * Math.abs(Math.sin(TAU * 9 * t)));
      return (
        claw(feet * random(), dt) * 9 + shell(feet * 0.6, dt) * 6 + sand(random() * dig, dt) * 0.9
      );
    };
  },
};

/** Wing cases rubbed together in the dark: a run of dry, glassy strokes. */
const smallChirr: FieldSound = {
  seconds: 1.5,
  gain: 0.055,
  vary: 0.16,
  carry: 4,
  voice: () => {
    const random = noise(1321);
    let phase = 0;
    return (t, dt) => {
      let level = 0;
      for (let i = 0; i < 4; i++) level += arch(t, 0.03 + i * 0.34, 0.06, 0.27 + i * 0.34, 0.12);
      // Forty teeth a second under every stroke.
      const teeth = Math.max(0, Math.sin(TAU * 41 * t)) ** 2;
      phase += (3050 + 160 * Math.sin(TAU * 1.4 * t) + 40 * random()) * dt;
      return (Math.sin(TAU * phase) + 0.3 * Math.sin(TAU * phase * 1.51)) * level * teeth;
    };
  },
};

/** Two or three soft drops of sound out of the leaves, each one bent upwards. */
const smallPip: FieldSound = {
  seconds: 0.8,
  gain: 0.06,
  vary: 0.24,
  carry: 5,
  voice: () => {
    let phase = 0;
    return (t, dt) => {
      const n = Math.min(2, Math.floor(t / 0.2));
      const s = t - n * 0.2;
      const level = s < 0.12 ? Math.sin((Math.PI * s) / 0.12) ** 2 * (1 - 0.22 * n) : 0;
      phase += (1180 + 210 * n + 5200 * s * s * 10) * dt;
      return level * (Math.sin(TAU * phase) + 0.22 * Math.sin(TAU * phase * 2));
    };
  },
};

/** A flock talking among itself, a long way up. */
const flockFar: FieldSound = {
  seconds: 3.2,
  gain: 0.15,
  vary: 0.1,
  carry: 26,
  rate: 16000,
  voice: () => {
    const random = noise(1331);
    const air = ring(1500, 900);
    const calls = Array.from({ length: 9 }, (_, i) => ({
      at: 0.05 + i * 0.29 + 0.09 * random(),
      pitch: 860 + 170 * random(),
      level: 0.55 + 0.4 * Math.abs(random()),
      phase: 0,
    }));
    return (t, dt) => {
      let sum = 0;
      for (const call of calls) {
        const s = t - call.at;
        if (s < 0 || s > 0.34) continue;
        call.phase += call.pitch * (1.16 - 0.75 * s) * dt;
        const level = arch(s, 0, 0.04, 0.33, 0.22) * call.level;
        sum += level * (Math.sin(TAU * call.phase) + 0.35 * Math.sin(TAU * call.phase * 2.01));
      }
      return sum + air(random(), dt) * 0.04 * hit(t, 0, 1.4);
    };
  },
};

/**
 * What the small life sounds like. None of it says anything that somebody would need to know, so
 * none of it has a caption.
 */
export const smallSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map([
  [audioCueId('leaves_part'), leavesPart],
  [audioCueId('small_patter'), smallPatter],
  [audioCueId('small_chirr'), smallChirr],
  [audioCueId('small_pip'), smallPip],
  [audioCueId('flock_far'), flockFar],
]);
