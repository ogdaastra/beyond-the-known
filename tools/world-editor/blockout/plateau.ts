// Keep the old pass to the south. Only the middle eight metres of the
// new crossing are flat across the width, leaving raised shoulders.
function causeway(x: number) {
  return 11.3 + Math.min(36, x - 96) * 0.325 + Math.max(0, Math.min(1, (x - 132) / 44)) * 5;
}
const offset = (i: number, j: number) => 4 * (j * 67 + i);

export function eastApproach(data: Buffer) {
  // Include the halo sample beyond the eastern edge.
  for (let i = 49; i < 67; i++) {
    const x = (i - 1) * 2;
    for (let j = 9; j <= 17; j++) {
      const z = (j - 1) * 2;
      const weight = Math.min(1, (x - 96) / 10, (10 - Math.abs(z - 24)) / 6);
      const old = data.readFloatLE(offset(i, j));
      data.writeFloatLE(old + (causeway(x) - old) * weight, offset(i, j));
    }
  }
  // Turn both old corners into the two new outside edges. Keep the
  // shared northeast halo (through Z 2) exactly as surveyed.
  data.writeFloatLE(data.readFloatLE(offset(66, 2)) - 4, offset(66, 3));
  for (const j of [64, 65, 66]) {
    data.writeFloatLE(data.readFloatLE(offset(66, 63)) + Math.min(2, j - 63) * 4, offset(66, j));
  }
  return data;
}

// Wide lanes separate the staggered rows. Each entry gives the centre,
// half widths and rise of a cut stone face in metres.
const spires = [
  [174, 10, 7, 6, 52],
  [202, 10, 7, 6, 88],
  [240, 12, 8, 7, 61],
  [178, 42, 8, 8, 43],
  [202, 44, 6, 8, 71],
  [238, 44, 7, 8, 96],
  [180, 76, 6, 6, 49],
  [238, 78, 9, 7, 110],
  [184, 110, 8, 8, 73],
  [230, 110, 8, 7, 58],
] as const;

function courtyard(x: number, z: number) {
  const deck = causeway(x);
  // The shoulder below the crossing rises gently east to the first court.
  let y =
    deck -
    Math.min(1, Math.max(0, (Math.abs(z - 24) - 4) / 6)) *
      Math.max(0, Math.min(12, (176 - x) * 0.38));
  // A still pool on the low side of the viaduct. Wade out along Z.
  const pool = Math.hypot((x - 152) / 12, (z - 88) / 24);
  y = Math.min(y, -2 + Math.max(0, pool - 0.26) * 12);
  // A square dry cut, with a ramp leading south back to the plaza.
  const shaft = Math.max(Math.abs(x - 208) / 10, (58 - z) / 8, 0, (z - 66) / 42);
  y = Math.min(y, 6 + 22 * shaft);
  for (const [u, v, w, d, h] of spires) {
    const t = Math.max(Math.abs((x - u) / w), Math.abs((z - v) / d));
    if (t < 1) y += h * Math.min(1, (1 - t) * 1.35);
  }
  return y;
}

export function bakePlateau(west: Buffer) {
  const data = Buffer.alloc(67 * 67 * 4);
  for (let j = 0; j < 67; j++) {
    // Preserve the full common face and both neighbour samples for normals.
    west.copy(data, offset(0, j), offset(64, j), offset(67, j));
    for (let i = 3; i < 67; i++) {
      const x = Math.min(256, 128 + (i - 1) * 2),
        z = Math.min(128, Math.max(0, (j - 1) * 2));
      const u = Math.min(x, 252),
        v = Math.min(124, Math.max(4, z));
      const rim = Math.max(x - u, Math.abs(z - v)) * 2;
      const bed = courtyard(u, v);
      const t = Math.min(1, (x - 130) / 14);
      const shoulder = west.readFloatLE(offset(66, v / 2 + 1));
      data.writeFloatLE(shoulder + (bed - shoulder) * t + rim, offset(i, j));
    }
  }
  return data;
}
