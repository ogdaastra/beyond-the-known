import { sanctuary, tape, whiskey } from './archives';
import type { Layer } from './source';

type Span = Layer['at'];
type How = Omit<Layer, 'from' | 'at'>;

/** An animal, or a thing, that can be asked for a stretch of its recording. */
const speaker =
  (from: Layer['from'], usual: How = {}) =>
  (at: Span, how: How = {}): Layer => ({ from, at, ...usual, ...how });

const cat = (name: string) => tape('SSE_Library_ANIMALS', `CAT WILD/ANMLWcat_${name}_CS_USC`);
const wild = (name: string) => tape('SSE_Library_ANIMALS', `WILD/ANMLWild_${name}_CS_USC`);
const horses = (name: string) => tape('SSE_Library_ANIMALS', `HORSE/ANMLHors_${name}_CS_USC`);
const gold = (name: string) => tape('GOLD_TAPE_12_Animals', `G12-${name}`);
const fall = (name: string) => tape('GOLD_TAPE_24_Body_Falls', `G24-${name}`);
const creak = (name: string) => tape('Red_Library_Creaks', `R${name}`);

// Whales.
/** Growls that are nearly roars, one cry that holds its note for four seconds, and pulses. */
export const humpback = speaker(sanctuary('HI05_01_humpbackwhalesong_20190101T105712Z'), {
  above: 55,
});
/** Very clean moans, high and low. */
export const singer = speaker(sanctuary('HI01_01_humpbackwhalesong_20190216T045823Z'), {
  above: 60,
});
export const upsweep = speaker(sanctuary('SB03_09_humpackwhale_20200430T014300Z'), { above: 90 });
/** Alone in a great deal of water. */
export const distant = speaker(sanctuary('MB02_02_humpbackwhale_20190419T040541Z'), { above: 90 });
export const duet = speaker(sanctuary('CI02_05_humpbackwhalesong_20201014T134727Z'), { above: 90 });
export const orca = speaker(sanctuary('OC03_02_killerwhale_20191128T091339Z'), { above: 300 });
export const buzz = speaker(sanctuary('CI01_05_odontocetewhistlesandbuzzes_20200731T002552Z'), {
  above: 900,
});
export const spouts = speaker(tape('Red_Library_Water_1', 'R23-13-Whales in Water'), { above: 70 });

/** Another one that holds its note, for twice as long. */
export const steady = speaker(sanctuary('HI03_01_humpbackwhaleanddolphin_20190118T024552Z'), {
  above: 300,
});

// Fish.
export const rockfish = speaker(sanctuary('MB02_04_bocaccio_20200320T101052Z'), { above: 80 });
export const grouper = speaker(sanctuary('FK01_01_blackgrouper_20190120T115740Z'), { above: 45 });

// Big cats, and whatever else roars.
export const lion = speaker(cat('Two lions roaring; medium distance'), { above: 70 });
export const shortRoar = speaker(cat('Short lion roars'), { above: 60 });
export const snarl = speaker(cat('Lion growl & snarl'), { above: 70 });
export const lioness = speaker(cat('Lion snarls & roars 2'), { above: 70 });
export const alligator = speaker(gold('01-Alligator Growl'), { above: 45 });
export const bear = speaker(tape('Red_Library_Animals_Misc', 'R19-13-Bear Roaring'), { above: 70 });
export const elephant = speaker(gold('18-Elephant Roars'), { above: 60 });
export const trumpet = speaker(gold('17-Elephant Trumpeting'), { above: 150 });
export const snort = speaker(tape('Red_Library_Animals_Misc', 'R01-33-Elephant Snort'), {
  above: 120,
});
export const camel = speaker(gold('05-Camel Grunt'), { above: 100 });
export const camels = speaker(wild('Camel moaning in distance'), { above: 120 });
export const cattle = speaker(gold('16-Cows Mooing'), { above: 90 });
export const horse = speaker(horses('Classic horse whinny'), { above: 100 });
export const ape = speaker(
  tape('SSE_Library_ANIMALS', 'PRIMATE/ANMLPrim_Chimpanzee Loud screams_CS_USC'),
  { above: 200 },
);
export const rattlesnake = speaker(gold('26-Rattlesnake Rattle'), { above: 200 });
export const throatBird = speaker(gold('04-Bird Throat Thumping'), { above: 70 });
export const seal = speaker(
  tape('SSE_Library_ANIMALS', 'AQUATIC/ANMLAqua_Seal call and flipper claps_CS_USC'),
  { above: 120 },
);

/** Of a human being. Slowed down, it could be anybody's. */
export const heartbeat = speaker(
  tape('SSE_Library_HUMAN', 'HEARTBEAT/HMNHart_Human heartbeat_CS_USC'),
  { above: 40 },
);

// Weight, and what gives way under it.
export const dirt = speaker(fall('02-Body Fall on Dirt'), { above: 50 });
export const splinters = speaker(creak('27-16-Wood Splinters and Creaks'), { above: 120 });
export const ship = speaker(creak('28-03-Large Wood Ship Creaking'), { above: 60 });
export const gate = speaker(creak('29-47-Giant Door Creaks and Rattles'), { above: 60 });
export const rubble = speaker(
  tape('SSE_Library_DIRT_SAND', 'MOVEMENT/DIRTMvmt_Falling rock & dirt debris_CS_USC'),
  { above: 60 },
);
/** Blows with a pick on the rock of a tunnel, none of them too loud for the tape. */
const strikes = [
  [tape('Red_Library_Tools', 'R28-57-Dig Tunnel with Pick and Shovel'), 11.017],
  [tape('Red_Library_Tools', 'R28-57-Dig Tunnel with Pick and Shovel'), 39.467],
  [tape('Red_Library_Tools', 'R28-57-Dig Tunnel with Pick and Shovel'), 33.608],
  [tape('Red_Library_Tools', 'R29-01-Dig Tunnel with Pick and Shovel'), 10.073],
] as const;
/** What comes down after each of them. */
const settles = [5.96, 10.76, 19.98, 0.7] as const;
/** Stone on stone, `seconds` of it. All but the shortest let go of a little rubble. */
export function stone(which: 1 | 2 | 3 | 4, seconds: number, how: How = {}): readonly Layer[] {
  const [from, start] = strikes[which - 1] ?? strikes[0];
  const { after = 0, speed = 1, level = 1 } = how;
  const hit = speaker(from, { above: 160, fade: [0.002, seconds * 0.8] });
  if (seconds < 0.3) return [hit([start, start + seconds], how)];
  const [pace] = typeof speed === 'number' ? [speed] : speed;
  const settle = settles[which - 1] ?? settles[0];
  return [
    hit([start, start + seconds], how),
    rubble([settle, settle + seconds], {
      ...{ above: 160, below: 3200, ...how },
      after: after + 0.03 / pace,
      level: level * 0.45,
      fade: [0.01, seconds * 0.8],
    }),
  ];
}

export const goose = speaker(
  tape('SSE_Library_BIRDS', 'MISC/BIRDMisc-WINGS_Goose wing flaps indoors; or indoor fight_CS_USC'),
  { above: 90 },
);
export const songbird = speaker(
  tape('SSE_Library_BIRDS', 'MISC/BIRDMisc-WINGS_Birds lightly flying and chirping_CS_USC'),
  { above: 150 },
);
export const digging = speaker(
  tape('SSE_Library_DIRT_SAND', 'MISC/DIRTMisc_Digging with shovel; poking ground_CS_USC'),
  { above: 120 },
);
export const bats = speaker(gold('02-Bats Chirping'), { above: 1200 });
export const elephants = speaker(wild('Elephant running by in dirt'), { above: 50 });
export const pigs = speaker(tape('Red_Library_Animals_Farm', 'R01-56-Pig Snorts and Squeals'), {
  above: 120,
});
export const gibbon = speaker(gold('23-Gibbons Hooting'), { above: 250 });

/** Small enough for a pocket, and it never stops talking. */
export const tinyMonkey = speaker(tape('Red_Library_Animals_Misc', 'R02-02-Small Monkey'), {
  above: 700,
});
export const meow = speaker(gold('36-Cat Meows'), { above: 300 });
export const whimper = speaker(tape('Red_Library_Animals_Dogs', 'R01-13-Dog Whimpering'), {
  above: 250,
});
export const purr = speaker(whiskey, { above: 60 });

export const pop = speaker(sanctuary('PM05_01_damselfish_20191001T040002Z'), { above: 200 });
export const midshipman = speaker(
  sanctuary('FK02_01_atlanticmidshipmanandsnappingshrimp_20190313T073628Z'),
  { above: 90 },
);
export const clicks = speaker(sanctuary('CI04_05_odontoceteclicks_20200813T052604Z'), {
  above: 300,
});
export const steam = speaker(tape('GOLD_TAPE_39_Miscellaneous', 'G39-23-Steam Hiss'), {
  above: 90,
});
export const boiling = speaker(tape('Red_Library_Water_2', 'R23-30-Water Bubbling'), {
  above: 120,
});
export const trough = speaker(tape('Red_Library_Animals_Farm', 'R24-07-Pigs with Cart at Trough'), {
  above: 150,
});
export const drinking = speaker(
  tape('Red_Library_Water_1', 'R01-18-Animal Drinks Dripping Water Close Up'),
  { above: 200 },
);
export const batWings = speaker(gold('03-Bats flying'), { above: 200 });
export const monkey = speaker(gold('22-Monkey Squeals'), { above: 250 });
export const tropics = speaker(
  tape('SSE_Library_BIRDS', 'TROPICAL/BIRDTrop_Screaming tropical birds_CS_USC'),
  { above: 500 },
);
export const eagle = speaker(
  tape('SSE_Library_BIRDS', 'BIRD OF PREY/BIRDPrey_Eagle squawks & calls_CS_USC'),
  { above: 500 },
);
/** One raven that has had enough of somebody, for most of a minute. */
export const raven = speaker(tape('SSE_Library_BIRDS', 'MISC/BIRDMisc_Raven scolding_CS_USC'), {
  above: 350,
});
export const cockatoo = speaker(
  tape('SSE_Library_BIRDS', 'TROPICAL/BIRDTrop_Cockatoo screeches_CS_USC'),
  { above: 400 },
);
export const oldDoor = speaker(creak('17-09-Wood Creak and Buzz'), { above: 150 });
export const bigDoor = speaker(creak('26-05-Very Large Door Creaks'), { above: 120 });
export const crickets = speaker(tape('Red_Library_Animals_Misc', 'R01-49-Crisp Crickets'), {
  above: 1000,
});
export const frog = speaker(tape('Red_Library_Animals_Misc', 'R01-47-Frog Ribbets'), {
  above: 900,
});
export const hooves = speaker(horses('Horse trots in stable; movement in background'), {
  above: 400,
});
