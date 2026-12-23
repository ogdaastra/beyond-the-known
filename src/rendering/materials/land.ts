import { DataTexture, MeshLambertMaterial, type Texture } from 'three';
import type { LandSkin } from '../../contracts';
import type { createCoastFinishes } from './coast';
import { createScree } from './scree';
import { createStrand } from './strand';

/** How the land looks: painted rock and soil, loose stone and grass on it, and foam at its edge. */
export function createLandSkin(
  coast?: ReturnType<typeof createCoastFinishes>,
): LandSkin & { dispose(): void } {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.name = 'land';
  material.defines = { ...material.defines, BTK_STONE: 0, BTK_LAND: 1 };
  const plain = new DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
  plain.needsUpdate = true;
  const maps: Record<'cliffMap' | 'gravelMap', { value: Texture | null }> = {
    cliffMap: { value: plain },
    gravelMap: { value: plain },
  };
  material.userData['maps'] = maps;
  coast?.finish(material, 'grain');
  coast?.fill(maps.cliffMap, 'cliff');
  coast?.fill(maps.gravelMap, 'gravel');
  // Each corner also says what lies on it.
  material.userData['grow'] = ((shader) => {
    shader.vertexShader =
      'attribute vec4 floorOf;\nvarying vec4 floorKind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloorKind = floorOf;',
      );
  }) satisfies MeshLambertMaterial['onBeforeCompile'];
  const strand = createStrand();
  const scree = createScree();
  return {
    material,
    dress(land) {
      strand.add(land);
      const clear = scree.scatter(land);
      return () => {
        strand.remove(land.root);
        clear?.();
      };
    },
    dispose() {
      material.dispose();
      plain.dispose();
      scree.dispose();
    },
  };
}
