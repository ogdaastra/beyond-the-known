import { audioCueId, type AudioCueId } from '../contracts';
import { crumbs, hit, noise, partials, ring, TAU, type FieldSound } from './field-sounds';

const { exp, min, PI, sin } = Math;
/** Up over the first of these many seconds, and down over the last. */
const span = (t: number, seconds: number, rise: number, fall: number) =>
  min(1, t / rise) * min(1, Math.max(0, seconds - t) / fall);

const all: Readonly<Record<string, FieldSound>> = {
  // The whole sea going down one hole, and then not.
  sounding_draught: {
    seconds: 7.4,
    gain: 0.32,
    caption: 'A long, deep breath, drawn downwards.',
    carry: 24,
    rate: 16000,
    voice: () => {
      const random = noise(4101);
      const [chest, throat, lip] = [ring(41, 16), ring(96, 34), ring(310, 160)];
      let slow = 0;
      return (t, dt) => {
        const work = random();
        slow += (work - slow) * 0.05;
        const pull = span(t, 7.4, 1.5, 2.1);
        const gulp = 0.7 + 0.3 * sin(TAU * 0.9 * t + 2 * sin(t));
        return (
          (chest(slow, dt) * 26 * gulp + throat(slow, dt) * 9 + lip(work, dt) * 0.5 * pull) *
          pull ** 1.5
        );
      };
    },
  },
  sounding_lift: {
    seconds: 3.4,
    gain: 0.2,
    caption: 'Warm water, climbing.',
    vary: 0.06,
    voice: () => {
      const random = noise(4111);
      const [low, high] = [ring(130, 60), ring(520, 210)];
      const knock = ring(640, 70);
      return (t, dt) => {
        const work = random();
        const swell = sin(PI * min(1, t / 3.4)) ** 1.4;
        const pitch = 0.4 + 0.6 * min(1, t / 2);
        return (
          swell * (low(work, dt) * 2.2 + high(work, dt) * pitch) +
          knock(Math.abs(random()) < 20 * dt ? 1 : 0, dt) * 18 * swell
        );
      };
    },
  },
  // Seven seconds in which there is no doubt about what comes next.
  sounding_boil_warn: {
    seconds: 7.2,
    gain: 0.33,
    caption: 'A chimney rumbles, louder and faster.',
    carry: 30,
    rate: 16000,
    voice: () => {
      const random = noise(4127);
      const [ground, pipe, stone] = [ring(34, 12), ring(78, 22), ring(420, 120)];
      let slow = 0;
      let beat = 0;
      let level = 0;
      return (t, dt) => {
        const work = random();
        slow += (work - slow) * 0.06;
        const grow = min(1, t / 6.6) ** 1.6;
        // Knocks in the pipe that come closer and closer together.
        beat += dt * (1.1 + 7 * grow);
        if (beat >= 1) {
          beat -= 1;
          level = 1;
        }
        level *= exp(-dt / 0.045);
        const end = min(1, Math.max(0, 7.2 - t) / 0.5);
        return (
          end *
          ((0.16 + grow) * (ground(slow, dt) * 30 + pipe(slow, dt) * 9) +
            (0.25 + 0.75 * grow) * stone(level * work, dt) * 3.4 +
            0.5 * grow * level * sin(TAU * 52 * t))
        );
      };
    },
  },
  sounding_boil: {
    seconds: 6.4,
    gain: 0.35,
    caption: 'The chimney boils over.',
    carry: 34,
    rate: 22050,
    voice: () => {
      const random = noise(4139);
      const [ground, roar, hiss] = [ring(44, 26), ring(150, 110), ring(1500, 1300)];
      const glass = crumbs(4140, 0.6, 60, 2.6);
      let slow = 0;
      return (t, dt) => {
        const work = random();
        slow += (work - slow) * 0.12;
        const jet = min(1, t / 0.18) * min(1, Math.max(0, 6.3 - t) / 1.9);
        const burst = hit(t, 0, 0.32);
        const flutter = 0.8 + 0.2 * sin(TAU * 7.3 * t + 3 * sin(t * 2));
        return (
          (jet * flutter + burst) *
            (ground(slow, dt) * 16 + roar(work, dt) * 2.4 + hiss(work, dt) * 0.7) +
          glass(t, dt) * 0.28 * jet
        );
      };
    },
  },
  sounding_scald: {
    seconds: 1.3,
    gain: 0.3,
    caption: 'Boiling water hits the suit.',
    vary: 0.08,
    voice: () => {
      const random = noise(4153);
      const [blow, hiss] = [ring(110, 80), ring(2700, 2200)];
      return (t, dt) => {
        const work = random();
        const fade = min(1, (1.3 - t) / 0.3);
        return (
          fade * (blow(work, dt) * hit(t, 0, 0.13) * 9 + hiss(work, dt) * hit(t, 0.02, 0.4) * 1.1)
        );
      };
    },
  },
  sounding_sand: {
    seconds: 1.5,
    gain: 0.26,
    caption: 'Sand pours over the helmet.',
    vary: 0.14,
    voice: () => {
      const random = noise(4159);
      const [shell, grain] = [ring(620, 420), ring(3600, 2800)];
      const fall = crumbs(4160, 0.04, 900, 0.5);
      return (t, dt) => {
        const work = random();
        const pour = span(t, 1.5, 0.12, 0.7);
        return pour * (shell(work, dt) * 1.4 + grain(work, dt) * 1.2) + fall(t, dt) * 0.4 * pour;
      };
    },
  },
  // Breaking the surface with somewhere to breathe on the other side of it.
  sounding_gasp: {
    seconds: 1.9,
    gain: 0.24,
    caption: 'You break the surface, and there is air.',
    vary: 0.05,
    voice: () => {
      const random = noise(4177);
      const [splash, mouth, chest] = [ring(900, 700), ring(1450, 500), ring(420, 260)];
      const drip = partials([
        [1180, 0.16, 0.05, 1.05],
        [1420, 0.12, 0.05, 1.32],
        [990, 0.1, 0.06, 1.55],
      ]);
      return (t, dt) => {
        const work = random();
        const breath = t > 0.2 && t < 1.05 ? sin((PI * (t - 0.2)) / 0.85) ** 1.5 : 0;
        return (
          splash(work, dt) * hit(t, 0, 0.09) * 2.4 +
          breath * (mouth(work, dt) * 1.3 + chest(work, dt) * 0.9) +
          drip(t) * min(1, (1.9 - t) / 0.2)
        );
      };
    },
  },
  sounding_bladder: {
    seconds: 1.8,
    gain: 0.25,
    caption: 'A bladder empties into your mask.',
    vary: 0.07,
    voice: () => {
      const random = noise(4201);
      const [skin, air] = [ring(210, 90), ring(1100, 600)];
      const knock = ring(560, 60);
      return (t, dt) => {
        const work = random();
        const draw = sin(PI * min(1, t / 1.5)) ** 0.8;
        const flap = 0.65 + 0.35 * sin(TAU * (26 - 9 * t) * t);
        return (
          draw * (skin(work, dt) * 2.6 * flap + air(work, dt) * 0.8) * min(1, (1.8 - t) / 0.3) +
          knock(t > 1 && Math.abs(random()) < 18 * dt ? 1 : 0, dt) * 14 * min(1, (1.8 - t) / 0.3)
        );
      };
    },
  },
};

/** What the water and the rock do in the rooms under the trench. */
export const soundingDangerSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map(
  Object.entries(all).map(([name, sound]) => [audioCueId(name), sound]),
);
