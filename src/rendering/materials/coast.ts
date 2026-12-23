import {
  RepeatWrapping,
  type MeshLambertMaterial,
  type MeshStandardMaterial,
  type Texture,
} from 'three';
import grain from '../../../assets/textures/coast-grain.ktx2?url';
import gravel from '../../../assets/textures/coast-gravel.ktx2?url';
import cliff from '../../../assets/textures/coast-cliff.ktx2?url';
import rock from '../../../assets/textures/coast-rock.ktx2?url';
import vane from '../../../assets/textures/coast-vane.ktx2?url';
import type { RenderService } from '../../contracts';

const sources = { grain, gravel, rock, cliff, vane };
type Surface = MeshLambertMaterial | MeshStandardMaterial;
export type Finish = (material: Surface, key: keyof typeof sources) => void;

/** One set per active basin. Borrowers can come and go while the atlas decodes. */
export function createCoastFinishes({ assets }: Pick<RenderService, 'assets'>) {
  const holds: (() => void)[] = [];
  let disposed = false;

  async function load(url: string, install: (texture: Texture) => void) {
    if (!assets) return;
    try {
      const lease = await assets.loadTexture(url);
      if (disposed) {
        lease.release();
        return;
      }
      holds.push(() => {
        lease.release();
      });
      install(lease.asset);
    } catch (error) {
      if (!disposed) console.warn('Coastal detail unavailable', error);
    }
  }
  function surface(key: keyof typeof sources) {
    const borrowers = new Set<Surface>();
    const slots = new Set<{ value: Texture | null }>();
    let map: Texture | undefined;
    function apply(material: Surface) {
      if (!map) return;
      material.map = map;
      material.needsUpdate = true;
    }
    void load(sources[key], (texture) => {
      // Never change a leased sampler. One clone serves every streamed tile.
      map = texture.clone();
      map.name = 'coast-' + key;
      if (key !== 'vane') map.wrapS = map.wrapT = RepeatWrapping;
      map.needsUpdate = true;
      borrowers.forEach(apply);
      for (const slot of slots) slot.value = map;
    });
    function forget(event: { target: Surface }) {
      event.target.removeEventListener('dispose', forget);
      borrowers.delete(event.target);
    }
    return {
      bind(material: Surface) {
        borrowers.add(material);
        material.addEventListener('dispose', forget);
        apply(material);
      },
      fill(slot: { value: Texture | null }) {
        slots.add(slot);
        if (map) slot.value = map;
      },
      dispose() {
        slots.clear();
        for (const material of borrowers) {
          material.removeEventListener('dispose', forget);
          if (material.map === map) {
            material.map = null;
            material.needsUpdate = true;
          }
        }
        borrowers.clear();
        map?.dispose();
      },
    };
  }
  const maps = {
    grain: surface('grain'),
    gravel: surface('gravel'),
    cliff: surface('cliff'),
    rock: surface('rock'),
    vane: surface('vane'),
  };
  const finish: Finish = (material, key) => {
    if (!disposed) maps[key].bind(material);
  };
  return {
    finish,
    /** For a shader that lays the map on by itself. */
    fill(slot: { value: Texture | null }, key: keyof typeof sources) {
      if (!disposed) maps[key].fill(slot);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of Object.values(maps)) entry.dispose();
      for (const release of holds) release();
    },
  };
}
