// Shape only the last four surveyed metres. The two open passes keep a
// low saddle between the projecting shoulders. Full terrain colliders use
// these same triangles. The two regions share the entire inner face.
type Profile = readonly (readonly [number, number])[];
const west: Profile = [
  [-256, 8],
  [-206, 14],
  [-174, 6],
  [-148, 10],
  [-130, 5.4],
  [-106, 6],
  [-92, 11],
  [-76, 8],
  [-58, 5.4],
  [-26, 10],
  [-10, 6],
  [18, 5.4],
  [38, 9],
  [54, 8],
  [64, 5.3],
  [70, 5.5],
  [80, 12],
  [128, 7],
];
const east: Profile = [
  [-256, 10],
  [-220, 6],
  [-168, 14],
  [-94, 6],
  [-40, 10],
  [12, 8],
  [26, 13],
  [36, 5.4],
  [42, 5.4],
  [54, 14],
  [96, 8],
  [128, 6],
];

function rise(profile: Profile, z: number) {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1],
      b = profile[i];
    if (a && b && z <= b[0]) return a[1] + ((z - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  }
  throw new RangeError('Outside rim profile');
}

export function shapeRim(data: Buffer, tx: number, tz: number) {
  const offset = (x: number, z: number) =>
    4 * (((z - tz * 128) / 2 + 1) * 67 + (x - tx * 128) / 2 + 1);
  for (let j = -1; j <= 65; j++) {
    const z = Math.min(128, Math.max(-256, tz * 128 + 2 * j));
    const v = Math.min(124, Math.max(-252, z));
    for (let i = -1; i <= 65; i++) {
      const x = Math.min(128, Math.max(-128, tx * 128 + 2 * i));
      const u = Math.min(124, Math.max(-124, x));
      if (x === u && z === v) continue;
      const base = data.readFloatLE(offset(u, v));
      const face = Math.abs(x - u) * rise(x < 0 ? west : east, z);
      const end = Math.abs(z - v) * 7;
      data.writeFloatLE(base + Math.max(face, end) / 4, ((j + 1) * 67 + i + 1) * 4);
    }
  }
  return data;
}
