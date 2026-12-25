/**
 * What the data plates on the wrecks taught before plans were pieced together from broken
 * equipment. Only for saves from that time: whoever read them keeps what they learned.
 */
export const oldPlans: Readonly<
  Record<string, { readonly needed: number; readonly plates: readonly string[] }>
> = {
  rcp_arc_cutter: { needed: 1, plates: ['slv_sled_1:plate'] },
  rcp_core_cutter: { needed: 2, plates: ['slv_city_chest_3:plate', 'slv_city_chest_4:plate'] },
  rcp_fine_cutter: { needed: 1, plates: ['slv_drone_3:plate', 'slv_shell_2:plate'] },
  rcp_hull_armour: {
    needed: 1,
    plates: ['slv_carrier_motor:plate', 'slv_case_3:plate', 'slv_drone_4:plate'],
  },
  // Only experiments taught these at first, and there were none yet: materials gave nothing away.
  rcp_leaning_vanes: { needed: 1, plates: [] },
  rcp_pearl_bank: { needed: 1, plates: [] },
  rcp_pearl_cell: { needed: 1, plates: [] },
  rcp_long_skimmer: {
    needed: 2,
    plates: ['slv_sled_5:plate', 'slv_sled_6:plate', 'slv_sled_7:plate'],
  },
  rcp_long_tongs: { needed: 1, plates: ['slv_rover_1:plate', 'slv_shell_1:plate'] },
  rcp_race_fans: { needed: 1, plates: ['slv_sled_13:plate'] },
  rcp_sail_mantle: { needed: 2, plates: ['slv_city_chest_1:plate', 'slv_city_chest_2:plate'] },
  rcp_skimmer: { needed: 2, plates: ['slv_sled_2:plate', 'slv_sled_3:plate', 'slv_sled_4:plate'] },
  rcp_sounder: { needed: 1, plates: ['slv_sled_12:plate', 'slv_mast_1:plate'] },
  rcp_still_lamp: { needed: 1, plates: ['slv_city_chest_5:plate'] },
  rcp_timed_fans: { needed: 1, plates: ['slv_drone_1:plate', 'slv_mast_2:plate'] },
  rcp_trench_frame: {
    needed: 2,
    plates: [
      'slv_sled_carrier:plate',
      'slv_case_2:plate',
      'slv_drone_2:plate',
      'slv_rover_3:plate',
    ],
  },
  rcp_wide_frame: { needed: 1, plates: ['slv_case_1:plate', 'slv_rover_2:plate'] },
  veh_atlas: { needed: 3, plates: ['slv_shell_1:bay', 'slv_rover_3:arm', 'slv_case_3:lid'] },
  veh_horizon: {
    needed: 4,
    plates: ['slv_sled_9:bay', 'slv_sled_13:bay', 'slv_sled_14:bay', 'slv_shell_2:bay'],
  },
  veh_manta: {
    needed: 3,
    plates: ['slv_sled_8:plate', 'slv_sled_9:plate', 'slv_sled_10:plate', 'slv_sled_11:plate'],
  },
  veh_strider: {
    needed: 2,
    plates: ['slv_rover_1:wheel_front', 'slv_rover_2:wheel_front', 'slv_rover_3:wheel_front'],
  },
};
