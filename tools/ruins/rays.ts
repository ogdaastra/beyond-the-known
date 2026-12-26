/** What a ray meets first. */
export interface Hit {
  readonly far: number;
  readonly face: number;
  /** It came at the face from behind, where nothing is drawn. */
  readonly behind: boolean;
}

/** Many triangles, nine numbers each, sorted into boxes so that a ray only looks at a few. */
export class Rays {
  private readonly order: Uint32Array;
  /** Six numbers for every box: its low corner, then its high one. */
  private readonly boxes: number[] = [];
  /** Two for each: its first child, or where its faces begin; and how many those are, or 0. */
  private readonly nodes: number[] = [];

  constructor(readonly corners: Float32Array) {
    const many = corners.length / 9;
    this.order = new Uint32Array(many);
    const middle = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) {
      this.order[i] = i;
      for (let k = 0; k < 3; k++)
        middle[3 * i + k] =
          ((corners[9 * i + k] ?? 0) +
            (corners[9 * i + 3 + k] ?? 0) +
            (corners[9 * i + 6 + k] ?? 0)) /
          3;
    }
    this.nodes.push(0, 0);
    this.boxes.push(0, 0, 0, 0, 0, 0);
    if (many) this.split(0, 0, many, middle);
  }

  private split(node: number, from: number, to: number, middle: Float32Array): void {
    const low = [Infinity, Infinity, Infinity],
      high = [-Infinity, -Infinity, -Infinity],
      least = [Infinity, Infinity, Infinity],
      most = [-Infinity, -Infinity, -Infinity];
    for (let n = from; n < to; n++) {
      const i = this.order[n] ?? 0;
      for (let k = 0; k < 3; k++) {
        for (let c = 0; c < 9; c += 3) {
          const v = this.corners[9 * i + c + k] ?? 0;
          if (v < (low[k] ?? 0)) low[k] = v;
          if (v > (high[k] ?? 0)) high[k] = v;
        }
        const m = middle[3 * i + k] ?? 0;
        if (m < (least[k] ?? 0)) least[k] = m;
        if (m > (most[k] ?? 0)) most[k] = m;
      }
    }
    for (let k = 0; k < 3; k++) {
      this.boxes[6 * node + k] = low[k] ?? 0;
      this.boxes[6 * node + 3 + k] = high[k] ?? 0;
    }
    const span = [0, 1, 2].map((k) => (most[k] ?? 0) - (least[k] ?? 0));
    const axis = span.indexOf(Math.max(...span));
    if (to - from <= 6 || (span[axis] ?? 0) < 1e-6) {
      this.nodes[2 * node] = from;
      this.nodes[2 * node + 1] = to - from;
      return;
    }
    const cut = ((least[axis] ?? 0) + (most[axis] ?? 0)) / 2;
    let at = from;
    for (let n = from; n < to; n++) {
      const i = this.order[n] ?? 0;
      if ((middle[3 * i + axis] ?? 0) >= cut) continue;
      this.order[n] = this.order[at] ?? 0;
      this.order[at++] = i;
    }
    if (at === from || at === to) at = (from + to) >> 1;
    const child = this.nodes.length / 2;
    this.nodes[2 * node] = child;
    this.nodes[2 * node + 1] = 0;
    this.nodes.push(0, 0, 0, 0);
    this.boxes.push(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    this.split(child, from, at, middle);
    this.split(child + 1, at, to, middle);
  }

  /** `along` has a length of one. Faces for which `skip` answers yes are passed through. */
  cast(
    [x, y, z]: readonly [number, number, number],
    [dx, dy, dz]: readonly [number, number, number],
    far = Infinity,
    skip?: (face: number) => boolean,
  ): Hit | null {
    const c = this.corners;
    const [ix, iy, iz] = [1 / dx, 1 / dy, 1 / dz];
    let best = far;
    let face = -1;
    let behind = false;
    const stack = [0];
    for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
      const b = 6 * node;
      const [x0, x1] = [((this.boxes[b] ?? 0) - x) * ix, ((this.boxes[b + 3] ?? 0) - x) * ix];
      const [y0, y1] = [((this.boxes[b + 1] ?? 0) - y) * iy, ((this.boxes[b + 4] ?? 0) - y) * iy];
      const [z0, z1] = [((this.boxes[b + 2] ?? 0) - z) * iz, ((this.boxes[b + 5] ?? 0) - z) * iz];
      const near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0);
      const past = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best);
      if (near > past + 1e-6) continue;
      const first = this.nodes[2 * node] ?? 0;
      const many = this.nodes[2 * node + 1] ?? 0;
      if (!many) {
        stack.push(first, first + 1);
        continue;
      }
      for (let n = first; n < first + many; n++) {
        const i = this.order[n] ?? 0;
        const o = 9 * i;
        const [ax, ay, az] = [c[o] ?? 0, c[o + 1] ?? 0, c[o + 2] ?? 0];
        const [ux, uy, uz] = [(c[o + 3] ?? 0) - ax, (c[o + 4] ?? 0) - ay, (c[o + 5] ?? 0) - az];
        const [vx, vy, vz] = [(c[o + 6] ?? 0) - ax, (c[o + 7] ?? 0) - ay, (c[o + 8] ?? 0) - az];
        const [px, py, pz] = [dy * vz - dz * vy, dz * vx - dx * vz, dx * vy - dy * vx];
        const area = ux * px + uy * py + uz * pz;
        if (Math.abs(area) < 1e-9) continue;
        const [tx, ty, tz] = [x - ax, y - ay, z - az];
        const u = (tx * px + ty * py + tz * pz) / area;
        if (u < -1e-6 || u > 1.000001) continue;
        const [qx, qy, qz] = [ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux];
        const v = (dx * qx + dy * qy + dz * qz) / area;
        if (v < -1e-6 || u + v > 1.000001) continue;
        const t = (vx * qx + vy * qy + vz * qz) / area;
        if (t <= 1e-5 || t >= best || skip?.(i)) continue;
        best = t;
        face = i;
        behind = area < 0;
      }
    }
    return face < 0 ? null : { far: best, face, behind };
  }
}
