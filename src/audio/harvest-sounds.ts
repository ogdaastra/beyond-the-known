import { audioCueId, type AudioCueId } from '../contracts';
import { crumbs, hit, noise, partials, ring, TAU, type FieldSound } from './field-sounds';

/** Breaking, cutting, lifting, unbolting and drawing samples: one voice for each way of working. */
const sounds: Readonly<Record<string, FieldSound>> = {
  // A heavy point into massive rock: more body than a loose slab has, and a longer fall.
  break_rock: {
    seconds: 0.8,
    gain: 0.34,
    vary: 0.12,
    voice: () => {
      const random = noise(211);
      const body = ring(104, 46);
      const face = ring(620, 240);
      const chip = ring(2300, 900);
      const fall = crumbs(212, 0.07, 120, 0.22);
      return (t, dt) =>
        body(random() * hit(t, 0, 0.016), dt) * 22 +
        face(random() * hit(t, 0, 0.007), dt) * 9 +
        chip(random() * hit(t, 0, 0.004), dt) * 3 +
        fall(t, dt) * 0.5;
    },
  },
  // A block lets go, drops and rolls to rest.
  rock_fall: {
    seconds: 1.3,
    gain: 0.34,
    vary: 0.08,
    voice: () => {
      const random = noise(221);
      const crack = ring(880, 340);
      const thud = ring(74, 30);
      const knock = ring(210, 60);
      const fall = crumbs(222, 0.16, 190, 0.3);
      return (t, dt) =>
        crack(random() * hit(t, 0, 0.012), dt) * 8 +
        thud(random() * hit(t, 0.17, 0.03), dt) * 26 +
        knock(random() * (hit(t, 0.36, 0.012) + 0.5 * hit(t, 0.52, 0.01)), dt) * 14 +
        fall(t, dt) * 0.7;
    },
  },
  // An arc against ore: the same hum as against plate, but drier, and it spits.
  cut_seam: {
    seconds: 0.5,
    gain: 0.2,
    vary: 0.1,
    voice: () => {
      const random = noise(231);
      const arc = ring(2500, 2200);
      const stone = ring(340, 160);
      const spit = crumbs(232, 0, 260, 0.4);
      return (t, dt) => {
        const edge = Math.min(1, t / 0.02, (0.5 - t) / 0.12);
        const flutter = 0.6 + 0.4 * Math.sign(Math.sin(TAU * 100 * t));
        return (
          edge *
          (arc(random() * flutter, dt) * 2 +
            stone(random() * 0.4, dt) * 4 +
            0.16 * Math.sin(TAU * 100 * t) * flutter +
            spit(t, dt) * 0.5)
        );
      };
    },
  },
  seam_free: {
    seconds: 1.1,
    gain: 0.28,
    vary: 0.06,
    voice: () => {
      const random = noise(241);
      const slab = ring(196, 24);
      const edge = ring(1320, 60);
      const hiss = ring(4200, 3000);
      return (t, dt) =>
        slab(random() * (hit(t, 0.03, 0.018) + 0.5 * hit(t, 0.2, 0.012)), dt) * 26 +
        edge(random() * hit(t, 0.03, 0.006), dt) * 9 +
        hiss(random() * hit(t, 0.05, 0.3), dt) * 0.7;
    },
  },
  // A glove takes hold of a lid, and it knocks twice in its frame without giving. The hand of the
  // `tug` gesture gets there first, so nothing sounds before 0.18.
  held_metal: {
    seconds: 0.9,
    gain: 0.26,
    vary: 0.08,
    caption: 'Metal knocks in its frame. It is held fast.',
    voice: () => {
      const random = noise(381);
      const glove = ring(900, 700);
      const plate = ring(415, 22);
      const frame = ring(263, 30);
      const loose = ring(1190, 90);
      return (t, dt) => {
        const pulls = hit(t, 0.3, 0.007) + 0.75 * hit(t, 0.48, 0.007);
        const work = random();
        return (
          glove(work * hit(t, 0.18, 0.02), dt) * 2 +
          plate(work * pulls, dt) * 20 +
          frame(work * pulls, dt) * 16 +
          loose(work * (pulls + 0.4 * hit(t, 0.35, 0.005)), dt) * 6
        );
      };
    },
  },
  // The same against stone: a dull knock, a scrape, and a little grit.
  held_stone: {
    seconds: 0.85,
    gain: 0.26,
    vary: 0.08,
    caption: 'Stone grates and does not give.',
    voice: () => {
      const random = noise(391);
      const body = ring(236, 90);
      const face = ring(690, 320);
      const grate = ring(1500, 1100);
      const fall = crumbs(392, 0.34, 90, 0.12);
      return (t, dt) => {
        const pulls = hit(t, 0.3, 0.014) + 0.75 * hit(t, 0.48, 0.014);
        const drag = hit(t, 0.3, 0.05) + 0.8 * hit(t, 0.48, 0.05);
        const work = random();
        return (
          body(work * pulls, dt) * 18 +
          face(work * pulls, dt) * 5 +
          grate(work * (drag + 0.5 * hit(t, 0.18, 0.015)), dt) * 1.4 +
          fall(t, dt) * 0.3
        );
      };
    },
  },
  // Two soft cuts through something full of water.
  harvest_snip: {
    seconds: 0.4,
    gain: 0.24,
    vary: 0.16,
    voice: () => {
      const random = noise(251);
      const stem = ring(1650, 1100);
      const sap = ring(520, 240);
      return (t, dt) =>
        stem(random() * (hit(t, 0.01, 0.012) + 0.7 * hit(t, 0.12, 0.014)), dt) * 5 +
        sap(random() * (hit(t, 0.02, 0.03) + 0.8 * hit(t, 0.14, 0.04)), dt) * 5;
    },
  },
  // Tiled jaws closing on something, and feeling for a grip.
  tongs_work: {
    seconds: 0.5,
    gain: 0.22,
    vary: 0.1,
    voice: () => {
      const random = noise(261);
      const tile = ring(1780, 140);
      const arm = ring(430, 50);
      const grit = ring(2900, 1500);
      return (t, dt) =>
        tile(random() * (hit(t, 0.02, 0.005) + 0.6 * hit(t, 0.2, 0.005)), dt) * 11 +
        arm(random() * hit(t, 0.02, 0.012), dt) * 12 +
        grit(random() * hit(t, 0.06, 0.1), dt) * 0.8;
    },
  },
  vent_notice: {
    seconds: 1.5,
    gain: 0.3,
    vary: 0.06,
    caption: 'The vent rumbles. It is about to blow.',
    voice: () => {
      const random = noise(271);
      const deep = ring(58, 26);
      const throat = ring(132, 50);
      const knock = ring(330, 50);
      return (t, dt) => {
        const swell = (t / 1.5) ** 1.4 * Math.min(1, (1.5 - t) / 0.08);
        const work = random();
        const beat = Math.abs(random()) < (6 + 26 * swell) * dt ? 1 : 0;
        return (
          (deep(work, dt) * 3.4 + throat(work, dt) * 1.5) * swell + knock(beat, dt) * 22 * swell
        );
      };
    },
  },
  vent_burst: {
    seconds: 1.9,
    gain: 0.34,
    vary: 0.08,
    voice: () => {
      const random = noise(281);
      const blast = ring(140, 110);
      const steam = ring(1500, 1600);
      const spit = crumbs(282, 0.05, 240, 0.6);
      return (t, dt) => {
        const level = Math.min(1, t / 0.02) * Math.exp(-t / 0.55);
        const work = random();
        return blast(work * level, dt) * 5 + steam(work * level, dt) * 2 + spit(t, dt) * 0.6;
      };
    },
  },
  vent_settle: {
    seconds: 1,
    gain: 0.16,
    vary: 0.1,
    voice: () => {
      const random = noise(291);
      const steam = ring(900, 900);
      const tick = crumbs(292, 0.2, 40, 0.5);
      return (t, dt) => steam(random() * Math.exp(-t / 0.28), dt) * 2.4 + tick(t, dt) * 0.5;
    },
  },
  // Two halves of a heavy shell meeting under water.
  shell_clap: {
    seconds: 0.6,
    gain: 0.26,
    vary: 0.14,
    voice: () => {
      const random = noise(301);
      const hollow = ring(290, 44);
      const rim = ring(1100, 160);
      const puff = ring(500, 500);
      return (t, dt) =>
        hollow(random() * hit(t, 0.02, 0.012), dt) * 18 +
        rim(random() * hit(t, 0.02, 0.004), dt) * 7 +
        puff(random() * hit(t, 0.03, 0.09), dt) * 1.4;
    },
  },
  shell_part: {
    seconds: 0.7,
    gain: 0.12,
    vary: 0.14,
    voice: () => {
      const random = noise(311);
      const creak = ring(360, 60);
      return (t, dt) => {
        const drag = t < 0.5 ? 0.1 * (1 + Math.sin(TAU * (16 + 12 * t) * t)) : 0;
        return creak(random() * drag, dt) * 10;
      };
    },
  },
  // A bulb let go slowly, and a drop falling into a vial.
  sample_draw: {
    seconds: 0.5,
    gain: 0.16,
    vary: 0.12,
    voice: () => {
      const random = noise(321);
      const air = ring(1200, 900);
      const drop = partials([
        [880, 0.3, 0.035, 0.22],
        [1320, 0.2, 0.03, 0.25],
      ]);
      return (t, dt) =>
        air(random() * Math.sin(Math.min(1, t / 0.24) * Math.PI) ** 2, dt) * 0.9 + drop(t);
    },
  },
  sample_done: {
    seconds: 0.8,
    gain: 0.16,
    voice: () => {
      const random = noise(331);
      const cap = ring(1500, 90);
      const glass = partials([
        [1174.7, 0.3, 0.16, 0.06],
        [1760, 0.22, 0.2, 0.14],
        [2349.3, 0.08, 0.12, 0.14],
      ]);
      return (t, dt) => cap(random() * hit(t, 0.01, 0.006), dt) * 9 + glass(t);
    },
  },
  // A ratchet: teeth, and the weight of what they are holding.
  bolt_work: {
    seconds: 0.44,
    gain: 0.24,
    vary: 0.08,
    voice: () => {
      const random = noise(341);
      const tooth = ring(2100, 200);
      const frame = ring(310, 60);
      return (t, dt) => {
        const at = Math.floor(t / 0.052) * 0.052;
        const live = t < 0.34 ? hit(t, at, 0.004) : 0;
        return tooth(random() * live, dt) * 9 + frame(random() * live, dt) * 7;
      };
    },
  },
  part_free: {
    seconds: 0.9,
    gain: 0.3,
    vary: 0.06,
    voice: () => {
      const random = noise(351);
      const frame = ring(238, 26);
      const pin = ring(1560, 60);
      const slide = ring(1700, 1100);
      return (t, dt) =>
        slide(random() * hit(t, 0.01, 0.08), dt) * 1.6 +
        frame(random() * hit(t, 0.2, 0.018), dt) * 24 +
        pin(random() * (hit(t, 0.2, 0.005) + 0.5 * hit(t, 0.34, 0.004)), dt) * 9;
    },
  },
  valve_turn: {
    seconds: 0.5,
    gain: 0.24,
    vary: 0.1,
    voice: () => {
      const random = noise(361);
      const thread = ring(520, 40);
      const squeak = ring(1480, 50);
      return (t, dt) => {
        const drag = Math.sin(Math.min(1, t / 0.45) * Math.PI) ** 2;
        const stick = 0.5 + 0.5 * Math.sign(Math.sin(TAU * 34 * t));
        return (
          thread(random() * drag * stick * 0.3, dt) * 11 +
          squeak(random() * drag * stick * 0.1, dt) * 9
        );
      };
    },
  },
  valve_vent: {
    seconds: 1.8,
    gain: 0.26,
    caption: 'Gas hisses out. The lid is free.',
    voice: () => {
      const random = noise(371);
      const jet = ring(3400, 2800);
      const throat = ring(760, 300);
      const lid = ring(150, 24);
      return (t, dt) => {
        const level = Math.min(1, t / 0.03) * Math.exp(-t / 0.5);
        const work = random();
        return (
          jet(work * level, dt) * 2.6 +
          throat(work * level, dt) * 1.4 +
          lid(random() * hit(t, 1.3, 0.02), dt) * 24
        );
      };
    },
  },
};

export const harvestSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  Object.entries(sounds).map(([id, sound]) => [audioCueId(id), sound]),
);
