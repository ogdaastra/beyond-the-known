import { hertzOf, LEAD, players, SPARE, type Player } from '../../src/audio/recorded/music';
import { faded, paced } from './blend';
import { decode, fetched, loudness, RATE } from './pcm';
import type { Source } from './source';
import { heights } from './sung';

const { abs, cos, exp, floor, max, min, PI, round, sin, sqrt } = Math;

type From = Omit<Source, 'cuts'>;
type Name = keyof typeof players;

/** The two libraries of real instruments that Versilian Studios recorded and gave away. */
const shelves = {
  VCSL: '7f9e4b50cf48d03092cbcb8091c77bc67cd81409',
  'VSCO-2-CE': '52ceb8232052f43e60090dbdccc6eff7d0252ac2',
} as const;
const versilian = (shelf: keyof typeof shelves, path: string): From => ({
  page: `https://github.com/sgossner/${shelf}`,
  file: `https://github.com/sgossner/${shelf}.git#${shelves[shelf]}:${path}`,
  author: 'Versilian Studios',
  licence: 'CC0',
});

const letters = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
/** As the libraries call it. Most of them count octaves from one lower than usual. */
const called = (note: number, lower = 1) =>
  `${letters[note % 12] ?? 'C'}${String(floor(note / 12) - 1 - lower)}`;

const strings = (path: string) => versilian('VSCO-2-CE', `Strings/${path}`);
const brass = (path: string) => versilian('VSCO-2-CE', `Brass/${path}`);
const skins = (path: string) =>
  versilian('VSCO-2-CE', `VSCO 1 Percussion/drums/other/ethnic/giant/${path}.wav`);
const pipes = 'Aerophones/Edge-blown Aerophones/Pipe Organ/Quiet';
const struck = 'Idiophones/Struck Idiophones';

/** Which recording each note comes from. */
const sources: Readonly<Record<Name, (note: number, take: number) => From>> = {
  basses: (note) => strings(`Solo Contrabass/SusNV/BKCtbss_SusNV_${called(note)}_v3_rr1.wav`),
  cellos: (note) => strings(`Cello Section/susvib/susvib_${called(note)}_v1_1.wav`),
  violas: (note) => strings(`Viola Section/susvib/ViolaEns_susvib_${called(note)}_v2_1.wav`),
  violins: (note) => strings(`Violin Section/susVib/VlnEns_susVib_${called(note)}_v1.wav`),
  fiddle: (note) => strings(`Solo Violin/Arco Vib/LLVln_ArcoVib_${called(note, 0)}_p.wav`),
  flute: (note) =>
    versilian('VSCO-2-CE', `Woodwinds/Flute/susNV/LDFlute_susNV_${called(note)}_v1_1.wav`),
  organ: (note) => versilian('VCSL', `${pipes}/NT5_Man3Quiet_${called(note)}_rr1.wav`),
  glass: (note) => {
    // Chimes are metal tubes. Under the lowest of them are bars with a soft mallet, and over the
    // highest are small bars with a hard one.
    if (note < 60) {
      const bar = note < 50 ? 57 : 60;
      return versilian(
        'VCSL',
        `${struck}/Vibraphone/Soft Mallets/Vibes_soft_${called(bar)}_v2_rr1_Main.wav`,
      );
    }
    if (note > 96) return versilian('VCSL', `${struck}/Glockenspiel/glock_medium_G6_01.wav`);
    return versilian('VCSL', `${struck}/Hand Chimes/sus_${called(note)}_r01_main.wav`);
  },
  shaking: (note) => strings(`Violin Section/Trem/VlnEns_Trem_${called(note)}_v2.wav`),
  bassbow: (note, take) =>
    strings(`Solo Contrabass/Spic/BKCtbss_Spic_${called(note)}_v3_rr${String(take + 1)}.wav`),
  cellobow: (note, take) =>
    strings(`Cello Section/spic/spic_${called(note)}_v2_RR${String(take + 1)}.wav`),
  tubas: (note) => brass(`Tuba/sus/Tuba3_sus_${called(note)}_v3_rr1_Mid.wav`),
  trombones: (note) => brass(`Tenor Trombone/sus/tenortbn_sus_${called(note)}_v3_1.wav`),
  horns: (note) => brass(`F Horn/sus/MOHorn_sus_${called(note)}_v3_1.wav`),
  drum: (hard) =>
    versilian(
      'VCSL',
      `Membranophones/Struck Membranophones/Bass Drum 1/BDrumNew_hit_v${['3', '5', '7'][hard] ?? '3'}_rr1_Sum.wav`,
    ),
  sticks: (hard) => skins(`sticks/EthnicLargeSticks_hit_${['mp_1', 'f_2', 'fff_1'][hard] ?? ''}`),
  palms: (hard) => skins(`hand/EthnicLargeHand_hit_${['mp_4', 'ff_1'][hard] ?? ''}`),
};
/** The four wine glasses, by the notes that they are nearest to. */
const goblets = [
  [75, 'glass1_D#4_Fast_1_main'],
  [78, 'glass2_F#4_Fast_1_Main'],
  [82, 'glass3_A#4_Fast_1_Main'],
  [86, 'glass4_D5_Fast_1_Main'],
] as const;

/** Drums have no note, and are left as they are. */
const beaten: readonly Name[] = ['drum', 'sticks', 'palms'];
/** Seconds of each that are kept, where it isn't held. */
const lengths: Partial<Readonly<Record<Name, number>>> = {
  ...{ glass: 6, bassbow: 1.1, cellobow: 1.1, tubas: 4.4, trombones: 4.6, horns: 4.6 },
  ...{ drum: 3, sticks: 1.4, palms: 1.1 },
};

/** Seconds that go round in a held note, and over which its end runs into its start. */
const ROUND = 5;
const LAP = 0.9;

const middle = (values: Float32Array) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;

/** From the moment that it begins, as high as it says it is. */
function tuned(from: From, own: number, wanted: number): Float32Array {
  const [raw = new Float32Array()] = decode(fetched(from.file), { to: 11 });
  const top = raw.reduce((most, value) => max(most, abs(value)), 0);
  const first = raw.findIndex((value) => abs(value) > 0.04 * top);
  const whole = raw.subarray(max(0, first - round(0.012 * RATE)));
  // It is looked at once it has settled.
  const settled = whole.subarray(round(0.25 * RATE), round(2.2 * RATE));
  const measured = middle(heights(Float32Array.from(settled), own));
  const speed = wanted / measured;
  if (abs(Math.log2(measured / own)) > 0.06)
    throw new Error(`${from.file} is not at ${own.toFixed(1)} but at ${measured.toFixed(1)} Hz`);
  return paced(whole, speed);
}

/** Bows and breath are never even. Louder and softer stretches of a second or so are brought together. */
function even(samples: Float32Array, from: number, to: number): Float32Array {
  const hop = round(0.05 * RATE);
  const levels: number[] = [];
  for (let i = 0; i < samples.length; i += hop) {
    let sum = 1e-12;
    for (let k = max(0, i - 5 * hop); k < min(samples.length, i + 5 * hop); k += 2)
      sum += (samples[k] ?? 0) ** 2;
    levels.push(sqrt(sum));
  }
  const kept = levels.slice(floor(from / hop), floor(to / hop));
  const mean = kept.reduce((sum, value) => sum + value, 0) / max(1, kept.length);
  return samples.map((value, i) => {
    const at = i / hop;
    const n = floor(at);
    const here = (levels[n] ?? mean) + ((levels[n + 1] ?? mean) - (levels[n] ?? mean)) * (at - n);
    // The way in is left as it was played.
    const share = 0.85 * min(1, i / (0.8 * RATE));
    return value * min(4, mean / here) ** share;
  });
}

/** A note that can go on for ever: the way in, a stretch that goes round, and a little of it again. */
function held(note: Float32Array): Float32Array {
  const [lead, lap, spare] = [LEAD * RATE, LAP * RATE, SPARE * RATE].map(round) as [
    number,
    number,
    number,
  ];
  // The last second is the bow leaving the string.
  const most = min(round(ROUND * RATE), note.length - lead - round(1.1 * RATE));
  if (most < 2.4 * RATE) throw new Error('Too short to hold');
  const samples = even(note, lead, lead + most);
  // Where the wave is at the same point of itself, so that a single string does not cancel out.
  let [length, like] = [most, -1];
  for (let cut = 0; cut < RATE / 25; cut += 1) {
    let [both, a, b] = [0, 1e-9, 1e-9];
    for (let i = 0; i < lap; i += 5) {
      const [x, y] = [samples[lead - lap + i] ?? 0, samples[lead + most - cut - lap + i] ?? 0];
      both += x * y;
      a += x * x;
      b += y * y;
    }
    const found = both / sqrt(a * b);
    if (found > like) [length, like] = [most - cut, found];
  }
  const out = samples.slice(0, lead + length + spare);
  for (let i = 0; i < lap; i++) {
    const turn = (i / lap) * (PI / 2);
    const [on, off] = [sin(turn), cos(turn)];
    const level = 1 / sqrt(1 + 2 * on * off * max(0, like));
    const at = lead + length - lap + i;
    out[at] = level * (on * (samples[lead - lap + i] ?? 0) + off * (samples[at] ?? 0));
  }
  for (let i = 0; i < spare; i++) out[lead + length + i] = samples[lead + i] ?? 0;
  return out;
}

/** A wine glass under a wet finger, which is let go of as soon as it sings. */
function sung(note: number): { from: From; samples: Float32Array } {
  const [own, name] = goblets.reduce((best, one) =>
    abs(one[0] - note) < abs(best[0] - note) ? one : best,
  );
  const from = versilian(
    'VCSL',
    `Idiophones/Friction Idiophones/Wine Glasses/Sustains/Fast/${name}.wav`,
  );
  const all = tuned(from, hertzOf(own), hertzOf(note));
  const start = round((2.5 * RATE * hertzOf(own)) / hertzOf(note));
  const samples = all.slice(start, start + 6 * RATE);
  return {
    from,
    samples: samples.map((value, i) => {
      const t = i / RATE;
      return value * min(1, t / 0.22) ** 2 * exp(-t / 1.5);
    }),
  };
}

const ownNote = (name: Name, note: number) => {
  if (name !== 'glass') return note;
  if (note < 60) return note < 50 ? 57 : 60;
  return note > 96 ? 103 : note;
};

/** One recording as the game wants it. */
function made(
  name: Name,
  note: number,
  take: number,
): { from: readonly From[]; samples: Float32Array } {
  const from = sources[name](note, take);
  const player: Player = players[name];
  if (beaten.includes(name)) {
    const [raw = new Float32Array()] = decode(fetched(from.file), { to: lengths[name] ?? 2 });
    return { from: [from], samples: faded(raw, [0.0005, 0.25]) };
  }
  const played = tuned(from, hertzOf(ownNote(name, note)), hertzOf(note));
  if (player.holds) return { from: [from], samples: held(played) };
  const short = faded(played.slice(0, round((lengths[name] ?? 2) * RATE)), [0.002, 0.3]);
  if (name !== 'glass' || note > 100) return { from: [from], samples: short };
  const ring = sung(note);
  const [hard, soft] = [loudness([short]), loudness([ring.samples])];
  const samples = new Float32Array(max(short.length, ring.samples.length));
  // High up the glass is thin and shrill, and low down it is hardly a glass any more.
  const share = 0.5 * min(1, max(0.25, 1 - abs(note - 78) / 30));
  for (let i = 0; i < samples.length; i++)
    samples[i] = (short[i] ?? 0) / hard + (share * (ring.samples[i] ?? 0)) / soft;
  return { from: [from, ring.from], samples: faded(samples, [0.001, 0.5]) };
}

/** Everything that the music is played on. With `only`, just one of the instruments is made. */
export function band(
  only?: string,
): Map<string, { sides: Float32Array[]; from: readonly From[] }[]> {
  const all = new Map<string, { sides: Float32Array[]; from: readonly From[] }[]>();
  for (const name of Object.keys(players) as Name[]) {
    const { notes, takes = 1 }: Player = players[name];
    all.set(
      name,
      notes.flatMap((note) =>
        Array.from({ length: takes }, (_, take) => {
          if (only && only !== name) {
            const ring = name === 'glass' && note <= 100;
            const from = sources[name](note, take);
            return { sides: [], from: ring ? [from, from] : [from] };
          }
          const { from, samples } = made(name, note, take);
          return { sides: [samples], from };
        }),
      ),
    );
  }
  return all;
}
