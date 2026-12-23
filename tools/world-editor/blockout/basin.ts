import { bakeDeep, openChannel } from './deep';
import { bakeCity } from './city';
import { eastApproach } from './plateau';
import { crossingRelief } from './crossing';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakeShelf } from './shelf';
import { shapeRim } from './rim';
import { inletWalk, outerRelief } from './outer';
import { focusHeight } from './focus';
import layout from '../../../public/streamed/world.json';

// North first, every 16 m. Each row is an authored cross section from X -128 to 128.
// prettier-ignore
const rows = [
 [43,31,20, 9, 7, 6, 6, 5, 5, 6, 7, 8, 7, 6, 7, 9,25],
 [48,33,19, 7, 4, 3, 2, 2, 3, 4, 4, 3, 3, 3, 4, 7,29],
 [57,39,24,12, 8, 5, 5, 6, 8, 9, 8, 6, 6, 5, 7,12,38],
 [51,30,18,10, 7, 5, 5, 7,10,12,10, 7, 6, 7,12,22,48],
 [46,24,11, 7, 3, 1, 2, 4, 7,10, 9, 7, 6, 7,14,26,55],
 [67,32,12, 4, 0,-3,-2, 2, 4, 8,12,10, 7, 7,15,35,59],
 [59,27, 8, 1,-4,-7,-4,-1, 3, 7,14,12, 7, 8,17,30,54],
 [44,13, 5, 1,-3,-6,-5,-2, 2, 5,10, 8, 6, 7,13,23,43],
 [41,12, 6, 3, 1,-2,-3,-1, 2, 4, 6, 5, 5, 7,10,18,38],
 [44,18,10, 7, 4, 2, 0, 1, 3, 4, 4, 5, 5, 7,10,17,38],
 [56,30,23,14, 7, 4, 3, 3, 4, 5, 5, 6, 8,10,12,19,43],
 [68,42,32,16, 8, 6, 5, 5, 6, 6, 7, 8,12,15,16,25,49],
 [65,36,21,12, 8, 7, 7, 8, 8, 8, 8,10,15,21,23,31,55],
 [52,23,14,10,10,12,10, 9, 8, 8, 8, 9,14,19,20,28,52],
 [55,26,17,19,24,28,18,12, 8, 8, 8, 9,11,14,17,23,45],
 [63,37,31,38,49,41,29,21,16,15,15,18,23,21,21,27,50],
 [70,63,58,66,75,71,63,55,46,39,40,46,55,57,52,56,60],
];

function control(i: number, j: number) {
  const h = rows[j]?.[i];
  if (h === undefined) throw new RangeError('Missing basin control');
  return h;
}

// Shape the upper terraces on the full lattice. Clamp the outer halo before
// sculpting so central differences also agree at the survey perimeter.
function relief(x: number, z: number, base: number) {
  const east = Math.max(0, Math.min(1, (x - 44) / 24));
  const shelf = 4 * Math.floor(base / 4);
  const rise = (base - shelf) / 4;
  const ledge = shelf + 4 * rise * rise * (3 - 2 * rise);
  const crest = (cx: number, cz: number, rx: number, rz: number, lean: number) => {
    const u = (x - cx + lean * (z - cz)) / rx;
    const v = (z - cz) / rz;
    return Math.max(0, 1 - u * u - v * v) ** 2;
  };
  // Staggered eastern fins and opposed faces of the western cleft.
  const fins =
    20 * crest(92, -46, 8, 21, 0.3) +
    30 * crest(104, -20, 7, 17, 0.3) +
    16 * crest(94, 6, 6, 13, 0.3);
  const ridge = 17 * crest(-104, -68, 12, 22, -0.65) + 23 * crest(-100, -36, 10, 18, 0.6);
  const lip = Math.max(0, Math.min(1, (-z - 120) / 4));
  // A shallow saddle below the pad opens the downhill view without moving the feet markers.
  const saddle = 1.15 * crest(9, 63, 27, 13, -0.35);
  // Two lower passes in the outer wall. Smooth their shoulders into the existing rim.
  const pass = (distance: number, width: number) => {
    const t = Math.min(1, Math.max(0, (Math.abs(distance) - width) / 16));
    return 1 - t * t * (3 - 2 * t);
  };
  const westGap = pass(z - 64, 10) * Math.min(1, Math.max(0, (-x - 72) / 30));
  const eastGap = pass(z - 64 + (x - 64) * 0.41, 7) * Math.min(1, Math.max(0, (x - 76) / 34));
  const rock = base + east * (ledge - base) * 0.82 + fins + ridge - saddle + lip * (1 - lip) * 9;
  return rock - westGap * Math.max(0, rock - 12) - eastGap * Math.max(0, rock - 18);
}

function height(x: number, z: number) {
  const u = Math.max(0, Math.min(16, (x + 128) / 16));
  const v = Math.max(0, Math.min(16, (z + 128) / 16));
  const i = Math.min(15, Math.floor(u)),
    j = Math.min(15, Math.floor(v));
  const north = control(i, j) * (1 - u + i) + control(i + 1, j) * (u - i);
  const south = control(i, j + 1) * (1 - u + i) + control(i + 1, j + 1) * (u - i);
  return relief(16 * u - 128, 16 * v - 128, north * (1 - v + j) + south * (v - j));
}

// A shallow east apron, a neck and a sheltered swimming hollow. Fade the
// cut back into the authored banks before the edge of the water footprint.
function shore(x: number, z: number) {
  const ground = height(x, z);
  const apron = Math.hypot((x + 38) / 13, (z - 48) / 9);
  const hollow = Math.hypot((x + 58) / 16, (z - 56) / 13);
  const distance = Math.min(apron, hollow);
  if (distance >= 1.65) return ground;
  const bed = Math.min(-0.56 + 0.56 * apron ** 2, -3.2 + 3.2 * hollow ** 2);
  const bank = Math.min(1, Math.max(0, (distance - 1) / 0.65));
  return Math.min(ground, bed + (ground - bed) * bank);
}

export function bake(x: number, z: number): Buffer {
  if (x >= 1) return bakeCity(x, z, bake(0, 0));
  if (z === -3 && x === -1) return bakeDeep(bake(-1, -2));
  if (z === -2) {
    const north = shapeRim(bakeShelf(x, bake(x, -1)), x, z);
    return x === -1 ? openChannel(north) : north;
  }
  const bytes = Buffer.alloc(67 * 67 * 4);
  for (let j = -1; j <= 65; j++)
    for (let i = -1; i <= 65; i++) {
      const u = Math.max(-128, Math.min(128, x * 128 + i * 2));
      const v = Math.max(-128, Math.min(128, z * 128 + j * 2));
      bytes.writeFloatLE(
        inletWalk(u, v, focusHeight(u, v, shore(u, v)) + outerRelief(u, v) + crossingRelief(u, v)),
        ((j + 1) * 67 + i + 1) * 4,
      );
    }
  const shaped = shapeRim(bytes, x, z);
  return x === 0 && z === 0 ? eastApproach(shaped) : shaped;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const tile of layout.tiles) {
    writeFileSync(
      new URL('../../../public/streamed/' + tile.file, import.meta.url),
      bake(tile.x, tile.z),
    );
  }
}
