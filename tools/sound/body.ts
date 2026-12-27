import { judy, usc, type Cut, type Source } from './source';

/** An empty stomach, through a telephone held against it. */
const stomach = (take: string, ...at: Cut['at']): Source =>
  judy(
    'ia600905.us.archive.org/6/items/Designers-Choice-Collection-Human',
    `HUMAN/MISC/HMNMisc-Samsung Galaxy Smartphone, CU_Stomach Growling ${take}`,
    [{ name: 'stomach', at, above: 60, below: 3000, fade: [0.06, 0.2] }],
  );

/** The explorer's own body, and the water round it. */
export const body: readonly Source[] = [
  usc(
    'ia601803.us.archive.org/29/items/Red_Library_Footsteps_2',
    'R10-50-Footsteps On Hard Stone',
    [
      {
        name: 'stone',
        at: [
          [0.112, 0.45],
          [0.828, 1.23],
          [1.516, 1.8],
          [2.896, 3.3],
          [4.288, 4.6],
          [5.024, 5.4],
          [7.52, 7.83],
          [8.908, 9.32],
          [13.08, 13.5],
          [13.804, 14.1],
        ],
        above: 60,
      },
    ],
  ),
  usc('ia601606.us.archive.org/0/items/Red_Library_Footsteps_3', 'R11-03-Walking on Gravel', [
    {
      name: 'grit',
      at: [
        [0.272, 0.784],
        [1.064, 1.52],
        [1.968, 2.47],
        [2.916, 3.38],
        [3.912, 4.21],
        [8.952, 9.46],
        [9.832, 10.31],
        [10.632, 11.05],
      ],
      above: 70,
    },
  ]),
  usc(
    'ia601608.us.archive.org/13/items/Red_Library_Footsteps_4',
    'R19-19-Slow Footsteps Deep Dirt',
    [
      {
        name: 'sand',
        at: [
          [0.852, 1.39],
          [1.5, 2.1],
          [2.608, 3.02],
          [3.696, 4.24],
          [4.844, 5.3],
          [5.84, 6.33],
          [7.004, 7.44],
          [10.016, 10.44],
        ],
        above: 60,
      },
    ],
  ),
  usc(
    'ia601608.us.archive.org/13/items/Red_Library_Footsteps_4',
    'R25-21-Muddy Footsteps with Bridle Rattles',
    [
      {
        name: 'wet',
        at: [
          [16.812, 17.08],
          [17.248, 17.55],
          [21.624, 21.9],
          [22.288, 22.75],
          [23.708, 24.1],
          [28.988, 29.46],
          [29.58, 30.02],
          [30.152, 30.58],
        ],
        below: 3000,
        above: 60,
      },
    ],
  ),
  usc('ia601803.us.archive.org/29/items/Red_Library_Footsteps_2', 'R10-31-Walking in Water', [
    {
      name: 'shallows',
      at: [
        [6.452, 6.98],
        [15.564, 16.45],
        [18.456, 18.98],
        [19.172, 19.72],
        [21.144, 21.75],
        [23.944, 24.45],
        [24.68, 25.2],
        [26.108, 26.63],
      ],
      above: 60,
      fade: [0.01, 0.12],
    },
  ]),
  usc(
    'ia601608.us.archive.org/13/items/Red_Library_Footsteps_4',
    'R30-17-Slow Hard Footsteps in Small Room',
    [
      {
        name: 'deck',
        at: [
          [3.304, 3.62],
          [4.396, 4.72],
          [5.332, 5.65],
          [6.492, 6.8],
          [7.556, 7.85],
          [8.62, 9],
          [9.62, 9.89],
          [10.628, 10.92],
        ],
      },
    ],
  ),
  usc(
    'ia601803.us.archive.org/29/items/Red_Library_Footsteps_2',
    'R10-56-Footsteps on Metal Staircase',
    [
      {
        name: 'plate',
        at: [
          [1.192, 1.65],
          [1.716, 2.19],
          [2.236, 2.69],
          [2.764, 3.16],
          [3.3, 3.75],
          [3.844, 4.32],
          [4.884, 5.27],
          [6.012, 6.53],
        ],
      },
    ],
  ),
  usc(
    'ia601608.us.archive.org/13/items/Red_Library_Footsteps_4',
    'R11-41-Walking Up Metal Stairs',
    [
      {
        name: 'rung',
        at: [
          [0.464, 0.92],
          [2.116, 2.5],
          [5.492, 5.86],
          [6.244, 6.69],
          [8.244, 8.7],
          [8.772, 9.21],
          [9.232, 9.71],
        ],
      },
    ],
  ),
  usc(
    'ia903200.us.archive.org/10/items/SSE_Library_FOOTSTEPS',
    'MISC/FEETMisc_Mountain climbing; much dirt debris & clothing_CS_USC',
    [
      {
        name: 'hold',
        at: [
          [12.224, 12.75],
          [13.42, 13.8],
          [17.496, 18.05],
          [28.908, 29.57],
          [30.404, 30.87],
          [31.136, 31.5],
          [39.448, 39.83],
          [46.116, 46.47],
        ],
        above: 120,
        fade: [0.01, 0.1],
      },
    ],
  ),
  usc(
    'ia601503.us.archive.org/30/items/GOLD_TAPE_24_Body_Falls',
    'G24-01-Warner Brothers Body Fall',
    [
      {
        name: 'land-soft',
        at: [
          [10.66, 11.2],
          [15.155, 15.72],
          [19.62, 20.22],
          [24.14, 24.7],
        ],
        above: 40,
      },
    ],
  ),
  usc('ia601503.us.archive.org/30/items/GOLD_TAPE_24_Body_Falls', 'G24-02-Body Fall on Dirt', [
    {
      name: 'land-hard',
      at: [
        [4.776, 5.7],
        [8.444, 9.32],
        [11.34, 12.2],
      ],
      above: 40,
    },
  ]),
  usc('ia601609.us.archive.org/22/items/Red_Library_Foley_Props_3', 'R26-10-Shaking Heavy Cloth', [
    {
      name: 'rustle',
      at: [
        [0.616, 0.9],
        [2.032, 2.4],
        [4.904, 5.2],
        [6.048, 6.36],
        [7.216, 7.62],
        [11.432, 11.84],
        [13.576, 13.94],
        [14.176, 14.54],
        [19.06, 19.38],
      ],
      fade: [0.01, 0.08],
    },
  ]),
  usc(
    'ia601601.us.archive.org/21/items/Red_Library_Foley_Props_4',
    'R26-20-Foley Saddle Leather and Chains',
    [
      {
        name: 'creak',
        at: [
          [2.3, 3.55],
          [3.9, 5],
          [6.6, 7.9],
          [8.65, 9.7],
          [16.8, 18],
          [21.25, 22.9],
        ],
        fade: [0.08, 0.35],
      },
    ],
  ),
  usc('ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water', 'G54-26-Person Swimming', [
    {
      name: 'stroke',
      at: [
        [6.62, 7.4],
        [8.92, 9.85],
        [15.24, 16.25],
        [18.188, 19],
        [19.912, 21],
        [22.14, 23.3],
        [35.344, 36],
      ],
      above: 90,
      below: 2200,
      fade: [0.03, 0.3],
    },
  ]),
  usc('ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water', 'G54-33-Swimming and Drips', [
    {
      name: 'stroke',
      at: [
        [3.972, 5.28],
        [6.116, 6.95],
        [10.68, 11.8],
      ],
      above: 90,
      below: 2200,
      fade: [0.03, 0.3],
    },
  ]),
  usc('ia600800.us.archive.org/16/items/Red_Library_Water_2', 'R23-24-Person Swimming', [
    {
      name: 'stroke-under',
      at: [
        [0.216, 1.3],
        [5.98, 7.12],
        [9.2, 10.4],
        [17.82, 18.74],
        [19.464, 20.65],
        [22.368, 23.27],
      ],
      above: 70,
      below: 600,
      fade: [0.14, 0.5],
    },
  ]),
  usc(
    'ia600800.us.archive.org/16/items/Red_Library_Water_2',
    'R27-11-Water Splash Into and Out of Tub.',
    [
      {
        name: 'run-off',
        at: [
          [21.15, 24.6],
          [8.96, 12.4],
        ],
        above: 90,
        below: 2200,
        fade: [0.02, 1.2],
      },
    ],
  ),
  usc('ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water', 'G53-16-Water Drip', [
    {
      name: 'drip',
      at: [
        [4.036, 4.26],
        [5.388, 5.78],
        [6.388, 6.83],
        [7.648, 8.1],
        [8.78, 9.22],
        [12.652, 12.91],
        [14.008, 14.45],
        [15.008, 15.49],
        [16.272, 16.75],
        [18.756, 19.2],
      ],
      above: 250,
    },
  ]),
  // Somebody comes up through the water, and it falls back.
  usc('ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water', 'G54-26-Person Swimming', [
    { name: 'surface', at: [[39.18, 40.1]], above: 45, below: 1300, fade: [0.02, 0.4] },
  ]),
  usc('ia600800.us.archive.org/16/items/Red_Library_Water_2', 'R23-25-Water Splash', [
    {
      name: 'surface',
      at: [
        [3.39, 4.35],
        [7.72, 8.75],
      ],
      above: 45,
      below: 1300,
      fade: [0.02, 0.4],
    },
  ]),
  usc(
    'ia601600.us.archive.org/10/items/GOLD_TAPE_39_Miscellaneous',
    'G39-02-Underwater Breathing',
    [
      {
        name: 'draw',
        at: [
          [3.72, 4.98],
          [6.33, 7.76],
          [9.11, 10.34],
          [11.69, 12.95],
          [14.35, 15.75],
          [17.1, 18.33],
        ],
        above: 90,
        fade: [0.03, 0.08],
      },
    ],
  ),
  usc('ia601604.us.archive.org/22/items/GOLD_TAPE_53_54_Water', 'G54-06-Bubbles and Splashes', [
    {
      name: 'bubbles',
      at: [
        [10, 11.6],
        [11.7, 13.3],
        [13.4, 15],
        [15.1, 16.7],
        [16.8, 18.4],
        [18.5, 20.1],
      ],
      above: 70,
      fade: [0.05, 0.7],
    },
    {
      name: 'bubbles-hard',
      at: [
        [1.4, 2.45],
        [3.6, 4.65],
        [6.6, 7.65],
        [24, 25.05],
        [26.9, 27.95],
      ],
      above: 70,
      fade: [0.02, 0.4],
    },
  ]),
  usc('ia601606.us.archive.org/31/items/Red_Library_Voices_Men_2', 'R19-16-Male Grunts', [
    {
      name: 'hup',
      at: [
        [0.36, 0.68],
        [3.5, 3.7],
        [4.46, 4.82],
        [7.16, 7.36],
        [9.14, 9.36],
      ],
      above: 110,
      below: 3600,
      fade: [0.008, 0.09],
    },
    {
      // The same, held in behind the mask.
      name: 'hup-mask',
      at: [
        [0.36, 0.68],
        [3.5, 3.7],
        [4.46, 4.82],
        [7.16, 7.36],
        [9.14, 9.36],
      ],
      above: 110,
      below: 800,
      fade: [0.008, 0.09],
    },
  ]),
  // A clam has their hand. All of it stays inside the mask.
  usc('ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1', 'R21-11-Man Screams', [
    {
      name: 'trap-scream',
      at: [
        [2.95, 3.97],
        [5.05, 6.1],
        [12, 12.95],
      ],
      above: 110,
      below: 2200,
      fade: [0.006, 0.16],
    },
  ]),
  usc(
    'ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1',
    'R21-14-Man Grunts and Struggles',
    [
      {
        name: 'trap-strain',
        at: [
          [25.45, 26.22],
          [18.96, 19.5],
        ],
        above: 110,
        below: 1400,
        fade: [0.02, 0.12],
      },
      {
        name: 'trap-grunt',
        at: [
          [1.7, 2.02],
          [31.85, 32.18],
          [34.55, 34.88],
        ],
        above: 110,
        below: 1400,
        fade: [0.008, 0.1],
      },
    ],
  ),
  usc('ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1', 'R15-33-Man Out of Breath', [
    {
      name: 'pant-out',
      at: [
        [2.24, 2.9],
        [3.53, 3.98],
        [4.88, 5.34],
        [6.03, 6.72],
        [7.52, 8.25],
      ],
      above: 90,
      fade: [0.02, 0.1],
    },
    {
      name: 'pant-in',
      at: [
        [1.78, 2.2],
        [2.88, 3.45],
        [5.36, 5.99],
        [6.78, 7.45],
      ],
      above: 90,
      fade: [0.04, 0.08],
    },
    {
      name: 'gasp',
      at: [
        [5.36, 6.75],
        [6.78, 8.3],
      ],
      above: 90,
      fade: [0.04, 0.15],
    },
  ]),
  usc(
    'ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1',
    'R15-52-Man Breathing In and Out',
    [
      {
        name: 'sigh',
        at: [
          [2.85, 3.8],
          [6.29, 7.27],
          [9.66, 10.76],
        ],
        above: 90,
        fade: [0.03, 0.2],
      },
    ],
  ),
  usc('ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1', 'R15-30-Man Breathing Heavily', [
    {
      name: 'shiver',
      at: [
        [19.15, 21.1],
        [21.9, 24.2],
      ],
      above: 90,
      fade: [0.05, 0.2],
    },
  ]),
  usc(
    'ia601900.us.archive.org/5/items/SSE_Library_HUMAN',
    'HEARTBEAT/HMNHart_Human heartbeat_CS_USC',
    [
      {
        name: 'pulse',
        at: [
          [0.8, 1.38],
          [1.46, 2.05],
          [2.11, 2.72],
          [2.79, 3.42],
          [3.48, 4.1],
        ],
        fade: [0.02, 0.1],
      },
    ],
  ),
  usc(
    'ia601607.us.archive.org/22/items/SSE_Library_MACHINES',
    'MEDICAL/MACHMed_Oxygen gas fed into mask or aqualung_CS_USC',
    [{ name: 'vent', at: [[6.7, 8.4]], fade: [0.03, 0.05] }],
  ),
  usc('ia601600.us.archive.org/6/items/Red_Library_Air_Industry', 'R17-01-Pressurized Air', [
    {
      name: 'bladder',
      at: [
        [4, 5.62],
        [8.8, 10.4],
      ],
      fade: [0.08, 0.3],
    },
  ]),
  usc(
    'ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
    'R27-41-Metal Gear Rattles on Army',
    [
      {
        name: 'rattle',
        at: [
          [4.556, 5.4],
          [9.076, 9.94],
        ],
        below: 2400,
      },
    ],
  ),
  usc(
    'ia903106.us.archive.org/33/items/Red_Library_Foley_Props_5',
    'R27-43-Metal Gear Rattles on Army',
    [{ name: 'rattle', at: [[4.296, 4.96]], below: 2400 }],
  ),
  usc(
    'ia601900.us.archive.org/5/items/SSE_Library_HUMAN',
    'HEARTBEAT/HMNHart_Human heartbeat; fast_CS_USC',
    [
      {
        // Each is one whole beat, and ends before the next begins.
        name: 'heart',
        at: [
          [0.53, 1.07],
          [1.09, 1.63],
          [1.64, 2.18],
          [2.19, 2.73],
          [2.75, 3.28],
          [3.29, 3.83],
          [3.85, 4.37],
          [4.38, 4.9],
        ],
        above: 32,
        fade: [0.012, 0.08],
      },
    ],
  ),
  // Played at half its speed for blood in the ears. Rushing water was tried, and it splashed.
  usc('ia600500.us.archive.org/18/items/GOLD_TAPE_55_56_Weather-Wind', 'G56-27-Storm Wind', [
    { name: 'flow-blood', at: [[24, 42]], above: 110, below: 620, loop: 3 },
  ]),
  usc('ia601600.us.archive.org/12/items/Red_Library_Water_1', 'R23-05-Water Running Underwater', [
    { name: 'flow-water', at: [[2, 14.4]], above: 60, loop: 2 },
  ]),
  usc(
    'ia601405.us.archive.org/31/items/SSE_Library_BOATS',
    'UNDERWATER/BOATUndwtr_Submarine prop churning; surf or rushing_CS_USC',
    [{ name: 'flow-hull', at: [[10, 26]], above: 30, loop: 2 }],
  ),
  usc('ia600500.us.archive.org/18/items/GOLD_TAPE_55_56_Weather-Wind', 'G55-13-Steady Wind', [
    { name: 'flow-wind', at: [[12, 26]], above: 40, loop: 2 },
  ]),
  usc(
    'ia600408.us.archive.org/12/items/GOLD_TAPE_45_Submarine_Effects',
    'G45-32-Submarine Big Interior',
    [{ name: 'flow-weight', at: [[46.2, 62.8]], below: 150, loop: 3 }],
  ),
  usc(
    'ia601606.us.archive.org/0/items/Red_Library_Footsteps_3',
    'R11-26-Walking on Various Surfaces',
    [{ name: 'way-home', at: [[0.69, 3.95]], above: 50, fade: [0.02, 1.5] }],
  ),
  usc(
    'ia600709.us.archive.org/23/items/SSE_Library_BELLS',
    'HANDBELL/BELLHand_Glass bell; medium size_CS_USC',
    [
      // Their own ears. What goes on inside a head cannot be recorded, so it is a glass bell.
      { name: 'ringing', at: [[8.95, 10.55]], tone: 2116, loop: 0.2 },
    ],
  ),
  usc('ia601600.us.archive.org/27/items/Red_Library_Voices_Men_1', 'R15-56-Man Groaning in Sleep', [
    {
      // Words that do not become words, held in behind the mask.
      name: 'daze',
      at: [
        [1.28, 2.5],
        [2.52, 4.02],
        [5.2, 7.45],
        [8.68, 10.7],
        [11.72, 13.85],
        [15.34, 16.12],
      ],
      above: 90,
      below: 1500,
      hiss: [7.95, 8.6],
      fade: [0.03, 0.2],
    },
  ]),
  // Coming round in a bunk: the frame under somebody who turns over or sits up, and what they push off.
  usc(
    'ia601502.us.archive.org/0/items/Red_Library_Foley_Props_2',
    'R21-40a-Bed or Chair Movement',
    [
      { name: 'bunk-turns', at: [[8.24, 10.42]], above: 70, fade: [0.15, 0.4] },
      {
        name: 'bunk-creaks',
        at: [
          [3.42, 5.32],
          [5.36, 7.6],
        ],
        above: 70,
        fade: [0.05, 0.4],
      },
    ],
  ),
  usc('ia601502.us.archive.org/0/items/Red_Library_Foley_Props_2', 'R21-42-Heavy Fabric Rustling', [
    {
      name: 'blanket',
      at: [
        [9.6, 11.4],
        [12.0, 13.7],
        [14.3, 16.3],
      ],
      above: 90,
      fade: [0.3, 0.7],
    },
  ]),
  stomach('01', [0.55, 2.62]),
  stomach('02', [0.03, 1.98]),
  stomach('03', [0.08, 1.04]),
  stomach('04', [4.28, 7.7]),
  stomach('05', [5.0, 7.5]),
  usc('ia601502.us.archive.org/0/items/Red_Library_Foley_Props_2', 'R21-42-Heavy Fabric Rustling', [
    {
      // The whole suit, when they turn round in it.
      name: 'shift',
      at: [
        [9.9, 10.7],
        [10.75, 11.6],
        [11.65, 12.4],
        [12.5, 13.35],
        [13.4, 14.2],
        [14.3, 15.15],
        [15.2, 16.0],
        [16.05, 16.9],
      ],
      above: 90,
      fade: [0.14, 0.34],
    },
  ]),
];
