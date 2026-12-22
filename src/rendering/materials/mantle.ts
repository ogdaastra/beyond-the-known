import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshStandardMaterial } from 'three';

import type { RenderAssets } from '../../contracts';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import swimmerUrl from '../../../assets/models/creatures/phase-drifter.glb?url';

type Section = [z: number, radius: number, colour: number, flute: number];

// Cross sections travel from the trailing hem to the lip, then back down
// the dark inner wall. The open ends are part of the silhouette at both LODs.
function surface(steps: number, sections: Section[], closed: boolean) {
  const positions: number[] = [],
    rgb: number[] = [],
    indices: number[] = [];
  const tint = new Color();
  for (const [row, [z, radius, hex, flute]] of sections.entries()) {
    for (let j = 0; j < steps; j++) {
      const t = (j * 2 * Math.PI) / steps;
      const fan = Math.cos(6 * t);
      const ridge = Math.pow(Math.max(0, Math.cos(3 * t)), 4);
      const radiusHere = radius * (1 + flute * fan + 0.12 * ridge);
      const theta = t + 0.56 * z;
      positions.push(
        0.306 * radiusHere * Math.cos(theta),
        0.411 * radiusHere * Math.sin(theta),
        z + 0.38 * flute * fan,
      );
      tint.setHex(hex);
      if (closed && row > 1 && z < 0.46 && radius > 0.6) tint.lerp(crest, ridge * 0.88);
      rgb.push(tint.r, tint.g, tint.b);
      if (row === sections.length - 1 && !closed) continue;
      const next = (row + 1) % sections.length;
      const a = row * steps + j,
        b = row * steps + ((j + 1) % steps);
      const c = next * steps + j,
        d = next * steps + ((j + 1) % steps);
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
const crest = new Color(0xa3bfad);
const slate = 0x38626e,
  dark = 0x182d3a;
function shell(far: boolean) {
  const skirt: Section[] = [
    [-0.645, 0.84, 0x95c3ba, 0.14],
    [-0.45, 0.49, 0x275163, 0.08],
  ];
  const wall: Section[] = [
    [-0.31, 0.54, slate, 0.035],
    [-0.07, 0.95, slate, 0],
    [0.15, 1, slate, 0],
    [0.36, 0.83, 0x52888c, 0],
    [0.62, 0.45, slate, 0],
    [0.7, 0.33, 0xadd3bd, 0],
    [0.68, 0.23, dark, 0],
    [0.34, 0.22, dark, 0],
    [-0.44, 0.28, dark, 0],
    [-0.64, 0.76, 0x203d50, 0.14],
  ];
  const folded: Section[] = far
    ? []
    : [
        [-0.38, 0.46, dark, 0.047],
        [-0.35, 0.47, 0xa4bcb0, 0.04],
      ];
  const ring: Section[] = !far
    ? [
        [0.1, 1.012, 0xffffff, 0],
        [0.13, 1.045, 0xffffff, 0],
        [0.2, 1.02, 0xffffff, 0],
        [0.235, 0.955, 0xffffff, 0],
      ]
    : [
        [0.15, 1.004, 0xffffff, 0],
        [0.226, 0.947, 0xffffff, 0],
      ];
  return {
    body: surface(far ? 12 : 36, [...skirt, ...folded, ...wall], true),
    band: surface(far ? 12 : 36, ring, false),
  };
}

/** The exported model has a hard edge on every triangle. Flesh has none. */
function soften(from: BufferGeometry): BufferGeometry {
  const loose = new BufferGeometry();
  loose.setIndex(from.getIndex());
  for (const name of ['position', 'color']) loose.setAttribute(name, from.getAttribute(name));
  const whole = mergeVertices(loose, 1e-3);
  whole.computeVertexNormals();
  // Keep the exported topology, with the same smooth normals on either side of each seam.
  return whole.toNonIndexed();
}

/** One level of detail. The buffers are swapped for the finished model once it has loaded. */
interface Level {
  body: BufferGeometry;
  band: BufferGeometry;
}

/** A hollow swimmer at two levels of detail. Whoever moves it draws it. */
export function createMantle(assets?: RenderAssets) {
  const fallback = [shell(false), shell(true)];
  const levels: readonly Level[] = fallback.map((level) => ({ ...level }));
  let closed = false;
  const softened: BufferGeometry[] = [];
  if (assets)
    void assets
      .loadModel(swimmerUrl)
      .then((lease) => {
        if (closed) {
          lease.release();
          return;
        }
        try {
          for (const [i, level] of levels.entries()) {
            const suffix = i ? '_far' : '';
            const wall = lease.asset.scene.getObjectByName('drifter_body' + suffix);
            const ring = lease.asset.scene.getObjectByName('drifter_rim' + suffix);
            if (!(wall instanceof Mesh) || !(ring instanceof Mesh)) continue;
            level.body = soften((wall as Mesh).geometry);
            level.band = soften((ring as Mesh).geometry);
            softened.push(level.body, level.band);
          }
        } finally {
          lease.release();
        }
      })
      .catch((error: unknown) => {
        if (!closed) console.warn('Swimming model unavailable', error);
      });
  const skin = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    metalness: 0.05,
    emissive: 0x163944,
  });
  skin.color.setRGB(0.9, 1.1, 1);
  const glow = new MeshStandardMaterial({ color: 0xdadc8d });
  const light = new Color(0xdadc8d);
  return {
    levels,
    skin,
    glow,
    light,
    dispose() {
      if (closed) return;
      closed = true;
      for (const buffers of softened) buffers.dispose();
      skin.dispose();
      glow.dispose();
      for (const level of fallback) {
        level.body.dispose();
        level.band.dispose();
      }
    },
  };
}
