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
