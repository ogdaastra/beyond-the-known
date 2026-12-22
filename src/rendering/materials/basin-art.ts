import { Group, Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';
import url from '../../../assets/models/placeholder/basin.glb?url';
import type { GameServices, RenderService, Vec3 } from '../../contracts';
import { createCoastalPlants, type PlantSite } from './coastal';
import type { Finish } from './coast';
import { seatOverlook } from './approaches';
import { landmarkCuts } from './landmark-cuts';
import { landmarkKeys } from './landmarks';

interface Site {
  readonly id: string;
  readonly position: Vec3;
  readonly yawDegrees: number;
}

// Subscribe before createWorld: the first load event precedes its resolution.
export function attachBasinArt(
  bus: GameServices['bus'],
  render: Pick<RenderService, 'add' | 'remove' | 'assets'>,
  sites: readonly Site[],
  patches: readonly (readonly PlantSite[])[],
  tileSize: number,
  finish?: Finish,
) {
  const tile = ([x, , z]: Vec3) => [Math.floor(x / tileSize), Math.floor(z / tileSize)].join(',');
  const growth: ReturnType<typeof createCoastalPlants>[] = [];
  const resident = new Map<string, () => void>();
  function evict(chunk: string) {
    resident.get(chunk)?.();
    resident.delete(chunk);
  }
  const offLoad = bus.on('world:chunk-loaded', ({ chunk, lod }) => {
    evict(chunk);
    const level = lod === 'full' ? 0 : 1;
    const local = sites.filter(
      (site) => tile(site.position) === chunk && /^basin_site_\d{2}$/.test(site.id),
    );
    const plants = patches
      .filter((patch) => patch[0] && tile(patch[0].foot) === chunk)
      .map((patch) => createCoastalPlants(patch, finish));
    if (!local.length && !plants.length) return;
    const root = new Group();
    root.name = 'basin-art-' + chunk;
    for (const patch of plants) {
      patch.setLevel(level);
      root.add(patch.group);
      growth.push(patch);
    }
    render.add(root);
    // Keep fog hooks off immutable library materials.
    const stone = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      emissive: 0x102426,
    });
    finish?.(stone, 'rock');
    const models = new Group();
    const trim: BufferGeometry[] = [];
    let skirt: ReturnType<typeof seatOverlook> | undefined;
    let active = true;
    let release: (() => void) | undefined;
    resident.set(chunk, () => {
      active = false;
      render.remove(root);
      render.remove(models);
      for (const patch of plants) {
        growth.splice(growth.indexOf(patch), 1);
        patch.dispose();
      }
      models.clear();
      skirt?.dispose();
      for (const geometry of trim) geometry.dispose();
      stone.dispose();
      release?.();
    });
    if (!local.length || !render.assets) return;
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
        for (const site of local) {
          const key = landmarkKeys[Number(site.id.slice(-2)) - 1];
          if (!key) continue;
          const source = lease.asset.scene.getObjectByName(key + '-' + String(level));
          if (!(source instanceof Mesh)) continue;
          const geometry = (source as Mesh).geometry;
          if (key === 'overlook') skirt = seatOverlook(geometry);
          const clone = new Mesh(key === 'overlook' ? skirt : geometry, stone);
          const relief = level === 0 ? landmarkCuts(key) : undefined;
          if (relief) {
            trim.push(relief);
            const cuts = new Mesh(relief, stone);
            cuts.receiveShadow = true;
            cuts.name = 'landmark-relief';
            clone.add(cuts);
          }
          clone.name = site.id;
          clone.position.set(...site.position);
          clone.rotation.y = (site.yawDegrees * Math.PI) / 180;
          clone.receiveShadow = true;
          models.add(clone);
        }
        render.add(models);
      })
      .catch((error: unknown) => {
        if (active) console.warn('Basin art unavailable', error);
      });
  });
  const offUnload = bus.on('world:chunk-unloaded', ({ chunk }) => {
    evict(chunk);
  });
  return {
    pose(seconds: number, still: boolean, wind?: number) {
      for (const patch of growth) patch.pose(seconds, still, wind);
    },
    dispose() {
      offLoad();
      offUnload();
      for (const chunk of resident.keys()) evict(chunk);
    },
  };
}
