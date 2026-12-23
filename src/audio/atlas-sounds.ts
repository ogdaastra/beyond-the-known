import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, ring, type FieldSound } from './field-sounds';
import { blows, bubbles, frame, links, muffle, pump, swell, thump } from './vehicle-sounds';
import { arch, callsOf, type Voice } from './wildlife-sounds';

/** One of several ways to put the same foot down. */
type Take = 0 | 1 | 2 | 3 | 4;
const others = [1, 2, 3, 4] as const;

/**
 * Nothing is dropped. A sole as big as a door is lowered on to the ground, the heel first, and the
 * ground goes on giving for a moment. It is heard thousands of times, so it has no edges at all.
 */
const footfall = (take: Take) => (): Voice => {
  const random = noise(3001 + take * 13);
  const pitch = 1 + 0.045 * (((take * 3) % 5) - 2);
  const toe = 0.085 + 0.014 * ((take * 2) % 5);
  const heel = thump(0, 78 * pitch, 47 * pitch, 0.13);
  const roll = thump(toe, 66 * pitch, 43 * pitch, 0.1);
  const earth = frame([
    [104 * pitch, 60, 1.5],
    [171 * pitch, 110, 1.4],
  ]);
  const grit = ring(620 + 70 * take, 700);
  const dull = muffle(1500);
  const grains = crumbs(3011 + take * 7, 0.02, 260, 0.11);
  return (t, dt) => {
    const work = random();
    const press = arch(t, 0, 0.012, 0.34, 0.3) + 0.6 * arch(t, toe, 0.02, toe + 0.24, 0.2);
    return (
      heel(t, dt) +
      0.38 * roll(t, dt) +
      earth(
        work * (arch(t, 0, 0.01, 0.07, 0.05) + 0.4 * arch(t, toe, 0.02, toe + 0.09, 0.06)),
        dt,
      ) +
      dull(grit(work, dt) * press * 0.75 + grains(t, dt) * 0.6, dt) * 0.42
    );
  };
};

/** The same weight let down through shallow water, which has to go somewhere. */
const splashing = (take: Take) => (): Voice => {
  const random = noise(3051 + take * 13);
  const pitch = 1 + 0.05 * (((take * 3) % 5) - 2);
  const sole = thump(0.05, 70 * pitch, 45 * pitch, 0.13);
  const slap = frame([
    [152 * pitch, 90, 2],
    [330 * pitch, 260, 2],
  ]);
  const sheet = ring(900 + 90 * take, 1000);
  const drops = crumbs(3061 + take * 7, 0.2, 110, 0.24);
  const wash = muffle(2600);
  return (t, dt) => {
    const work = random();
    const thrown = arch(t, 0.01, 0.05, 0.62, 0.56) ** 1.6;
    return (
      sole(t, dt) * 0.9 +
      slap(work * arch(t, 0, 0.012, 0.13, 0.11), dt) +
      wash(sheet(work, dt) * thrown * 1.7 + drops(t, dt) * 0.8, dt)
    );
  };
};

/** Oil sent to one joint and stopped there: an arm, or the waist. */
const servo = (seed: number, from: number, to: number, seconds: number) => (): Voice => {
  const random = noise(seed);
  const oil = ring(from * 9, from * 4);
  const work = pump(from, to, seconds);
  const valve = ring(780, 260);
  return (t, dt) => {
    const flow = random();
    const open = swell(t, 0.05, seconds, 0.12);
    return (
      work(t, dt) * 0.3 * open +
      oil(flow, dt) * 0.7 * open +
      valve(flow * (hit(t, 0.004, 0.004) * 0.6 + hit(t, seconds - 0.05, 0.005)), dt) * 2.6
    );
  };
};

/** Three locks let go round the rim, the seal parts, and a tonne of glass and plate goes up. */
const canopyOpen: FieldSound = {
  seconds: 2.1,
  gain: 0.28,
  carry: 5,
  rate: 32000,
  voice: () => {
    const random = noise(3101);
    const lock = frame([
      [310, 60, 7],
      [742, 130, 4],
      [1390, 260, 1.6],
    ]);
    const seal = ring(1700, 1500);
    const lift = pump(64, 112, 1.3);
    const stop = thump(1.72, 120, 74, 0.09);
    return (t, dt) => {
      const work = random();
      return (
        lock(work * blows(t, 0.007, 0.01, 0.13, 0.22, 1.73), dt) +
        seal(work, dt) * 0.75 * arch(t, 0.24, 0.05, 0.95, 0.65) +
        lift(t, dt) * 0.42 * arch(t, 0.34, 0.2, 1.8, 0.16) +
        stop(t, dt) * 0.7
      );
    };
  },
};

/** It comes down on its own weight, meets the rim, and the locks go home one after another. */
const canopyShut: FieldSound = {
  seconds: 2.2,
  gain: 0.33,
  carry: 5,
  rate: 32000,
  voice: () => {
    const random = noise(3109);
    const lower = pump(104, 58, 0.95);
    const rim = thump(1, 104, 56, 0.16);
    const shell = frame([
      [92, 26, 9],
      [214, 44, 6],
      [388, 90, 3],
    ]);
    const lock = frame([
      [286, 50, 8],
      [664, 120, 5],
    ]);
    const seal = ring(1100, 900);
    return (t, dt) => {
      const work = random();
      return (
        lower(t, dt) * 0.36 * arch(t, 0.02, 0.15, 1.02, 0.1) +
        rim(t, dt) * 1.1 +
        shell(work * hit(t, 1, 0.02), dt) +
        lock(work * blows(t, 0.008, 1.32, 1.43, 1.56), dt) +
        seal(work, dt) * 0.6 * arch(t, 1.6, 0.04, 2.15, 0.48)
      );
    };
  },
};

/** The burners catch with a cough, and then there is only the roar. */
const jets: FieldSound = {
  seconds: 1.7,
  gain: 0.32,
  vary: 0.06,
  carry: 12,
  rate: 24000,
  voice: () => {
    const random = noise(3121);
    const slow = noise(3122);
    const flutter = muffle(19);
    const cough = thump(0, 92, 52, 0.14);
    const throat = frame([
      [84, 60, 1.8],
      [176, 130, 2.6],
      [430, 380, 2.2],
    ]);
    const edge = ring(1500, 1700);
    return (t, dt) => {
      const work = random();
      const burn = arch(t, 0.02, 0.09, 1.66, 0.95) ** 1.3;
      const uneven = 0.8 + 3.4 * flutter(slow(), dt);
      return cough(t, dt) * 1.1 + (throat(work, dt) + edge(work, dt) * 0.8) * burn * uneven;
    };
  },
};

/** Everything it weighs, stopped by the ground. The dampers take what they can of it. */
const landing: FieldSound = {
  seconds: 2,
  gain: 0.35,
  vary: 0.05,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(3137);
    const first = thump(0, 92, 38, 0.24);
    const second = thump(0.09, 74, 41, 0.16);
    const ground = frame([
      [118, 60, 9],
      [262, 180, 4],
    ]);
    const plates = frame([
      [231, 5, 9],
      [407, 8, 9],
      [913, 24, 7],
    ]);
    const damper = pump(150, 66, 0.55);
    const oil = ring(1250, 900);
    const debris = crumbs(3138, 0.06, 520, 0.36);
    return (t, dt) => {
      const work = random();
      return (
        first(t, dt) * 2.4 +
        second(t, dt) * 1.4 +
        ground(work * blows(t, 0.03, 0, 0.09), dt) +
        plates(work * blows(t, 0.012, 0.03, 0.12, 0.21), dt) +
        damper(t, dt) * 0.16 * arch(t, 0.06, 0.05, 0.85, 0.5) +
        oil(work, dt) * 0.5 * arch(t, 0.12, 0.1, 1.3, 1) +
        debris(t, dt) * 0.35
      );
    };
  },
};

/** Oil let out of both thighs through a valve, and a knee as big as a barrel set on the ground. */
const kneel: FieldSound = {
  seconds: 2.6,
  gain: 0.27,
  carry: 6,
  rate: 24000,
  voice: () => {
    const random = noise(3151);
    const weight = pump(112, 47, 1.95);
    const valve = ring(1150, 1000);
    const throat = ring(310, 210);
    const knee = thump(1.92, 84, 46, 0.17);
    const earth = ring(130, 80);
    const joint = frame([
      [186, 24, 5],
      [352, 40, 3],
    ]);
    return (t, dt) => {
      const work = random();
      // It does not come down evenly. The valve opens, holds, and opens again.
      const flow = arch(t, 0.05, 0.12, 2, 0.35) * (0.72 + 0.28 * Math.sin(TAU * 1.55 * t - 0.6));
      return (
        weight(t, dt) * 0.55 * flow +
        (valve(work, dt) * 1.5 + throat(work, dt) * 2) * flow ** 2 +
        joint(work * blows(t, 0.012, 0.03, 0.88), dt) +
        knee(t, dt) * 0.8 +
        earth(work * hit(t, 1.92, 0.03), dt) * 6
      );
    };
  },
};

/** Three steel fingers, closed one after another until the rock gives them somewhere to be. */
const grip = (take: 0 | 1 | 2) => (): Voice => {
  const random = noise(3163 + take * 11);
  const pitch = 1 + 0.06 * (take - 1);
  const fingers = frame([
    [244 * pitch, 60, 7],
    [590 * pitch, 130, 8],
  ]);
  const rock = frame([
    [148 * pitch, 90, 9],
    [830, 520, 8],
  ]);
  const bite = links(3164 + take, (t) => (t < 0.34 ? 70 : 0), 0.007);
  const falling = crumbs(3165 + take, 0.12, 260, 0.2);
  const hold = thump(0.02, 96 * pitch, 60, 0.07);
  return (t, dt) => {
    const work = random();
    return (
      fingers(work * blows(t, 0.008, 0, 0.05 + 0.012 * take, 0.13), dt) +
      rock(work * hit(t, 0.02, 0.025) + bite(t, dt) * 0.6 * arch(t, 0.03, 0.04, 0.34, 0.2), dt) +
      hold(t, dt) * 0.8 +
      falling(t, dt) * 0.45
    );
  };
};

/**
 * One turn of the work: the wheel is leaned on, slows, and comes free again. It ends where it
 * began, between two teeth, so it can be looped or simply started again.
 */
const TURN = 1.2;
const cut: FieldSound = {
  seconds: TURN,
  gain: 0.24,
  carry: 8,
  rate: 24000,
  voice: () => {
    const random = noise(3181);
    const rock = frame([
      [190, 90, 4],
      [540, 300, 4],
      [1650, 1100, 4],
    ]);
    const chips = crumbs(3182, 0, 240, 6);
    return (t, dt) => {
      const round = TAU * (t / TURN);
      const lean = 0.5 - 0.5 * Math.cos(round);
      // Whole turns of everything in the time it takes, though the wheel drags in the middle.
      const wheel = round * 78 + 9 * Math.sin(round);
      const teeth = Math.max(0, Math.sin(round * 30 + 3 * Math.sin(round))) ** 3;
      const ends = Math.min(1, t / 0.012);
      return (
        (Math.sin(wheel) * 0.34 +
          Math.sin(wheel * 2) * 0.24 +
          Math.sin(wheel * 5) * 0.07 +
          rock(random() * (0.25 + 0.75 * teeth), dt) * (0.45 + 0.7 * lean) +
          chips(t, dt) * 0.3 * lean) *
        ends
      );
    };
  },
};

/** It cracks through, hangs for a moment, and lets go. */
const broken: FieldSound = {
  seconds: 2.4,
  gain: 0.34,
  vary: 0.07,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(3191);
    const crack = frame([
      [330, 160, 5],
      [1250, 600, 10],
    ]);
    const tear = links(3192, (t) => 40 + 90 * t, 0.006);
    const stone = frame([
      [126, 60, 9],
      [285, 150, 4],
      [610, 300, 2],
    ]);
    const fall = thump(0.62, 96, 42, 0.22);
    const again = thump(0.94, 84, 48, 0.13);
    const debris = crumbs(3193, 0.6, 620, 0.4);
    return (t, dt) => {
      const work = random();
      return (
        crack(work * blows(t, 0.006, 0, 0.07, 0.19), dt) +
        stone(
          tear(t, dt) * arch(t, 0.08, 0.2, 0.62, 0.06) * 0.7 +
            work * (hit(t, 0.62, 0.035) + 0.6 * hit(t, 0.94, 0.025) + 0.3 * hit(t, 1.14, 0.02)),
          dt,
        ) +
        fall(t, dt) * 1.2 +
        again(t, dt) * 0.6 +
        debris(t, dt) * 0.55
      );
    };
  },
};

/** Two jaws and the thing between them. */
const claw: FieldSound = {
  seconds: 0.8,
  gain: 0.22,
  vary: 0.07,
  carry: 4,
  rate: 32000,
  voice: () => {
    const random = noise(3203);
    const close = pump(96, 148, 0.36);
    const jaws = frame([
      [268, 36, 6],
      [705, 90, 4],
      [1480, 240, 1.4],
    ]);
    const tight = pump(92, 80, 0.3);
    return (t, dt) => {
      const work = random();
      return (
        close(t, dt) * 0.26 * arch(t, 0.01, 0.05, 0.38, 0.04) +
        jaws(work * (hit(t, 0.38, 0.008) + 0.4 * hit(t, 0.44, 0.006)), dt) +
        tight(t, dt) * 0.12 * arch(t, 0.4, 0.05, 0.74, 0.25)
      );
    };
  },
};

/** The hooks open, the lead slides out of the hips, and the sea comes in where it was. */
const ballast: FieldSound = {
  seconds: 2.6,
  gain: 0.31,
  carry: 8,
  rate: 24000,
  voice: () => {
    const random = noise(3217);
    const hooks = frame([
      [225, 34, 8],
      [518, 80, 5],
    ]);
    const rail = frame([
      [97, 40, 8],
      [340, 160, 3],
    ]);
    const slide = links(3218, (t) => 26 + 60 * t, 0.012);
    const gone = thump(0.72, 88, 44, 0.2);
    const wash = ring(380, 330);
    const air = bubbles(3219, (t) => (t > 0.7 ? 46 * hit(t, 0.7, 0.7) : 0), 210, 620);
    return (t, dt) => {
      const work = random();
      return (
        hooks(work * blows(t, 0.01, 0.01, 0.11), dt) +
        rail(slide(t, dt) * arch(t, 0.16, 0.08, 0.72, 0.06) + work * hit(t, 0.72, 0.03), dt) +
        gone(t, dt) * 1.1 +
        wash(work, dt) * 1.7 * arch(t, 0.68, 0.2, 2.5, 1.6) +
        air(t, dt) * 0.42
      );
    };
  },
};

/** The walking suit. What it does all day has no words with it, and the rest has a repeat without. */
export const atlasSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  [
    audioCueId('atlas_step'),
    {
      seconds: 0.62,
      gain: 0.19,
      vary: 0.05,
      carry: 7,
      rate: 24000,
      voice: footfall(0),
      takes: others.map(footfall),
    },
  ],
  [
    audioCueId('atlas_step_wet'),
    {
      seconds: 0.9,
      gain: 0.18,
      vary: 0.06,
      carry: 7,
      rate: 24000,
      voice: splashing(0),
      takes: others.map(splashing),
    },
  ],
  [
    audioCueId('atlas_servo'),
    {
      seconds: 0.62,
      gain: 0.09,
      vary: 0.09,
      carry: 4,
      rate: 24000,
      voice: servo(3081, 74, 108, 0.56),
      takes: [servo(3083, 112, 78, 0.5), servo(3085, 86, 96, 0.38)],
    },
  ],
  ...callsOf([
    ['atlas_canopy_open', 'Locks release. The canopy lifts.', canopyOpen],
    ['atlas_canopy_shut', 'The canopy comes down, and locks.', canopyShut],
    ['atlas_jets', 'Jets roar.', jets],
    ['atlas_land', 'The suit lands hard.', landing],
    ['atlas_kneel', 'Hydraulics let the weight down.', kneel],
    [
      'atlas_grip',
      'Steel fingers bite into rock.',
      {
        seconds: 0.85,
        gain: 0.26,
        vary: 0.06,
        carry: 6,
        rate: 24000,
        voice: grip(0),
        takes: [grip(1), grip(2)],
      },
    ],
    ['atlas_cut', 'The cutter grinds into rock.', cut],
    ['atlas_break', 'Rock cracks, and a block comes loose.', broken],
    ['atlas_claw', 'The claw closes.', claw],
    ['atlas_ballast', 'Ballast drops away.', ballast],
  ]),
]);
