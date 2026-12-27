import type { Cut, Source } from './source';

/** A server of archive.org with the folder on it, because its own download page sends on to others. */
type Shelf = `${string}.archive.org/${number}`;
const archived = (
  licence: Source['licence'],
  shelf: Shelf,
  item: string,
  file: string,
  author: string,
  cuts: readonly Cut[],
): Source => ({
  page: `https://archive.org/details/${item}`,
  file: `https://${shelf}/items/${item}/${file.split('/').map(encodeURIComponent).join('/')}`,
  author,
  licence,
  cuts,
});
/** Recordings of the film school in Los Angeles, made for its own and other people's films. */
const film = (shelf: Shelf, item: string, file: string, cuts: readonly Cut[]) =>
  archived('CC0', shelf, item, file, 'USC School of Cinematic Arts', cuts);
/** Somebody stood there with a microphone, for the sound map of radio aporee. */
const field = (shelf: Shelf, item: string, file: string, author: string, cuts: readonly Cut[]) =>
  archived('Public domain', shelf, item, file, author, cuts);
/** Hydrophones that lay for years in the marine sanctuaries of the United States. */
const sanctuary = (file: string, cuts: readonly Cut[]): Source => ({
  page: 'https://catalog.data.gov/dataset/sanctsound-raw-passive-acoustic-data',
  file: `https://storage.googleapis.com/noaa-passive-bioacoustic/sanctsound/products/sound_clips/${file}`,
  author: 'NOAA and U.S. Navy, SanctSound',
  licence: 'CC0',
  cuts,
});

/** Sea, weather, rock and caves. */
export const world: readonly Source[] = [
  film(
    'ia601604.us.archive.org/4',
    'SSE_Library_WATER',
    'SURF/WATRSurf_Medium surf on a flat beach_CS_USC.flac',
    [{ name: 'surf', at: [[30, 58]], loop: 3, above: 40 }],
  ),
  film(
    'ia601604.us.archive.org/4',
    'SSE_Library_WATER',
    'FLOW/WATRFlow_Mountain stream gurgling and splashing_CS_USC.flac',
    [{ name: 'stream-brook', at: [[2.5, 18.5]], loop: 2, above: 60 }],
  ),
  film('ia601604.us.archive.org/4', 'SSE_Library_WATER', 'FLOW/WATRFlow_River rapids_CS_USC.flac', [
    { name: 'stream-fall', at: [[15.5, 31.5]], loop: 2, above: 40 },
  ]),
  film(
    'ia601604.us.archive.org/4',
    'SSE_Library_WATER',
    'TURBULENT/WATRTurb_Flood waters big flood_CS_USC.flac',
    [
      { name: 'water-draw', at: [[38, 56]], loop: 3, above: 30, below: 700 },
      { name: 'draught', at: [[60, 67.4]], fade: [1.6, 2.4], above: 30, below: 520 },
    ],
  ),
  film('ia601600.us.archive.org/10', 'GOLD_TAPE_39_Miscellaneous', 'G39-23-Steam Hiss.flac', [
    {
      name: 'scald',
      at: [
        [7.4, 9.2],
        [10.1, 11.9],
      ],
      fade: [0.01, 0.6],
      below: 5000,
    },
  ]),
  film('ia600800.us.archive.org/16', 'Red_Library_Water_2', 'R23-30-Water Bubbling.flac', [
    { name: 'gas-boil', at: [[37.2, 53.2]], loop: 2, above: 60 },
    {
      name: 'pops',
      at: [
        [14, 15.25],
        [44.4, 45.8],
        [49.75, 51],
      ],
      fade: [0.01, 0.3],
      above: 90,
      below: 2500,
    },
    { name: 'lift', at: [[20.6, 24.2]], fade: [0.9, 1.3], above: 60, below: 1800 },
  ]),
  // A field of banana trees in Mexico, by two microphones of a concert hall. Every drop is in it.
  field(
    'dn801709.us.archive.org/0',
    'aporee_48133_54753',
    'LegerepluiechampdebananesAB2016271296860567MX200201T04.mp3',
    'Felix Blume',
    [{ name: 'rain-open', at: [[100, 142]], loop: 2, above: 60, side: 0, hits: 0.35 }],
  ),
  // One drop at a time, on the tin roof of a shed.
  field('dn601704.us.archive.org/0', 'aporee_45243_51390', 'rooftin.mp3', 'Maciej Janasik', [
    {
      name: 'rain-tin',
      slot: 0.25,
      above: 320,
      below: 7000,
      fade: [0.002, 0.05],
      at: [
        [50.268, 50.42],
        [52.372, 52.524],
        [54.736, 54.874],
        [58.518, 58.688],
        [64.566, 64.7],
        [64.792, 64.924],
        [82.492, 82.63],
        [84.31, 84.482],
        [103.816, 104.028],
        [105.226, 105.352],
        [111.578, 111.742],
        [119.632, 119.75],
        [122.658, 122.842],
        [125.584, 125.758],
        [137.58, 137.784],
        [147.974, 148.146],
        [149.37, 149.528],
        [151.458, 151.578],
        [164.226, 164.352],
        [164.58, 164.786],
        [169.12, 169.226],
        [169.874, 169.998],
        [173.216, 173.334],
        [175.166, 175.312],
      ],
    },
  ]),
  // Rain begins over a pond, and a microphone in it hears each drop ring.
  field(
    'ia600704.us.archive.org/14',
    'aporee_67649_78304',
    'oaliesiusunderwaterrainstarts05101630.wav',
    'alas23/sala',
    [
      { name: 'rain-below', at: [[158, 186]], loop: 2, above: 500, below: 7000 },
      {
        name: 'rain-plink',
        slot: 0.15,
        above: 500,
        below: 7000,
        fade: [0.002, 0.03],
        at: [
          [96.416, 96.486],
          [100.36, 100.43],
          [103.918, 103.994],
          [105.95, 106.02],
          [102.955, 103.025],
          [111.07, 111.14],
          [116.048, 116.118],
          [120.858, 120.928],
          [122.158, 122.228],
          [125.454, 125.524],
          [129.016, 129.086],
          [131.048, 131.118],
          [132.522, 132.612],
          [135.24, 135.33],
          [138.596, 138.666],
          [138.83, 138.93],
          [150.958, 151.038],
          [153.092, 153.162],
          [161.772, 161.852],
          [167.504, 167.574],
        ],
      },
    ],
  ),
  film(
    'ia601608.us.archive.org/22',
    'SSE_Library_RAIN',
    'INTERIOR/RAINInt_Rain on a flat roof_CS_USC.flac',
    [{ name: 'rain-roof', at: [[3, 19]], loop: 2, above: 60 }],
  ),
  // Close, and not too loud for the microphone, which hardly ever goes together: one through the
  // stairwell of an old house, and two from a window in the north of Finland.
  field(
    'dn801709.us.archive.org/0',
    'aporee_17916_20821',
    'bcnstairwellthunderG.mp3',
    'Justin Bennett',
    [{ name: 'thunder-near', at: [[50.55, 59.1]], fade: [0.02, 3], above: 30 }],
  ),
  field('dn801700.us.archive.org/0', 'aporee_50040_57225', 'ukkonen.mp3', 'dthundr', [
    {
      name: 'thunder-near',
      at: [
        [25.3, 33.4],
        [510.4, 518.6],
      ],
      fade: [0.05, 3],
      above: 30,
    },
  ]),
  film(
    'ia601607.us.archive.org/19',
    'SSE_Library_WEATHER',
    'THUNDER/THUN_Rolling thunder rumble_CS_USC.flac',
    [
      {
        name: 'thunder-far',
        at: [
          [4, 12.5],
          [12, 20.5],
        ],
        fade: [1.2, 4],
      },
    ],
  ),
  film(
    'ia601607.us.archive.org/19',
    'SSE_Library_WEATHER',
    'THUNDER/THUN_Thunder; long distant rolling sound_CS_USC.flac',
    [{ name: 'thunder-far', at: [[1, 9]], fade: [1, 4] }],
  ),
  // Far off or under water, only the lowest of it arrives, so these two may be as deep as they like.
  field('dn601704.us.archive.org/0', 'aporee_60932_70046', 'Temporale.wav', 'lorenzo.valdesalici', [
    { name: 'thunder-below', at: [[18.9, 27.4]], fade: [0.05, 3.5], below: 420 },
  ]),
  field(
    'dn801300.us.archive.org/0',
    'aporee_63719_73421',
    '1121XYNEWYORKrainandthunder230908at1635187.wav',
    'Piotrek Zyla',
    [{ name: 'thunder-below', at: [[54.4, 63.4]], fade: [0.05, 4], below: 420 }],
  ),
  film('ia600400.us.archive.org/0', 'SSE_Library_WIND', 'GUST/WIND_Gusty desert wind_CS_USC.flac', [
    { name: 'wind-desert', at: [[2.5, 21.5]], loop: 3, above: 50 },
  ]),
  film(
    'ia600400.us.archive.org/0',
    'SSE_Library_WIND',
    'GENERAL/WIND_Whistling wind; good rumble_CS_USC.flac',
    [{ name: 'wind-strong', at: [[27, 51]], loop: 3, above: 50 }],
  ),
  // What the wind does at the ear itself: a steady roar, and under it the blows of a storm against a
  // microphone in a garden. Only the lowest of those is kept, because glass chimes hang there as well.
  film(
    'ia600400.us.archive.org/0',
    'SSE_Library_WIND',
    'GENERAL/WIND_Jim Cook?s wind; bluster; prairie wind_CS_USC.flac',
    [{ name: 'ear-roar', at: [[7.6, 22.4]], loop: 2.5, above: 70 }],
  ),
  field(
    'ia601503.us.archive.org/5',
    'aporee_62755_76778',
    'Eowyn2401F3ambi050441AMextract441.wav',
    'alfa00',
    [{ name: 'ear-beat', at: [[6.4, 20.4]], loop: 2, above: 28, below: 380, side: 0 }],
  ),
  film(
    'ia601603.us.archive.org/26',
    'SSE_Library_DIRT_SAND',
    'MOVEMENT/DIRTMvmt_Falling rock & dirt debris_CS_USC.flac',
    [
      {
        name: 'gravel',
        at: [
          [0.7, 4.6],
          [5.8, 9.2],
          [14.8, 17.8],
        ],
        fade: [0.01, 0.6],
        above: 80,
        below: 3000,
      },
    ],
  ),
  film(
    'ia600806.us.archive.org/29',
    'SSE_Library_NATURAL_DISASTER',
    'AVALANCHE/NATDAval_Rocks falling_CS_USC.flac',
    [
      {
        name: 'slide',
        at: [
          [2.6, 8.2],
          [11.8, 17.8],
        ],
        fade: [0.3, 1.4],
        above: 50,
        below: 3000,
      },
    ],
  ),
  film(
    'ia600404.us.archive.org/19',
    'SSE_Library_GEOTHERMAL',
    'LAVA/GEOLava_Volcano and lava flow_CS_USC.flac',
    [
      { name: 'rock-heat', at: [[2.5, 22.5]], loop: 3, above: 28, below: 500 },
      { name: 'boil', at: [[14, 20.4]], fade: [0.12, 2], above: 30, below: 4000 },
    ],
  ),
  film('ia601608.us.archive.org/9', 'Red_Library_Nature_Rain', 'R27-29-Good Heavy Rumble.flac', [
    { name: 'boil-warn', at: [[33, 40.2]], fade: [2.6, 0.5], above: 28 },
  ]),
  film('ia601609.us.archive.org/22', 'Red_Library_Creaks', 'R28-03-Large Wood Ship Creaking.flac', [
    {
      name: 'creak',
      at: [
        [15.6, 18.2],
        [22.5, 25.2],
        [37.5, 40],
      ],
      fade: [0.3, 0.8],
      above: 60,
    },
  ]),
  film(
    'ia601609.us.archive.org/22',
    'Red_Library_Creaks',
    'R29-47-Giant Door Creaks and Rattles.flac',
    [{ name: 'creak', at: [[57, 60.5]], fade: [0.3, 0.8], above: 60, below: 2500 }],
  ),
  film(
    'ia601602.us.archive.org/10',
    'GOLD_TAPE_43_Seismic_Effects',
    'G43-08-Large Rock Rolls Down Hill.flac',
    [
      {
        name: 'rock-crack',
        at: [
          [22.3, 23.5],
          [26.95, 28.4],
          [43.7, 44.9],
        ],
        fade: [0.003, 0.7],
        above: 50,
        below: 4000,
      },
    ],
  ),
  field(
    'dn601704.us.archive.org/0',
    'aporee_42532_48511',
    'BlowholeseacavesPayiaCyprusAporee.mp3',
    'Peter Annear',
    [
      {
        name: 'cave-breath',
        at: [
          [9.4, 14.6],
          [24.6, 27.4],
          [35.5, 38.2],
        ],
        fade: [0.05, 1.4],
        above: 50,
        below: 6000,
      },
    ],
  ),
  field(
    'dn801700.us.archive.org/0',
    'aporee_26500_30591',
    'windinresonantspace.mp3',
    'Carlos Santos',
    [
      { name: 'wind-howl', at: [[30, 52]], loop: 3, above: 60 },
      { name: 'hall-breath', at: [[88, 110]], loop: 3, above: 50 },
      {
        name: 'crack-breath',
        at: [
          [20, 24.6],
          [70, 74.6],
        ],
        fade: [1.2, 2.2],
        above: 90,
      },
    ],
  ),
  field('dn601707.us.archive.org/0', 'aporee_14890_17361', 'reedsinthewind.mp3', 'Peter Cusack', [
    { name: 'wind-light', at: [[124, 146]], loop: 3, above: 120 },
    { name: 'plants-sway', at: [[40, 64]], loop: 3, above: 90, below: 1300 },
  ]),
  field('dn601704.us.archive.org/0', 'aporee_28019_32294', 'undrwater.mp3', 'alas23/sala', [
    { name: 'sea-pipe', at: [[142.5, 164.5]], loop: 2, above: 40 },
    {
      name: 'pipes',
      at: [
        [40, 45],
        [90, 95.5],
      ],
      fade: [1.6, 2.4],
      above: 120,
      below: 2200,
    },
  ]),
  field('dn601707.us.archive.org/0', 'aporee_42975_48990', 'hydrobetweenice.flac', 'alas23/sala', [
    { name: 'sea-ice', at: [[164.5, 188.5]], loop: 2, above: 60 },
  ]),
  field('dn801300.us.archive.org/0', 'aporee_28240_32533', '11hydrophones1818.mp3', 'alas23/sala', [
    { name: 'sea-stones', at: [[107, 131]], loop: 3, above: 40 },
    { name: 'sea-grit', at: [[200.5, 218.5]], loop: 2, above: 500 },
  ]),
  field(
    'dn801300.us.archive.org/0',
    'aporee_52999_60566',
    'LONAUERWaterfallUnderwaterSoundRecording.mp3',
    'sonoquilibrium',
    [
      { name: 'water-rush', at: [[50, 68]], loop: 2, above: 60 },
      // It comes up behind somebody, goes by, and is gone.
      {
        name: 'water-swell',
        at: [[52, 57.2]],
        fade: [0.7, 4],
        above: 40,
        below: 1200,
        hits: 0.25,
      },
    ],
  ),
  // Whales at the surface. Nothing smaller moves as much water as a hull does.
  film('ia601600.us.archive.org/12', 'Red_Library_Water_1', 'R23-13-Whales in Water.flac', [
    { name: 'sea-burst', at: [[9.25, 11.9]], fade: [0.04, 1], above: 40 },
    {
      name: 'sea-slap',
      at: [
        [5.93, 8.3],
        [15.25, 16.4],
      ],
      fade: [0.01, 0.6],
      above: 30,
    },
  ]),
  film('ia600500.us.archive.org/18', 'GOLD_TAPE_55_56_Weather-Wind', 'G56-27-Storm Wind.flac', [
    { name: 'air-past', at: [[24, 26.8]], fade: [0.5, 1.4], above: 160 },
  ]),
  film('ia601600.us.archive.org/6', 'Red_Library_Air_Industry', 'R17-34-Close Steam.flac', [
    { name: 'rock-simmer', at: [[1.2, 15.8]], loop: 2, above: 200, below: 2600 },
  ]),
  sanctuary(
    'ci05/sanctsound_ci05_04_sound_clips/data/SanctSound_CI05_04_soundscape_20200207T153747Z.wav',
    [{ name: 'sea-halls', at: [[25, 49]], loop: 2, above: 40 }],
  ),
  sanctuary(
    'oc03/sanctsound_oc03_02_sound_clips/data/SanctSound_OC03_02_soundscape_20191220T211558Z.wav',
    [{ name: 'sea-open', at: [[16, 40]], loop: 2, above: 30, below: 5000 }],
  ),
  sanctuary(
    'mb02/sanctsound_mb02_02_sound_clips/data/SanctSound_MB02_02_soundscape_20190608T134920Z.wav',
    // Without shrimps. A reef full of them crackles so sharply that it sounds like a broken file.
    [{ name: 'sea-reef', at: [[20, 46]], loop: 3, above: 40 }],
  ),
  sanctuary(
    'oc02/sanctsound_oc02_01_sound_clips/data/SanctSound_OC02_01_soundscape_20190322T095221Z.wav',
    [{ name: 'sea-deep', at: [[0.5, 26.5]], loop: 3, above: 30, below: 2000 }],
  ),
  sanctuary(
    'fk02/sanctsound_fk02_05_sound_clips/data/SanctSound_FK02_05_hurricane_20200824T203426Z.wav',
    [{ name: 'sea-swell', at: [[0, 10]], loop: 2, above: 25, below: 2500 }],
  ),
  field('dn801700.us.archive.org/0', 'aporee_44293_50371', 'sandstorm.mp3', 'andrea', [
    { name: 'wind-dust', at: [[31, 55]], loop: 3, above: 350 },
  ]),
  field(
    'dn801300.us.archive.org/0',
    'aporee_33709_38779',
    'WindanddryvegatationLiwaAbuDhabi.flac',
    'Chris Weaver',
    [
      {
        name: 'leaves-part',
        at: [
          [6.45, 7.05],
          [12.05, 12.7],
          [17.4, 18.05],
          [24.3, 24.95],
        ],
        fade: [0.05, 0.35],
        above: 700,
      },
    ],
  ),
  film(
    'ia601602.us.archive.org/10',
    'GOLD_TAPE_43_Seismic_Effects',
    'G43-05-Small Rockslide.flac',
    [
      { name: 'sand-fall', at: [[30.7, 46.7]], loop: 2, above: 200 },
      {
        name: 'sand-pour',
        at: [
          [21, 22.8],
          [25, 26.8],
        ],
        fade: [0.12, 0.9],
        above: 200,
      },
      // The finest of it, and thin enough to run out of a crack in a ceiling.
      {
        name: 'sand-trickle',
        at: [
          [29.4, 33],
          [35, 38.4],
          [39.6, 43.4],
        ],
        fade: [0.25, 2],
        above: 900,
        below: 5200,
      },
    ],
  ),
  film(
    'ia601602.us.archive.org/10',
    'GOLD_TAPE_43_Seismic_Effects',
    'G43-09-Low Muffled Rumble.flac',
    [{ name: 'settle', at: [[55.5, 62]], fade: [0.5, 4], above: 28, below: 600 }],
  ),
  film('ia601604.us.archive.org/22', 'GOLD_TAPE_53_54_Water', 'G53-16-Water Drip.flac', [
    {
      name: 'drops',
      at: [
        [5.37, 6.2],
        [6.37, 7.2],
        [8.76, 9.6],
        [13.99, 14.8],
        [14.99, 15.8],
      ],
      fade: [0.004, 0.35],
      above: 300,
    },
  ]),
  film('ia601604.us.archive.org/22', 'GOLD_TAPE_53_54_Water', 'G54-32-Muffled Waves.flac', [
    { name: 'bed-trench', at: [[16, 29]], loop: 3, above: 30, below: 900 },
  ]),
  field(
    'dn601309.us.archive.org/0',
    'aporee_61033_70158',
    'CAVERNWAVESCACHORROILHAPICO.flac',
    'Carlos Santos',
    [{ name: 'bed-shelf', at: [[165, 190]], loop: 3, above: 50, below: 3000 }],
  ),
  film('ia601606.us.archive.org/19', 'GOLD_TAPE_19_20_Bells_Buzzers', 'G20-07-Church Bell.flac', [
    {
      name: 'ground-bell',
      at: [
        [14.98, 17.4],
        [22.55, 24.3],
      ],
      fade: [0.004, 1.3],
      above: 80,
      below: 4000,
    },
    { name: 'ground-swell', at: [[14.95, 17.4]], fade: [0.5, 1.5], above: 80, below: 3000 },
  ]),
  film(
    'ia600709.us.archive.org/23',
    'SSE_Library_BELLS',
    'HANDBELL/BELLHand_Glass bell; medium size_CS_USC.flac',
    [
      {
        name: 'glass-bell',
        at: [
          [0.2, 2.4],
          [8.78, 11.1],
        ],
        fade: [0.03, 1.3],
        above: 150,
      },
    ],
  ),
  field(
    'dn601707.us.archive.org/0',
    'aporee_51716_59067',
    'Electrictowerinthewindwithcontactmicrophone.mp3',
    'Bojan Marusic',
    [
      { name: 'steel-sings', at: [[4, 16.5]], fade: [2, 4], above: 200, below: 4000 },
      { name: 'steel-hum', at: [[77, 95]], loop: 3, above: 60, below: 2000 },
    ],
  ),
  field(
    'dn801701.us.archive.org/0',
    'aporee_15294_17829',
    'windgendelicaterotation.mp3',
    'Peter Cusack',
    [{ name: 'tube-hum', at: [[66, 73]], fade: [1.2, 2.4], above: 70, below: 3500 }],
  ),
];
