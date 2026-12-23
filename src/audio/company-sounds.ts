import { TAU, crumbs, hit, noise, partials, ring, type FieldSound } from './field-sounds';
import { arch, callsOf, throat } from './wildlife-sounds';

/** A rising chirrup in three parts, like a question with its mouth full of water. */
const sidlerAsk: FieldSound = {
  seconds: 1.3,
  gain: 0.15,
  vary: 0.12,
  carry: 6,
  voice: () => {
    const random = noise(1301);
    const breath = ring(1500, 700);
    let phase = 0;
    return (t, dt) => {
      const part = Math.min(2, Math.floor(t / 0.34));
      const s = t - part * 0.34;
      const level = arch(s, 0.01, 0.05, part === 2 ? 0.5 : 0.24, part === 2 ? 0.3 : 0.12);
      phase += (420 + part * 130 + (380 + 240 * part) * s + 14 * Math.sin(TAU * 23 * t)) * dt;
      const sung = Math.sin(TAU * phase) + 0.25 * Math.sin(TAU * phase * 2);
      return (sung * 0.6 + breath(random(), dt) * 1.2) * level;
    };
  },
};

/** Fins shut all at once, and the water closes where it was. */
const sidlerBolt: FieldSound = {
  seconds: 0.7,
  gain: 0.2,
  vary: 0.1,
  carry: 6,
  voice: () => {
    const random = noise(1307);
    const slap = ring(240, 150);
    const wash = ring(900, 900);
    return (t, dt) => {
      const work = random();
      return (
        slap(work * hit(t, 0.01, 0.018), dt) * 9 + wash(work, dt) * arch(t, 0.02, 0.04, 0.6, 0.5)
      );
    };
  },
};

/** One dry tick, as of a fingernail on a pipe. */
const raspTick: FieldSound = {
  seconds: 0.18,
  gain: 0.3,
  vary: 0.05,
  carry: 9,
  voice: () => {
    const random = noise(1319);
    const pipe = partials([
      [1180, 0.5, 0.02],
      [2470, 0.3, 0.012],
    ]);
    const jaw = ring(640, 200);
    return (t, dt) => pipe(t) + jaw(random() * hit(t, 0.004, 0.003), dt) * 14;
  },
};

/** A coarse file drawn twice across plate. The hull rings with it. */
const raspGrate: FieldSound = {
  seconds: 1.4,
  gain: 0.26,
  vary: 0.08,
  carry: 7,
  voice: () => {
    const random = noise(1321);
    const plate = [180, 410, 730, 1290].map((f, i) => ring(f, 26 + i * 18));
    const file = ring(2600, 1400);
    return (t, dt) => {
      const pull = arch(t, 0.02, 0.12, 0.6, 0.1) + 0.8 * arch(t, 0.72, 0.1, 1.3, 0.14);
      // Teeth going over an edge, one at a time.
      const teeth = Math.max(0, Math.sin(TAU * (34 + 9 * Math.sin(t * 5)) * t)) ** 6;
      const work = random() * teeth * pull;
      let sum = file(work, dt) * 1.6;
      for (const part of plate) sum += part(work, dt) * 4.5;
      return sum;
    };
  },
};

/** Six hooks let go. */
const raspOff: FieldSound = {
  seconds: 0.5,
  gain: 0.2,
  vary: 0.08,
  carry: 7,
  voice: () => {
    const random = noise(1327);
    const hooks = [900, 1120, 760, 1340, 980, 1500].map((f) => ring(f, 160));
    return (t, dt) => {
      let sum = 0;
      hooks.forEach((hook, i) => {
        sum += hook(random() * hit(t, 0.01 + i * 0.037, 0.004), dt);
      });
      return sum * 15;
    };
  },
};

/** Air blown out through a nose as wide as a bucket. */
const bulwarkSnort: FieldSound = {
  seconds: 1.5,
  gain: 0.3,
  vary: 0.07,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(1361);
    const nose = ring(310, 220);
    const lips = throat(
      (t) => 44 - 14 * t,
      [
        [120, 60, 8],
        [260, 90, 12],
      ],
      0.2,
      1367,
    );
    return (t, dt) =>
      nose(random(), dt) * 3 * arch(t, 0, 0.05, 0.8, 0.6) +
      lips(t, dt) * arch(t, 0.08, 0.1, 1.4, 0.8);
  },
};

/** One foot, brought down hard. Felt as much as heard. */
const bulwarkStamp: FieldSound = {
  seconds: 0.9,
  gain: 0.35,
  vary: 0.05,
  carry: 22,
  rate: 24000,
  voice: () => {
    const random = noise(1373);
    const ground = partials([
      [47, 1, 0.16],
      [71, 0.6, 0.1],
      [118, 0.3, 0.05],
    ]);
    const crust = ring(420, 260);
    const grit = crumbs(1381, 0.05, 420, 0.22);
    return (t, dt) =>
      ground(t) * Math.min(1, t / 0.004) +
      crust(random() * hit(t, 0.004, 0.02), dt) * 7 +
      grit(t, dt) * 0.35;
  },
};

/** A bellow with a run-up in it, and feet underneath. */
const bulwarkRush: FieldSound = {
  seconds: 2.2,
  gain: 0.34,
  vary: 0.05,
  carry: 26,
  rate: 24000,
  voice: () => {
    const bellow = throat(
      (t) => 62 + 38 * Math.min(1, t / 0.5) - 26 * Math.max(0, t - 0.9) + 3 * Math.sin(t * 40),
      [
        [140, 60, 7],
        [330, 90, 22],
        [610, 140, 26],
        [1020, 220, 18],
      ],
      0.16,
      1399,
    );
    const feet = partials([
      [52, 0.7, 0.09, 0.05],
      [48, 0.7, 0.09, 0.3],
      [55, 0.8, 0.09, 0.52],
      [49, 0.8, 0.09, 0.73],
      [53, 0.8, 0.09, 0.93],
    ]);
    return (t, dt) => bellow(t, dt) * arch(t, 0.02, 0.18, 1.9, 1.1) + feet(t) * 0.8;
  },
};

/** Three feet dug in at once, and a long slide of gravel. */
const bulwarkHalt: FieldSound = {
  seconds: 1.3,
  gain: 0.3,
  vary: 0.06,
  carry: 16,
  voice: () => {
    const random = noise(1409);
    const slide = ring(520, 600);
    const grit = crumbs(1423, 0, 900, 0.4);
    return (t, dt) => slide(random(), dt) * 2.2 * arch(t, 0, 0.03, 0.9, 0.8) + grit(t, dt) * 0.7;
  },
};

/** Something the weight of a car, met with a shoulder. */
const bulwarkShove: FieldSound = {
  seconds: 0.8,
  gain: 0.35,
  carry: 14,
  rate: 24000,
  voice: () => {
    const random = noise(1427);
    const body = partials([
      [68, 1, 0.12],
      [104, 0.6, 0.07],
    ]);
    const cloth = ring(700, 500);
    return (t, dt) =>
      body(t) * Math.min(1, t / 0.005) + cloth(random(), dt) * 1.6 * arch(t, 0, 0.01, 0.3, 0.26);
  },
};

/** A pebble-sized bulb, struck once to start it. */
const lureLight: FieldSound = {
  seconds: 0.8,
  gain: 0.16,
  carry: 4,
  voice: () => {
    const glass = partials([
      [880, 0.5, 0.2],
      [1320, 0.35, 0.16],
      [2210, 0.15, 0.07],
    ]);
    return (t) => glass(t) * Math.min(1, t / 0.002);
  },
};

/** Two beats of a small engine that goes nowhere. It says this over and over. */
const lureHum: FieldSound = {
  seconds: 1.6,
  gain: 0.24,
  carry: 9,
  rate: 24000,
  voice: () => {
    const drum = throat(
      (t) => 58 + 6 * Math.sin(t * 3),
      [
        [116, 40, 10],
        [232, 60, 12],
        [480, 120, 8],
      ],
      0.04,
      1433,
    );
    return (t, dt) => drum(t, dt) * (arch(t, 0.02, 0.1, 0.65, 0.2) + arch(t, 0.8, 0.1, 1.45, 0.25));
  },
};

/** Animals that take an interest in people and their machines, and what is left out for them. */
export const companySounds = callsOf([
  ['sidler_ask', 'Something chirrups at the hull.', sidlerAsk],
  ['sidler_bolt', 'Soft fins snap shut.', sidlerBolt],
  ['rasp_tick', 'A dry ticking, getting closer.', raspTick],
  ['rasp_grate', 'Something grates on metal.', raspGrate],
  ['rasp_off', 'Hooks scrape, and let go.', raspOff],
  ['bulwark_snort', 'A large animal snorts.', bulwarkSnort],
  ['bulwark_stamp', 'A heavy foot stamps.', bulwarkStamp],
  ['bulwark_rush', 'A bellow, and heavy feet.', bulwarkRush],
  ['bulwark_halt', 'Heavy feet stop short.', bulwarkHalt],
  ['bulwark_shove', 'Something huge shoves you.', bulwarkShove],
  ['lure_light', 'A small lamp chimes as it lights.', lureLight],
  ['lure_hum', 'A thumper hums, twice.', lureHum],
]);
