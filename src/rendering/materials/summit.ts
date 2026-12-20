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

export function attachSummit(
  render: Pick<RenderService, 'assets' | 'add' | 'remove'>,
  finish?: Finish,
) {
  let active = true;
  const stone = new MeshLambertMaterial({ emissive: 0x17131a });
  stone.color.setScalar(1.31);
  finish?.(stone, 'cliff');
  const lod = new LOD();
  lod.name = 'basin-summit';
  lod.position.set(32, 16, 52);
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
        for (const level of [0, 1]) {
          const model = lease.asset.scene.getObjectByName('foot-' + String(level));
          if (!(model instanceof Mesh)) continue;
          const batch = new InstancedMesh((model as Mesh).geometry, stone, beds.length);
          batch.name = 'summit-rock-' + String(level);
          batch.visible = false;
          for (const [i, [x, y, z, yaw, pitch, roll, w, h, d, hex]] of beds.entries()) {
            const turn = new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
            const base = new Vector3(x, y, z).sub(lod.position);
            batch.setMatrixAt(i, new Matrix4().compose(base, turn, new Vector3(w, h, d)));
            batch.setColorAt(i, new Color(hex));
          }
          batches.push(batch);
          lod.addLevel(batch, level ? 48 : 0, 0.1);
        }
        lod.addLevel(new Group(), 155, 0.1);
        render.add(lod);
      })
      .catch((error: unknown) => {
        if (active) console.warn('Summit scan unavailable', error);
      });
  return () => {
    active = false;
    render.remove(lod);
    for (const batch of batches) batch.dispose();
    stone.dispose();
    release?.();
  };
}
