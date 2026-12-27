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
  // Rain on an umbrella, which is what a hood does with it: every drop is a small dull tap on cloth.
  field(
    'dn801701.us.archive.org/0',
    'aporee_42286_48219',
    '170606165611regenaufschirmlang.mp3',
    'Vinzenz Mell',
    [
      {
        name: 'rain-hood',
        slot: 0.1,
        above: 250,
        below: 6000,
        fade: [0.001, 0.05],
        at: [
          [12.738, 12.813],
          [68.524, 68.599],
          [69.168, 69.243],
          [73.714, 73.789],
          [83.908, 83.983],
          [84.25, 84.325],
          [91.718, 91.793],
          [92.176, 92.251],
          [100.664, 100.739],
          [102.14, 102.215],
          [110.45, 110.525],
          [111.118, 111.193],
          [112.15, 112.225],
          [113.218, 113.293],
          [114.774, 114.849],
          [117.77, 117.845],
          [118.418, 118.493],
          [120.406, 120.481],
          [121.44, 121.515],
          [122.306, 122.381],
          [123.574, 123.649],
          [128.754, 128.829],
        ],
      },
    ],
  ),
  // A window in Toulon, from the room behind it.
  field(
    'dn601306.us.archive.org/0',
    'aporee_60048_68965',
    '230429PluieToulon.wav',
    'theo.albaric',
    [
      {
        name: 'rain-glass',
        slot: 0.15,
        above: 300,
        below: 9000,
        fade: [0.001, 0.07],
        at: [
          [7.192, 7.312],
          [8.334, 8.454],
          [9.886, 10.006],
          [19.856, 19.976],
          [23.216, 23.336],
          [24.076, 24.196],
          [25.268, 25.388],
          [26.124, 26.244],
          [26.936, 27.056],
          [40.156, 40.276],
          [42.248, 42.368],
          [42.594, 42.714],
          [49.852, 49.972],
          [55.064, 55.184],
        ],
      },
    ],
  ),
  // Under trees on a frosty morning in Poland, as the frost melts and drips on the leaves below.
  field('ia601600.us.archive.org/8', 'aporee_66033_76341', 'frosty.mp3', 'Maciej Janasik', [
    {
      name: 'rain-leaf',
      slot: 0.12,
      above: 260,
      below: 9000,
      fade: [0.001, 0.05],
      at: [
        [9.206, 9.301],
        [10.172, 10.267],
        [13.356, 13.451],
        [14.16, 14.255],
        [15.412, 15.507],
        [44.884, 44.979],
        [48.518, 48.613],
        [49.55, 49.645],
        [52.606, 52.701],
        [53.758, 53.853],
        [54.79, 54.885],
        [57.464, 57.559],
        [71.936, 72.031],
        [76.382, 76.477],
        [77.734, 77.829],
        [97.95, 98.045],
        [100.852, 100.947],
        [101.46, 101.555],
        [112.09, 112.185],
        [113.266, 113.361],
        [115.454, 115.549],
        [121.09, 121.185],
        [122.264, 122.359],
        [123.228, 123.323],
        [124.846, 124.941],
        [129.418, 129.513],
        [141.704, 141.799],
        [142.602, 142.697],
        [152.94, 153.035],
        [162.322, 162.417],
        [167.346, 167.441],
        [172.44, 172.535],
        [178.082, 178.177],
        [180.18, 180.275],
        [191.546, 191.641],
        [199.996, 200.091],
        [202.558, 202.653],
        [203.704, 203.799],
        [216.272, 216.367],
        [229.346, 229.441],
        [236.18, 236.275],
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
  // A reef by its hours. When the sun goes down a thousand small croakers begin at once, off Georgia.
  sanctuary(
    'gr01/sanctsound_gr01_01_sound_clips/data/SanctSound_GR01_01_soundscape_20190327T004230Z.wav',
    [{ name: 'sea-dusk', at: [[4, 35]], loop: 3, above: 150, below: 2200, hits: 0.2 }],
  ),
  // Far on in the night they are further off, and even, like a purr.
  sanctuary(
    'gr02/sanctsound_gr02_02_sound_clips/data/SanctSound_GR02_02_soundscape_20190917T233223Z.wav',
    [{ name: 'sea-night', at: [[0.05, 4.95]], loop: 1, above: 150, below: 2000 }],
  ),
  // One fish at a time, out of the same nights: groupers, toadfish, and some that nobody has named.
  ...(
    [
      [
        'fk01',
        '04',
        '20200411T021250Z',
        [
          [0.45, 0.98],
          [2.02, 2.52],
          [3.32, 3.58],
          [3.7, 4.2],
        ],
      ],
      [
        'fk01',
        '04',
        '20200411T022449Z',
        [
          [2.32, 2.9],
          [3.98, 4.5],
        ],
      ],
      [
        'fk01',
        '04',
        '20200523T010654Z',
        [
          [0.62, 1.5],
          [2, 3.05],
          [3.12, 4.05],
        ],
      ],
      [
        'fk02',
        '05',
        '20200812T030348Z',
        [
          [0.78, 1.78],
          [1.8, 2.75],
        ],
      ],
      ['fk02', '05', '20200821T031123Z', [[2.62, 3.16]]],
    ] as const
  ).map(([site, visit, when, at]) =>
    sanctuary(
      `${site}/sanctsound_${site}_${visit}_sound_clips/data/SanctSound_${site.toUpperCase()}_${visit}_soundscape_${when}.wav`,
      [{ name: 'sea-calls', slot: 1.2, above: 120, below: 1600, fade: [0.02, 0.09], at }],
    ),
  ),
  sanctuary(
    'gr01/sanctsound_gr01_01_sound_clips/data/SanctSound_GR01_01_toadfish_20190327T080530Z.wav',
    [
      {
        name: 'sea-calls',
        slot: 1.2,
        above: 90,
        below: 900,
        fade: [0.05, 0.2],
        at: [
          [1.36, 2.2],
          [3.78, 4.6],
        ],
      },
    ],
  ),
  // Damselfish, who are the first to be up.
  sanctuary(
    'pm05/sanctsound_pm05_01_sound_clips/data/SanctSound_PM05_01_damselfish_20191001T040002Z.wav',
    [
      {
        ...{ name: 'sea-chirps', slot: 0.5, above: 250, below: 3000, fade: [0.015, 0.08] },
        at: [
          [0.08, 0.5],
          [0.86, 1.22],
          [1.38, 1.8],
          [1.98, 2.36],
          [3.44, 3.72],
          [4.04, 4.44],
        ],
      },
    ],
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
