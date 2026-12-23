import { MeshLambertMaterial } from 'three';
import type { LandSkin } from '../../world';
import type { Finish } from './coast';
import { scatterScree } from './scree';
import { createStrand } from './strand';

/** How the land looks: painted rock and soil, loose stone and grass on it, and foam at its edge. */
export function createLandSkin(finish?: Finish): LandSkin & { dispose(): void } {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.name = 'land';
  // The colours come with a fourth part: how much of the sky each corner can see.
  finish?.(material, 'grain');
  material.defines = { ...material.defines, BTK_STONE: 0, BTK_LAND: 1 };
  const strand = createStrand();
  return {
    material,
    dress(land) {
      strand.add(land);
      const clear = scatterScree(land);
      return () => {
        strand.remove(land.root);
        clear?.();
      };
    },
    dispose() {
      material.dispose();
    },
  };
}
