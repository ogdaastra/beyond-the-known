import type { AudioCueId } from '../contracts';
import { TAU, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { blows, bubbles, frame, links, muffle, pump, thump } from './vehicle-sounds';
import { arch, callsOf, valley, type Voice } from './wildlife-sounds';

/** Seconds that the valve of the horn is held open. */
const BLAST = 3.3;
/** Air in the horn, from 0 to 1. It builds, and it runs out more slowly than it is shut off. */
const breath = (t: number) =>
  (1 - Math.exp(-Math.max(0, t) / 0.16)) * (t < BLAST ? 1 : Math.exp((BLAST - t) / 0.14));

/**
 * One reed. It speaks a little flat and climbs to its note as the air gets behind it, and the
 * harder it is blown the more edge there is on it.
 */
const reed = (pitch: number, late: number, level: number): Voice => {
  let turn = 0;
  return (t, dt) => {
    const press = breath(t - late) * (t > BLAST ? breath(t) : 1);
    if (press < 0.004) return 0;
    turn += pitch * (0.94 + 0.06 * Math.sqrt(press)) * dt;
    const edge = 2 + 58 * press ** 2 * (0.8 + 0.2 * Math.min(1, t / 1.6));
    return level * press * Math.exp(edge * (Math.sin(TAU * turn) - 1)) * Math.sqrt(edge);
  };
};

/** The same sound once more from a cliff a long way off, which keeps only the low part of it. */
const across = (voice: Voice, seconds: number, level: number, cutoff: number): Voice => {
  let line = new Float32Array(0);
  let at = 0;
  const far = muffle(cutoff);
  const further = muffle(cutoff);
  return (t, dt) => {
    if (!line.length) line = new Float32Array(Math.round(seconds / dt));
    const back = further(far(line[at] ?? 0, dt), dt);
    const now = voice(t, dt);
    line[at] = now + back * 0.3;
    at = (at + 1) % line.length;
    return now + back * level;
  };
};

/** Four reeds in open fifths on the note that all the music here is built on. */
const horn: FieldSound = {
  seconds: 10,
  gain: 0.35,
  carry: 90,
  rate: 16000,
  voice: () => {
    const random = noise(3301);
    const reeds = [
      reed(55, 0.04, 1),
      reed(82.5, 0.1, 0.72),
      reed(110.35, 0.16, 0.6),
      reed(165.2, 0.42, 0.3),
    ];
    const bell = frame([
      [118, 90, 2.6],
      [255, 160, 2.2],
      [540, 340, 2],
      [1150, 700, 3.6],
      [2150, 1200, 1.6],
    ]);
    const air = ring(1900, 2200);
    const still = muffle(26);
    const blast: Voice = (t, dt) => {
      let sum = 0;
      for (const each of reeds) sum += each(t, dt);
      sum -= still(sum, dt);
      const rush = random() * (0.5 * breath(t) + arch(t, 0, 0.02, 0.3, 0.26));
      return sum * 0.35 + bell(sum, dt) + air(rush, dt) * 0.3;
    };
    return valley(across(blast, 1.45, 0.55, 640), 0.42, 0.7);
  },
};

/** A panel on rollers and a cushion of air at the end of it. */
const door: FieldSound = {
  seconds: 1.15,
  gain: 0.19,
  vary: 0.04,
  carry: 3,
  rate: 32000,
  voice: () => {
    const random = noise(3313);
    const latch = frame([
      [420, 90, 6],
      [1130, 240, 2.5],
    ]);
    const rollers = frame([
      [142, 50, 2],
      [298, 90, 2.4],
    ]);
    const track = links(3314, () => 31, 0.009);
    const air = ring(2300, 1900);
    const home = thump(0.92, 128, 82, 0.07);
    return (t, dt) => {
      const work = random();
      const run = arch(t, 0.08, 0.18, 0.94, 0.3);
      return (
        latch(work * (hit(t, 0.005, 0.006) + 0.5 * hit(t, 0.93, 0.008)), dt) +
        rollers((track(t, dt) * 0.8 + work * 0.35) * run, dt) +
        air(work, dt) * (1.4 * arch(t, 0.04, 0.03, 0.36, 0.3) + 0.9 * arch(t, 0.8, 0.1, 1.1, 0.2)) +
        home(t, dt) * 0.6
      );
    };
  },
};

/** A wheel is spun, the dogs draw back, and a lid as thick as a hand goes over on its hinge. */
const hatch: FieldSound = {
  seconds: 2.7,
  gain: 0.3,
  carry: 5,
  rate: 24000,
  voice: () => {
    const random = noise(3323);
    const wheel = links(3324, (t) =>
      t < 0.85 ? 13 + 9 * Math.sin(Math.min(1, t / 0.85) * Math.PI) : 0,
    );
    const gear = frame([
      [610, 90, 3],
      [1240, 200, 2],
    ]);
    const dogs = frame([
      [147, 26, 11],
      [372, 50, 6],
      [890, 130, 2],
    ]);
    const seal = ring(1300, 1100);
    const hinge = pump(171, 128, 1);
    const lid = thump(2.05, 98, 55, 0.18);
    return (t, dt) => {
      const work = random();
      return (
        gear(wheel(t, dt) * 0.8, dt) +
        dogs(
          work * (hit(t, 0.92, 0.012) + 0.7 * hit(t, 1.02, 0.01) + 0.9 * hit(t, 2.05, 0.014)),
          dt,
        ) +
        seal(work, dt) * 0.8 * arch(t, 1.02, 0.03, 1.7, 0.6) +
        hinge(t, dt) * 0.07 * arch(t, 1.15, 0.2, 2.05, 0.3) * (0.7 + 0.3 * Math.sin(TAU * 9 * t)) +
        lid(t, dt)
      );
    };
  },
};

/** A lever as long as an arm goes over, and the current finds it shut. */
const breaker: FieldSound = {
  seconds: 1.3,
  gain: 0.3,
  carry: 4,
  rate: 24000,
  voice: () => {
    const random = noise(3331);
    const spring = frame([
      [486, 70, 5],
      [1320, 260, 2.4],
    ]);
    const box = frame([
      [118, 34, 13],
      [262, 60, 6],
    ]);
    const spark = links(3332, (t) => (t < 0.2 ? 160 : 0), 0.002);
    const snap = ring(3400, 2400);
    return (t, dt) => {
      const work = random();
      const surge = arch(t, 0.09, 0.02, 1.28, 1.15) ** 2;
      const round = TAU * 55 * t;
      return (
        spring(work * hit(t, 0, 0.006), dt) +
        box(work * hit(t, 0.075, 0.014), dt) +
        snap(spark(t, dt) * arch(t, 0.075, 0.005, 0.19, 0.1), dt) * 0.9 +
        (Math.sin(2 * round) * 0.6 + Math.sin(4 * round) * 0.4 + Math.sin(6 * round) * 0.16) *
          0.42 *
          surge
      );
    };
  },
};

/** Fans, pumps and engines give up in that order. What is left at the end is the sea. */
const stop: FieldSound = {
  seconds: 7,
  gain: 0.3,
  carry: 14,
  rate: 16000,
  voice: () => {
    const random = noise(3343);
    const relay = frame([
      [236, 50, 9],
      [820, 160, 3],
    ]);
    const fan = ring(540, 420);
    const hull = frame([
      [58, 1.4, 60],
      [97, 1.8, 50],
    ]);
    let engine = 0;
    let whine = 0;
    return (t, dt) => {
      const work = random();
      const left = Math.exp(-t / 1.9);
      engine += (9 + 46 * left) * dt;
      whine += (30 + 520 * Math.exp(-t / 1.3)) * dt;
      // It goes round slowly enough at the end that each turn is heard by itself.
      const throb = Math.exp(7 * (Math.sin(TAU * engine) - 1)) - 0.14;
      return (
        relay(work * blows(t, 0.009, 0.02, 0.7, 1.15, 2.6), dt) +
        throb * 1.1 * arch(t, 0, 0.02, 5.4, 4.2) +
        Math.sin(TAU * engine * 2) * 0.4 * left +
        Math.sin(TAU * whine) * 0.2 * arch(t, 0, 0.03, 4.6, 4.2) +
        fan(work, dt) * 1.1 * arch(t, 0, 0.03, 3.4, 3.2) ** 1.5 +
        hull(work * hit(t, 5.3, 0.03), dt) * 0.09
      );
    };
  },
};

/** Seconds at which each circuit closes, and the note it adds to the ship. */
const circuits = [
  [0.1, 55, 0.7],
  [1.1, 82.5, 0.5],
  [1.95, 110, 0.5],
  [2.65, 165, 0.34],
  [3.2, 220, 0.3],
  [3.6, 330, 0.18],
] as const;
/** Relays close down the length of her, and with each of them another part begins to hum. */
const restart: FieldSound = {
  seconds: 7.4,
  gain: 0.27,
  carry: 14,
  rate: 16000,
  voice: () => {
    const random = noise(3359);
    const relay = frame([
      [172, 34, 11],
      [455, 80, 5],
      [1180, 260, 1.8],
    ]);
    const fan = ring(620, 520);
    return (t, dt) => {
      const work = random();
      let sum = relay(work * blows(t, 0.01, ...circuits.map(([at]) => at)), dt) * 0.8;
      for (const [at, pitch, level] of circuits) {
        const on = t - at;
        if (on < 0) continue;
        // Each one starves for a moment, and then has what it needs.
        const flicker = on < 0.35 ? 0.55 + 0.45 * Math.sin(TAU * 13 * on) : 1;
        const turn = TAU * pitch * (t - 0.05 * Math.exp(-on / 0.2));
        sum +=
          (Math.sin(turn) + 0.4 * Math.sin(2.004 * turn) + 0.12 * Math.sin(5 * turn)) *
          level *
          0.42 *
          Math.min(1, on / 0.12) *
          flicker;
      }
      return (sum + fan(work, dt) * 0.8 * arch(t, 1, 3, 7.3, 2)) * arch(t, 0, 0.01, 7.4, 2.6);
    };
  },
};

/** Iron links over an iron lip, `pace(t)` of them a second. */
const chain = (seed: number, pace: (t: number) => number): Voice => {
  const over = links(seed, pace, 0.006);
  const under = links(seed + 1, (t) => pace(t) * 1.7, 0.003);
  const pipe = frame([
    [128, 40, 6],
    [318, 50, 9],
    [742, 80, 15],
    [1710, 200, 17],
    [2680, 420, 13],
  ]);
  return (t, dt) => pipe(over(t, dt) + under(t, dt) * 0.35, dt);
};

/** The brake comes off, and all of it goes at once until the bottom takes the weight. */
const anchorDrop: FieldSound = {
  seconds: 5.4,
  gain: 0.34,
  carry: 16,
  rate: 24000,
  voice: () => {
    const random = noise(3371);
    const pace = (t: number) =>
      t < 0.3 ? 0 : t < 3.6 ? 8 + 20 * Math.min(1, (t - 0.3) / 1.1) : 28 * hit(t, 3.6, 0.24);
    const run = chain(3372, pace);
    const brake = frame([
      [204, 40, 9],
      [560, 110, 5],
    ]);
    const rumble = frame([
      [47, 24, 2.2],
      [83, 40, 1.8],
    ]);
    const bottom = thump(3.62, 72, 36, 0.3);
    const rock = ring(150, 90);
    return (t, dt) => {
      const work = random();
      const speed = pace(t) / 28;
      return (
        brake(work * blows(t, 0.012, 0.02, 0.24), dt) +
        run(t, dt) * (0.8 + 0.7 * speed) +
        rumble(work, dt) * speed +
        bottom(t, dt) * 1.5 +
        rock(work * hit(t, 3.62, 0.05), dt) * 7
      );
    };
  },
};

/** The windlass leans back and takes it in, a link and a click at a time. */
const anchorWeigh: FieldSound = {
  seconds: 5.6,
  gain: 0.3,
  carry: 12,
  rate: 24000,
  voice: () => {
    const random = noise(3389);
    const pace = (t: number) => (t < 0.35 || t > 4.7 ? 0 : 5.2);
    const come = chain(3390, pace);
    const pawl = links(3391, (t) => pace(t) * 2, 0.003);
    const click = ring(980, 170);
    const motor = pump(46, 61, 0.9);
    const water = ring(1500, 1400);
    const seat = thump(4.78, 90, 48, 0.24);
    const hawse = frame([
      [112, 22, 12],
      [287, 40, 6],
    ]);
    return (t, dt) => {
      const work = random();
      const on = arch(t, 0.05, 0.4, 4.9, 0.3);
      return (
        come(t, dt) * 0.75 +
        click(pawl(t, dt), dt) * 5 +
        motor(t, dt) * 0.6 * on * (0.85 + 0.15 * Math.sin(TAU * 1.3 * t)) +
        water(work, dt) * 0.28 * arch(t, 0.8, 1, 5.4, 1.4) +
        seat(t, dt) * 1.1 +
        hawse(work * hit(t, 4.78, 0.018), dt)
      );
    };
  },
};

/** The vents open along her back. Air goes out over the top as the sea comes in underneath. */
const vent: FieldSound = {
  seconds: 5.2,
  gain: 0.28,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(3407);
    const slow = noise(3408);
    const valve = frame([
      [134, 30, 11],
      [402, 80, 5],
    ]);
    const sea = frame([
      [78, 60, 1.6],
      [205, 170, 2.2],
      [520, 420, 1.3],
    ]);
    const uneven = muffle(7);
    const glug = bubbles(3409, (t) => 34 * arch(t, 0.3, 0.6, 5, 2.4), 95, 330);
    // The room left in the tanks gets smaller, and what the air sings through them climbs.
    let left = 0;
    let low = 0;
    let high = 0;
    return (t, dt) => {
      const work = random();
      left = 420 + 520 * Math.min(1, t / 4.6);
      const step = 1 - Math.exp(-TAU * left * dt);
      low += (work - low) * step;
      high += (low - high) * step * 0.5;
      const flow = arch(t, 0.12, 0.5, 5.1, 2.8);
      return (
        valve(work * blows(t, 0.014, 0.02, 0.13), dt) +
        sea(work, dt) * flow * (0.75 + 2.2 * uneven(slow(), dt)) +
        (low - high) * 2.6 * flow +
        glug(t, dt) * 0.55 * flow
      );
    };
  },
};

/** Air kept at a hundred times the weight of the air outside, let go into the tanks all at once. */
const blowOut: FieldSound = {
  seconds: 4.8,
  gain: 0.32,
  carry: 16,
  rate: 24000,
  voice: () => {
    const random = noise(3413);
    const slow = noise(3414);
    const valve = frame([
      [168, 36, 11],
      [520, 110, 5],
    ]);
    const kick = thump(0.06, 88, 44, 0.26);
    const pipe = frame([
      [92, 60, 3],
      [360, 260, 1.8],
      [940, 700, 1.4],
    ]);
    const jet = ring(2300, 2300);
    const uneven = muffle(11);
    const out = bubbles(3415, (t) => 60 * arch(t, 0.5, 1.2, 4.7, 1.8), 120, 420);
    return (t, dt) => {
      const work = random();
      const press = Math.min(1, Math.max(0, t - 0.05) / 0.05) * (0.25 + 0.75 * hit(t, 0.1, 1.1));
      const on = press * arch(t, 0, 0.01, 4.7, 2.2);
      return (
        valve(work * hit(t, 0.02, 0.012), dt) +
        kick(t, dt) * 1.2 +
        pipe(work, dt) * on * (0.8 + 2.2 * uneven(slow(), dt)) +
        jet(work, dt) * 2.6 * on ** 2 +
        out(t, dt) * 0.5
      );
    };
  },
};

/**
 * Forty frames taking up a load that none of them was asked about. Slow slips, a moan that bends
 * under them, and somewhere forward one plate that ticks.
 */
const groan = (take: 0 | 1 | 2) => (): Voice => {
  const random = noise(3433 + take * 17);
  const pitch = [1, 0.88, 1.13][take] ?? 1;
  const ribs = frame([
    [61 * pitch, 3, 110],
    [103 * pitch, 3.5, 150],
    [174 * pitch, 5, 160],
    [291 * pitch, 8, 120],
    [467 * pitch, 14, 60],
  ]);
  const plate = ring(1120 * pitch, 60);
  const tick = links(3434 + take, () => 1.7, 0.003);
  let slip = 0;
  let moan = 0;
  return (t, dt) => {
    const bend = Math.sin(Math.min(1, t / 3.6) * Math.PI);
    slip += (13 + (9 + 3 * take) * bend) * dt;
    let blow = 0;
    if (slip >= 1) {
      slip -= 1 + 0.12 * random();
      blow = 0.7 + 0.3 * Math.abs(random());
    }
    moan += pitch * (88 + (take === 1 ? -20 : 26) * bend) * dt;
    const load = arch(t, 0.05, 1.1, 4, 1.9);
    // The slips are counted in blows, not in samples, so their size must not hang on the rate.
    return (
      ribs((blow * load) / (dt * 24000), dt) * 0.5 +
      (Math.sin(TAU * moan) + 0.7 * Math.sin(TAU * 2 * moan) + 0.5 * Math.sin(TAU * 3 * moan)) *
        0.3 *
        load ** 2 +
      plate(tick(t, dt) * arch(t, 1.2, 0.4, 3.6, 0.8), dt) * 4
    );
  };
};

/** One blow, and thirty-eight metres of steel to carry it away. Then what was on the shelves. */
const knock: FieldSound = {
  seconds: 3,
  gain: 0.35,
  vary: 0.08,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(3457);
    const boom = thump(0, 78, 35, 0.42);
    const hull = frame([
      [69, 1.1, 170],
      [118, 0.9, 230],
      [187, 1.3, 190],
      [306, 2.2, 90],
    ]);
    const scrape = ring(430, 420);
    const shelves = links(3458, (t) => (t > 0.1 ? 22 * hit(t, 0.1, 0.5) : 0), 0.004);
    const cups = frame([
      [1240, 90, 3],
      [2130, 160, 1.6],
    ]);
    return (t, dt) => {
      const work = random();
      return (
        boom(t, dt) * 1.4 +
        hull(work * hit(t, 0, 0.022), dt) +
        scrape(work, dt) * 1.3 * arch(t, 0.05, 0.08, 1, 0.8) +
        cups(shelves(t, dt), dt) * 2
      );
    };
  },
};

/** A seam has opened by the width of a hair, and the sea comes through it as a blade. */
const leak: FieldSound = {
  seconds: 3.2,
  gain: 0.2,
  vary: 0.1,
  carry: 5,
  rate: 32000,
  voice: () => {
    const random = noise(3467);
    const slow = noise(3468);
    const uneven = muffle(9);
    const jet = ring(1750, 1100);
    const wall = ring(620, 460);
    const drip = bubbles(3469, () => 26, 340, 900);
    return (t, dt) => {
      const work = random();
      const on = arch(t, 0, 0.12, 3.1, 0.8);
      const spit = 0.75 + 3 * uneven(slow(), dt);
      return (
        jet(work, dt) * 1.3 * on * spit +
        wall(work, dt) * 1.5 * on +
        drip(t, dt) * 0.36 * arch(t, 0.4, 0.5, 3.15, 0.8)
      );
    };
  },
};

/** Two pairs of arms, the near one first, and then the slack comes out of all of them. */
const clamps: FieldSound = {
  seconds: 2.5,
  gain: 0.34,
  carry: 9,
  rate: 24000,
  voice: () => {
    const random = noise(3491);
    const arms = frame([
      [94, 7, 26],
      [213, 9, 24],
      [470, 24, 12],
    ]);
    const reach = pump(58, 84, 0.5);
    const draw = pump(84, 52, 0.9);
    const near = thump(0.52, 92, 50, 0.14);
    const far = thump(0.86, 84, 46, 0.16);
    return (t, dt) => {
      const work = random();
      return (
        reach(t, dt) * 0.3 * arch(t, 0.01, 0.12, 0.56, 0.05) +
        arms(work * blows(t, 0.016, 0.52, 0.56, 0.86, 0.91), dt) +
        near(t, dt) +
        far(t, dt) +
        draw(Math.max(0, t - 1), dt) * 0.28 * arch(t, 1, 0.12, 2.3, 0.7)
      );
    };
  },
};

/** The floor of the bay divides along the middle, and two halves of it go away on their racks. */
const bay: FieldSound = {
  seconds: 5.6,
  gain: 0.31,
  carry: 12,
  rate: 24000,
  voice: () => {
    const random = noise(3499);
    const bolts = frame([
      [109, 24, 13],
      [264, 50, 6],
    ]);
    const motor = pump(38, 55, 1.1);
    const rack = links(3500, (t) => (t < 4.6 ? 17 : 0), 0.008);
    const teeth = frame([
      [156, 50, 5],
      [447, 120, 2.6],
    ]);
    const slide = ring(230, 200);
    const home = thump(4.72, 82, 41, 0.3);
    return (t, dt) => {
      const work = random();
      const run = arch(t, 0.45, 0.7, 4.8, 0.5);
      return (
        bolts(work * (blows(t, 0.016, 0.02, 0.17) + 1.2 * hit(t, 4.72, 0.02)), dt) +
        motor(t, dt) * 0.7 * run +
        teeth(rack(t, dt) * run, dt) * 1.7 +
        slide(work, dt) * 0.8 * run * (0.8 + 0.2 * Math.sin(TAU * 2.1 * t)) +
        home(t, dt) * 1.3
      );
    };
  },
};

/** Low and round, twice. It is there to be obeyed, not to be feared. */
const alarm: FieldSound = {
  seconds: 1.9,
  gain: 0.17,
  carry: 14,
  rate: 16000,
  voice: () => {
    let turn = 0;
    return (t, dt) => {
      const part = t < 0.8 ? t : t - 0.8;
      const pitch = t < 0.8 ? 220 : 164.8;
      const on = arch(part, 0, 0.07, t < 0.8 ? 0.72 : 1.05, 0.3);
      turn += pitch * (0.975 + 0.025 * Math.min(1, part / 0.1)) * dt;
      const round = TAU * turn;
      return (
        (Math.exp(5 * on * (Math.sin(round) - 1)) - 0.18 + 0.5 * Math.sin(round / 2)) * on ** 1.5
      );
    };
  },
};

/** A frame is swung in, drawn down on to its bolts, and burned fast. It rings true at the end. */
const build: FieldSound = {
  seconds: 5.4,
  gain: 0.3,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(3517);
    const crane = pump(52, 74, 1.2);
    const steel = frame([
      [87, 2, 70],
      [165, 1.8, 80],
      [331, 3, 50],
      [742, 9, 24],
    ]);
    const drawn = links(3518, (t) => (t > 1.6 && t < 2.3 ? 26 : 0), 0.004);
    const nut = ring(860, 190);
    const arc = links(3519, (t) => (t > 2.4 && t < 3.9 ? 240 : 0), 0.0016);
    const burn = ring(3100, 2600);
    const down = thump(1.35, 84, 44, 0.26);
    const truly = partials([
      [110, 0.55, 0.7, 4.05],
      [165, 0.4, 0.62, 4.05],
      [220, 0.34, 0.5, 4.05],
      [440.8, 0.12, 0.3, 4.05],
    ]);
    return (t, dt) => {
      const work = random();
      const weld = arch(t, 2.4, 0.06, 3.9, 0.12) * (0.6 + 0.4 * Math.sin(TAU * 110 * t));
      return (
        crane(t, dt) * 0.55 * arch(t, 0, 0.25, 1.36, 0.12) +
        steel(
          work * (hit(t, 1.35, 0.02) + 0.45 * hit(t, 1.52, 0.012) + 0.6 * hit(t, 4.05, 0.01)),
          dt,
        ) +
        down(t, dt) * 1.2 +
        nut(drawn(t, dt), dt) * 6 +
        burn((arc(t, dt) + work * 0.12) * weld, dt) * 4.5 +
        truly(t)
      );
    };
  },
};

/** The ship. Each of these has a repeat without words, for what goes on or happens often. */
export const shipSounds: ReadonlyMap<AudioCueId, FieldSound> = callsOf([
  ['ship_horn', 'A deep horn sounds, and the land answers.', horn],
  ['ship_door', 'A door slides on its rollers.', door],
  ['ship_hatch', 'A wheel spins, and a heavy hatch swings.', hatch],
  ['ship_breaker', 'A breaker snaps over, and hums.', breaker],
  ['ship_stop', 'Everything winds down. It goes very quiet.', stop],
  ['ship_restart', 'Circuits come back, one by one.', restart],
  ['ship_anchor_drop', 'The anchor chain runs out.', anchorDrop],
  ['ship_anchor_weigh', 'The windlass brings the anchor home.', anchorWeigh],
  ['ship_vent', 'The tanks flood.', vent],
  ['ship_blow', 'Air blasts into the tanks.', blowOut],
  [
    'ship_groan',
    'The great hull groans.',
    {
      seconds: 4.2,
      gain: 0.3,
      vary: 0.08,
      carry: 16,
      rate: 24000,
      voice: groan(0),
      takes: [groan(1), groan(2)],
    },
  ],
  ['ship_knock', 'A deep boom runs through the hull.', knock],
  ['ship_leak', 'Water sprays in through a seam.', leak],
  ['ship_clamps', 'Heavy clamps lock.', clamps],
  ['ship_bay', 'The bay doors grind on their racks.', bay],
  ['ship_alarm', 'A low alarm, two notes.', alarm],
  ['ship_build', 'A frame is swung in, and made fast.', build],
]);
