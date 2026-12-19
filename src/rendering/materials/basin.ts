import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
} from 'three';
import type { RenderService } from '../../contracts';

const sand = new Color(0xbfa987);
const salt = new Color(0xe2d7bb);
const face = new Color(0x635959);
const wet = new Color(0x856b59);
const bed = new Color(0x51696a);
const { smoothstep } = MathUtils;

/** World metres above sea datum and the up component of a unit surface normal. */
export function basinTint(height: number, up: number, target: Color): Color {
  // Wind-scoured high shelves. A pale deposit also gathers just above the wet edge.
  const rim = smoothstep(height, 16, 46);
  const strand = 1 - smoothstep(Math.abs(height - 1.5), 0, 2.5);
  target.copy(sand).lerp(salt, 0.65 * Math.max(rim, strand));
  // Expose the darker rock below the crust between roughly 20 and 50 degrees.
  target.lerp(face, 1 - smoothstep(up, 0.64, 0.94));
  target.lerp(wet, 0.72 * (1 - smoothstep(height, -0.5, 1.5)));
  return target.lerp(bed, 1 - smoothstep(height, -6, 0));
}

/** One linear RGB8 per vertex. Shared halo normals keep both LODs identical at borders. */
export function colourBasinTile(geometry: BufferGeometry, originY: number): void {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  if (
    !geometry.hasAttribute('position') ||
    !geometry.hasAttribute('normal') ||
    positions.count !== normals.count
  )
    throw new Error('Terrain requires one normal per vertex');
  const rgb = new BufferAttribute(new Uint8Array(positions.count * 3), 3, true);
  const tint = new Color();
  for (let i = 0; i < positions.count; i++) {
    basinTint(originY + positions.getY(i), normals.getY(i), tint);
    rgb.setXYZ(i, tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', rgb);
}

type TerrainView = Pick<RenderService, 'add' | 'remove' | 'quality'>;

/**
 * Pass only to the terrain stream at composition time. It owns the shared Lambert
 * material and disposes it and each geometry. Leave other render clients unchanged.
 */
export function createBasinTerrainView(render: TerrainView): TerrainView {
  return {
    get quality() {
      return render.quality;
    },
    add(object, layer) {
      const tile: Mesh | null = object instanceof Mesh ? object : null;
      if (
        (layer === undefined || layer === 'world') &&
        tile &&
        tile.material instanceof MeshLambertMaterial &&
        !tile.material.map &&
        !tile.geometry.hasAttribute('color')
      ) {
        colourBasinTile(tile.geometry, object.position.y);
        const material = tile.material;
        if (!material.vertexColors) {
          material.color.setHex(0xffffff);
          material.emissive.setHex(0);
          material.vertexColors = true;
          material.needsUpdate = true;
        }
      }
      render.add(object, layer);
    },
    remove(object) {
      render.remove(object);
    },
  };
}
