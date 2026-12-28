/**
 * Every place where equipment came to grief, by how deep somebody has to be able to go for it.
 * Only what lies there and about where is decided here; `place.ts` finds the very spot and lays it
 * down. A save knows a piece by its site and its name, so neither may change.
 */

/** How the things lie: see `layouts` in `place.ts`. */
export type Layout = 'crate' | 'trail' | 'rig' | 'crash' | 'hulk';

export interface Site {
  readonly id: string;
  readonly layout: Layout;
  /** About here, and how far from there a better spot may be. */
  readonly near: readonly [x: number, z: number, r: number];
  /** Metres under the surface, from and to. */
  readonly depth: readonly [number, number];
  /** Under a roof: the level that its floor is the first ground below. */
  readonly below?: number;
  /** What lies there, as `<plan>:<shape>`. */
  readonly holds: readonly string[];
}

const site = (
  id: string,
  layout: Layout,
  near: Site['near'],
  depth: Site['depth'],
  holds: string,
  below?: number,
): Site => ({
  id: `frg_${id}`,
  layout,
  near,
  depth,
  holds: holds.split(' '),
  ...(below === undefined ? {} : { below }),
});

/** In sight of the landing: what the first hours are for. A new suit goes down to 28 m. */
const bay: readonly Site[] = [
  site('bay_1', 'crate', [0, 14, 16], [3.5, 7], 'arc_cutter:case swim_fins:part'),
  site('bay_2', 'trail', [-40, -14, 16], [5, 9], 'field_lamp:case rebreather:part'),
  site('bay_3', 'crate', [14, -36, 16], [5, 11], 'pack_frame:case field_lamp:part'),
  site('bay_4', 'crate', [-68, -40, 16], [6, 14], 'swim_fins:case skimmer:part'),
  site('bay_5', 'trail', [34, -88, 24], [6, 26], 'arc_cutter:part pack_frame:part'),
  site('bay_6', 'crate', [-22, -104, 16], [9, 20], 'rebreather:case skimmer:case'),
  site(
    'bay_7',
    'trail',
    [-92, -112, 16],
    [9, 22],
    'swim_fins:part_2 skimmer:part_2 arc_cutter:case_2',
  ),
  site('bay_8', 'crate', [44, -124, 18], [5, 20], 'rebreather:part_2 field_lamp:case_2'),
  site('bay_9', 'trail', [-122, -89, 8], [5, 18], 'pack_frame:part_2 skimmer:case_2'),
];

/** Still in the first suit, but further out: tools, the first vehicles and what is bolted to them. */
const shallows: readonly Site[] = [
  site('shallows_1', 'crash', [-150, -140, 28], [9, 27], 'manta:nose manta:wing cargo_pod:a'),
  site('shallows_2', 'crash', [-214, -150, 26], [12, 27], 'manta:tail manta:motor long_cell:a'),
  site('shallows_3', 'crash', [100, -196, 34], [9, 27], 'manta:wing_2 manta:motor_2 soft_ducts:a'),
  site('shallows_4', 'crash', [152, -100, 26], [8, 22], 'strider:cab strider:wheel sprung_arms:a'),
  site(
    'shallows_5',
    'crash',
    [152, -12, 26],
    [8, 20],
    'strider:door strider:wheel_2 deep_treads:a',
  ),
  site('shallows_6', 'trail', [136, -150, 26], [9, 27], 'strider:wheel_3 roof_rack:a light_bar:a'),
  site('shallows_7', 'rig', [-190, -120, 28], [9, 27], 'pressure_suit:helmet sample_kit:case'),
  site('shallows_8', 'rig', [-10, -160, 24], [12, 26], 'pressure_suit:chest long_tongs:case'),
  site('shallows_9', 'rig', [-104, -186, 28], [9, 27], 'pressure_suit:legs tuned_pick:case'),
  site('shallows_10', 'rig', [70, -236, 30], [14, 27], 'pressure_suit:chest_2 reef_lamp:case'),
  site('shallows_11', 'crate', [-250, -140, 26], [9, 27], 'sample_kit:part wide_lamps:a sounder:a'),
  site('shallows_12', 'crate', [104, -170, 28], [9, 27], 'long_tongs:part long_cell:b cargo_pod:b'),
  site(
    'shallows_13',
    'trail',
    [-60, -146, 22],
    [9, 27],
    'tuned_pick:part reef_lamp:part wide_lamps:b',
  ),
  site(
    'shallows_14',
    'crate',
    [-162, -90, 26],
    [9, 27],
    'sample_kit:case_2 soft_ducts:b sounder:b',
  ),
  site(
    'shallows_15',
    'trail',
    [-92, -204, 24],
    [12, 27.5],
    'long_tongs:part_2 tuned_pick:part_2 long_cell:a_2',
  ),
  site(
    'shallows_16',
    'crate',
    [6, -254, 24],
    [9, 27],
    'reef_lamp:part_2 cargo_pod:a_2 soft_ducts:a_2',
  ),
  site('shallows_17', 'crate', [166, 40, 24], [8, 22], 'light_bar:b cell_rack:a wading_pipe:a'),
  site('shallows_18', 'trail', [160, 128, 30], [8, 24], 'cell_rack:b sun_film:a sprung_arms:a_2'),
  site(
    'shallows_19',
    'trail',
    [-400, 20, 34],
    [8, 22],
    'deep_treads:a_2 roof_rack:a_2 wading_pipe:a_2',
  ),
  site(
    'shallows_20',
    'crate',
    [-430, 150, 36],
    [8, 22],
    'light_bar:a_2 cell_rack:a_2 sun_film:a_2',
  ),
  site(
    'shallows_21',
    'trail',
    [300, 300, 40],
    [10, 22],
    'sprung_arms:a_3 deep_treads:a_3 wide_lamps:a_2',
  ),
  site(
    'shallows_22',
    'crate',
    [-370, -70, 34],
    [9, 27],
    'sounder:a_2 roof_rack:a_3 wading_pipe:a_3',
  ),
  site('shallows_23', 'crate', [260, 380, 34], [10, 24], 'sun_film:a_3 strider:door_2'),
];

/** What the pressure suit is for, down to 70 m, and the water round the city. */
const edge: readonly Site[] = [
  site('edge_1', 'rig', [-300, -262, 34], [28.5, 49], 'trench_suit:chest fine_cutter:case'),
  site('edge_2', 'rig', [-424, -268, 34], [28.5, 49], 'trench_suit:helmet wide_frame:case'),
  site(
    'edge_3',
    'crate',
    [-368, -250, 30],
    [28.5, 49],
    'long_skimmer:part pressure_frame:a race_fans:a',
  ),
  site(
    'edge_4',
    'crate',
    [-190, -232, 28],
    [28, 49],
    'long_skimmer:case lacquered_hull:a fine_cutter:part',
  ),
  site('edge_5', 'rig', [-196, -546, 26], [28, 49], 'trench_suit:legs timed_fans:a'),
  site(
    'edge_6',
    'crate',
    [-180, -570, 30],
    [26, 49],
    'long_skimmer:part_2 pressure_frame:b wide_frame:part',
  ),
  site('edge_7', 'crate', [330, -660, 40], [30, 45], 'race_fans:b lacquered_hull:b timed_fans:b'),
  site('edge_8', 'rig', [440, -560, 40], [30, 45], 'trench_suit:chest_2 pressure_frame:a_2'),
  site(
    'edge_9',
    'crate',
    [-560, -580, 40],
    [30, 45],
    'long_skimmer:case_2 race_fans:a_2 fine_cutter:part_2',
  ),
  site(
    'edge_10',
    'crate',
    [-460, -556, 32],
    [30, 45],
    'wide_frame:part_2 lacquered_hull:a_2 timed_fans:a_2',
  ),
  site('edge_11', 'crate', [172, 176, 26], [8, 27], 'still_lamp:case core_cutter:part'),
  site('edge_12', 'trail', [184, 222, 26], [8, 27], 'sail_mantle:part still_lamp:part'),
  site('edge_13', 'crate', [164, -34, 24], [8, 27], 'core_cutter:case sail_mantle:case'),
  site(
    'edge_14',
    'trail',
    [150, 84, 26],
    [8, 27],
    'still_lamp:part_2 sail_mantle:part_2 core_cutter:part_2',
  ),
  site('edge_15', 'crate', [-250, -250, 34], [28.5, 45], 'hull_scanner:a'),
  site('edge_16', 'trail', [-396, -300, 40], [28.5, 45], 'hull_scanner:b'),
  site('edge_17', 'crate', [-500, -540, 44], [28.5, 45], 'hull_scanner:a_2'),
  // In the caves on the way down, where somebody looked for shelter.
  site('edge_18', 'rig', [2, 44, 10], [38, 50], 'trench_suit:helmet_2 wide_frame:case_2', -34),
  site('edge_19', 'crate', [13, 196, 10], [38, 50], 'timed_fans:b_2 race_fans:b_2', -34),
  site('edge_20', 'crate', [20, 344, 9], [38, 50], 'hull_scanner:b_2 pressure_frame:b_2', -34),
  site('edge_21', 'crate', [-340, -236, 18], [38, 50], 'fine_cutter:case_2 hull_armour:a_3', -36),
  site('edge_22', 'crate', [-324, -294, 18], [56, 69], 'trench_frame:b_2 hull_armour:b_2', -57),
  site('edge_23', 'crate', [544, -118, 17], [42, 58], 'storm_cell:b_2 lacquered_hull:b_2', -40),
  // And on the open slope under them.
  site('edge_24', 'trail', [-60, -270, 50], [46, 68], 'trench_frame:a_3 timed_fans:a_3'),
  site('edge_25', 'crate', [200, -310, 50], [46, 68], 'storm_cell:a_3 trench_suit:legs_2'),
  site('edge_26', 'trail', [-430, -330, 60], [46, 68], 'hull_armour:b_3 fine_cutter:part_3'),
  // In the rooms under the ledges, where the current has carried them in.
  site('edge_27', 'crate', [185, -246, 12], [55, 66], 'hull_armour:a_4 trench_frame:b_3', -53),
  site('edge_28', 'crate', [-490, -148, 11], [44, 54], 'storm_cell:b_3 lacquered_hull:a_3', -41),
  site('edge_29', 'crate', [343, -515, 13], [50, 62], 'trench_suit:chest_3 race_fans:a_3', -48),
];

/** Over the edge, down to 140 m: the great machines, and what the trench wears out. */
const shelf: readonly Site[] = [
  site('shelf_1', 'hulk', [-132, -434, 26], [60, 135], 'horizon:bow horizon:ribs'),
  site('shelf_2', 'hulk', [236, 446, 34], [60, 135], 'horizon:keel horizon:side'),
  site('shelf_3', 'hulk', [-330, -330, 34], [60, 135], 'horizon:side_2 horizon:ribs_2'),
  site('shelf_4', 'hulk', [-240, -556, 34], [60, 135], 'horizon:keel_2 horizon:ribs_3'),
  site('shelf_5', 'crash', [-172, -362, 26], [60, 135], 'atlas:ball atlas:arm twin_jets:a'),
  site('shelf_6', 'crash', [146, -494, 28], [60, 135], 'atlas:back atlas:leg second_basket:a'),
  site('shelf_7', 'crash', [-470, -490, 40], [60, 135], 'atlas:arm_2 atlas:leg_2 lamp_crown:a'),
  site('shelf_8', 'rig', [-60, -330, 34], [70, 135], 'fathom_suit:chest storm_cell:a'),
  site('shelf_9', 'rig', [210, -380, 40], [70, 135], 'fathom_suit:helmet trench_frame:a'),
  site('shelf_10', 'rig', [250, 480, 34], [70, 135], 'fathom_suit:legs hull_armour:a'),
  site('shelf_11', 'rig', [-20, -664, 26], [70, 135], 'fathom_suit:chest_2 twin_jets:b'),
  site('shelf_12', 'crate', [284, -430, 26], [60, 135], 'trench_frame:b storm_cell:b lamp_crown:b'),
  site(
    'shelf_13',
    'crate',
    [-380, -400, 40],
    [60, 135],
    'hull_armour:b second_basket:b twin_jets:a_2',
  ),
  site('shelf_14', 'crate', [222, -628, 24], [60, 135], 'trench_frame:a_2 lamp_crown:a_2'),
  site(
    'shelf_15',
    'crate',
    [302, 636, 28],
    [60, 135],
    'storm_cell:a_2 hull_armour:a_2 second_basket:a_2',
  ),
];

/** The halls that the rifts have opened, to 325 m. */
const trench: readonly Site[] = [
  site('trench_1', 'rig', [-50, -396, 34], [300, 326], 'draught_suit:chest pressure_ribs:a', -240),
  site('trench_2', 'rig', [118, -616, 30], [230, 326], 'draught_suit:helmet deep_frame:a', -250),
  site('trench_3', 'rig', [290, 610, 30], [150, 250], 'draught_suit:legs heavy_cutter:a', -168),
  site('trench_4', 'rig', [-290, -402, 34], [230, 326], 'draught_suit:chest_2 long_cells:a', -240),
  site(
    'trench_5',
    'crate',
    [-612, -292, 30],
    [180, 326],
    'evening_lamp:case silent_screws:a heavy_plating:a',
    -198,
  ),
  site(
    'trench_6',
    'crate',
    [100, -446, 34],
    [230, 326],
    'flood_array:a deep_frame:b pressure_ribs:b',
    -250,
  ),
  site(
    'trench_7',
    'crate',
    [-326, -534, 24],
    [150, 300],
    'heavy_cutter:b long_cells:b evening_lamp:part',
    -222,
  ),
  site(
    'trench_8',
    'crate',
    [266, 518, 24],
    [150, 250],
    'silent_screws:b flood_array:b heavy_plating:b',
    -214,
  ),
  site(
    'trench_9',
    'crate',
    [-660, 154, 34],
    [150, 326],
    'pressure_ribs:a_2 heavy_cutter:a_2 deep_frame:a_2',
    -184,
  ),
  site(
    'trench_10',
    'crate',
    [-548, -404, 30],
    [230, 326],
    'evening_lamp:part_2 long_cells:a_2 silent_screws:a_2',
    -208,
  ),
  site('trench_11', 'crate', [298, 690, 30], [150, 326], 'flood_array:a_2 heavy_plating:a_2', -212),
];

/** Under the floor. Weighted lines went down through the hole with empty things on them. */
const under: readonly Site[] = [
  site('fall_1', 'rig', [88, -500, 40], [390, 432], 'draught_frame:a draught_brace:a', -350),
  site('fall_2', 'crate', [140, -560, 34], [390, 432], 'draught_brace:b draught_frame:b', -365),
  site('fall_3', 'crate', [6, -572, 34], [390, 432], 'draught_frame:a_2 draught_brace:a_2', -375),
  site('wood_1', 'rig', [-128, -590, 36], [500, 550], 'kiln_suit:chest kiln_suit:legs', -465),
  site('wood_2', 'rig', [-240, -536, 40], [500, 550], 'kiln_suit:helmet', -480),
  site('wood_3', 'rig', [-232, -648, 34], [500, 550], 'kiln_suit:chest_2', -480),
  site('kilns_1', 'rig', [-420, -512, 34], [600, 657], 'still_suit:chest still_frame:a', -590),
  site(
    'kilns_2',
    'rig',
    [-400, -580, 30],
    [600, 657],
    'still_suit:helmet still_brace:a vigil_lamp:case',
    -590,
  ),
  site(
    'kilns_3',
    'rig',
    [-512, -556, 34],
    [600, 657],
    'still_suit:legs still_frame:b vigil_lamp:part',
    -595,
  ),
  site('kilns_4', 'crate', [-450, -540, 30], [600, 657], 'still_suit:chest_2 still_brace:b', -590),
  site(
    'kilns_5',
    'crate',
    [-410, -480, 30],
    [600, 657],
    'still_frame:a_2 still_brace:a_2 vigil_lamp:part_2',
    -590,
  ),
  site('wood_4', 'crate', [-128, -640, 36], [500, 550], 'leaning_vanes:a', -480),
  site('wood_5', 'trail', [-276, -556, 34], [500, 550], 'leaning_vanes:b', -480),
  site('wood_6', 'crate', [-180, -548, 34], [500, 550], 'leaning_vanes:a_2', -480),
  site('still_1', 'rig', [-262, -478, 40], [700, 752], 'pearl_cell:a pearl_bank:a', -690),
  site('still_2', 'crate', [-80, -580, 44], [700, 752], 'pearl_bank:b pearl_cell:b', -690),
  site('still_3', 'rig', [76, -540, 44], [700, 752], 'pearl_cell:a_2 pearl_bank:a_2', -690),
];

/** By the file that they are written to. */
export const sites: Readonly<Record<string, readonly Site[]>> = {
  bay,
  shallows,
  edge,
  shelf,
  trench,
  under,
};
