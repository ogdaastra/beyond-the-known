const { floor, sqrt } = Math;

// One shuffled table of the bytes, twice over, so that neither index needs wrapping.
const table = new Uint8Array(512);
{
  const bytes = Array.from({ length: 256 }, (_, i) => i);
  let seed = 90_017;
  for (let i = 255; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [bytes[i], bytes[j]] = [bytes[j] ?? 0, bytes[i] ?? 0];
  }
  for (let i = 0; i < 512; i++) table[i] = bytes[i & 255] ?? 0;
}
const at = (i: number) => table[i] ?? 0;
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** A number from 0 to 1 that belongs to a pair of whole numbers. */
export function roll(i: number, j: number, seed = 0): number {
  const n = Math.imul(i * 374761393 + j * 668265263 + seed * 69069 + 1274126177, 1103515245);
  const m = Math.imul(n ^ (n >>> 13), 1597334677);
  return ((m ^ (m >>> 16)) >>> 0) / 4294967296;
}

function slope(hash: number, x: number, y: number, z: number): number {
  switch (hash & 15) {
    case 0:
    case 12:
      return x + y;
    case 1:
    case 14:
      return -x + y;
    case 2:
      return x - y;
    case 3:
      return -x - y;
    case 4:
      return x + z;
    case 5:
      return -x + z;
    case 6:
      return x - z;
    case 7:
      return -x - z;
    case 8:
      return y + z;
    case 9:
    case 13:
      return -y + z;
    case 10:
      return y - z;
    default:
      return -y - z;
  }
}

/** Smooth noise from about -1 to 1, with one bump for each unit. */
export function noise(x: number, y: number, z: number): number {
  const i = floor(x),
    j = floor(y),
    k = floor(z);
  const u = x - i,
    v = y - j,
    w = z - k;
  const a = at(i & 255) + (j & 255),
    b = at((i + 1) & 255) + (j & 255);
  const aa = at(a & 511) + (k & 255),
    ab = at((a + 1) & 511) + (k & 255),
    ba = at(b & 511) + (k & 255),
    bb = at((b + 1) & 511) + (k & 255);
  const s = ease(u),
    t = ease(v),
    r = ease(w);
  const near = mix(
    mix(slope(at(aa & 511), u, v, w), slope(at(ba & 511), u - 1, v, w), s),
    mix(slope(at(ab & 511), u, v - 1, w), slope(at(bb & 511), u - 1, v - 1, w), s),
    t,
  );
  const far = mix(
    mix(slope(at((aa + 1) & 511), u, v, w - 1), slope(at((ba + 1) & 511), u - 1, v, w - 1), s),
    mix(
      slope(at((ab + 1) & 511), u, v - 1, w - 1),
      slope(at((bb + 1) & 511), u - 1, v - 1, w - 1),
      s,
    ),
    t,
  );
  return mix(near, far, r);
}

/** Two layers of noise, the second at half the size and half the strength. */
export function rough(x: number, y: number, z: number): number {
  return noise(x, y, z) + 0.5 * noise(x * 2.03 + 7.1, y * 2.03, z * 2.03 - 3.7);
}

/** Broken ground: metres to the nearest crack between irregular blocks one unit across. */
export function cracks(x: number, z: number): number {
  const i = floor(x),
    j = floor(z);
  let first = 9,
    second = 9;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++) {
      const dx = a + 0.15 + 0.7 * roll(a, b, 3) - x,
        dz = b + 0.15 + 0.7 * roll(a, b, 4) - z;
      const far = dx * dx + dz * dz;
      if (far < first) {
        second = first;
        first = far;
      } else if (far < second) second = far;
    }
  return sqrt(second) - sqrt(first);
}

/** How far each irregular block, one unit across, stands out: 0 to 1, constant within a block. */
export function blocks(x: number, y: number, z: number): number {
  const i = floor(x),
    k = floor(z);
  let least = 9,
    value = 0;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = k - 1; b <= k + 1; b++) {
      // Each column of rock is broken across at levels of its own.
      const layer = floor(y + roll(a, b, 7));
      const dx = a + 0.1 + 0.8 * roll(a, b, 5) - x,
        dz = b + 0.1 + 0.8 * roll(a, b, 6) - z;
      const far = dx * dx + dz * dz;
      if (far < least) {
        least = far;
        value = roll(a * 31 + layer, b, 8);
      }
    }
  return value;
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
export function clamp(v: number, lo = 0, hi = 1): number {
  return v < lo ? lo : v > hi ? hi : v;
}
/** 0 up to `lo`, 1 from `hi`, and smooth between. `lo` may be the larger. */
export function smooth(v: number, lo: number, hi: number): number {
  const t = clamp((v - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}
