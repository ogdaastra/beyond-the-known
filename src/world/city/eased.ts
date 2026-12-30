/** Two faces that turn less than this from one to the next are one bent face. */
const CREASE = Math.cos((37 * Math.PI) / 180);
/** Corners closer than one over this, in metres, are in the same place. */
const FINE = 500;

/**
 * Which way the stone faces in each corner: round where it bends a little, and crisp at an edge.
 * There are hundreds of thousands of corners, and everybody waits for them while the game loads. So
 * the ones that meet are found with whole numbers in plain lists, without a text or an object each.
 */
export function eased(at: ArrayLike<number>, faces: ArrayLike<number>): Float32Array<ArrayBuffer> {
  const own = new Float32Array(at.length);
  const num = (list: ArrayLike<number>, i: number) => list[i] as number;
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [3 * num(faces, i), 3 * num(faces, i + 1), 3 * num(faces, i + 2)];
    const [ax, ay, az] = [num(at, a), num(at, a + 1), num(at, a + 2)];
    const [ux, uy, uz] = [num(at, b) - ax, num(at, b + 1) - ay, num(at, b + 2) - az];
    const [vx, vy, vz] = [num(at, c) - ax, num(at, c + 1) - ay, num(at, c + 2) - az];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (let k = 0; k < 3; k++) {
      const corner = k === 0 ? a : k === 1 ? b : c;
      own[corner] = num(own, corner) + x;
      own[corner + 1] = num(own, corner + 1) + y;
      own[corner + 2] = num(own, corner + 2) + z;
    }
  }

  const count = at.length / 3;
  const size = new Float32Array(count);
  const places = new Int32Array(at.length);
  // For each corner the next one in the same place, and for each place its first and its last.
  const next = new Int32Array(count).fill(-1);
  const last = new Int32Array(count);
  const firsts: number[] = [];
  const room = 2 ** Math.ceil(Math.log2(2 * count + 2));
  const table = new Int32Array(room).fill(-1);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [3 * i, 3 * i + 1, 3 * i + 2];
    size[i] = Math.sqrt(num(own, x) ** 2 + num(own, y) ** 2 + num(own, z) ** 2) || 1;
    const px = (places[x] = Math.round(FINE * num(at, x)));
    const py = (places[y] = Math.round(FINE * num(at, y)));
    const pz = (places[z] = Math.round(FINE * num(at, z)));
    let slot = Math.imul(px, 73856093) ^ Math.imul(py, 19349663) ^ Math.imul(pz, 83492791);
    slot = Math.imul(slot ^ (slot >>> 15), 0x2c1b3c6d);
    for (slot = (slot ^ (slot >>> 13)) & (room - 1); ; slot = (slot + 1) & (room - 1)) {
      const first = num(table, slot);
      if (first < 0) {
        table[slot] = last[i] = i;
        firsts.push(i);
        break;
      }
      if (places[3 * first] !== px || places[3 * first + 1] !== py || places[3 * first + 2] !== pz)
        continue;
      next[num(last, first)] = i;
      last[first] = i;
      break;
    }
  }

  const out = new Float32Array(at.length);
  for (const first of firsts)
    for (let i = first; i >= 0; i = num(next, i)) {
      const [ox, oy, oz] = [num(own, 3 * i), num(own, 3 * i + 1), num(own, 3 * i + 2)];
      let [x, y, z] = [0, 0, 0];
      for (let j = first; j >= 0; j = num(next, j)) {
        const [u, v, w] = [num(own, 3 * j), num(own, 3 * j + 1), num(own, 3 * j + 2)];
        if (i !== j && ox * u + oy * v + oz * w < CREASE * num(size, i) * num(size, j)) continue;
        x += u;
        y += v;
        z += w;
      }
      const long = Math.sqrt(x * x + y * y + z * z) || 1;
      out[3 * i] = x / long;
      out[3 * i + 1] = y / long;
      out[3 * i + 2] = z / long;
    }
  return out;
}

/** Only the corners that these faces use, and the faces over them. */
export function pack(at: ArrayLike<number>, faces: ArrayLike<number>) {
  const places = new Int32Array(at.length / 3).fill(-1);
  const indices = new Uint32Array(faces.length);
  const vertices = new Float32Array(3 * Math.min(faces.length, places.length));
  let count = 0;
  for (let i = 0; i < faces.length; i++) {
    const corner = faces[i] as number;
    let place = places[corner] as number;
    if (place < 0) {
      place = places[corner] = count++;
      for (let k = 0; k < 3; k++) vertices[3 * place + k] = at[3 * corner + k] as number;
    }
    indices[i] = place;
  }
  return { vertices: vertices.slice(0, 3 * count), indices };
}
