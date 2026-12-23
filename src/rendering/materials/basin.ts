import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  type Object3D,
  Color,
  MathUtils,
  InstancedMesh,
  Mesh,
  MeshLambertMaterial,
} from 'three';
import { weatherAprons } from './approaches';
import type { RenderService } from '../../contracts';

import { outerWear, trailWear } from './walk';
import { dressPassage } from './passage';
import { shelfLight } from './grade';
import { CITY_EDGE, cityGround } from './city-ground';
import { scatterScree } from './scree';
import { createStrand } from './strand';
import type { Finish } from './coast';
import { breakCorners, fractureRock, createRockShade, landingTint, rockTint } from './stone';

const iron = new Color(0xba745c);
const shale = new Color(0x435769);
const chalk = new Color(0xf4d6a3);
const sand = new Color(0xbfa987);
const salt = new Color(0xe2d7bb);
const face = new Color(0x635959);
const wet = new Color(0x574745);
const bed = new Color(0x51696a);
const silt = new Color(0xbad2a3);
const basalt = new Color(0x16253b);
const { smoothstep } = MathUtils;

/** World metres above sea datum and the up component of a unit surface normal. */
export function basinTint(height: number, up: number, target: Color): Color {
  // Wind-scoured high shelves. A pale deposit also gathers just above the wet edge.
  const rim = smoothstep(height, 16, 46);
  const strand = 1 - smoothstep(Math.abs(height - 1.5), 0, 2.5);
  target.copy(sand).lerp(salt, 0.65 * Math.max(rim, strand));
  // Expose the darker rock below the crust between roughly 20 and 50 degrees.
  target.lerp(face, 1 - smoothstep(up, 0.64, 0.94));
  target.lerp(wet, 0.91 * (1 - smoothstep(height, 0.04, 1.15)));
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
export function createBasinTerrainView(
  render: TerrainView,
  finish?: Finish,
  anchors: Parameters<typeof weatherAprons>[0] = [],
): TerrainView {
  const apron = weatherAprons(anchors);
  const shade = createRockShade();
  const strand = createStrand();
  const scree = new Map<Object3D, () => void>();
  const tunnels = new Map<Object3D, () => void>();
  const shelves = new Map<Object3D, MeshLambertMaterial>();
  return {
    get quality() {
      return render.quality;
    },
    add(object, layer) {
      const tile: Mesh | null = object instanceof Mesh ? object : null;
      if (
        tile &&
        (tile.name === 'shelf-west' || tile.name === 'shelf-east') &&
        !tile.geometry.hasAttribute('color')
      ) {
        tunnels.set(tile, dressPassage(tile, finish));
      }
      if (
        tile?.name === 'basin-trail' &&
        tile.material instanceof MeshLambertMaterial &&
        !tile.geometry.hasAttribute('uv')
      ) {
        trailWear(tile.geometry);
        finish?.(tile.material, 'gravel');
      }
      if (
        (layer === undefined || layer === 'world') &&
        tile &&
        tile.material instanceof MeshLambertMaterial &&
        !tile.geometry.hasAttribute('color')
      ) {
        const shelf = tile.geometry instanceof BoxGeometry;
        const landing = shelf && !(object instanceof InstancedMesh);
        if (tile.geometry instanceof BoxGeometry) {
          if (tile.name === 'basin-outcrops') fractureRock(tile.geometry);
          else breakCorners(tile.geometry);
        }
        const islands = tile.geometry.getAttribute('uv');
        colourBasinTile(tile.geometry, object.position.y);

        // World owns the shared ground material and geometry. A ledge needs
        // a different sampler, but follows the same remove and reload path.
        const material = shelf ? new MeshLambertMaterial() : tile.material;
        if (shelf) {
          shelves.set(tile, material);
          tile.material = material;
        }
        const uv = new BufferAttribute(
          new Float32Array(tile.geometry.getAttribute('position').count * 2),
          2,
        );
        const pos = tile.geometry.getAttribute('position');
        const normal = tile.geometry.getAttribute('normal');
        const base = tile.geometry.getAttribute('color');
        // Only the two northern height fields need values above one. Retain
        // the shared map, render material and RGB8 boundary samples.
        const wide = !shelf && tile.position.z < -128;
        const colors = wide ? new BufferAttribute(new Float32Array(pos.count * 3), 3) : base;
        if (wide) tile.geometry.setAttribute('color', colors);
        const tint = new Color();
        if (shelf) tile.geometry.computeBoundingBox();
        const box = tile.geometry.boundingBox;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i) + tile.position.x,
            y = pos.getY(i) + tile.position.y,
            z = pos.getZ(i) + tile.position.z;
          tint.fromBufferAttribute(base, i);
          if (shelf && box) {
            const height = (pos.getY(i) - box.min.y) / (box.max.y - box.min.y);
            if (landing) {
              landingTint(x, y, z, height, normal.getY(i), tint);
              // The existing UV islands do not switch axes at bevels.
              const u = islands.getX(i),
                v = islands.getY(i);
              uv.setXY(
                i,
                u * 0.92 + tile.position.x * 0.37,
                (v * (box.max.y - box.min.y)) / 3.1 + u * 0.13 + tile.position.z * 0.24,
              );
            } else {
              rockTint(x, y, z, height, normal.getY(i), tint);
              uv.setXY(
                i,
                (Math.abs(normal.getX(i)) > 0.5 ? z : x) / 3,
                (Math.abs(normal.getY(i)) > 0.5 ? z : y) / 3,
              );
            }
          } else {
            // Broad deposits interrupt repetition without offsetting shared tile UVs.
            // Evaluate in metres so full and low tiles meet on the same sample.
            const sweep = Math.sin(x * 0.14 + z * 0.073) + 0.55 * Math.sin(z * 0.37 - x * 0.15);
            const dry = smoothstep(y, -1, 3);
            tint
              .lerp(iron, 0.36 * dry * smoothstep(sweep, -0.15, 1.35))
              .lerp(chalk, 0.24 * dry * smoothstep(-sweep, 0.42, 1.5));
            const veins = Math.sin(1.32 * y + 0.073 * x + 0.15 * z);
            tint.lerp(shale, (1 - smoothstep(normal.getY(i), 0.6, 0.96)) * (0.36 + 0.28 * veins));
            if (y > 0.5) outerWear(x, y, z, normal.getY(i), tint);
            apron(x, y, z, normal.getY(i), tint);
            if (y < -1) {
              const submerged = smoothstep(-y, 1, 8);
              const ripple = Math.sin(0.64 * z - 0.31 * x + sweep + y * 0.47);
              tint
                .lerp(silt, submerged * smoothstep(ripple, -0.35, 0.97) * 0.64)
                .lerp(basalt, submerged * (1 - smoothstep(normal.getY(i), 0.42, 0.9)));
              shelfLight(x, y, z, normal.getY(i), tint);
            }
            // Carry rock bedding down the steep height field beneath the
            // starting crest. Fade back to the same sand UVs before the path.
            const crest = x > 23 && x < 45 && z > 38 && z < 61 ? smoothstep(y, 9, 13) : 0;
            if (crest) {
              const strata = Math.cos(1.42 * y + 0.46 * x - 0.21 * z);
              tint.lerp(shale, crest * 0.46).lerp(chalk, crest * (0.33 + 0.3 * strata));
            }
            if (x > CITY_EDGE) cityGround(x, y, z, normal.getY(i), tint);
            uv.setXY(i, (x + 0.38 * z) / 8, (z - 0.38 * x - crest * (y - 9) * 1.46) / 8);
          }
          if (wide && z === -128) {
            base.setXYZ(i, tint.r, tint.g, tint.b);
            tint.fromBufferAttribute(base, i);
          }
          colors.setXYZ(i, tint.r, tint.g, tint.b);
        }
        tile.geometry.setAttribute('uv', uv);
        shade.add(tile, shelf);
        if (!shelf) {
          strand.add(tile);
          // The courts are swept. What grows there is planted with the rest of the city.
          const release = tile.position.x < CITY_EDGE ? scatterScree(tile) : undefined;
          if (release) scree.set(tile, release);
        }
        if (!material.vertexColors) {
          material.color.setHex(0xffffff);
          material.emissive.setHex(landing ? 0x0c0b12 : shelf ? 0x171922 : 0);
          material.vertexColors = true;
          material.needsUpdate = true;
          finish?.(material, landing ? 'cliff' : shelf ? 'rock' : 'grain');
        }
      }
      render.add(object, layer);
    },
    remove(object) {
      render.remove(object);
      shade.remove(object);
      strand.remove(object);
      scree.get(object)?.();
      scree.delete(object);
      shelves.get(object)?.dispose();
      shelves.delete(object);
      tunnels.get(object)?.();
      tunnels.delete(object);
    },
  };
}
