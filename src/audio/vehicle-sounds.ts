import { audioCueId, type AudioCueId } from '../contracts';
import { hit, noise, partials, ring, TAU, type FieldSound } from './field-sounds';

/** Rises over `attack`, holds, then falls away over `release` before `end`. */
export const swell = (t: number, attack: number, end: number, release: number) =>
  Math.min(1, t / attack) * Math.max(0, Math.min(1, (end - t) / release));
export const glide = (from: number, to: number, seconds: number) => {
  let turn = 0;
  return (t: number, dt: number) => {
    const along = Math.min(1, t / seconds);
    turn += (from + (to - from) * along) * dt;
    return Math.sin(TAU * turn);
  };
};
/** One-pole low-pass, for anything heard through a hull. */
export const muffle = (cutoff: number) => {
  let last = 0;
  return (input: number, dt: number) =>
    (last += (input - last) * (1 - Math.exp(-TAU * cutoff * dt)));
};

/** Several parts of one body, struck together: pitch, how soon it dies, and how loud. */
export const frame = (
  parts: readonly (readonly [frequency: number, width: number, level: number])[],
) => {
  const rings = parts.map(([frequency, width, level]) => ({
    sound: ring(frequency, width),
    level,
  }));
  return (input: number, dt: number) => {
    let sum = 0;
    for (const { sound, level } of rings) sum += sound(input, dt) * level;
    return sum;
  };
};
/** Several blows, each dying away in `decay` seconds. */
export const blows = (t: number, decay: number, ...at: readonly number[]) => {
  let sum = 0;
  for (const when of at) sum += hit(t, when, decay);
  return sum;
};
/** Weight arriving: a note too low to sing, which sinks as the ground takes it. */
export const thump = (at: number, from: number, to: number, decay: number) => {
  let turn = 0;
  return (t: number, dt: number) => {
    const after = t - at;
    if (after < 0) return 0;
    turn += (to + (from - to) * Math.exp(-after / 0.035)) * dt;
    return Math.sin(TAU * turn) * Math.min(1, after / 0.006) * Math.exp(-after / decay);
  };
};
/** A gear pump: a hum with teeth in it, sliding from one pitch to another as the load changes. */
export const pump = (from: number, to: number, seconds: number) => {
  let turn = 0;
  return (t: number, dt: number) => {
    const along = Math.min(1, t / seconds);
    turn += (from + (to - from) * along * along * (3 - 2 * along)) * dt;
    const round = TAU * turn;
    return (
      Math.sin(round) +
      0.45 * Math.sin(2.01 * round) +
      0.16 * Math.sin(7 * round) * (0.7 + 0.3 * Math.sin(round))
    );
  };
};
/** One thing after another at `rate(t)` a second, never quite evenly: links, teeth, a pawl. */
export const links = (seed: number, rate: (t: number) => number, decay = 0.004) => {
  const random = noise(seed);
  let turn = 0;
  let blow = 0;
  return (t: number, dt: number) => {
    turn += rate(t) * dt;
    if (turn >= 1) {
      turn -= 1 + 0.22 * random();
      blow = 0.55 + 0.45 * Math.abs(random());
    }
    blow *= Math.exp(-dt / decay);
    return random() * blow;
  };
};
/** Air finding its way up through water, `rate(t)` bubbles a second, each a small rising note. */
export const bubbles = (seed: number, rate: (t: number) => number, low: number, high: number) => {
  const random = noise(seed);
  let turn = 0;
  let pitch = low;
  let push = 0;
  let level = 0;
  return (t: number, dt: number) => {
    if (Math.abs(random()) < rate(t) * dt) {
      pitch = low + (high - low) * random() ** 2;
      push = 0.4 + 0.6 * Math.abs(random());
    }
    push *= Math.exp(-dt / 0.03);
    level += (push - level) * (1 - Math.exp(-dt / 0.004));
    pitch *= 1 + 3.5 * dt;
    turn += pitch * dt;
    return Math.sin(TAU * turn) * level;
  };
};

/** One clean pulse and the sea's answer, further off each time. */
const ping: FieldSound = {
  seconds: 2.6,
  gain: 0.09,
  voice: () =>
    partials([
      [1046.5, 0.8, 0.34, 0],
      [1048.9, 0.4, 0.6, 0],
      [1046.5, 0.16, 0.4, 0.62],
      [1041, 0.08, 0.5, 1.15],
    ]),
};

/** Flying a sealed hull through the sea: what it does, and what the sea does to it. */
export const vehicleSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [
    // Catches let go one after the other, and a seal parts.
    audioCueId('canopy_open'),
    {
      seconds: 0.8,
      gain: 0.24,
      caption: 'Canopy latches release.',
      voice: () => {
        const random = noise(401);
        const latch = ring(920, 260);
        const seal = ring(2300, 1900);
        return (t, dt) => {
          const work = random();
          const blow = t < 0.09 ? hit(t, 0, 0.006) : hit(t, 0.09, 0.006);
          return latch(work * blow, dt) * 8 + seal(work, dt) * swell(t, 0.12, 0.7, 0.45) * 0.9;
        };
      },
    },
  ],
  [
    // A padded weight coming down, and two bolts going home behind it.
    audioCueId('canopy_shut'),
    {
      seconds: 1.0,
      gain: 0.34,
      caption: 'The canopy seals.',
      voice: () => {
        const random = noise(409);
        const body = ring(82, 30);
        const bolt = ring(610, 150);
        return (t, dt) => {
          const work = random();
          const bolts = t < 0.32 ? hit(t, 0.2, 0.008) : hit(t, 0.32, 0.008);
          return body(work * hit(t, 0, 0.02), dt) * 15 + bolt(work * bolts, dt) * 7;
        };
      },
    },
  ],
  [
    // Water leaving through the floor: a rush that climbs, thins and ends in a gulp of air.
    audioCueId('cabin_drain'),
    {
      seconds: 2.1,
      gain: 0.22,
      caption: 'Water drains from the cabin.',
      voice: () => {
        const random = noise(419);
        const low = ring(240, 210);
        const high = ring(900, 800);
        const gulp = glide(120, 260, 0.35);
        return (t, dt) => {
          const work = random();
          const end = Math.max(0, t - 1.45);
          return (
            low(work, dt) * 3.2 * swell(t, 0.15, 1.6, 0.8) +
            high(work, dt) * 1.6 * swell(t, 0.4, 1.7, 0.6) +
            (end ? gulp(end, dt) * 0.5 * swell(end, 0.05, 0.5, 0.4) : 0)
          );
        };
      },
    },
  ],
  [
    // A blow on the outside of the hull, heard from inside it.
    audioCueId('hull_bump'),
    {
      seconds: 1.3,
      gain: 0.35,
      vary: 0.09,
      caption: 'The hull strikes rock.',
      voice: () => {
        const random = noise(431);
        const drum = ring(58, 16);
        const plate = ring(173, 26);
        const grit = ring(740, 500);
        return (t, dt) => {
          const work = random();
          return (
            drum(work * hit(t, 0, 0.03), dt) * 20 +
            plate(work * hit(t, 0.01, 0.02), dt) * 8 +
            grit(work * hit(t, 0.03, 0.12), dt) * 0.9
          );
        };
      },
    },
  ],
  [
    // Metal taking a load it does not like. Slow slips on a stiff, low frame.
    audioCueId('hull_creak'),
    {
      seconds: 1.9,
      gain: 0.3,
      vary: 0.22,
      caption: 'The hull groans under pressure.',
      voice: () => {
        const random = noise(443);
        const frame = ring(96, 9);
        const skin = ring(231, 17);
        let phase = 0;
        return (t, dt) => {
          const rate = 21 - 11 * Math.min(1, t / 1.5);
          phase += rate * dt;
          const slip = phase >= 1 ? 0.7 + 0.3 * random() : 0;
          if (phase >= 1) phase -= 1;
          const load = swell(t, 0.3, 1.7, 0.7);
          return (frame(slip * load, dt) * 190 + skin(slip * load, dt) * 100) * 0.5;
        };
      },
    },
  ],
  [
    // The frame lets go, and air goes out of it.
    audioCueId('hull_breach'),
    {
      seconds: 2.6,
      gain: 0.35,
      caption: 'The hull gives way.',
      voice: () => {
        const random = noise(457);
        const drum = ring(44, 12);
        const tear = ring(320, 60);
        const air = ring(1300, 1100);
        return (t, dt) => {
          const work = random();
          return (
            drum(work * hit(t, 0, 0.05), dt) * 26 +
            tear(work * (hit(t, 0.05, 0.06) + 0.7 * hit(t, 0.26, 0.08)), dt) * 6 +
            air(work, dt) * 1.7 * swell(t, 0.1, 2.5, 1.7)
          );
        };
      },
    },
  ],
  [
    // A thin jet through a sprung seam, spitting against the panel and running down it.
    audioCueId('hull_leak'),
    {
      seconds: 2.2,
      gain: 0.17,
      vary: 0.14,
      caption: 'Water hisses in through a seam.',
      voice: () => {
        const random = noise(463);
        const jet = ring(2100, 900);
        const spit = ring(860, 240);
        const trickle = ring(420, 130);
        let beat = 0;
        return (t, dt) => {
          const work = random();
          beat += (0.4 + 0.6 * Math.abs(random()) - beat) * Math.min(1, dt * 26);
          const on = swell(t, 0.12, 2.1, 0.7);
          return (
            jet(work, dt) * 1.5 * on * beat +
            spit(work * beat * beat, dt) * 2.1 * on +
            trickle(work, dt) * 1.2 * swell(t, 0.5, 2.15, 0.6)
          );
        };
      },
    },
  ],
  [
    // Two even notes. It can be told from the habitat's falling warning with the eyes shut.
    audioCueId('helm_alarm'),
    {
      seconds: 0.62,
      gain: 0.16,
      caption: 'Depth alarm.',
      voice: () => (t) => {
        const at = t < 0.3 ? t : t - 0.3;
        const tone = Math.sin(TAU * 587 * t) + 0.35 * Math.sin(TAU * 1174 * t);
        return tone * swell(at, 0.012, 0.2, 0.05) * 0.7;
      },
    },
  ],
  [
    // Rising question from the cradle: it has seen the hull and is reaching for it.
    audioCueId('dock_call'),
    {
      seconds: 1.0,
      gain: 0.15,
      caption: 'The dock answers.',
      voice: () =>
        partials([
          [392, 0.5, 0.22, 0],
          [523.25, 0.5, 0.25, 0.16],
          [659.25, 0.55, 0.4, 0.32],
          [1318.5, 0.12, 0.3, 0.32],
        ]),
    },
  ],
  [
    // Arms close on the skids, the ring takes the nose, and the pumps settle.
    audioCueId('dock_clamp'),
    {
      seconds: 1.9,
      gain: 0.35,
      caption: 'Dock clamps close.',
      voice: () => {
        const random = noise(467);
        const arm = ring(118, 26);
        const plate = ring(390, 60);
        const pump = glide(96, 61, 1.5);
        return (t, dt) => {
          const work = random();
          const blow = t < 0.24 ? hit(t, 0, 0.014) : hit(t, 0.24, 0.018);
          return (
            arm(work * blow, dt) * 15 +
            plate(work * blow, dt) * 6 +
            pump(t, dt) * 0.2 * swell(t, 0.3, 1.8, 0.9)
          );
        };
      },
    },
  ],
  [
    audioCueId('dock_release'),
    {
      seconds: 1.5,
      gain: 0.32,
      caption: 'Dock clamps release.',
      voice: () => {
        const random = noise(479);
        const arm = ring(134, 32);
        const wash = muffle(420);
        const pump = glide(58, 104, 0.9);
        return (t, dt) => {
          const work = random();
          const blow = t < 0.15 ? hit(t, 0, 0.012) : hit(t, 0.15, 0.012);
          return (
            arm(work * blow, dt) * 14 +
            pump(t, dt) * 0.18 * swell(t, 0.1, 1.2, 0.6) +
            wash(work, dt) * 1.1 * swell(t, 0.2, 1.4, 0.8)
          );
        };
      },
    },
  ],
  [
    // A bar turns, a seal lets go, and a door that weighs something swings out.
    audioCueId('rover_door_open'),
    {
      seconds: 1.1,
      gain: 0.28,
      caption: 'The rover door swings open.',
      voice: () => {
        const random = noise(503);
        const bar = ring(340, 90);
        const seal = ring(1500, 1300);
        const hinge = glide(210, 262, 0.7);
        return (t, dt) => {
          const work = random();
          return (
            bar(work * hit(t, 0, 0.01), dt) * 11 +
            seal(work, dt) * 0.7 * swell(t, 0.05, 0.4, 0.3) +
            hinge(t, dt) * 0.05 * swell(t, 0.3, 1.0, 0.4)
          );
        };
      },
    },
  ],
  [
    audioCueId('rover_door_shut'),
    {
      seconds: 1.0,
      gain: 0.34,
      caption: 'The rover door shuts.',
      voice: () => {
        const random = noise(509);
        const door = ring(104, 34);
        const bar = ring(410, 110);
        return (t, dt) => {
          const work = random();
          return (
            door(work * hit(t, 0.06, 0.018), dt) * 14 + bar(work * hit(t, 0.36, 0.008), dt) * 8
          );
        };
      },
    },
  ],
  [
    // All six arms pushing at once: a pump that climbs, and the frame taking the strain.
    audioCueId('rover_arms'),
    {
      seconds: 2.0,
      gain: 0.3,
      caption: 'The rover lifts itself on its arms.',
      voice: () => {
        const random = noise(521);
        const pump = glide(62, 138, 1.5);
        const frame = ring(187, 24);
        const breath = muffle(900);
        return (t, dt) => {
          const work = random();
          const strain = t < 0.7 ? hit(t, 0.12, 0.03) : hit(t, 1.3, 0.02);
          return (
            pump(t, dt) * 0.3 * swell(t, 0.25, 1.8, 0.5) +
            frame(work * strain, dt) * 9 +
            breath(work, dt) * 0.5 * swell(t, 0.3, 1.8, 0.7)
          );
        };
      },
    },
  ],
  [
    // Two soft notes going down, for somebody who was not looking where it went.
    audioCueId('rover_chime'),
    {
      seconds: 1.3,
      gain: 0.16,
      caption: 'A chime. The rover has stopped.',
      voice: () => {
        const high = glide(660, 660, 1);
        const low = glide(495, 495, 1);
        return (t, dt) =>
          high(t, dt) * hit(t, 0.01, 0.22) * 0.8 + low(t, dt) * hit(t, 0.3, 0.3) * 0.9;
      },
    },
  ],
  [
    // A stone under one wheel: the springs take it, and the lockers rattle. It comes too often
    // for words.
    audioCueId('rover_jolt'),
    {
      seconds: 0.7,
      gain: 0.2,
      voice: () => {
        const random = noise(541);
        const spring = ring(71, 30);
        const locker = ring(690, 90);
        return (t, dt) => {
          const work = random();
          return (
            spring(work * hit(t, 0.01, 0.03), dt) * 13 +
            locker(work * (hit(t, 0.07, 0.006) + 0.5 * hit(t, 0.15, 0.005)), dt) * 3
          );
        };
      },
    },
  ],
  // Only the first pulse of a trip has words with it. The rest would bury every other caption.
  [audioCueId('sonar_ping_first'), { ...ping, caption: 'The sounder pings.' }],
  [audioCueId('sonar_ping'), ping],
  [
    audioCueId('helm_switch'),
    {
      seconds: 0.16,
      gain: 0.2,
      voice: () => {
        const random = noise(487);
        const key = ring(1650, 380);
        return (t, dt) => key(random() * (hit(t, 0, 0.003) + 0.5 * hit(t, 0.05, 0.003)), dt) * 7;
      },
    },
  ],
  [
    // Paste pressed into a seam and wiped flat, then a knuckle on the plate to test it.
    audioCueId('hull_patch'),
    {
      seconds: 1.4,
      gain: 0.26,
      caption: 'Paste sets over the damage.',
      voice: () => {
        const random = noise(491);
        const smear = ring(480, 420);
        const plate = ring(265, 34);
        return (t, dt) => {
          const work = random();
          const wipe = swell(t, 0.08, 0.42, 0.2) + (t > 0.5 ? swell(t - 0.5, 0.08, 0.36, 0.2) : 0);
          return smear(work, dt) * 1.7 * wipe + plate(work * hit(t, 1.02, 0.006), dt) * 12;
        };
      },
    },
  ],
]);
