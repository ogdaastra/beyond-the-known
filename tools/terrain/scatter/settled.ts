/**
 * How many sites each kind had before `stretches.ts` last added some in the long empty parts of the
 * sea and of the land.
 * They stay as they are. Whatever comes after them belongs to that tool, and `index.ts` keeps it.
 */
export const settled: Readonly<Record<string, number>> = {
  dep_charge_spar: 60,
  dep_glow_gel: 27,
  dep_shell_chalk: 17,
  dep_ribbon_weed: 21,
  dep_black_nodule: 88,
  dep_vent_sulphur: 39,
  dep_weightstone: 72,
  dep_sponge_glass: 52,
  dep_tide_pearl: 65,
  dep_ember_ochre: 51,
  dep_trench_iron: 90,
  dep_fire_ice: 94,
  dep_abyss_floss: 121,
  dep_citron_spar: 81,
  dep_lamp_tallow: 172,
  dep_fathom_stone: 125,
  dep_glass_sand: 18,
  dep_tide_salt: 12,
  dep_iron_slate: 31,
  dep_copper_bloom: 31,
  dep_horn_fibre: 25,
  dep_amber_resin: 18,
  dep_clear_spar: 22,
  dep_rust_clay: 17,
  dep_grey_basalt: 11,
  dep_pale_tin: 16,
  dep_storm_glass: 15,
  dep_cloud_moss: 16,
  dep_dusk_oil: 16,
  dep_rain_nectar: 15,
};
/**
 * The same before `lairs.ts` laid some in the ground of dangerous animals, for the kinds that it uses.
 * Whatever comes after them belongs to that tool, and `index.ts` keeps it.
 */
export const unguarded: Readonly<Record<string, number>> = {
  dep_charge_spar: 60,
  dep_tide_pearl: 65,
  dep_sponge_glass: 52,
  dep_black_nodule: 88,
  dep_weightstone: 72,
  dep_abyss_floss: 121,
  dep_fire_ice: 94,
  dep_trench_iron: 90,
  dep_citron_spar: 81,
  dep_fathom_stone: 125,
  dep_shed_bell: 23,
  dep_bladder_skin: 19,
  dep_hangwood: 15,
  dep_brine_rose: 14,
  dep_peacock_ore: 17,
  dep_amber_resin: 31,
  dep_rain_nectar: 27,
  dep_rust_clay: 22,
  dep_lamp_tallow: 172,
};
/**
 * The same before `hollows.ts` laid some in the caves between the shelf and the deep, and at their
 * mouths. What comes after them belongs to that tool, and nothing guards it.
 */
export const outside: Readonly<Record<string, number>> = {
  dep_abyss_floss: 179,
  dep_sponge_glass: 83,
  dep_weightstone: 124,
  dep_black_nodule: 134,
  dep_ring_stone: 6,
  dep_tide_pearl: 98,
  dep_lamp_tallow: 190,
  dep_trench_iron: 146,
  dep_citron_spar: 133,
  dep_fire_ice: 109,
};
/**
 * The same before `hollows.ts` was run again, for the caves that link the ledges and valleys in the
 * slope. What the first run laid stays as it is, and only what comes after these is laid anew.
 */
export const linked: Readonly<Record<string, number>> = {
  dep_abyss_floss: 202,
  dep_sponge_glass: 94,
  dep_weightstone: 137,
  dep_black_nodule: 144,
  dep_ring_stone: 13,
  dep_tide_pearl: 104,
  dep_lamp_tallow: 200,
  dep_trench_iron: 150,
  dep_citron_spar: 138,
  dep_fire_ice: 109,
};
/** Whether the site with this number is one that no animal minds. */
export const isFree = (id: string, site: number): boolean =>
  site < (unguarded[id] ?? Infinity) || site >= (outside[id] ?? Infinity);
