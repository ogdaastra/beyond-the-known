import {
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  LOD,
  Matrix4,
  MeshStandardMaterial,
  Vector3,
} from 'three';
import type { RenderService } from '../../contracts';
import { plantGeometry } from './coastal';
import type { Finish } from './coast';
import type { Profile } from './summit';

export const overlooks: Profile[] = [
  // Two low collars on the sides of the rim walk. The frame is open north
  // to the bearings and underneath it the east-west footpath stays level.
  {
    name: 'rim-west',
    centre: [16, 12, -84],
    near: 20,
    range: 72,
    beds: [
      [9.5, 12.1, -84.15, 0.33, 0.52, 0.11, 0.59, 0.81, 0.63, 0xd0b79d],
      [10.4, 11.37, -83.6, 0.43, 1.02, -0.04, 0.54, 0.83, 0.46, 0x987a67],
      [11.6, 11.02, -83.06, 0.27, 0.98, 0.21, 0.28, 0.6, 0.33, 0xcbbba0],
      [12.92, 11.22, -82.57, 0.59, 0.47, 0.05, 0.18, 0.28, 0.25, 0xcfa681],
      [12.81, 10.92, -84.5, 0.3, 0.31, -0.06, 0.32, 0.44, 0.28, 0xa69585],
      [20.7, 12.28, -84.2, -0.62, 0.47, 0.18, 0.55, 0.67, 0.67, 0xf4d3a4],
      [20.6, 11.85, -83.6, -0.41, 0.8, 0.25, 0.51, 0.79, 0.44, 0xbf947d],
      [19.55, 11.06, -83.36, -0.54, 0.8, 0.07, 0.43, 0.74, 0.46, 0x91796d],
      [18.46, 11.02, -84.25, -0.63, 0.34, -0.1, 0.3, 0.37, 0.21, 0xcfb289],
      [18.43, 11.26, -82.62, 0.07, 0.17, 0.01, 0.16, 0.3, 0.17, 0xffdbad],
    ],
  },
  {
    name: 'rim-east',
    centre: [62, 7, -83],
    near: 20,
    range: 72,
    beds: [
      [55.76, 7.87, -82.4, 0.44, 0.64, -0.08, 0.52, 0.91, 0.63, 0xe9c798],
      [56.77, 7.27, -82.34, 0.65, 1.13, -0.21, 0.43, 0.63, 0.49, 0xa29386],
      [57.99, 6.8, -82.09, 0.21, 0.57, 0.14, 0.43, 0.52, 0.62, 0xb09270],
      [58.68, 6.49, -81.55, 0.54, 0.41, 0.18, 0.24, 0.34, 0.26, 0xf4c995],
      [58.72, 6.18, -83.79, 0.74, 0.19, 0.06, 0.37, 0.42, 0.37, 0xc1ab8d],
      [66.96, 8.17, -83.77, -0.78, 0.74, 0.15, 0.47, 0.89, 0.67, 0xeebe8d],
      [66.16, 7.41, -82.66, -0.39, 0.76, 0.21, 0.55, 0.61, 0.57, 0xc7b9a0],
      [65.24, 6.66, -82.7, -0.48, 0.95, 0.17, 0.33, 0.6, 0.32, 0x96766a],
      [65.5, 6.49, -81.5, -0.64, 0.31, 0.05, 0.28, 0.44, 0.48, 0xdabc93],
      [64.65, 5.93, -83.83, -0.41, 0.22, 0.11, 0.21, 0.36, 0.44, 0xdec9a1],
    ],
  },
];

type Fan = readonly [x: number, y: number, z: number, height: number, yaw: number];
// Wind-sheltered pockets behind the four shoulders. Narrow at the foot
// of the path. Larger fans sit above or beside the tilted rock faces.
const fans: readonly (readonly Fan[])[] = [
  [
    [11.2, 11.35, -83.62, 2.64, 0.62],
    [12, 11.11, -82, 1.31, -0.95],
    [12.9, 11.09, -82.72, 0.85, 1.7],
    [11.8, 10.64, -85.59, 2.05, 2.3],
    [13.69, 10.65, -85.02, 0.83, -0.1],
    [12.45, 10.55, -86.46, 1.22, 1.83],
    [19.56, 11.04, -83.74, 2.95, -1.58],
    [18.49, 11.04, -83, 1.38, 2.3],
    [19.04, 11.21, -82.36, 0.92, 0.23],
    [17.89, 10.91, -84.31, 0.74, 0.91],
    [20.27, 10.28, -86.28, 2.13, -0.8],
    [18.69, 10.42, -86.51, 1.25, 1.44],
  ],
  [
    [57.47, 6.7, -82, 2.19, 1.57],
    [58.34, 6.39, -82.29, 1.44, 0.06],
    [59.37, 6.3, -81.68, 0.81, -0.15],
    [57.82, 6.33, -84, 1.56, 1.36],
    [59.36, 6.25, -84.64, 1.34, 2.57],
    [59.92, 6.18, -84.12, 0.89, -1.39],
    [65.39, 6.23, -82.32, 2.32, 0.87],
    [64.77, 5.95, -82.86, 1.5, -1.82],
    [65.08, 5.94, -81.43, 0.9, -0.59],
    [65.99, 6.04, -85.61, 1.88, 0.15],
    [64, 5.89, -84.42, 0.84, 2.25],
    [64.91, 6.03, -84.63, 1.42, 0.73],
  ],
];

export function attachOverlooks(render: Pick<RenderService, 'add' | 'remove'>, finish?: Finish) {
  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.68,
    emissive: 0x32111a,
  });
  finish?.(material, 'vane');
  const leaves = [plantGeometry('fan', false), plantGeometry('fan', true)];
  const batches: InstancedMesh[] = [];
  const groups: LOD[] = [];
  for (const [i, profile] of overlooks.entries()) {
    const sites = fans[i];
    if (!sites) continue;
    const group = new LOD();
    group.name = profile.name + '-fans';
    group.position.set(...profile.centre);
    for (const [level, geometry] of leaves.entries()) {
      const batch = new InstancedMesh(geometry, material, sites.length);
      batch.name = group.name + '-' + String(level);
      for (const [j, [x, y, z, height, yaw]] of sites.entries()) {
        const centre = new Vector3(x, y, z).sub(group.position);
        const scale = new Vector3(0.64, 1, 0.64).multiplyScalar(height);
        batch.setMatrixAt(j, new Matrix4().makeRotationY(yaw).scale(scale).setPosition(centre));
        batch.setColorAt(
          j,
          new Color().setRGB(1.8 + 0.45 * Math.cos(yaw), 2.75 + Math.sin(yaw), 1.57),
        );
      }
      group.addLevel(batch, level ? profile.near : 0, 0.1);
      batches.push(batch);
    }
    group.addLevel(new Group(), profile.range, 0.1);
    render.add(group);
    groups.push(group);
  }
  return () => {
    for (const group of groups) render.remove(group);
    for (const batch of batches) batch.dispose();
    for (const geo of leaves) geo.dispose();
    material.dispose();
  };
}
