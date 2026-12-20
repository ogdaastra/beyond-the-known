import {
  Color,
  Group,
  InstancedMesh,
  LOD,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Euler,
  Vector3,
} from 'three';
import url from '../../../assets/models/shelf-rock.glb?url';
import type { RenderService } from '../../contracts';
import type { Finish } from './coast';
import { overlooks } from './overlooks';

// Seat the long side of the rock scan on the two exposed faces of the
// starting ridge. A positive pitch turns its upper surface towards the path.
// Centre, yaw, pitch, roll, scale, colour. The navigable apron stays clear.
const beds = [
  [32.2, 20.1, 50.4, -0.58, 0.65, -0.17, 0.72, 1.41, 0.83, 0xe8c7aa],
  [30.1, 16.6, 51.2, -0.91, 1.12, 0.08, 0.93, 1.48, 1.39, 0xb69884],
  [33.9, 17.5, 53.3, -0.36, 0.94, 0.12, 0.89, 1.33, 1.46, 0xb7a89f],
  [31.6, 13.6, 54.4, -0.58, 1.25, 0.13, 0.87, 1.69, 1.1, 0xc3a28a],
  [37.4, 14.2, 52.3, 0.16, 1.02, -0.15, 0.86, 1.69, 1.66, 0xba9c89],
  [33.5, 19.6, 52.1, -0.47, 1.01, -0.31, 0.87, 1.37, 1.07, 0xcead91],
] as const;

type Bed = readonly [
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  roll: number,
  width: number,
  height: number,
  depth: number,
  tint: number,
];
export type Profile = {
  name: string;
  centre: readonly [number, number, number];
  near: number;
  range: number;
  beds: readonly Bed[];
};

// The long axes tilt into the existing slopes. Keep the split crown two
// distinct heights and let the narrower, warmer profile end in a blade.
const profiles: Profile[] = [
  ...overlooks,
  { name: 'summit', centre: [32, 16, 52], near: 48, range: 155, beds },
  {
    name: 'west-crown',
    centre: [-80, 14, -159],
    near: 43,
    range: 174,
    beds: [
      [-82.9, 21.3, -161.5, 0.36, 0.46, -0.12, 0.89, 1.83, 1.84, 0xf6d7ac],
      [-81.6, 18.3, -156.7, 0.43, 1.08, -0.13, 0.88, 2.05, 1.55, 0xe5bc97],
      [-83.4, 13.5, -156.2, 0.65, 1.18, -0.06, 0.7, 2.38, 2.25, 0xb39386],
      [-80.6, 10.7, -153.4, 0.32, 1.28, -0.16, 0.88, 1.88, 2.08, 0xcead8d],
      [-78.5, 15.3, -156.7, 0.98, 1.21, 0.3, 0.62, 1.52, 1.94, 0xb8b7ad],
      [-78.9, 5.4, -152.6, 0.44, 1.31, 0.03, 0.86, 1.39, 1.74, 0x879b96],
      [-79.7, 17.07, -155.7, 0.71, 1.19, 0.18, 0.66, 1.83, 1.42, 0xdfb293],
      [-77.5, 11.23, -155.66, 0.83, 1.21, -0.14, 0.81, 1.48, 1.91, 0xa69281],
      [-77.7, 6.5, -154.1, 0.67, 1.04, -0.33, 0.79, 1.75, 1.96, 0x8c867b],
      [-80.2, 1.2, -151.44, 0.46, 1.21, -0.16, 1.12, 1.64, 1.95, 0x728791],
      [-76.4, 1.4, -153.12, 0.27, 1.4, 0.15, 0.9, 1.72, 1.82, 0x617683],
      [-74.6, 2.6, -156.62, 0.61, 1.37, -0.08, 0.73, 1.56, 1.84, 0x778584],
      [-74.8, 15.6, -162.3, 0.38, 0.64, 0.11, 0.54, 1.52, 1.22, 0xf4d0a5],
      [-74.4, 11.9, -159.2, 0.14, 1.1, 0.1, 0.54, 1.57, 1.85, 0xd2a786],
      [-73.2, 7.6, -158.5, 0.72, 1.19, 0.16, 0.41, 1.83, 2.17, 0xbb9e8f],
    ],
  },
  {
    name: 'east-blade',
    centre: [-46, 16, -177],
    near: 43,
    range: 174,
    beds: [
      [-46.3, 24, -176.8, -0.35, 1.07, -0.13, 0.325, 1.5, 2.18, 0xffdfb7],
      [-47.6, 20.4, -175.4, -0.48, 1.32, -0.09, 0.48, 1.77, 2.01, 0xe8b58c],
      [-45.5, 18.8, -174.2, 0.09, 1.26, 0.22, 0.53, 1.28, 1.9, 0xe7c298],
      [-47.6, 13.7, -172.7, -0.29, 1.35, -0.18, 0.89, 1.65, 2.02, 0xc28565],
      [-48.3, 8.1, -171.9, -0.7, 1.33, 0.09, 0.82, 1.96, 2.21, 0x8d867c],
      [-46.8, 5.9, -171.1, -0.24, 1.38, -0.19, 0.76, 1.52, 1.9, 0xc1a08f],
      [-48, 2.1, -170.92, -0.43, 1.35, 0.13, 0.94, 1.71, 2.07, 0x697d80],
      [-44.1, 3.16, -171.67, -0.31, 1.25, -0.27, 0.85, 1.73, 2.24, 0x7a8681],
      [-41.34, 1.51, -173.1, 0.17, 1.21, -0.19, 0.66, 1.74, 1.5, 0x667580],
      [-42, 6.6, -174.2, -0.46, 1, 0.14, 0.46, 1.17, 1.58, 0xafaf9f],
    ],
  },
];

export function attachSummit(
  render: Pick<RenderService, 'assets' | 'add' | 'remove'>,
  finish?: Finish,
) {
  let active = true;
  const stone = new MeshLambertMaterial({ emissive: 0x17131a });
  stone.color.setScalar(1.31);
  finish?.(stone, 'cliff');
  const roots: LOD[] = [];
  const batches: InstancedMesh[] = [];
  let release: (() => void) | undefined;
  if (render.assets)
    void render.assets
      .loadModel(url)
      .then((lease) => {
        if (!active) {
          lease.release();
          return;
        }
        release = () => {
          lease.release();
        };
        for (const { name, centre, near, range, beds } of profiles) {
          const lod = new LOD();
          lod.name = 'basin-' + name;
          lod.position.set(...centre);
          for (const level of [0, 1]) {
            const model = lease.asset.scene.getObjectByName('foot-' + String(level));
            if (!(model instanceof Mesh)) continue;
            const batch = new InstancedMesh((model as Mesh).geometry, stone, beds.length);
            batch.name = name + '-rock-' + String(level);
            batch.visible = false;
            for (const [i, [x, y, z, yaw, pitch, roll, w, h, d, hex]] of beds.entries()) {
              const turn = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
              const base = new Vector3(x, y, z).sub(lod.position);
              batch.setMatrixAt(i, new Matrix4().compose(base, turn, new Vector3(w, h, d)));
              batch.setColorAt(i, new Color(hex));
            }
            batches.push(batch);
            lod.addLevel(batch, level ? near : 0, 0.1);
          }
          lod.addLevel(new Group(), range, 0.1);
          roots.push(lod);
          render.add(lod);
        }
      })
      .catch((error: unknown) => {
        if (active) console.warn('Summit scan unavailable', error);
      });
  return () => {
    active = false;
    for (const lod of roots) render.remove(lod);
    for (const batch of batches) batch.dispose();
    stone.dispose();
    release?.();
  };
}
