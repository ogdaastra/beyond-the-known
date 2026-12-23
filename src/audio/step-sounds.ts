import { audioCueId, type AudioCueId } from '../contracts';
import { TAU, crumbs, hit, noise, ring, type FieldSound } from './field-sounds';

/** What a boot can meet. */
export type Surface =
  'stone' | 'grit' | 'sand' | 'wet' | 'shallows' | 'deck' | 'plate' | 'rung' | 'hold';

/** Enough of each that a walk is never the same sample twice running. */
export const TAKES = 4;

interface Boot {
  readonly seconds: number;
  readonly gain: number;
  readonly voice: (take: number) => (t: number, dt: number) => number;
}

/** A heel, the roll of the foot, then the toe. No two takes put them down at the same moment. */
const gait = (take: number) => ({
  toe: 0.075 + 0.014 * ((take * 7) % 4),
  lean: 0.62 + 0.11 * ((take * 5) % 4),
});

const boots: Record<Surface, Boot> = {
  /** Bare rock: a short, dry knock with a little of the sole in it. */
  stone: {
    seconds: 0.26,
    gain: 0.085,
    voice: (take) => {
      const random = noise(811 + take);
      const { toe, lean } = gait(take);
      const heel = ring(164 + take * 9, 95);
      const sole = ring(690 + take * 46, 420);
      const grain = crumbs(821 + take, 0.03, 120, 0.05);
      return (t, dt) => {
        const work = random();
        const down = hit(t, 0, 0.011) + lean * 0.7 * hit(t, toe, 0.013);
        return heel(work * down, dt) * 13 + sole(work * down, dt) * 3.2 + grain(t, dt) * 0.22;
      };
    },
  },
  /** Loose, broken ground: the same boot, with the stones moving under it. */
  grit: {
    seconds: 0.34,
    gain: 0.1,
    voice: (take) => {
      const random = noise(831 + take);
      const { toe, lean } = gait(take);
      const heel = ring(142 + take * 7, 110);
      const crunch = ring(1650 + take * 130, 1500);
      const grains = crumbs(841 + take, 0, 420, 0.09);
      const late = crumbs(851 + take, toe, 330, 0.07);
      return (t, dt) => {
        const work = random();
        const press = hit(t, 0, 0.045) + lean * hit(t, toe, 0.055);
        const broken = Math.abs(random()) < 0.35 ? 1 : 0.2;
        return (
          heel(work * hit(t, 0, 0.014), dt) * 9 +
          crunch(work * press * broken, dt) * 2.1 +
          (grains(t, dt) + lean * late(t, dt)) * 0.7
        );
      };
    },
  },
  /** Dry sand gives, then slides. There is no knock in it at all. */
  sand: {
    seconds: 0.36,
    gain: 0.085,
    voice: (take) => {
      const random = noise(861 + take);
      const { toe, lean } = gait(take);
      const slide = ring(2300 + take * 160, 2300);
      const give = ring(310 + take * 14, 300);
      return (t, dt) => {
        const work = random();
        const sink = Math.min(1, t / 0.02) * hit(t, 0.02, 0.055);
        const push = t < toe ? 0 : Math.min(1, (t - toe) / 0.03) * hit(t, toe + 0.03, 0.06);
        const grit = 0.5 + 0.5 * Math.abs(random());
        return (
          slide(work * (sink + lean * push) * grit, dt) * 2 +
          give(work * (sink + 0.5 * lean * push), dt) * 2.6
        );
      };
    },
  },
  /** Rock and sand the tide has just left: a flat slap, and suction as the boot comes away. */
  wet: {
    seconds: 0.36,
    gain: 0.09,
    voice: (take) => {
      const random = noise(871 + take);
      const { toe, lean } = gait(take);
      const slap = ring(480 + take * 30, 380);
      const film = ring(2900 + take * 140, 1900);
      const pull = ring(760 + take * 40, 130);
      return (t, dt) => {
        const work = random();
        const off = toe + 0.09;
        const kiss = t < off ? 0 : Math.sin(Math.min(1, (t - off) / 0.07) * Math.PI) ** 2;
        return (
          slap(work * (hit(t, 0, 0.014) + lean * 0.6 * hit(t, toe, 0.014)), dt) * 4.5 +
          film(work * hit(t, 0.004, 0.03), dt) * 1.5 +
          pull(work * kiss, dt) * 1.7
        );
      };
    },
  },
  /** Walking through water: a push, a wake, and drops falling back into it. */
  shallows: {
    seconds: 0.7,
    gain: 0.12,
    voice: (take) => {
      const random = noise(881 + take);
      const low = ring(260 + take * 22, 240);
      const high = ring(1500 + take * 120, 1500);
      const drops = crumbs(891 + take, 0.14, 60, 0.18);
      let phase = 0;
      return (t, dt) => {
        const work = random();
        const push = Math.sin(Math.min(1, t / 0.3) * Math.PI) ** 1.4;
        const wake = t < 0.16 ? 0 : hit(t, 0.16, 0.16);
        // One bubble let go under the boot, rising in pitch as it closes.
        phase += TAU * (300 + take * 34 + 620 * Math.max(0, t - 0.2)) * dt;
        const bubble = Math.sin(phase) * hit(t, 0.2, 0.05);
        return (
          low(work * push, dt) * 3.4 +
          high(work * (0.45 * push + 0.7 * wake), dt) * 1.7 +
          bubble * 0.22 +
          drops(t, dt) * 0.3
        );
      };
    },
  },
  /** A habitat floor: rubber matting over a panel, with a small room under it. */
  deck: {
    seconds: 0.28,
    gain: 0.08,
    voice: (take) => {
      const random = noise(901 + take);
      const { toe, lean } = gait(take);
      const panel = ring(104 + take * 5, 34);
      const mat = ring(560 + take * 24, 460);
      return (t, dt) => {
        const work = random();
        const down = hit(t, 0, 0.012) + lean * 0.5 * hit(t, toe, 0.014);
        return panel(work * down, dt) * 21 + mat(work * down, dt) * 2.6;
      };
    },
  },
  /** Bare metal: a ramp, a hull, a step. It rings, and goes on ringing a little. */
  plate: {
    seconds: 0.5,
    gain: 0.08,
    voice: (take) => {
      const random = noise(911 + take);
      const { toe, lean } = gait(take);
      const body = ring(218 + take * 11, 20);
      const edge = ring(612 + take * 27, 17);
      const click = ring(2150 + take * 90, 400);
      return (t, dt) => {
        const work = random();
        const down = hit(t, 0, 0.007) + lean * 0.55 * hit(t, toe, 0.008);
        return (
          body(work * down, dt) * 22 + edge(work * down, dt) * 10 + click(work * down, dt) * 3.4
        );
      };
    },
  },
  /** A hand and a boot on a ladder. */
  rung: {
    seconds: 0.42,
    gain: 0.075,
    voice: (take) => {
      const random = noise(921 + take);
      const bar = ring(388 + take * 24, 15);
      const rail = ring(1010 + take * 38, 24);
      const grip = ring(1500, 1500);
      return (t, dt) => {
        const work = random();
        const strike = hit(t, 0.03, 0.006) + 0.6 * hit(t, 0.17, 0.007);
        const squeeze = Math.sin(Math.min(1, t / 0.12) * Math.PI) ** 2;
        return (
          bar(work * strike, dt) * 20 + rail(work * strike, dt) * 7 + grip(work * squeeze, dt) * 0.6
        );
      };
    },
  },
  /** A glove finding a hold in rock, and dust coming away from it. */
  hold: {
    seconds: 0.55,
    gain: 0.09,
    voice: (take) => {
      const random = noise(931 + take);
      const scrape = ring(1120 + take * 90, 900);
      const palm = ring(230 + take * 16, 150);
      const dust = crumbs(941 + take, 0.12, 190, 0.16);
      return (t, dt) => {
        const work = random();
        const drag = Math.sin(Math.min(1, t / 0.26) * Math.PI) ** 1.6;
        const rough = 0.45 + 0.55 * Math.abs(random());
        return (
          palm(work * hit(t, 0, 0.016), dt) * 9 +
          scrape(work * drag * rough, dt) * 1.7 +
          dust(t, dt) * 0.55
        );
      };
    },
  },
};

const surfaces = Object.keys(boots) as Surface[];

/** One take of one surface. Any whole number will do for `take`. */
export function stepCue(surface: Surface, take: number): AudioCueId {
  return audioCueId(`step_${surface}_${String((Math.abs(take) % TAKES) + 1)}`);
}

/** Coming down: the ground first, then the knees and the kit. */
const landing = (seed: number, pitch: number, weight: number, seconds: number): FieldSound => ({
  seconds,
  gain: 0.1 + 0.16 * weight,
  vary: 0.09,
  voice: () => {
    const random = noise(seed);
    const ground = ring(pitch, 46);
    const body = ring(pitch * 2.3, 120);
    const kit = ring(1750, 900);
    const straps = crumbs(seed + 1, 0.05, 150, 0.1 + 0.12 * weight);
    return (t, dt) => {
      const work = random();
      const down = hit(t, 0, 0.016 + 0.014 * weight) + 0.5 * hit(t, 0.06, 0.02);
      return (
        ground(work * down, dt) * 26 +
        body(work * down, dt) * 6 +
        kit(work * hit(t, 0.05, 0.05), dt) * 0.9 * weight +
        straps(t, dt) * 0.4 * weight
      );
    };
  },
});

/** Cloth and webbing moving together, as they do at the start of anything sudden. */
const rustle: FieldSound = {
  seconds: 0.34,
  gain: 0.05,
  vary: 0.18,
  voice: () => {
    const random = noise(951);
    const cloth = ring(1500, 1600);
    const web = ring(3400, 1500);
    return (t, dt) => {
      const work = random();
      const move =
        Math.sin(Math.min(1, t / 0.16) * Math.PI) ** 2 +
        0.6 * Math.sin(Math.min(1, Math.max(0, t - 0.14) / 0.18) * Math.PI) ** 2;
      return cloth(work * move, dt) * 1.7 + web(work * move, dt) * 0.6;
    };
  },
};

const stroke = (seed: number, pitch: number, surface: boolean): FieldSound => ({
  seconds: surface ? 0.95 : 1.15,
  gain: surface ? 0.13 : 0.1,
  vary: 0.13,
  voice: () => {
    const random = noise(seed);
    const pull = ring(pitch, pitch * 0.9);
    const wash = ring(pitch * 4.6, pitch * 4);
    const drops = crumbs(seed + 1, 0.42, surface ? 70 : 0, 0.2);
    return (t, dt) => {
      const work = random();
      const span = surface ? 0.7 : 0.95;
      const sweep = Math.sin(Math.min(1, t / span) * Math.PI) ** 1.8;
      const flutter = 0.72 + 0.28 * Math.sin(TAU * 13 * t + 3 * Math.sin(TAU * 4 * t));
      return (
        pull(work * sweep * flutter, dt) * 2.8 +
        wash(work * sweep ** 2, dt) * (surface ? 1.1 : 0.3) +
        drops(t, dt) * 0.35
      );
    };
  },
});

/** Water coming off a suit all at once. */
const runOff: FieldSound = {
  seconds: 1.8,
  gain: 0.13,
  vary: 0.08,
  voice: () => {
    const random = noise(971);
    const sheet = ring(1900, 1900);
    const low = ring(520, 420);
    const drops = crumbs(972, 0.25, 160, 0.5);
    return (t, dt) => {
      const work = random();
      const pour = Math.min(1, t / 0.05) * hit(t, 0.05, 0.32);
      return sheet(work * pour, dt) * 1.7 + low(work * pour, dt) * 1.5 + drops(t, dt) * 0.8;
    };
  },
};

/** One drop from a cuff. Each is a few milliseconds of rising pitch. */
const drip = (pitch: number): FieldSound => ({
  seconds: 0.16,
  gain: 0.06,
  vary: 0.3,
  voice: () => {
    let phase = 0;
    return (t, dt) => {
      phase += TAU * pitch * (1 + 5 * t) * dt;
      return Math.sin(phase) * hit(t, 0, 0.018) + 0.3 * Math.sin(phase * 0.5) * hit(t, 0.03, 0.02);
    };
  },
});

/** Everything the explorer's own movement makes. None of it is captioned: it only says "walking". */
export const stepSounds: ReadonlyMap<AudioCueId, FieldSound> = new Map<AudioCueId, FieldSound>([
  ...surfaces.flatMap((surface) =>
    Array.from({ length: TAKES }, (_, take): [AudioCueId, FieldSound] => {
      const { seconds, gain, voice } = boots[surface];
      return [stepCue(surface, take), { seconds, gain, vary: 0.07, voice: () => voice(take) }];
    }),
  ),
  [audioCueId('land_soft'), landing(955, 96, 0.25, 0.4)],
  [audioCueId('land_hard'), landing(961, 62, 1, 0.75)],
  [audioCueId('suit_rustle'), rustle],
  [audioCueId('stroke_surface'), stroke(963, 250, true)],
  [audioCueId('stroke_under'), stroke(967, 150, false)],
  [audioCueId('suit_run_off'), runOff],
  [audioCueId('suit_drip_1'), drip(1150)],
  [audioCueId('suit_drip_2'), drip(1720)],
]);
