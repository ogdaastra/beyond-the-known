import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshLambertMaterial,
  type Material,
  type Object3D,
} from 'three';
import {
  entityId,
  type ColliderHandle,
  type GameServices,
  type Vec2,
  type Vec3,
} from '../../contracts';
import { hitfaces } from '../../core/hitbox';

export type CityServices = Pick<GameServices, 'physics' | 'bus' | 'world'> & {
  render: Pick<GameServices['render'], 'add' | 'remove'>;
};

/** Stone and metal of the city, as linear hexadecimal colours. */
export const tone = {
  slate: 0x58536c,
  deep: 0x3f3b52,
  pale: 0x8f8798,
  paving: 0x7d7588,
  dust: 0xb3a7ae,
  alloy: 0xb78962,
  bright: 0xe0b78a,
  basalt: 0x2f2c3d,
  bone: 0xd8cdd6,
} as const;

/** Colours that are always metal. Everything else is stone. */
const metals: ReadonlySet<number> = new Set([tone.alloy, tone.bright, 0xa57b57]);

/** What a face is made of, kept beside its colour. The renderer dresses each in its own way. */
const made = { metal: 0, block: 0.6, wall: 1 } as const;
/** A face at least this long and this high was too big to cut in one piece, so it is laid. */
const LAID = 2.6;

function makeup(points: readonly Vec3[], colour: number): number {
  if (metals.has(colour)) return made.metal;
  let [low, high] = [Infinity, -Infinity];
  let long = 0;
  const [a] = points;
  for (const p of points) {
    low = Math.min(low, p[1]);
    high = Math.max(high, p[1]);
    if (a) long = Math.max(long, Math.hypot(p[0] - a[0], p[2] - a[2]));
  }
  return high - low > LAID && long > LAID ? made.wall : made.block;
}

interface Cell {
  readonly at: number[];
  /** Red, green, blue, and what it is made of. */
  readonly rgb: number[];
  readonly faces: number[];
  readonly solid: number[];
  /** The faces of each find in it: those that can be felt, and those that are only seen. */
  readonly finds: Map<string, { readonly solid: number[]; readonly loose: number[] }>;
}

export interface Cut {
  /** Radians about +Y. */
  readonly turn?: number;
  /** Metres taken off the upper edges. */
  readonly bevel?: number;
  /** Leave the underside open where nobody can see it. */
  readonly open?: boolean;
  /** Seen, but not felt. */
  readonly loose?: boolean;
  /** How far the crown is drawn in, as a fraction of the foot. */
  readonly taper?: number;
}

/** A number from 0 to 1 that always belongs to the same three. */
export const roll = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 12.9898 + y * 47.233 + z * 78.233) * 43758.5453;
  return n - Math.floor(n);
};

const CELL = 48;

/** Square metres inside a shape. */
const extent = (edge: readonly Vec2[]) =>
  Math.abs(
    edge.reduce((sum, [x, z], i) => {
      const [u, v] = edge[(i + 1) % edge.length] ?? [x, z];
      return sum + (x * v - u * z) / 2;
    }, 0),
  );

/**
 * Cuts blocks into a few large meshes, one for each patch of ground, with a solid shell of the
 * same shape. Every face keeps corners of its own, so that edges stay crisp and each stone can
 * have its own colour.
 */
export class Mason {
  private readonly cells = new Map<string, Cell>();
  private readonly tint = new Color();
  private here: Cell | null = null;
  private find: string | null = null;

  /**
   * Everything put down from now on is part of this find, until the next `mark`. The scanner then
   * finds it by any face of it. With `lay`, only what that puts down.
   */
  mark(id: string | null, lay?: () => void) {
    const before = this.find;
    this.find = id;
    if (!lay) return;
    lay();
    this.find = before;
  }

  /** Everything that `lay` puts down belongs to the patch of ground round this point. */
  within([x, z]: Vec2, lay: () => void) {
    this.patch(x, z);
    lay();
    this.here = null;
  }

  private patch(x: number, z: number): Cell {
    const key = `${String(Math.floor(x / CELL))},${String(Math.floor(z / CELL))}`;
    let cell = this.cells.get(key);
    if (!cell) {
      cell = { at: [], rgb: [], faces: [], solid: [], finds: new Map() };
      this.cells.set(key, cell);
    }
    this.here = cell;
    return cell;
  }

  /** Corners in order round the face, anticlockwise from outside. `shade` lights each corner. */
  face(points: readonly Vec3[], colour: number, shade: readonly number[] = [], loose = false) {
    const first = points[0];
    if (!first || points.length < 3) return;
    const held = this.here;
    const cell = held ?? this.patch(first[0], first[2]);
    this.here = held;
    const start = cell.at.length / 3;
    this.tint.setHex(colour);
    const { r, g, b } = this.tint;
    const kind = makeup(points, colour);
    points.forEach((p, i) => {
      const light = shade[i] ?? shade[0] ?? 1;
      cell.at.push(p[0], p[1], p[2]);
      cell.rgb.push(r * light, g * light, b * light, kind);
    });
    let felt = loose ? null : cell.solid;
    if (this.find !== null) {
      let own = cell.finds.get(this.find);
      if (!own) cell.finds.set(this.find, (own = { solid: [], loose: [] }));
      felt = loose ? own.loose : own.solid;
    }
    for (let i = 2; i < points.length; i++) {
      cell.faces.push(start, start + i - 1, start + i);
      felt?.push(start, start + i - 1, start + i);
    }
  }

  /** Rings of corners from the foot to the crown, all with the same number of corners. */
  loft(
    rings: readonly (readonly Vec3[])[],
    colours: readonly number[],
    { open = false, loose = false, foot = 0.7 }: Cut & { readonly foot?: number } = {},
  ) {
    const base = rings[0];
    const crown = rings.at(-1);
    if (!base || !crown) return;
    let area = 0;
    let cx = 0;
    let cz = 0;
    base.forEach(([x, , z], i) => {
      const [u, , v] = base[(i + 1) % base.length] ?? [x, 0, z];
      area += x * v - u * z;
      cx += x / base.length;
      cz += z / base.length;
    });
    this.patch(cx, cz);
    // The rings may be given either way round. Faces always look outwards.
    const wind = <T>(list: T[]) => (area > 0 ? list.reverse() : list);
    const low = base[0]?.[1] ?? 0;
    const worn = 0.93 + 0.14 * roll(cx, low, cz);
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1] ?? [];
      const b = rings[j] ?? [];
      const colour = colours[j - 1] ?? colours[0] ?? tone.slate;
      const from = (j === 1 ? foot : 0.92) * worn;
      for (let i = 0; i < a.length; i++) {
        const k = (i + 1) % a.length;
        const p = a[i];
        const q = a[k];
        const r = b[k];
        const s = b[i];
        if (!p || !q || !r || !s) continue;
        const order = area > 0 ? [q, p, s, r] : [p, q, r, s];
        this.face(order, colour, [from, from, worn * 1.04, worn * 1.04], loose);
      }
    }
    const lid = colours.at(-1) ?? tone.slate;
    this.face(wind([...crown]), lid, [worn * 1.08], loose);
    if (!open) this.face(wind([...base]).reverse(), colours[0] ?? lid, [0.6 * worn], loose);
    this.here = null;
  }

  /** A block round its middle. `half` is half of its length, height and depth. */
  block([x, y, z]: Vec3, [a, h, b]: Vec3, colour: number, cut: Cut = {}) {
    const { turn = 0, bevel = Math.min(0.06, h * 0.4), taper = 0 } = cut;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    const ring = (level: number, u: number, v: number): Vec3[] =>
      (
        [
          [-u, -v],
          [-u, v],
          [u, v],
          [u, -v],
        ] as const
      ).map(([p, q]) => [x + p * cos + q * sin, y + level, z - p * sin + q * cos]);
    const k = 1 - taper;
    this.loft(
      bevel > 0
        ? [
            ring(-h, a, b),
            ring(h - bevel, a * k, b * k),
            ring(h, Math.max(0.01, a * k - bevel), Math.max(0.01, b * k - bevel)),
          ]
        : [ring(-h, a, b), ring(h, a * k, b * k)],
      [colour],
      cut,
    );
  }

  /** A square beam between two points. */
  beam(from: Vec3, to: Vec3, wide: number, high: number, colour: number, cut: Cut = {}) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const dz = to[2] - from[2];
    const flat = Math.hypot(dx, dz);
    const length = Math.hypot(flat, dy);
    if (length < 1e-6) return;
    // Across, level. Up, square to the run of the beam.
    const across: Vec3 = flat < 1e-6 ? [1, 0, 0] : [-dz / flat, 0, dx / flat];
    const run: Vec3 = [dx / length, dy / length, dz / length];
    const above: Vec3 = [
      across[1] * run[2] - across[2] * run[1],
      across[2] * run[0] - across[0] * run[2],
      across[0] * run[1] - across[1] * run[0],
    ];
    const s = above[1] < 0 ? -1 : 1;
    const corner = (p: Vec3, u: number, v: number): Vec3 => [
      p[0] + (across[0] * u * wide) / 2 + (above[0] * s * v * high) / 2,
      p[1] + (across[1] * u * wide) / 2 + (above[1] * s * v * high) / 2,
      p[2] + (across[2] * u * wide) / 2 + (above[2] * s * v * high) / 2,
    ];
    const ends = [from, to].map((p) =>
      (
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ] as const
      ).map(([u, v]) => corner(p, u, v)),
    );
    this.patch((from[0] + to[0]) / 2, (from[2] + to[2]) / 2);
    const [near = [], far = []] = ends;
    const middle: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    const lights = [0.66, 0.9, 1.08, 0.9];
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      const quad = [near[i], near[k], far[k], far[i]].filter((p) => p !== undefined);
      this.outward(quad, middle, colour, lights[i] ?? 1, cut.loose);
    }
    this.outward([...near], middle, colour, 0.85, cut.loose);
    this.outward([...far], middle, colour, 0.85, cut.loose);
    this.here = null;
  }

  /**
   * One bent piece through a row of outlines with the same number of corners, so that what follows a
   * curve has no gaps on the outside of it and no overlaps on the inside.
   */
  chain(rings: readonly (readonly Vec3[])[], colour: (part: number) => number, cut: Cut = {}) {
    const middle = (points: readonly Vec3[]) =>
      [0, 1, 2].map(
        (k) => points.reduce((sum, at) => sum + (at[k] ?? 0), 0) / points.length,
      ) as unknown as Vec3;
    rings.forEach((far, i) => {
      const near = rings[i - 1];
      if (!near) return;
      const core = middle([...near, ...far]);
      this.within([core[0], core[2]], () => {
        const shade = colour(i - 1);
        near.forEach((a, n) => {
          const k = (n + 1) % near.length;
          const quad = [a, near[k], far[k], far[n]].filter((at) => at !== undefined);
          const side = middle(quad);
          // Lit from above, as everything here is.
          const high = Math.max(...far.map(([, y]) => y), ...near.map(([, y]) => y)) - core[1];
          const light = 0.87 + 0.21 * Math.max(-1, Math.min(1, (side[1] - core[1]) / (high || 1)));
          this.outward(quad, core, shade, light, cut.loose);
        });
        if (i === 1) this.outward([...near], core, shade, 0.85, cut.loose);
        if (i === rings.length - 1) this.outward([...far], core, shade, 0.85, cut.loose);
      });
    });
  }

  /** A face of something convex, turned to look away from its middle. */
  outward(points: Vec3[], middle: Vec3, colour: number, light = 1, loose = false) {
    const [a, b, c] = points;
    if (!a || !b || !c) return;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const facing =
      (uy * vz - uz * vy) * (a[0] - middle[0]) +
      (uz * vx - ux * vz) * (a[1] - middle[1]) +
      (ux * vy - uy * vx) * (a[2] - middle[2]);
    this.face(facing < 0 ? [...points].reverse() : points, colour, [light], loose);
  }

  /** An upright round post, thicker or thinner towards the top. */
  post([x, y, z]: Vec3, low: number, high: number, tall: number, colour: number, sides = 8) {
    const ring = (radius: number, level: number): Vec3[] =>
      Array.from({ length: sides }, (_, i) => {
        const a = ((i + 0.5) / sides) * Math.PI * 2;
        return [x + radius * Math.cos(a), level, z - radius * Math.sin(a)];
      });
    this.loft([ring(low, y), ring(high, y + tall)], [colour]);
  }

  /** A round bar between two points. */
  rod(from: Vec3, to: Vec3, radius: number, colour: number, { sides = 6, loose = true } = {}) {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
    const length = Math.hypot(...d);
    if (length < 1e-6) return;
    const n: Vec3 = [d[0] / length, d[1] / length, d[2] / length];
    const s: Vec3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const size = Math.hypot(
      n[1] * s[2] - n[2] * s[1],
      n[2] * s[0] - n[0] * s[2],
      n[0] * s[1] - n[1] * s[0],
    );
    const u: Vec3 = [
      (n[1] * s[2] - n[2] * s[1]) / size,
      (n[2] * s[0] - n[0] * s[2]) / size,
      (n[0] * s[1] - n[1] * s[0]) / size,
    ];
    const v: Vec3 = [
      n[1] * u[2] - n[2] * u[1],
      n[2] * u[0] - n[0] * u[2],
      n[0] * u[1] - n[1] * u[0],
    ];
    const ring = (p: Vec3) =>
      Array.from({ length: sides }, (_, i): Vec3 => {
        const a = (i / sides) * Math.PI * 2;
        const c = Math.cos(a) * radius;
        const k = Math.sin(a) * radius;
        return [p[0] + u[0] * c + v[0] * k, p[1] + u[1] * c + v[1] * k, p[2] + u[2] * c + v[2] * k];
      });
    const a = ring(from);
    const b = ring(to);
    const middle: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2];
    this.within([middle[0], middle[2]], () => {
      for (let i = 0; i < sides; i++) {
        const k = (i + 1) % sides;
        const quad = [a[i], a[k], b[k], b[i]].filter((p) => p !== undefined);
        const light = 0.85 + 0.2 * (((a[i]?.[1] ?? 0) - from[1]) / radius);
        this.outward(quad, middle, colour, light, loose);
      }
      this.outward(a, middle, colour, 0.9, loose);
      this.outward(b, middle, colour, 0.9, loose);
    });
  }

  /**
   * Lays a floor over an area, from square stones of `size` metres joined into larger ones, on a bed
   * of mortar that fills the joints and closes the floor from below. `covered` says how many metres
   * a point lies inside the area, and the stones along the edge are cut to fit. Yes or no will do
   * where the edge follows the stones.
   */
  floor(
    [x0, z0]: Vec2,
    [x1, z1]: Vec2,
    level: number,
    covered: (x: number, z: number) => boolean | number,
    {
      size = 2,
      deep = 0.22,
      colours = [tone.paving, 0x736b80, 0x877e90] as readonly number[],
      bed: mortar = 0x4a4557,
    } = {},
  ) {
    const nx = Math.round((x1 - x0) / size);
    const nz = Math.round((z1 - z0) / size);
    const inside = (x: number, z: number) => {
      const answer = covered(x, z);
      return typeof answer === 'number' ? answer : answer ? Infinity : -Infinity;
    };
    const free = new Uint8Array(nx * nz);
    /** What is left of the stones that the edge goes through. */
    const cuts: Vec2[][] = [];
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const [ax, az] = [x0 + i * size, z0 + j * size];
        const middle = inside(ax + size / 2, az + size / 2);
        if (Math.abs(middle) >= size * 0.75) {
          free[j * nx + i] = Number(middle > 0);
          continue;
        }
        const cut = (px: number, pz: number, wide: number) => {
          const round = (
            [
              [px, pz],
              [px, pz + wide],
              [px + wide, pz + wide],
              [px + wide, pz],
            ] as const
          ).map((at) => ({ at, in: inside(...at) }));
          const left: Vec2[] = [];
          let straight = true;
          round.forEach((a, n) => {
            const b = round[(n + 1) % 4] ?? a;
            const half = inside((a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2);
            if (Math.abs(half - (a.in + b.in) / 2) > 0.04) straight = false;
            if (a.in >= 0) left.push(a.at);
            if (a.in >= 0 === b.in >= 0) return;
            const t = a.in / (a.in - b.in);
            left.push([a.at[0] + (b.at[0] - a.at[0]) * t, a.at[1] + (b.at[1] - a.at[1]) * t]);
          });
          return { left, straight, whole: round.every((corner) => corner.in >= 0) };
        };
        // Where the edge turns, it is cut from smaller and smaller ones.
        const pieces = (px: number, pz: number, wide: number): Vec2[][] | null => {
          const { left, straight, whole } = cut(px, pz, wide);
          if (straight || wide < size / 3) return whole ? null : extent(left) > 0.01 ? [left] : [];
          const half = wide / 2;
          const four = (
            [
              [px, pz],
              [px + half, pz],
              [px, pz + half],
              [px + half, pz + half],
            ] as const
          ).map(([u, v]) => ({ u, v, own: pieces(u, v, half) }));
          if (four.every(({ own }) => !own)) return null;
          return four.flatMap(
            ({ u, v, own }) =>
              own ?? [
                [
                  [u, v],
                  [u, v + half],
                  [u + half, v + half],
                  [u + half, v],
                ],
              ],
          );
        };
        const own = pieces(ax, az, size);
        if (own) cuts.push(...own);
        else free[j * nx + i] = 1;
      }
    const laid = free.slice();
    const open = (i: number, j: number, w: number, d: number) => {
      if (i + w > nx || j + d > nz) return false;
      for (let v = j; v < j + d; v++)
        for (let u = i; u < i + w; u++) if (!free[v * nx + u]) return false;
      return true;
    };
    const joint = 0.03;
    const slab = (edge: readonly Vec2[], pick: number) => {
      const [cx, cz] = [0, 1].map(
        (k) => edge.reduce((sum, at) => sum + at[k as 0 | 1], 0) / edge.length,
      ) as [number, number];
      // Some have settled a little.
      const settle = level - 0.02 * roll(cx, 3, cz);
      const draw = (v: number, to: number, by: number) =>
        v - Math.sign(v - to) * Math.min(by, Math.abs(v - to) * 0.5);
      const ring = (y: number, by: number) =>
        edge.map(([x, z]): Vec3 => [draw(x, cx, by), y, draw(z, cz, by)]);
      const colour = colours[Math.floor(pick * 97) % colours.length] ?? tone.paving;
      this.loft([ring(level - deep, 0), ring(settle - 0.03, joint), ring(settle, 0.06)], [colour], {
        open: true,
        foot: 0.45,
      });
    };
    const shapes = [
      [3, 2],
      [2, 2],
      [2, 1],
      [1, 2],
      [1, 1],
    ] as const;
    const square = (i: number, j: number, w: number, d: number): Vec2[] => {
      const [ax, az] = [x0 + i * size, z0 + j * size];
      return [
        [ax, az],
        [ax, az + d * size],
        [ax + w * size, az + d * size],
        [ax + w * size, az],
      ];
    };
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        if (!free[j * nx + i]) continue;
        const pick = roll(x0 + i, level, z0 + j);
        const [w, d] = shapes.slice(pick < 0.45 ? 0 : 1).find(([w, d]) => open(i, j, w, d)) ?? [
          1, 1,
        ];
        for (let v = j; v < j + d; v++) for (let u = i; u < i + w; u++) free[v * nx + u] = 0;
        slab(square(i, j, w, d), pick);
      }
    for (const cut of cuts) slab(cut, roll(cut[0]?.[0] ?? 0, level, cut[0]?.[1] ?? 0));
    // The bed under it all, in pieces as large as they come within one patch of ground.
    const bed = (edge: readonly Vec2[]) => {
      this.within(edge[0] ?? [x0, z0], () => {
        this.face(
          edge.map(([x, z]) => [x, level - 0.085, z]),
          mortar,
          [0.8],
          true,
        );
        this.face(
          [...edge].reverse().map(([x, z]) => [x, level - deep, z]),
          tone.deep,
          [0.8],
        );
      });
    };
    const most = Math.max(1, Math.floor(24 / size));
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        if (!laid[j * nx + i]) continue;
        let w = 1;
        while (w < most && i + w < nx && laid[j * nx + i + w]) w++;
        let d = 1;
        const row = (v: number) => {
          for (let u = i; u < i + w; u++) if (!laid[v * nx + u]) return false;
          return true;
        };
        while (d < most && j + d < nz && row(j + d)) d++;
        for (let v = j; v < j + d; v++) for (let u = i; u < i + w; u++) laid[v * nx + u] = 0;
        bed(square(i, j, w, d));
      }
    for (const cut of cuts) bed(cut);
  }

  /** Hands over the finished stone. Drop the returned function to take it all away again. */
  build(name: string, { render, physics }: CityServices, material: Material = stone()): () => void {
    const meshes: Mesh[] = [];
    const colliders: ColliderHandle[] = [];
    const shapes: (() => void)[] = [];
    const shell = (at: readonly number[], solid: readonly number[], find?: string) => {
      if (!solid.length) return;
      colliders.push(
        physics.addCollider({
          group: 'static',
          position: [0, 0, 0],
          shape: { kind: 'trimesh', ...pack(at, solid) },
          ...(find !== undefined && { userData: entityId(find) }),
        }),
      );
    };
    for (const { at, rgb, faces, solid, finds } of this.cells.values()) {
      const vertices = new Float32Array(at);
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(vertices, 3));
      const dressed = material.defines?.['BTK_STONE'] === 1;
      const paint = dressed ? rgb : rgb.filter((_, i) => i % 4 < 3);
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(paint), dressed ? 4 : 3));
      geometry.setIndex(new BufferAttribute(new Uint32Array(faces), 1));
      if ('flatShading' in material && !material.flatShading)
        geometry.setAttribute('normal', new BufferAttribute(eased(at, faces), 3));
      else geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      mesh.castShadow = mesh.receiveShadow = true;
      meshes.push(mesh);
      render.add(mesh, 'world');
      shell(at, solid);
      for (const [find, own] of finds) {
        shell(at, own.solid, find);
        if (!own.loose.length) continue;
        const { vertices, indices } = pack(at, own.loose);
        shapes.push(hitfaces(physics, find, vertices, indices));
      }
    }
    this.cells.clear();
    return () => {
      for (const mesh of meshes) {
        render.remove(mesh);
        mesh.geometry.dispose();
      }
      for (const collider of colliders) physics.removeCollider(collider);
      for (const drop of shapes) drop();
      material.dispose();
    };
  }
}

/** Two faces that turn less than this from one to the next are one bent face. */
const CREASE = Math.cos((37 * Math.PI) / 180);
/** Which way the stone faces in each corner: round where it bends a little, and crisp at an edge. */
function eased(at: readonly number[], faces: readonly number[]): Float32Array {
  const own = new Float32Array(at.length);
  for (let i = 0; i < faces.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [faces[i], faces[i + 1], faces[i + 2]].map((n) => 3 * (n ?? 0));
    const p = (n: number, k: number) => at[n + k] ?? 0;
    const [ux, uy, uz] = [p(b, 0) - p(a, 0), p(b, 1) - p(a, 1), p(b, 2) - p(a, 2)];
    const [vx, vy, vz] = [p(c, 0) - p(a, 0), p(c, 1) - p(a, 1), p(c, 2) - p(a, 2)];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    for (const corner of [a, b, c])
      for (let k = 0; k < 3; k++) own[corner + k] = (own[corner + k] ?? 0) + (n[k] ?? 0);
  }
  const met = new Map<string, number[]>();
  const size = new Float32Array(at.length / 3);
  for (let i = 0; i < at.length; i += 3) {
    size[i / 3] = Math.hypot(own[i] ?? 0, own[i + 1] ?? 0, own[i + 2] ?? 0) || 1;
    const key = [0, 1, 2].map((k) => Math.round(500 * (at[i + k] ?? 0))).join();
    const list = met.get(key);
    if (list) list.push(i);
    else met.set(key, [i]);
  }
  const out = new Float32Array(at.length);
  for (const list of met.values())
    for (const i of list) {
      let [x, y, z] = [0, 0, 0];
      for (const j of list) {
        const [u, v, w] = [own[j] ?? 0, own[j + 1] ?? 0, own[j + 2] ?? 0];
        const turn = (own[i] ?? 0) * u + (own[i + 1] ?? 0) * v + (own[i + 2] ?? 0) * w;
        if (i !== j && turn < CREASE * (size[i / 3] ?? 1) * (size[j / 3] ?? 1)) continue;
        x += u;
        y += v;
        z += w;
      }
      const long = Math.hypot(x, y, z) || 1;
      out.set([x / long, y / long, z / long], i);
    }
  return out;
}

/** Only the corners that these faces use, and the faces over them. */
function pack(at: readonly number[], faces: readonly number[]) {
  const vertices: number[] = [];
  const places = new Map<number, number>();
  const indices = new Uint32Array(faces.length);
  faces.forEach((corner, i) => {
    let place = places.get(corner);
    if (place === undefined) {
      places.set(corner, (place = places.size));
      vertices.push(at[corner * 3] ?? 0, at[corner * 3 + 1] ?? 0, at[corner * 3 + 2] ?? 0);
    }
    indices[i] = place;
  });
  return { vertices: new Float32Array(vertices), indices };
}

/** Dressed stone and the metal let into it. src/rendering/dressed-stone.ts gives both their look. */
export function stone(emissive = 0x14121c): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive });
  material.defines = { BTK_STONE: 1, BTK_HEWN: 1 };
  return material;
}

/** The same for stone that was cut round: what bends a little is smooth, and an edge stays an edge. */
export function carved(emissive?: number): MeshLambertMaterial {
  const material = stone(emissive);
  material.flatShading = false;
  return material;
}

/** Gathers loose stone into one object that can be moved about. */
export class Loose {
  readonly group = new Group();
  private readonly off: () => void;
  constructor(
    name: string,
    { physics }: CityServices,
    lay: (m: Mason) => void,
    material = stone(),
  ) {
    const m = new Mason();
    lay(m);
    this.group.name = name;
    // It carries no shell of its own: whoever moves it says where it is solid.
    this.off = m.build(
      name,
      {
        physics: { ...physics, addCollider: () => ({ id: -1 }), removeCollider: () => undefined },
        render: {
          add: (object: Object3D) => {
            this.group.add(object);
          },
          remove: (object: Object3D) => {
            this.group.remove(object);
          },
        },
      } as unknown as CityServices,
      material,
    );
  }
  dispose() {
    this.off();
  }
}

/** Is a point inside a shape, and at least `inset` metres from its edge? */
export function within(edge: readonly Vec2[], x: number, z: number, inset = 0): boolean {
  let inside = false;
  for (let i = 0; i < edge.length; i++) {
    const [ax, az] = edge[i] ?? [0, 0];
    const [bx, bz] = edge[(i + 1) % edge.length] ?? [0, 0];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
    if (inset > 0) {
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(x - ax - t * dx, z - az - t * dz) < inset) return false;
    }
  }
  return inside;
}

/** How many metres a point lies inside a shape. Outside of it that is less than 0. */
export function inset(edge: readonly Vec2[], x: number, z: number): number {
  let near = Infinity;
  let inside = false;
  for (let i = 0; i < edge.length; i++) {
    const [ax, az] = edge[i] ?? [0, 0];
    const [bx, bz] = edge[(i + 1) % edge.length] ?? [0, 0];
    if (az > z !== bz > z && x < ax + ((z - az) / (bz - az)) * (bx - ax)) inside = !inside;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return inside ? near : -near;
}

/** The nearest point of a way: how far off it is, its level there, and how far along. */
export function along(at: readonly Vec3[], x: number, z: number): [away: number, y: number] {
  let away = Infinity;
  let level = 0;
  for (let i = 1; i < at.length; i++) {
    const [ax, ay, az] = at[i - 1] ?? [0, 0, 0];
    const [bx, by, bz] = at[i] ?? [0, 0, 0];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const off = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (off < away) {
      away = off;
      level = ay + (by - ay) * t;
    }
  }
  return [away, level];
}
