import type { Blend, Cut, Layer, Source } from './source';
import { usc } from './source';

/** Where archive.org keeps each of these boxes of tape. */
const shelves = {
  GOLD_TAPE_19_20_Bells_Buzzers:
    'https://ia601606.us.archive.org/19/items/GOLD_TAPE_19_20_Bells_Buzzers',
  GOLD_TAPE_31_Doors: 'https://ia601602.us.archive.org/25/items/GOLD_TAPE_31_Doors',
  GOLD_TAPE_32_Electricity: 'https://ia903100.us.archive.org/21/items/GOLD_TAPE_32_Electricity',
  GOLD_TAPE_39_Miscellaneous: 'https://ia601600.us.archive.org/10/items/GOLD_TAPE_39_Miscellaneous',
  GOLD_TAPE_40_Motors: 'https://ia601603.us.archive.org/31/items/GOLD_TAPE_40_Motors',
  GOLD_TAPE_45_Submarine_Effects:
    'https://ia600408.us.archive.org/12/items/GOLD_TAPE_45_Submarine_Effects',
  GOLD_TAPE_53_54_Water: 'https://ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water',
  Red_Library_Air_Industry: 'https://ia601600.us.archive.org/6/items/Red_Library_Air_Industry',
  Red_Library_Bells_Horns_Whistles:
    'https://ia600404.us.archive.org/6/items/Red_Library_Bells_Horns_Whistles',
  Red_Library_Communications: 'https://ia600905.us.archive.org/3/items/Red_Library_Communications',
  Red_Library_Creaks: 'https://ia601609.us.archive.org/22/items/Red_Library_Creaks',
  Red_Library_Fire: 'https://ia601609.us.archive.org/8/items/Red_Library_Fire',
  Red_Library_Foley_Props_1: 'https://ia601603.us.archive.org/32/items/Red_Library_Foley_Props_1',
  Red_Library_Foley_Props_2: 'https://ia601502.us.archive.org/0/items/Red_Library_Foley_Props_2',
  Red_Library_Foley_Props_3: 'https://ia601609.us.archive.org/22/items/Red_Library_Foley_Props_3',
  Red_Library_Foley_Props_4: 'https://ia601601.us.archive.org/21/items/Red_Library_Foley_Props_4',
  Red_Library_Foley_Props_5: 'https://ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
  Red_Library_Impacts: 'https://ia600400.us.archive.org/14/items/Red_Library_Impacts',
  Red_Library_Machines_1: 'https://ia601609.us.archive.org/21/items/Red_Library_Machines_1',
  Red_Library_Machines_2: 'https://ia600804.us.archive.org/33/items/Red_Library_Machines_2',
  Red_Library_Metal: 'https://ia600101.us.archive.org/35/items/Red_Library_Metal',
  'Red_Library_Sci-Fi': 'https://ia601609.us.archive.org/33/items/Red_Library_Sci-Fi',
  Red_Library_Tools: 'https://ia601605.us.archive.org/2/items/Red_Library_Tools',
  Red_Library_Water_1: 'https://ia601600.us.archive.org/12/items/Red_Library_Water_1',
  Red_Library_Water_2: 'https://ia600800.us.archive.org/16/items/Red_Library_Water_2',
  SSE_Library_AIR: 'https://ia601600.us.archive.org/35/items/SSE_Library_AIR',
  SSE_Library_BELLS: 'https://ia600709.us.archive.org/23/items/SSE_Library_BELLS',
  SSE_Library_BOATS: 'https://ia601405.us.archive.org/31/items/SSE_Library_BOATS',
  SSE_Library_DIRT_SAND: 'https://ia601603.us.archive.org/26/items/SSE_Library_DIRT_SAND',
  SSE_Library_ELECTRICITY: 'https://ia601601.us.archive.org/9/items/SSE_Library_ELECTRICITY',
  SSE_Library_FOOTSTEPS: 'https://ia903200.us.archive.org/10/items/SSE_Library_FOOTSTEPS',
  SSE_Library_HORNS: 'https://ia601605.us.archive.org/30/items/SSE_Library_HORNS',
  SSE_Library_MACHINES: 'https://ia601607.us.archive.org/22/items/SSE_Library_MACHINES',
  SSE_Library_MECHANICAL: 'https://ia600103.us.archive.org/21/items/SSE_Library_MECHANICAL',
  SSE_Library_METAL: 'https://ia600408.us.archive.org/10/items/SSE_Library_METAL',
  SSE_Library_TOOLS: 'https://ia601606.us.archive.org/0/items/SSE_Library_TOOLS',
  SSE_Library_VEHICLES: 'https://ia601607.us.archive.org/30/items/SSE_Library_VEHICLES',
} as const;

/** A tape of the film school's sound archive, which was given away whole. */
const from = (shelf: keyof typeof shelves, tape: string, cuts: readonly Cut[]): Source => ({
  page: `https://archive.org/details/${shelf}`,
  file: `${shelves[shelf]}/${encodeURIComponent(tape)}.flac`,
  author: 'USC Cinematic Arts sound archive, preserved by Craig Smith',
  licence: 'CC0',
  cuts,
});

/** Everything that is made or handled: tools, doors, rooms, machines, vehicles and old mechanisms. */
export const tools: readonly Source[] = [
  from('GOLD_TAPE_19_20_Bells_Buzzers', 'G19-09-Ding-dong Doorbell', [
    { name: 'low', at: [[5.74, 8]], fade: [0.003, 0.6] },
    { name: 'doorbell', at: [[13, 15.9]], fade: [0.003, 0.9] },
  ]),
  from('GOLD_TAPE_19_20_Bells_Buzzers', 'G19-10-Calm Signal Chime', [
    { name: 'bench-done', at: [[13.96, 15.4]], fade: [0.003, 0.8] },
    { name: 'plate-done', at: [[8.58, 10.5]], fade: [0.003, 1] },
  ]),
  from('GOLD_TAPE_19_20_Bells_Buzzers', 'G20-36-Short Buzz', [
    { name: 'denied', at: [[1.42, 1.86]], fade: [0.004, 0.05] },
    { name: 'buzz-twice', at: [[2.38, 4.02]], fade: [0.01, 0.05] },
    { name: 'buzz-low', at: [[2.38, 3.1]], fade: [0.01, 0.15] },
  ]),
  // The camera: its shutter, a bulb that burns out in a flash, the film wound on, and the prints.
  from('SSE_Library_MECHANICAL', 'CLICK/MECHClik_Metal clicks; several takes_CS_USC', [
    {
      name: 'shutter-snap',
      at: [
        [6.47, 6.7],
        [10.47, 10.68],
        [19.48, 19.72],
      ],
      fade: [0.003, 0.06],
    },
    {
      name: 'print-pin',
      at: [
        [8.16, 8.36],
        [4.35, 4.58],
      ],
      fade: [0.003, 0.06],
    },
  ]),
  from('GOLD_TAPE_39_Miscellaneous', 'G39-17-Flashbulb', [
    {
      name: 'flashbulb',
      at: [
        [6.99, 7.85],
        [8.84, 9.68],
        [12.77, 13.62],
      ],
      fade: [0.003, 0.25],
    },
  ]),
  from('Red_Library_Tools', 'R18-01-Large Ratchet Turn and Spin', [
    {
      name: 'film-wind',
      at: [
        [0.12, 1.05],
        [5.19, 6.1],
        [5.98, 6.92],
      ],
      above: 300,
      fade: [0.004, 0.06],
    },
  ]),
  from('Red_Library_Communications', 'R17-47-Typewriter and Paper', [
    {
      name: 'print-paper',
      at: [
        [0.79, 1.6],
        [9.2, 9.95],
        [10.15, 10.98],
      ],
      above: 200,
      fade: [0.02, 0.2],
    },
  ]),
  // Hot, and hurt. Neither of them is like anything else that warns.
  from('GOLD_TAPE_39_Miscellaneous', 'G39-24-Steam Hiss', [
    { name: 'warn-heat', at: [[6, 7.7]], above: 250, below: 3600, fade: [0.06, 1.1] },
  ]),
  from('SSE_Library_MACHINES', 'MEDICAL/MACHMed_EKG heart rate of 120 BPM_CS_USC', [
    { name: 'warn-body', at: [[0.03, 1.6]], below: 2600, fade: [0.02, 0.12] },
  ]),
  from('GOLD_TAPE_31_Doors', 'G31-03-Huge Metal Door', [
    { name: 'huge-door', at: [[13.6, 19.9]], fade: [0.01, 0.9] },
  ]),
  from('GOLD_TAPE_31_Doors', 'G31-14-Car Door', [
    { name: 'car-shut', at: [[11.5, 12.35]], fade: [0.003, 0.2] },
  ]),
  from('GOLD_TAPE_31_Doors', 'G31-20-Sliding Metal Door', [
    {
      name: 'sliding-door',
      at: [
        [15.7, 17.65],
        [28.25, 30.3],
        [37.75, 39.5],
      ],
      fade: [0.01, 0.25],
    },
    { name: 'shutter', at: [[43.75, 46.3]], fade: [0.02, 0.2] },
  ]),
  from('GOLD_TAPE_31_Doors', 'G31-22-Two Metal Doors', [
    {
      name: 'steel-doors',
      at: [
        [4.8, 6.9],
        [10.85, 12.9],
      ],
      fade: [0.003, 0.5],
    },
    { name: 'clamps', at: [[32.65, 35.5]], fade: [0.02, 0.5] },
  ]),
  from('GOLD_TAPE_31_Doors', 'G31-42-Metal Door with Slam', [
    { name: 'door-slam', at: [[6.45, 8.6]], fade: [0.01, 0.4] },
  ]),
  from('GOLD_TAPE_31_Doors', 'G31-44-Car Door Opening Twice', [
    { name: 'car-latch', at: [[8.12, 9]], fade: [0.003, 0.2] },
    { name: 'car-shut-soft', at: [[10.55, 11.05]], fade: [0.003, 0.1] },
  ]),
  from('GOLD_TAPE_31_Doors', 'G31-45-Very Heavy Metal Sliding Door', [
    { name: 'heavy-door', at: [[19.7, 22.2]], fade: [0.05, 0.5] },
  ]),
  from('GOLD_TAPE_32_Electricity', 'G32-13-Elevator Stopping and Starting', [
    { name: 'lift-start', at: [[4.1, 6]], fade: [0.01, 0.4] },
    {
      name: 'lift-run',
      at: [
        [5.8, 8.6],
        [13.2, 16],
        [20.6, 23.4],
      ],
      fade: [0.4, 0.4],
    },
    { name: 'lift-stop', at: [[8.9, 10.4]], fade: [0.15, 0.1] },
  ]),
  from('GOLD_TAPE_39_Miscellaneous', 'G39-12-Noisy Water Pump', [
    { name: 'drain', at: [[9, 11.2]], fade: [0.05, 0.6] },
  ]),
  from('GOLD_TAPE_40_Motors', 'G40-05-Electric Motor with Hiss', [
    { name: 'motor-strider', at: [[8, 18]], loop: 1 },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-02-Short Bursts Sub Alarms', [
    { name: 'ascent', at: [[0.05, 1.75]], fade: [0.03, 0.12] },
    { name: 'depth-alarm', at: [[5.42, 6.05]], fade: [0.02, 0.06] },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-07-Close Sonar Blips', [
    { name: 'pulse-near', at: [[5.66, 6.7]], above: 300, fade: [0.01, 0.4] },
    { name: 'pulse-deep', at: [[8.18, 9]], above: 300, fade: [0.01, 0.35] },
    { name: 'survey', at: [[10.68, 12]], above: 300, fade: [0.01, 0.5] },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-16-Submarine Compressor Motor', [
    { name: 'motor-atlas', at: [[6, 17]], loop: 1 },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-18-Submarine Motor Stop', [
    { name: 'motor-fails', at: [[9.5, 10.75]], fade: [0.1, 0.15] },
    { name: 'engine-stop', at: [[4.4, 11.2]], fade: [0.8, 0.3] },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-20-Submarine Motor Underwater', [
    { name: 'motor-skimmer', at: [[6, 16]], loop: 1 },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-21-Submarine Interior General', [
    { name: 'craft', at: [[10, 25]], loop: 1.5 },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-22-Submarine Air Conditioner', [
    { name: 'room', at: [[10, 25]], loop: 1.5 },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-23-Submarine Motors Whine and Stop', [
    { name: 'motor-dies', at: [[12, 14.7]], fade: [0.2, 0.3] },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-24-Submarine Interior Engine Room', [
    { name: 'motor-horizon', at: [[30, 43]], loop: 1.5 },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-25-Submarine Battery Charger', [
    { name: 'battery', at: [[14.5, 23]], loop: 1 },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-26-Submarine Motor Start Up', [
    { name: 'motor-start', at: [[12.6, 14.9]], fade: [0.1, 0.6] },
    { name: 'engine-start', at: [[7, 14.9]], fade: [0.4, 1.2] },
  ]),
  from('GOLD_TAPE_45_Submarine_Effects', 'G45-30-Submarine Hatch Opening', [
    { name: 'hatch', at: [[2.45, 4.2]], fade: [0.003, 0.5] },
    { name: 'ship-hatch', at: [[5.62, 8.5]], fade: [0.01, 0.5] },
  ]),
  from('Red_Library_Fire', 'R09-68-Slightly Muffled Fire', [
    { name: 'hearth', at: [[2, 36]], above: 60, below: 3200, loop: 3 },
  ]),
  from('Red_Library_Water_2', 'R23-30-Water Bubbling', [
    { name: 'galley', at: [[9, 29]], above: 90, below: 1800, loop: 1.5 },
  ]),
  from('GOLD_TAPE_53_54_Water', 'G53-17-Water Trickle', [
    { name: 'planter', at: [[20, 32]], loop: 1 },
  ]),
  from('Red_Library_Air_Industry', 'R17-01-Pressurized Air', [
    { name: 'oxygen', at: [[5.95, 7.6]], fade: [0.05, 0.5] },
  ]),
  // The torch: a flame that burns evenly, and an arc in it.
  from('Red_Library_Air_Industry', 'R30-13-Lighting Gas Torch and Rising Hiss', [
    { name: 'torch-lights', at: [[35.3, 36.8]], above: 60, fade: [0.02, 0.7] },
  ]),
  from('Red_Library_Air_Industry', 'R30-16-Gas Flame Hisses and Sputters', [
    { name: 'torch', at: [[12.5, 26.5]], above: 70, below: 7000, loop: 1.5 },
  ]),
  from('SSE_Library_ELECTRICITY', 'ARC/ELECArc_Electrical arcing and sparking_CS_USC', [
    {
      name: 'torch-arc',
      at: [
        [7.05, 10.85],
        [21.75, 25.85],
      ],
      above: 90,
      below: 4200,
      loop: 0.5,
    },
  ]),
  from('Red_Library_Bells_Horns_Whistles', 'R04-40-Department Store Chimes', [
    { name: 'full', at: [[7.92, 8.9]], fade: [0.003, 0.5] },
    { name: 'lab-done', at: [[16.24, 18.2]], fade: [0.003, 1] },
    { name: 'bar', at: [[19.14, 22.3]], fade: [0.002, 0.6] },
  ]),
  from('Red_Library_Bells_Horns_Whistles', 'R04-62-Shop Bell', [
    { name: 'shop-bell', at: [[3.72, 5.6]], fade: [0.003, 0.9] },
  ]),
  from('Red_Library_Creaks', 'R26-05-Very Large Door Creaks', [
    {
      name: 'door-creak',
      at: [
        [0.95, 3],
        [13.4, 15.3],
        [20.95, 23],
      ],
      fade: [0.05, 0.2],
    },
  ]),
  from('Red_Library_Foley_Props_1', 'R10-52-Large Object Dragged on Ground', [
    {
      name: 'stone-held',
      at: [
        [3.95, 4.85],
        [6.35, 7.2],
        [8, 8.85],
      ],
      fade: [0.03, 0.12],
    },
    { name: 'stone-turn', at: [[3.95, 6.5]], fade: [0.1, 0.1] },
  ]),
  from('Red_Library_Foley_Props_1', 'R17-08-Bottles and Dishes', [
    {
      name: 'crystal',
      at: [
        [21.44, 22.25],
        [22.58, 23.35],
        [23.86, 24.62],
      ],
      fade: [0.003, 0.15],
    },
    { name: 'glass-tap', at: [[10.46, 10.98]] },
  ]),
  from('Red_Library_Foley_Props_1', 'R17-26-Canvas Bag', [
    {
      name: 'stow',
      at: [
        [1.03, 1.27],
        [13.27, 13.66],
        [14.4, 14.68],
      ],
    },
  ]),
  from('Red_Library_Foley_Props_2', 'R17-48-Paper Crumpling', [
    { name: 'wrapper', at: [[3.26, 4.6]], fade: [0.01, 0.2] },
  ]),
  from('Red_Library_Foley_Props_2', 'R18-06-Straw or Brush Rattles and Crackles', [
    { name: 'sprinkle', at: [[4.95, 6.4]], fade: [0.02, 0.2] },
  ]),
  from('Red_Library_Foley_Props_2', 'R18-13-Heavy Clothing Movement in Room', [
    { name: 'cloth-down', at: [[16.55, 18.15]], fade: [0.03, 0.3] },
  ]),
  from('Red_Library_Foley_Props_2', 'R18-29-Scrub with Brush and Water', [
    { name: 'brush', at: [[7.15, 8.7]], fade: [0.02, 0.2] },
  ]),
  from('Red_Library_Foley_Props_2', 'R19-36-Chopping with Knife', [
    {
      name: 'snip',
      at: [
        [0.63, 1.02],
        [2.86, 3.22],
        [5.88, 6.2],
      ],
    },
  ]),
  from('Red_Library_Foley_Props_3', 'R22-38-Crush Leaves and Twigs', [
    {
      name: 'plant',
      at: [
        [5.58, 6.2],
        [9.5, 10.1],
        [14.75, 15.3],
      ],
      fade: [0.01, 0.08],
    },
  ]),
  from('Red_Library_Foley_Props_3', 'R22-39-Big Ratchet in Large Room', [
    { name: 'capstan', at: [[1.18, 7]], fade: [0.02, 0.8] },
  ]),
  from('Red_Library_Foley_Props_3', 'R24-18-Tent or Tarp Whoosh', [
    { name: 'sail-fold', at: [[8.25, 9.35]], fade: [0.03, 0.1] },
  ]),
  from('Red_Library_Foley_Props_3', 'R26-10-Shaking Heavy Cloth', [
    { name: 'sail-open', at: [[7.72, 8.45]] },
  ]),
  from('Red_Library_Foley_Props_4', 'R04-38-Crackling and Crunching', [
    { name: 'crackle', at: [[0.28, 1.68]], fade: [0.01, 0.1] },
  ]),
  from('Red_Library_Foley_Props_4', 'R20-12-Paper Rips', [
    { name: 'tape-rip', at: [[9.8, 10.65]] },
  ]),
  from('Red_Library_Foley_Props_4', 'R21-39-Nut Shells Breaking', [
    {
      name: 'nutshell',
      at: [
        [14.7, 15.2],
        [15.74, 16.18],
        [21.45, 21.95],
      ],
    },
    { name: 'nutshell-open', at: [[7.7, 8.35]] },
  ]),
  from('Red_Library_Foley_Props_5', 'R27-32-Heavy Cloth Fluttering or Torch', [
    {
      name: 'sail-air',
      at: [
        [3.1, 5.4],
        [6.2, 8.5],
      ],
      fade: [0.4, 0.5],
    },
  ]),
  from('Red_Library_Foley_Props_5', 'R30-41-Pull Corks Out of Bottle', [
    { name: 'cork', at: [[1.84, 2.25]] },
  ]),
  from('Red_Library_Impacts', 'R19-29-Banging, Open and Close Large Metal Door', [
    { name: 'metal-door', at: [[0.38, 1.8]], fade: [0.003, 0.6] },
  ]),
  from('Red_Library_Machines_1', 'R11-43-Pumping Water from Basin', [
    { name: 'pump-hand', at: [[9, 11.4]], fade: [0.05, 0.25] },
  ]),
  from('Red_Library_Machines_1', 'R16-26-Water Pump', [
    { name: 'pump-electric', at: [[16.2, 18.55]], fade: [0.03, 0.25] },
  ]),
  from('Red_Library_Machines_2', 'R18-26-Open and Close Latches on Wooden Case', [
    {
      name: 'latch',
      at: [
        [3.52, 3.95],
        [8.98, 9.4],
        [10.72, 11.3],
        [12.6, 13.1],
      ],
    },
  ]),
  from('Red_Library_Machines_2', 'R19-49-Old Tape Recorder On and Off', [
    { name: 'recorder-on', at: [[6.62, 7.7]], fade: [0.003, 0.5] },
    { name: 'recorder-off', at: [[74.55, 75.4]], fade: [0.003, 0.4] },
  ]),
  from('Red_Library_Machines_2', 'R21-36-Vari-Speed Motor', [
    { name: 'fan-start', at: [[9.05, 11.3]], fade: [0.02, 0.6] },
  ]),
  from('Red_Library_Machines_2', 'R23-47-Zipper being Zipped', [
    { name: 'zip-open', at: [[0.3, 0.92]] },
    { name: 'zip-shut', at: [[1.85, 2.4]] },
  ]),
  from('Red_Library_Metal', 'R08-55-Metal Clanks', [
    {
      name: 'metal-held',
      at: [
        [4.15, 4.9],
        [6.15, 6.9],
        [7.85, 8.6],
      ],
      below: 5000,
      fade: [0.003, 0.1],
    },
    {
      name: 'tongs',
      at: [
        [0.97, 1.5],
        [2.48, 2.86],
        [3.02, 3.64],
      ],
    },
  ]),
  from('Red_Library_Metal', 'R16-30-Large Metal Squeak', [
    {
      name: 'squeak',
      at: [
        [0.28, 0.78],
        [1.08, 1.64],
        [3.55, 4.1],
      ],
      above: 150,
      fade: [0.01, 0.06],
    },
  ]),
  from('Red_Library_Sci-Fi', 'R21-41-Electric Light Hum', [
    { name: 'solar', at: [[10, 16]], loop: 0.5 },
  ]),
  from('Red_Library_Tools', 'R18-01-Large Ratchet Turn and Spin', [
    {
      name: 'ratchet',
      at: [
        [4.72, 5.2],
        [13.48, 13.95],
        [27, 27.5],
      ],
    },
    { name: 'ratchet-spin', at: [[13.48, 14.88]] },
  ]),
  from('Red_Library_Tools', 'R28-06-Cory Electric Knife Sharpener', [
    { name: 'grinder', at: [[5, 10.4]], loop: 0.4 },
  ]),
  // One stone against another. Two tapes, because the best of them has only two that stand alone.
  from('Red_Library_Tools', 'R28-57-Dig Tunnel with Pick and Shovel', [
    {
      name: 'stone-small',
      at: [
        [9.17, 9.72],
        [39.44, 39.95],
      ],
      above: 70,
      fade: [0.003, 0.15],
    },
  ]),
  from(
    'SSE_Library_FOOTSTEPS',
    'MISC/FEETMisc_Mountain climbing; much dirt debris & clothing_CS_USC',
    [
      {
        name: 'stone-small',
        at: [
          [27.23, 27.75],
          [51.26, 51.77],
        ],
        above: 70,
        fade: [0.003, 0.15],
      },
    ],
  ),
  from('Red_Library_Water_1', 'R13-57-Heavy Water Gurgles', [
    { name: 'vent-rumble', at: [[2.7, 4.5]], fade: [0.5, 0.4] },
    { name: 'thermal', at: [[0.4, 11]], loop: 1 },
  ]),
  from('Red_Library_Water_1', 'R17-57-Water Bottle Pouring', [
    {
      name: 'sip',
      at: [
        [6.6, 7.1],
        [8.33, 8.8],
        [22.5, 22.95],
      ],
      fade: [0.01, 0.08],
    },
  ]),
  from('Red_Library_Water_2', 'R23-30-Water Bubbling', [
    {
      name: 'seethe',
      at: [
        [20, 22.8],
        [44, 46.8],
      ],
      fade: [0.4, 0.6],
    },
    { name: 'tank', at: [[30, 41]], loop: 1 },
  ]),
  from('Red_Library_Water_2', 'R23-37-Water and Squeaky Faucet', [
    { name: 'leak', at: [[0.1, 2.5]], fade: [0.1, 0.3] },
  ]),
  from('Red_Library_Water_2', 'R29-25-Pouring Water into Bottles', [
    { name: 'pour', at: [[7, 8.9]], fade: [0.05, 0.3] },
  ]),
  from('SSE_Library_AIR', 'HISS/AIRHiss_Air nozzle spraying this way and that_CS_USC', [
    { name: 'hiss', at: [[5, 8.4]], fade: [0.15, 0.8] },
  ]),
  from('SSE_Library_BELLS', 'HANDBELL/BELLHand_Glass bell; medium size_CS_USC', [
    { name: 'journal', at: [[8.74, 10.1]], fade: [0.003, 0.7] },
  ]),
  from('SSE_Library_BELLS', 'MISC/BELLMisc-NAVY_Submarine signal bell_CS_USC', [
    { name: 'ship-bell', at: [[2.42, 3.95]], fade: [0.003, 0.6] },
  ]),
  from('SSE_Library_BOATS', 'MECHANISM/BOATMech_Anchor drops over side of boat_CS_USC', [
    { name: 'anchor', at: [[0.6, 6.6]], fade: [0.01, 1.2] },
  ]),
  from(
    'SSE_Library_BOATS',
    'SUBMARINE/BOATSub_Periscope up and down from inside submarine_CS_USC',
    [
      {
        name: 'servo',
        at: [
          [1.2, 1.85],
          [3, 3.65],
          [8.6, 9.25],
        ],
        fade: [0.06, 0.12],
      },
      { name: 'kneel', at: [[6.15, 8.9]], fade: [0.01, 0.4] },
    ],
  ),
  from('SSE_Library_BOATS', 'SUBMARINE/BOATSub_Sonar ping_CS_USC', [
    { name: 'sonar', at: [[0, 2.6]], fade: [0.003, 0.8] },
  ]),
  from(
    'SSE_Library_BOATS',
    'SUBMARINE/BOATSub_Submarine ballast tubes blowing out quickly;_CS_USC',
    [
      { name: 'air-blast', at: [[0.42, 2.3]], fade: [0.01, 0.6] },
      { name: 'ballast', at: [[0.42, 3.4]], below: 700, fade: [0.02, 0.8] },
      { name: 'air-long', at: [[2.2, 4.8]], fade: [0.01, 0.8] },
      { name: 'gas', at: [[4.4, 6.9]], fade: [0.01, 0.6] },
    ],
  ),
  from(
    'SSE_Library_BOATS',
    'SUBMARINE/BOATSub_Submarine ballast tubes blowing out explosively;_CS_USC',
    [
      { name: 'vent-burst', at: [[26.72, 28.9]], fade: [0.003, 0.5] },
      { name: 'vent-settle', at: [[32, 33.3]], fade: [0.15, 0.7] },
      { name: 'jets', at: [[13.9, 15.9]], fade: [0.003, 0.5] },
      { name: 'blow', at: [[1.1, 6.4]], fade: [0.003, 1.6] },
    ],
  ),
  from('SSE_Library_BOATS', 'SUBMARINE/BOATSub_Submarine ballast tubes blowing out_CS_USC', [
    { name: 'vent-long', at: [[3.6, 9.2]], fade: [0.1, 1.5] },
  ]),
  from('SSE_Library_BOATS', 'SUBMARINE/BOATSub_Submarine propeller under water_CS_USC', [
    { name: 'motor-manta', at: [[0.05, 4.95]], loop: 0.8 },
  ]),
  from('SSE_Library_DIRT_SAND', 'MISC/DIRTMisc_Digging with shovel; poking ground_CS_USC', [
    {
      name: 'grain',
      at: [
        [0.06, 0.66],
        [2.85, 3.35],
        [3.36, 3.9],
      ],
      fade: [0.02, 0.1],
    },
  ]),
  from('SSE_Library_ELECTRICITY', 'BUZZ & HUM/ELECBuzz_Tesla coil hum_CHS_USC', [
    { name: 'floodlight', at: [[5, 12]], loop: 0.6 },
  ]),
  from('SSE_Library_HORNS', 'AIR POWERED/HORNAir_Fog horn with echo_CS_USC', [
    { name: 'fog-horn', at: [[0.1, 9.2]], fade: [0.05, 1.5] },
    { name: 'horn-note', at: [[0.5, 3.42]], fade: [0.8, 1.3] },
  ]),
  from('SSE_Library_HORNS', 'AIR POWERED/HORNAir_Two tone fog horn_CS_USC', [
    { name: 'two-tone', at: [[0.03, 2.7]], fade: [0.02, 0.2] },
  ]),
  from('SSE_Library_MACHINES', 'CONSTRUCTION/MACHCnst_Power riveting on steel building_CS_USC', [
    { name: 'rivets', at: [[5.3, 11]], fade: [0.02, 1] },
  ]),
  from('SSE_Library_MACHINES', 'HVAC/MACHHvac_Loud exhaust fan in large interior space_CS_USC', [
    { name: 'turbine', at: [[1, 10.5]], loop: 1 },
  ]),
  from('SSE_Library_MACHINES', 'MEDICAL/MACHMed_EKG heart rate of 44 BPM_CS_USC', [
    { name: 'marker', at: [[0.04, 0.42]], fade: [0.003, 0.05] },
  ]),
  from('SSE_Library_MACHINES', 'MEDICAL/MACHMed_Iron lung runs steady_CS_USC', [
    { name: 'dock', at: [[0.1, 8.8]], loop: 0.5 },
  ]),
  from('SSE_Library_MACHINES', 'MEDICAL/MACHMed_Operating room ventilation machine; Good_CS_USC', [
    { name: 'fabricator', at: [[0.6, 12.6]], loop: 0.8 },
  ]),
  from('SSE_Library_MECHANICAL', 'CLICK/MECHClik_Metal clicks; several takes_CS_USC', [
    {
      name: 'click',
      at: [
        [6.45, 6.68],
        [10.45, 10.66],
        [12.65, 12.85],
        [15.76, 16.05],
      ],
    },
    { name: 'click-double', at: [[19.45, 19.75]] },
  ]),
  from(
    'SSE_Library_MECHANICAL',
    'LOCK/MECHLock_Lock opens; could be door; gun or other small_CS_USC',
    [
      { name: 'fit', at: [[5.52, 6.1]] },
      { name: 'cell', at: [[2.1, 2.9]] },
      { name: 'cell-out', at: [[11.2, 11.66]], fade: [0.003, 0.08] },
      { name: 'breaker', at: [[7.33, 7.95]], fade: [0.003, 0.1] },
    ],
  ),
  from(
    'SSE_Library_MECHANICAL',
    'SWITCH/MECHSwtch_Footsteps; turning off several light switches_CS_USC',
    [
      {
        name: 'light-switch',
        at: [
          [2.23, 2.55],
          [3.03, 3.38],
          [4.39, 4.68],
        ],
      },
    ],
  ),
  from(
    'SSE_Library_METAL',
    'CRASH & DEBRIS/METLCrsh_Heavy metal objets crashing on stone floor;_CS_USC',
    [{ name: 'weights', at: [[0, 5.4]], fade: [0.003, 0.4] }],
  ),
  from('SSE_Library_METAL', 'CRASH & DEBRIS/METLCrsh_Large hard metal crash; optical_CS_USC', [
    { name: 'part-free', at: [[0.02, 1.1]], fade: [0.003, 0.15] },
  ]),
  from('SSE_Library_METAL', 'FRICTION/METLFric_Sliding metal scrapes_CS_USC', [
    { name: 'claw', at: [[10.8, 11.7]], fade: [0.02, 0.15] },
  ]),
  from('SSE_Library_METAL', 'IMPACT/METLImpt_Metal barrel being hit with wooden hammer;_CS_USC', [
    {
      name: 'barrel',
      at: [
        [0.11, 1.35],
        [2.65, 4],
        [4.1, 5.35],
        [6.78, 8.1],
      ],
      fade: [0.003, 0.4],
    },
  ]),
  from(
    'SSE_Library_METAL',
    'MISC/METLMisc-CAR CRUSHER_Car body crushed by machine; leaks and moans_CS_USC',
    [{ name: 'crusher', at: [[4.9, 7.7]], fade: [0.01, 0.6] }],
  ),
  from(
    'SSE_Library_METAL',
    'MOVEMENT/METLMvmt-GIRDERS_Steel girders wrench and tear; creaking metal_CS_USC',
    [
      {
        name: 'girders',
        at: [
          [9.98, 13],
          [32, 35.2],
          [48.4, 51.6],
        ],
        fade: [0.1, 0.7],
      },
    ],
  ),
  from(
    'SSE_Library_MACHINES',
    'APPLIANCE/MACHAppl_Garbage disposal grinding hard objects_CS_USC',
    // The waste of a kitchen, with something hard in it: as near as anything comes to rock in a screw.
    [{ name: 'motor-drill', at: [[14.4, 23]], above: 55, below: 6500, loop: 1, hits: 0.6 }],
  ),
  from('SSE_Library_TOOLS', 'POWER/TOOLPowr_Dentist drill or Dremel tool_CS_USC', [
    {
      name: 'dremel',
      at: [
        [6.6, 7.85],
        [8.6, 9.85],
        [10.2, 11.45],
      ],
      fade: [0.15, 0.2],
    },
  ]),
  from(
    'SSE_Library_VEHICLES',
    'CONSTRUCTION/VEHCnst_Construction crane lifts large object_CS_USC',
    [{ name: 'crane-start', at: [[4.35, 6.5]], fade: [0.02, 0.5] }],
  ),
  from('SSE_Library_VEHICLES', 'DOOR/VEHDoor_Car door movement_CS_USC', [
    { name: 'car-open', at: [[8.28, 9.1]] },
  ]),
  from('SSE_Library_VEHICLES', 'MISC/VEHMisc_Car gear shift lever_CS_USC', [
    {
      name: 'gear',
      at: [
        [0.25, 1.15],
        [5.4, 6.3],
        [9.37, 10.25],
      ],
    },
  ]),
];

const { cuts: _whirr, ...whirr } = from(
  'Red_Library_Tools',
  'R18-20-Small Electric Tool Buzzing',
  [],
);
const { cuts: _ticks, ...ticks } = from(
  'Red_Library_Machines_1',
  'R11-44-Radiation Geiger Counter',
  [],
);

const { cuts: _winding, ...winding } = from(
  'Red_Library_Machines_2',
  'R21-36-Vari-Speed Motor',
  [],
);
const { cuts: _submerged, ...submerged } = from(
  'GOLD_TAPE_45_Submarine_Effects',
  'G45-20-Submarine Motor Underwater',
  [],
);

const { cuts: _grinding, ...grinding } = from(
  'SSE_Library_MACHINES',
  'APPLIANCE/MACHAppl_Garbage disposal grinding hard objects_CS_USC',
  [],
);

/** What a machine nobody has built yet sounds like, out of ones that somebody has. */
const gurgles = usc(
  'ia601600.us.archive.org/12/items/Red_Library_Water_1',
  'R13-57-Heavy Water Gurgles',
  [],
);
const bathtub = usc(
  'ia601600.us.archive.org/12/items/Red_Library_Water_1',
  'R23-23-Water in Bathtub',
  [],
);
const mud = usc(
  'ia601608.us.archive.org/13/items/Red_Library_Footsteps_4',
  'R25-21-Muddy Footsteps with Bridle Rattles',
  [],
);
const boots = usc(
  'ia601602.us.archive.org/1/items/Red_Library_Footsteps_1',
  'R10-09-Heavy Boots on Wooden Floor',
  [],
);
const struggle = usc(
  'ia601603.us.archive.org/32/items/Red_Library_Foley_Props_1',
  'R09-55-Struggle in Dirt',
  [],
);

/** A handful of mud and dead insects comes off a cold bit. */
const pulled = (
  suck: readonly [number, number],
  crumbs: readonly [number, number],
  speed: number,
): readonly Layer[] => [
  { from: mud, at: suck, speed, above: 120, below: 5200, fade: [0.03, 0.12] },
  {
    ...{ from: struggle, at: crumbs, after: 0.18, level: 0.4 },
    ...{ above: 900, below: 7000, fade: [0.05, 0.3] },
  },
];

export const machines: readonly Blend[] = [
  {
    // The rock has hold of the bit. The motor is dragged down to nothing and something knocks.
    name: 'drill-bind',
    takes: [
      [
        { from: grinding, at: [16, 17.1], speed: [1, 0.45], above: 55, fade: [0.02, 0.3] },
        { from: boots, at: [2.72, 3.04], after: 0.55, below: 1400, fade: [0.004, 0.12] },
      ],
    ],
  },
  {
    // It has choked: slower and slower through something wet, and then not at all.
    name: 'drill-jam',
    takes: [
      [
        { from: grinding, at: [18, 20], speed: [0.9, 0.3], above: 50, fade: [0.03, 0.7] },
        { from: mud, at: [16.812, 17.4], speed: 0.6, after: 0.9, above: 90, fade: [0.05, 0.3] },
        { from: boots, at: [7.29, 7.7], after: 1.9, below: 1100, fade: [0.004, 0.16] },
      ],
    ],
  },
  {
    name: 'drill-scrape',
    takes: [
      pulled([16.78, 17.2], [2.89, 3.4], 0.82),
      pulled([21.6, 22], [3.22, 3.7], 0.9),
      pulled([23.68, 24.15], [4.46, 4.95], 0.78),
    ],
  },
  {
    // A small room empties through its floor. It slops about, the note climbs as less is left, and
    // the last of it is sucked down with air in it.
    name: 'water-out',
    takes: [
      [
        { from: gurgles, at: [2.5, 5], speed: [0.8, 1.35], fade: [0.25, 0.5] },
        { from: bathtub, at: [11.4, 13.5], above: 160, fade: [0.2, 0.7], level: 0.6 },
        {
          from: gurgles,
          at: [9.4, 11],
          speed: [1.2, 1.9],
          after: 1.85,
          fade: [0.06, 0.5],
          level: 0.75,
        },
      ],
    ],
  },
  {
    // The scanner's collar winds up while its counter ticks. A scan takes a second.
    name: 'scanner',
    takes: [
      [
        { from: whirr, at: [0.3, 2.3], speed: [1.3, 2], above: 400, fade: [0.03, 0.06] },
        { from: ticks, at: [2.6, 4], speed: 1.15, above: 500, fade: [0.01, 0.06], level: 0.8 },
      ],
    ],
  },
  {
    // The motors of the skimmer without power: a real motor that is let run down, over the skimmer's own.
    name: 'skimmer-dies',
    takes: [
      [
        { from: winding, at: [20.6, 23.5], speed: [1.7, 0.9], below: 3200, fade: [0.03, 0.9] },
        { from: submerged, at: [6, 7.5], speed: [1.05, 0.3], fade: [0.03, 0.8], level: 0.8 },
      ],
    ],
  },
  {
    // And with it again: they wind up, overshoot a little, and settle.
    name: 'skimmer-wakes',
    takes: [
      [
        { from: winding, at: [9.14, 11.1], speed: [1, 1.7], below: 3200, fade: [0.01, 0.5] },
        { from: submerged, at: [8, 9.2], speed: [0.35, 1.25], fade: [0.1, 0.6], level: 0.8 },
      ],
    ],
  },
];
