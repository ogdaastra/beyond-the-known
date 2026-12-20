// Extend the existing off-axis trench through the old north rim.
// Cut the shared halo as well so both tiles have the same normals.
export function openChannel(west: Buffer) {
  for (let row = 0; row <= 15; row++) {
    const z = -258 + 2 * row;
    for (let x = -44; x <= -20; x += 2) {
      const i = 4 * (row * 67 + 1 + (x + 128) / 2);
      const side = Math.max(0, Math.abs(x + 32) - 4);
      const t = Math.min(1, (-z - 228) / 6, 1 - side / 10);
      const y = west.readFloatLE(i);
      const target = -43 + (z + 228) * 0.3;
      west.writeFloatLE(y + Math.min(0, target - y) * t, i);
    }
  }
  return west;
}

// Northward depth profile. Pair the wide benches with short drops.
const section = [
  [2, -52],
  [14, -78],
  [30, -82],
  [42, -157],
  [60, -162],
  [78, -242],
  [90, -246],
  [98, -314],
  [110, -320],
  [124, 19],
] as const;
function shelf(d: number) {
  for (let i = 1; i < section.length; i++) {
    const a = section[i - 1],
      b = section[i];
    if (a && b && d <= b[0]) return a[1] + ((b[1] - a[1]) * (d - a[0])) / (b[0] - a[0]);
  }
  throw new RangeError('Outside section');
}

// x, distance north, half-widths, crown elevation.
const columns = [
  [-66, 32, 11, 13, 14],
  [-84, 42, 7, 8, -12],
  [-14, 52, 8, 10, 22],
  [-58, 74, 9, 9, -8],
  [-92, 82, 13, 14, 9],
  [-16, 96, 9, 10, -72],
] as const;
function bed(x: number, d: number) {
  const wall = Math.max(0, 1 - Math.min(x + 124, -4 - x) / 16);
  let y = shelf(d) + Math.max(0, -x - 42) * 0.24;
  y += wall * Math.max(0, 21 - y);
  for (const [u, v, w, h, tip] of columns) {
    const distance = Math.hypot((x - u) / w, (d - v) / h);
    const weight = Math.min(1, Math.max(0, (1 - distance) * 1.45));
    y += Math.max(0, tip - y) * weight;
  }
  // Break up the far rim without closing the water above the last bench.
  if (d > 110) {
    for (const [u, w, h] of [
      [-98, 17, 21],
      [-62, 16, 40],
      [-46, 12, 25],
      [-20, 14, 32],
    ] as const) {
      y += h * Math.max(0, 1 - ((x - u) / w) ** 2 - ((d - 124) / 14) ** 2) ** 2;
    }
  }
  return y;
}
export function bakeDeep(south: Buffer) {
  const data = Buffer.alloc(67 * 67 * 4);
  south.copy(data, 64 * 67 * 4, 0, 3 * 67 * 4);
  for (let j = 0; j < 64; j++) {
    const d = Math.min(128, 130 - 2 * j);
    for (let i = 0; i < 67; i++) {
      const x = Math.max(-128, Math.min(0, -130 + 2 * i));
      const u = Math.max(-124, Math.min(-4, x)),
        v = Math.min(124, d);
      const seam = south.readFloatLE(i * 4);
      const t = Math.min(1, (v - 2) / 12);
      const rim = Math.max(Math.abs(x - u), d - v) * 2;
      const y = seam + (bed(u, v) - seam) * t + rim;
      data.writeFloatLE(y, 4 * (j * 67 + i));
    }
  }
  return data;
}
