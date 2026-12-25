/** A home for some of one kind. Its height comes from the land. */
export interface Home {
  readonly at: readonly [x: number, z: number];
  readonly r: number;
  readonly n: number;
  /** Metres over the ground, or over the bed. */
  readonly lift?: number;
  /** In a cave, a height between the floor and the roof. */
  readonly below?: number;
}
export interface Living {
  readonly homes?: readonly Home[];
  readonly roosts?: readonly (readonly [x: number, z: number])[];
}

const home = (x: number, z: number, r: number, n: number, lift = 0, below?: number): Home => ({
  at: [x, z],
  r,
  n,
  lift,
  ...(below !== undefined && { below }),
});

export const animals: Readonly<Record<string, Living>> = {
  // Heavy grazers want open turf, and enough of it to see who is coming.
  basin_bulwark: { homes: [home(-186, 268, 8, 1), home(-308, 326, 8, 1)] },
  // Stands to hide in, next to the grazers, on the way over the flats, and on the sea bed.
  basin_veil_weed: {
    homes: [
      home(-170, 262, 3.6, 26),
      home(-196, 284, 3.4, 24),
      home(-178, 284, 3, 20),
      home(-298, 330, 3, 20),
      home(-316, 338, 3.4, 24),
      home(-262, 224, 3.4, 24),
      home(36, 190, 3, 20),
      home(-10, -70, 3.4, 24),
      home(-60, -72, 3.4, 24),
      home(-104, -118, 3, 20),
      home(26, -214, 3.4, 24),
      home(-108, -206, 3.2, 22),
    ],
  },
  // Burrows in deep, level soil, never far from cover.
  basin_skirl: {
    homes: [
      home(48, 164, 6.5, 9),
      home(70, 24, 7, 11),
      home(-96, 252, 7, 9),
      home(-228, 244, 6, 8),
      home(-88, 414, 6, 7),
    ],
  },
  // Out after dark over whatever is damp and out of the wind.
  basin_dusk_gleam: {
    homes: [
      home(-103, 168, 4.5, 90, 0, 14),
      home(24, 92, 4, 80),
      home(-52, 214, 5, 110),
      home(12, 238, 4, 80),
    ],
  },
  basin_mist_bell: {
    homes: [home(-56, 217, 8, 7, 0.1), home(-150, 242, 2.6, 5, 0.1), home(-300, 330, 8, 5, 0.1)],
  },
  // On bare flat rock, and in the dry gallery where nothing has ever washed their lines away.
  basin_rainback: {
    homes: [home(-136, 143, 4.5, 5, 0, 13.4), home(-206, 116, 5, 6), home(-178, -60, 4.5, 5)],
  },
  basin_ledge_kite: {
    homes: [
      home(110, 96, 17, 4, 15),
      home(24, 318, 19, 3, 17),
      home(-170, -74, 20, 3, 18),
      home(-184, 414, 20, 3, 18),
    ],
    roosts: [
      [120, 62],
      [-12, 302],
      [-116, -46],
      [-150, 412],
    ],
  },

  // ---- The sea.
  basin_furling_fan: {
    homes: [
      home(-14, -14, 6, 46),
      home(-86, -60, 6, 40),
      home(-26, -188, 6, 44),
      home(-30, 702, 6, 34),
      home(-420, 130, 6, 36),
      home(440, 30, 6, 40),
      home(320, 340, 6, 36),
      home(640, -60, 6, 36),
      home(510, -417, 6, 36),
      home(-123, 581, 6, 36),
      home(560, 469, 6, 34),
      home(-600, 471, 5, 30),
      home(430, 500, 6, 34),
      home(-348, -214, 6, 36),
      home(154, -64, 5, 30),
    ],
  },
  basin_glint_shoal: {
    homes: [
      home(6, -30, 7, 56, 4),
      home(-66, -58, 10, 56, 8),
      home(24, -206, 9, 48, 7),
      home(-46, 716, 10, 48, 8),
      home(556, 536, 9, 40, 7),
      home(-488, -140, 9, 40, 6),
      home(-180, -150, 9, 48, 7.1),
      home(450, 95, 9, 48, 7),
      home(600, 10, 9, 48, 8.4),
      home(310, 310, 9, 40, 8.1),
      home(-445, 100, 9, 40, 7),
      home(608, -271, 9, 44, 4.1),
      home(-300, 545, 9, 44, 5),
      home(100, 560, 9, 44, 7),
      home(-610, 480, 9, 44, 7.7),
      home(620, 480, 9, 40, 7),
      home(544, -118, 4, 30, 6, -36),
      home(326, -566, 4, 30, 8.7, -55),
      home(400, -440, 9, 44, 8),
      home(460, 640, 8, 44, 5.8),
      home(160, 560, 9, 40, 7),
      home(28, -98, 9, 44, 9),
      home(-150, -226, 9, 40, 8),
      home(-366, -134, 9, 44, 9),
      home(204, -222, 9, 44, 8),
      home(156, 84, 7, 32, 6),
      home(462, -92, 9, 40, 9),
    ],
  },
  basin_lancer: { homes: [home(-34, -72, 40, 1, 6)] },
  basin_wick: { homes: [home(-34, -72, 40, 5, 6)] },
  basin_rasp: {
    homes: [home(-30, -100, 6, 1, 3), home(-112, -122, 6, 1, 3), home(44, -216, 6, 1, 3)],
  },
  basin_sidler: {
    homes: [
      home(-14, -56, 9, 2, 5),
      home(-104, -100, 9, 2, 6),
      home(16, -168, 9, 2, 6),
      home(-20, 728, 9, 2, 6),
      home(560, 526, 9, 1, 6),
      home(420, 60, 9, 2, 8.4),
      home(590, 60, 9, 2, 9.1),
      home(489, -255, 9, 2, 4.2),
      home(-180, 551, 9, 2, 4.5),
      home(-560, 410, 9, 2, 6),
    ],
  },
  basin_warden: { homes: [home(-8, -98, 8.5, 1), home(-196, -190, 8.5, 1)] },

  // ---- The last three regions.
  // Over the open red ground where tether plants stand, which is what they feed on.
  fracture_lofter: {
    homes: [home(-80, 410, 24, 4), home(88, 440, 18, 2), home(-334, 446, 18, 3)],
  },
  // Round the trees under the land. It is always evening there, so they are always out.
  hollow_vesper: {
    homes: [
      home(-176, 196, 14, 26, 0, -190),
      home(-62, 200, 13, 20, 0, -190),
      home(-34, 88, 11, 18, 0, -190),
      home(-216, 34, 14, 22, 0, -190),
      home(-120, -16, 12, 16, 0, -190),
    ],
  },
};

/** Once round the deep of the north, at the one depth that the longest curtain in the sea keeps to. */
export const STRAINED = -68;
export const straining: readonly (readonly [x: number, z: number])[] = [
  [-285, -462],
  [-240, -440],
  [-170, -432],
  [-110, -431],
  [-40, -442],
  [30, -456],
  [70, -474],
  [110, -484],
  [146, -490],
  [160, -505],
  [140, -526],
  [108, -546],
  [97, -572],
  [92, -594],
  [98, -630],
  [84, -656],
  [84, -684],
  [40, -692],
  [-20, -688],
  [-110, -682],
  [-200, -672],
  [-252, -654],
  [-276, -612],
  [-300, -562],
  [-320, -514],
  [-314, -482],
];

/** The shore that the tall ones walk by night: north along the edge of the water, and back in it. */
export const wading = { from: [44, 40], to: [92, -84], dry: 0.35, wet: -3.4 } as const;

/** The long way round for the longest animal there is. A third number is a depth to keep to. */
export const roaming: readonly (readonly [x: number, z: number, y?: number])[] = [
  [22, -62, -3],
  [2, -60, -1.9],
  [-28, -66, -3],
  [-58, -72],
  [-88, -80],
  [-104, -106],
  [-126, -122],
  [-160, -126, -3.4],
  [-206, -126, -1.9],
  [-250, -124, -3.4],
  [-296, -128],
  [-328, -152],
  [-334, -190],
  [-312, -224],
  [-270, -240],
  [-226, -232],
  [-194, -210],
  [-172, -190],
  [-140, -192],
  [-112, -200],
  [-90, -196],
  [-66, -194],
  [-44, -200],
  [-30, -190],
  [-32, -168],
  [-38, -148],
  [-34, -126],
  [-12, -110],
  [10, -102],
  [28, -86, -4],
];
