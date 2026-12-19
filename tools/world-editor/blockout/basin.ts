import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import layout from '../../../public/streamed/world.json';

// North first, every 16 m. Each row is an authored cross section from X -128 to 128.
// prettier-ignore
const rows = [
 [54,55,60,58,50,41,38,45,64,80,88,75,56,45,45,51,48],
 [46,35,42,46,29,19,16,24,44,59,68,49,28,18,19,25,46],
 [43,22,19,28,18,12, 7, 9,16,24,36,31,17, 9,10,16,42],
 [46,17, 9,12, 8, 5, 4, 5, 8,10,13,16,10, 6, 8,17,48],
 [58,25,11, 7, 3, 1, 2, 4, 5, 7, 8, 9, 6, 6,11,28,57],
 [67,32,12, 4, 0,-3,-2, 2, 4, 8,19,12, 5, 7,19,38,60],
 [59,27, 8, 1,-4,-7,-4,-1, 3, 7,23,12, 5, 8,25,42,64],
 [44,13, 5, 1,-3,-6,-5,-2, 2, 5,12, 7, 4, 6,16,29,53],
 [41,12, 6, 3, 1,-2,-3,-1, 2, 4, 5, 4, 4, 6, 9,18,43],
 [44,18,10, 7, 4, 2, 0, 1, 3, 4, 4, 4, 5, 7, 9,14,38],
 [56,30,23,14, 7, 4, 3, 3, 4, 5, 5, 7,11,12,13,19,42],
 [68,42,32,16, 8, 6, 5, 5, 6, 6, 7,12,20,25,22,23,49],
 [65,36,21,12, 8, 7, 7, 8, 8, 8, 8,14,25,32,33,29,55],
 [52,23,14,10,10,12,10, 9, 8, 8, 8,10,16,23,26,28,52],
 [55,26,17,19,24,28,18,12, 8, 8, 8, 9,11,14,17,23,45],
 [63,37,31,38,49,41,29,21,16,15,15,18,23,21,21,27,50],
 [70,63,58,66,75,71,63,55,46,39,40,46,55,57,52,56,60],
];

function control(i: number, j: number) {
  const h = rows[j]?.[i];
  if (h === undefined) throw new RangeError('Missing basin control');
  return h;
}

function height(x: number, z: number) {
  const u = Math.max(0, Math.min(16, (x + 128) / 16));
  const v = Math.max(0, Math.min(16, (z + 128) / 16));
  const i = Math.min(15, Math.floor(u)),
    j = Math.min(15, Math.floor(v));
  const north = control(i, j) * (1 - u + i) + control(i + 1, j) * (u - i);
  const south = control(i, j + 1) * (1 - u + i) + control(i + 1, j + 1) * (u - i);
  return north * (1 - v + j) + south * (v - j);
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

export function bake(x: number, z: number) {
  const bytes = Buffer.alloc(67 * 67 * 4);
  for (let j = -1; j <= 65; j++)
    for (let i = -1; i <= 65; i++)
      bytes.writeFloatLE(shore(x * 128 + i * 2, z * 128 + j * 2), ((j + 1) * 67 + i + 1) * 4);
  return bytes;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const tile of layout.tiles) {
    writeFileSync(
      new URL('../../../public/streamed/' + tile.file, import.meta.url),
      bake(tile.x, tile.z),
    );
  }
}
