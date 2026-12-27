import { readdirSync, readFileSync } from 'node:fs';
import { moduleDefinitionSchema, type Vec3 } from '../../src/contracts';
import type { Structure } from '../../src/core/walls';
import { panesOf } from '../../src/expedition/home-panes';
import { HomeWalls } from '../../src/expedition/home-walls';
import { Habitats, type HomeSave } from '../../src/expedition/habitats';
import { WindowLife } from '../../src/wildlife';
import { stage } from './sea-stage';

const folder = 'content/modules';
const modules = readdirSync(folder)
  .filter((name) => name.endsWith('.json'))
  .flatMap((name) => JSON.parse(readFileSync(`${folder}/${name}`, 'utf8')) as unknown[])
  .map((entry) => moduleDefinitionSchema.parse(entry));

/** The same luck every time. */
export function luck(seed: number): () => number {
  let n = seed;
  return () => {
    n = (n * 1664525 + 1013904223) >>> 0;
    return n / 2 ** 32;
  };
}

/** Somebody at home on the real bed, in a room with four round windows and one with a wide one. */
export async function atHome(
  [x, , z]: Vec3,
  hour: number,
  { seed = 1, rooms = ['hab_room'], heading = 0.4 } = {},
) {
  const habitats = new Habitats(
    modules,
    () => 10,
    () => 0,
  );
  const built: Structure[] = [];
  const here = await stage([x, -5, z], hour, 90, () => built);
  const { sea } = here.living;
  // Legs hold it clear of the highest ground under it.
  const beds = [-3, 0, 3].flatMap((dx) =>
    [-3, 0, 3].map((dz) => sea.floor(x + dx, z + dz) ?? -Infinity),
  );
  const origin: [number, number, number] = [x, Math.max(...beds) + 0.35, z];
  const save: HomeSave = {
    ...{ id: 1, origin, heading, charge: 30, storage: [] },
    pieces: rooms.map((module, i) => ({
      ...{ id: i + 1, module, x: i ? 4 : 0, y: 0, z: 0, turn: 0, host: null, bay: null },
      depth: 5,
    })),
  };
  habitats.restore([save]);
  const [home] = habitats.homes;
  if (!home) throw new Error('No home');
  built.push(...new HomeWalls(habitats).all());
  const panes = panesOf(habitats, home);
  const { camera } = here;
  const state = { dim: false, torch: false, home: true };
  const windows = new WindowLife(
    {
      outlook: () => (state.home ? { panes, dim: state.dim } : null),
      ...{ seat: () => null, torch: () => state.torch, watch: () => () => undefined },
    },
    ...([here.living, here.open, here.giants, here.slopes, luck(seed)] as const),
  );
  windows.init(here.services);
  const eye = (dx: number, dz: number) => {
    camera.position.set(...home.toWorld(dx, 1.5, dz));
    camera.updateMatrixWorld();
  };
  eye(0, 0);
  return {
    ...{ ...here, sea, home, panes, windows, state, camera, eye },
    look(at: Vec3) {
      camera.lookAt(...at);
      camera.updateMatrixWorld();
    },
    /** The rest of the sea can be left to wait. */
    step(dt: number, sea = dt) {
      if (sea) here.step(sea);
      windows.update(dt);
    },
  };
}
