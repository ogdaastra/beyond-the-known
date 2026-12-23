import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';

export type Voice = (t: number, dt: number) => number;

export const arch = (t: number, from: number, rise: number, to: number, fall: number) =>
  Math.max(0, Math.min(1, (t - from) / rise)) * Math.max(0, Math.min(1, (to - t) / fall));

/** A voice heard down a long valley of water. Its echoes lose their edge as they come back. */
export function valley(voice: Voice, wet: number, decay: number): Voice {
  const paths = [0.173, 0.241, 0.317, 0.419].map((seconds) => ({
    seconds,
    line: new Float32Array(0),
    at: 0,
    dull: 0,
  }));
  return (t, dt) => {
    const dry = voice(t, dt);
    let sum = 0;
    for (const path of paths) {
      if (!path.line.length)
        path.line = new Float32Array(Math.max(1, Math.round(path.seconds / dt)));
      const back = path.line[path.at] ?? 0;
      path.dull += (back - path.dull) * (1 - Math.exp(-TAU * 520 * dt));
      path.line[path.at] = dry + path.dull * decay;
      path.at = (path.at + 1) % path.line.length;
      sum += back;
    }
    return dry * (1 - wet) + (sum * wet) / 2;
  };
}

/** Folds of flesh opening and closing `pitch(t)` times a second, in a body of the given sizes. */
export function throat(
  pitch: (t: number) => number,
  bodies: readonly (readonly [frequency: number, width: number, level: number])[],
  breath = 0.05,
  seed = 811,
): Voice {
  const random = noise(seed);
  const rooms = bodies.map(([frequency, width, level]) => ({
    sound: ring(frequency, width),
    level,
  }));
  let phase = 0;
  return (t, dt) => {
    phase = (phase + pitch(t) * dt) % 1;
    // A soft-edged pulse, so that the voice is full without a buzz.
    const work = Math.max(0, Math.sin(TAU * phase)) ** 3 - 0.21 + random() * breath;
    let sum = 0;
    for (const { sound, level } of rooms) sum += sound(work, dt) * level;
    return sum;
  };
}

/** Two long notes, the second falling away. Pitched so that a small speaker carries it. */
const farCall: FieldSound = {
  seconds: 9,
  gain: 0.34,
  vary: 0.05,
  carry: 70,
  rate: 12000,
  voice: () => {
    const sing = throat(
      (t) =>
        t < 3.1
          ? 96 + 34 * Math.sin((Math.min(t, 2.6) / 2.6) * 1.9) + 1.6 * Math.sin(t * 21)
          : 134 - 58 * Math.max(0, Math.min(1, (t - 3.4) / 2.6)) ** 0.8 + 2 * Math.sin(t * 17),
      [
        [128, 70, 4],
        [262, 80, 20],
        [430, 120, 30],
        [690, 170, 30],
      ],
    );
    return valley(
      (t, dt) => sing(t, dt) * (arch(t, 0.05, 0.9, 3.0, 1.0) + 0.85 * arch(t, 3.4, 0.5, 6.4, 2.2)),
      0.62,
      0.66,
    );
  },
};

/** The same animal from beside it: clicks as slow as footsteps under a note that shakes. */
const nearCall: FieldSound = {
  seconds: 6.5,
  gain: 0.35,
  vary: 0.04,
  carry: 16,
  rate: 16000,
  voice: () => {
    const sing = throat(
      (t) => 71 + 24 * Math.sin(Math.min(1, t / 4.2) * 2.6) + 2.4 * Math.sin(t * 15),
      [
        [92, 50, 4],
        [205, 70, 18],
        [360, 100, 26],
        [640, 170, 30],
      ],
      0.12,
      821,
    );
    const random = noise(823);
    const jaw = ring(172, 38);
    let next = 0.15;
    let blow = 0;
    return valley(
      (t, dt) => {
        if (t >= next && t < 4.4) {
          next += 0.16 + 0.5 * Math.abs(random());
          blow = 1;
        }
        blow *= Math.exp(-dt / 0.004);
        return sing(t, dt) * arch(t, 0.3, 1.1, 4.8, 1.8) + jaw(blow * random(), dt) * 13;
      },
      0.45,
      0.52,
    );
  },
};

/** Air let go through something as wide as a doorway, and water falling back off it. */
const blow: FieldSound = {
  seconds: 4.4,
  gain: 0.33,
  vary: 0.06,
  carry: 18,
  rate: 24000,
  voice: () => {
    const random = noise(829);
    const pipe = ring(155, 130);
    const lip = ring(760, 900);
    const rain = crumbs(831, 0.7, 700, 1.1);
    return (t, dt) => {
      const work = random();
      const out = arch(t, 0, 0.09, 2.2, 1.9) ** 1.4;
      return (pipe(work, dt) * 2.2 + lip(work, dt) * 1.1) * out + rain(t, dt) * 0.7;
    };
  },
};

/** Hundreds of small bodies turning at once. */
const shoalRush: FieldSound = {
  seconds: 0.9,
  gain: 0.24,
  vary: 0.12,
  carry: 5,
  voice: () => {
    const random = noise(839);
    const water = ring(520, 640);
    const fins = ring(1500, 1300);
    let flick = 0;
    return (t, dt) => {
      if (Math.abs(random()) < 260 * dt * hit(t, 0.04, 0.22)) flick = 1;
      flick *= Math.exp(-dt / 0.003);
      const work = random();
      return water(work, dt) * arch(t, 0, 0.07, 0.85, 0.7) + fins(work * flick, dt) * 3;
    };
  },
};

/** One hard stroke, and the water closing behind it. */
const hunterRush: FieldSound = {
  seconds: 1.5,
  gain: 0.33,
  vary: 0.08,
  carry: 8,
  voice: () => {
    const random = noise(853);
    const blade = ring(310, 180);
    const wake = ring(130, 90);
    return (t, dt) => {
      const work = random();
      const tail = 0.6 + 0.4 * Math.sin(t * (46 - 14 * t));
      return (
        blade(work, dt) * arch(t, 0, 0.18, 0.75, 0.5) * tail * 1.5 +
        wake(work, dt) * arch(t, 0.15, 0.25, 1.45, 1) * 1.8
      );
    };
  },
};

/** Curious and quick: a run of soft glassy notes that ends by going up. */
const trill: FieldSound = {
  seconds: 1.5,
  gain: 0.13,
  vary: 0.14,
  carry: 5,
  rate: 16000,
  voice: () => {
    const notes = [0, 0.13, 0.25, 0.36, 0.46, 0.55, 0.63, 0.86];
    const pitch = [690, 742, 706, 768, 730, 806, 770, 1010];
    return partials(
      notes.flatMap((at, i): [number, number, number, number][] => {
        const f = pitch[i] ?? 700;
        const last = i === notes.length - 1;
        return [
          [f, 0.4 + 0.03 * i, last ? 0.2 : 0.055, at],
          [f * 2.01, 0.1, last ? 0.1 : 0.03, at],
          [f * 1.005, 0.3, last ? 0.22 : 0.05, at + 0.012],
        ];
      }),
    );
  },
};

/** The same voice, frightened: one falling chirp. */
const alarm: FieldSound = {
  seconds: 0.6,
  gain: 0.18,
  vary: 0.1,
  carry: 5,
  voice: () => {
    let phase = 0;
    return (t, dt) => {
      phase += (1500 * Math.exp(-t * 4.2) + 320) * dt;
      return (Math.sin(TAU * phase) + 0.35 * Math.sin(TAU * phase * 2.01)) * hit(t, 0, 0.13);
    };
  },
};

/** Two stones struck together inside a drum. It has to be heard, and understood, before a rush. */
const knock: FieldSound = {
  seconds: 0.9,
  gain: 0.35,
  vary: 0.05,
  carry: 9,
  voice: () => {
    const random = noise(859);
    const shell = ring(228, 34);
    const drum = ring(104, 20);
    const chip = ring(1180, 420);
    return (t, dt) => {
      const blow = hit(t, 0, 0.0012) + 0.62 * hit(t, 0.15, 0.0012);
      return shell(blow, dt) * 60 + drum(blow, dt) * 14 + chip(random() * blow, dt) * 9;
    };
  },
};

/** The bed torn up, and something heavy coming off it. */
const wardenRush: FieldSound = {
  seconds: 1.6,
  gain: 0.35,
  carry: 9,
  voice: () => {
    const random = noise(863);
    const growl = throat(
      (t) => 62 + 40 * Math.min(1, t),
      [
        [130, 60, 4],
        [330, 120, 22],
        [560, 170, 26],
      ],
      0.3,
      877,
    );
    const grit = ring(900, 800);
    return (t, dt) =>
      growl(t, dt) * arch(t, 0, 0.12, 1.5, 0.9) +
      grit(random(), dt) * arch(t, 0, 0.03, 0.9, 0.85) * 1.3;
  },
};

/** A blow through a suit, or through a hull. */
const strike: FieldSound = {
  seconds: 1,
  gain: 0.35,
  carry: 12,
  voice: () => {
    const random = noise(881);
    const body = ring(74, 26);
    const plate = ring(265, 50);
    return (t, dt) => {
      const work = hit(t, 0, 0.003) * (0.7 + 0.3 * random());
      return (
        body(work, dt) * 22 +
        plate(work, dt) * 120 +
        random() * 0.12 * arch(t, 0.02, 0.05, 0.9, 0.8)
      );
    };
  },
};

/** A whole bed of soft arms drawn in, one after another. */
const furl: FieldSound = {
  seconds: 1.1,
  gain: 0.17,
  vary: 0.1,
  carry: 5,
  voice: () => {
    const random = noise(883);
    const lip = ring(640, 200);
    const water = ring(420, 380);
    let pop = 0;
    return (t, dt) => {
      if (Math.abs(random()) < 34 * dt * arch(t, 0, 0.1, 1, 0.8)) pop = 1;
      pop *= Math.exp(-dt / 0.006);
      return lip(random() * pop, dt) * 9 + water(random(), dt) * 0.3 * arch(t, 0, 0.2, 1.05, 0.7);
    };
  },
};

type Call = readonly [name: string, caption: string, sound: FieldSound];

/** A captioned first call for each animal, and an uncaptioned `_on` for the rest. */
export const callsOf = (calls: readonly Call[]): ReadonlyMap<AudioCueId, FieldSound> =>
  new Map(
    calls.flatMap(([name, caption, sound]): [AudioCueId, FieldSound][] => [
      [audioCueId(name), { ...sound, caption }],
      [audioCueId(`${name}_on`), sound],
    ]),
  );

/** Animals of the sea. */
export const wildlifeSounds = callsOf([
  ['giant_far', 'Far off, a long low call. It takes a while to end.', farCall],
  ['giant_near', 'A call from close by, low enough to feel.', nearCall],
  ['giant_blow', 'A great rush of breath at the surface.', blow],
  ['shoal_rush', 'Hundreds of small fins turn at once.', shoalRush],
  ['hunter_rush', 'Something long cuts through the water.', hunterRush],
  ['wick_trill', 'A soft trill, close to the light.', trill],
  ['wick_flash', 'A startled chirp.', alarm],
  ['warden_knock', 'Slow, hard knocks. A warning.', knock],
  ['warden_rush', 'Silt bursts up. Something heavy is coming.', wardenRush],
  ['warden_strike', 'A heavy blow.', strike],
  ['fans_close', 'Soft arms draw in all around.', furl],
]);
