// Marker numbers follow the placement table. Keep IDs independent of content IDs.
export const basinMarkers = {
  version: 1,
  region: 'arrival_basin',
  spawn: 'basin_pad',
  placements: [
    { id: 'basin_pad', kind: 'landmark', position: [16, 8.0, 80], yawDegrees: 0 },
    { id: 'basin_site_01', kind: 'structure', position: [24, 8.0, 84], yawDegrees: 78 },
    {
      id: 'basin_site_02',
      kind: 'landmark',
      position: [64, 15.256250381469727, 64],
      yawDegrees: 0,
    },
    { id: 'basin_site_03', kind: 'structure', position: [8, 6.0, 48], yawDegrees: 37 },
    { id: 'basin_site_04', kind: 'structure', position: [-8, 3.125, 28], yawDegrees: 37 },
    { id: 'basin_site_05', kind: 'structure', position: [0, 2.75, 12], yawDegrees: 0 },
    { id: 'basin_site_06', kind: 'structure', position: [20, 4.375, 4], yawDegrees: 40 },
    { id: 'basin_site_07', kind: 'structure', position: [32, 12.0, -24], yawDegrees: 90 },
    { id: 'basin_site_08', kind: 'landmark', position: [-20, 0.1875, 12], yawDegrees: 0 },
    { id: 'basin_site_09', kind: 'landmark', position: [-16, -1.5, -8], yawDegrees: 20 },
    { id: 'basin_site_10', kind: 'landmark', position: [-4, 1.5, -24], yawDegrees: 0 },
    { id: 'basin_site_11', kind: 'structure', position: [-12, 1.25, -40], yawDegrees: 165 },
    { id: 'basin_site_12', kind: 'structure', position: [-22, 1.1875, -52], yawDegrees: 135 },
    { id: 'basin_site_13', kind: 'structure', position: [-26, 1.125, -56], yawDegrees: 135 },
  ],
} as const;

// Ground pivots in world metres, yaw in radians. One upright group per patch.
export const basinPatches = [
  [
    { form: 'cup', foot: [-22, 0.328125, 14], height: 0.18, yaw: 0.15 },
    { form: 'cup', foot: [-24, 0.1875, 14], height: 0.26, yaw: 1.2 },
    { form: 'fan', foot: [-24, 0.5, 16], height: 0.34, yaw: 4.1 },
    { form: 'cup', foot: [-26, 0.375, 16], height: 0.15, yaw: 0.8 },
    { form: 'fan', foot: [-26, 0.703125, 18], height: 0.42, yaw: 2.7 },
    { form: 'fan', foot: [-28, 0.59375, 18], height: 0.29, yaw: 3.2 },
    { form: 'cup', foot: [-20, 0.46875, 14], height: 0.22, yaw: 1.7 },
    { form: 'fan', foot: [-18, 0.875, 16], height: 0.19, yaw: 5.8 },
  ],
  [
    { form: 'sail', foot: [-38, 0.8140318393707275, 38], height: 0.6, yaw: 0.15 },
    { form: 'sail', foot: [-40, 0.9133395552635193, 38], height: 0.42, yaw: 1.2 },
    { form: 'fan', foot: [-42, 1.170318603515625, 38], height: 0.28, yaw: 4.1 },
    { form: 'fan', foot: [-44, 0.013223322108387947, 40], height: 0.18, yaw: 0.8 },
    { form: 'sail', foot: [-36, 0.8665274381637573, 38], height: 0.54, yaw: 2.7 },
    { form: 'fan', foot: [-32, 0.011412507854402065, 40], height: 0.33, yaw: 3.2 },
    { form: 'fan', foot: [-30, 0.5819449424743652, 40], height: 0.21, yaw: 1.7 },
    { form: 'sail', foot: [-28, 0.13685853779315948, 42], height: 0.39, yaw: 5.8 },
  ],
] as const;
