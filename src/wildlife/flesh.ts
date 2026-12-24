import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

type Triple = readonly [number, number, number];

/** One rounded section of a body. The nose is at the largest z. */
export interface Ring {
  readonly z: number;
  readonly half: number;
  readonly low: number;
  readonly high: number;
  /** 2 is an ellipse. Larger is boxier. */
  readonly square?: number;
}

/** Tint and light at a point of the skin. `around` is 0 at the side, 1 on top and -1 below. */
export type Skin = (
  x: number,
  y: number,
  z: number,
  around: number,
) => readonly [tint: number, glow?: number];

export interface Fin {
  readonly root: readonly [lead: Triple, trail: Triple];
  readonly tip: readonly [lead: Triple, trail: Triple];
  readonly thick: number;
  readonly steps?: number;
  /** Metres of bow between root and tip. */
  readonly bow?: number;
  readonly tint: number;
  readonly edge?: number;
  /** Light along the trailing edge. */
  readonly glow?: number;
  /** How far behind the first beat this one falls, in radians. 0 or more makes it a limb. */
  readonly beat?: number;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Builds one smooth animal in a single geometry. It faces +Z with +Y up, in metres.
 * `glow` is light of its own. `limb` holds how far a point is along a limb, and its beat.
 */
export class Flesh {
  private readonly points: number[] = [];
  private readonly tints: number[] = [];
  private readonly glows: number[] = [];
  private readonly limbs: number[] = [];
  private readonly faces: number[] = [];
  private readonly colour = new Color();

  private point(at: Triple, tint: number, glow = 0, along = 0, beat = 0): number {
    this.points.push(...at);
    this.colour.set(tint);
    this.tints.push(this.colour.r, this.colour.g, this.colour.b);
    this.glows.push(glow);
    this.limbs.push(along, beat);
    return this.points.length / 3 - 1;
  }

  /** Join two rings of `count` points. */
  private band(a: number, b: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      this.faces.push(a + i, b + i, b + j, a + i, b + j, a + j);
    }
  }

  private cap(ring: number, count: number, at: Triple, front: boolean): void {
    const base = ring * 3;
    const c = (o: number) => this.tints[base + o] ?? 0;
    const middle = this.points.length / 3;
    this.points.push(...at);
    this.tints.push(c(0), c(1), c(2));
    this.glows.push(this.glows[ring] ?? 0);
    this.limbs.push(this.limbs[ring * 2] ?? 0, this.limbs[ring * 2 + 1] ?? 0);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      if (front) this.faces.push(middle, ring + i, ring + j);
      else this.faces.push(middle, ring + j, ring + i);
    }
  }

  /** `limb` marks every point of it as part of a limb, for a body that has to move by itself. */
  loft(
    rings: readonly Ring[],
    sides: number,
    skin: Skin,
    limb: readonly [along: number, beat: number] = [0, 0],
  ): this {
    let last = -1;
    rings.forEach(({ z, half, low, high, square = 2 }, n) => {
      const first = this.points.length / 3;
      const middle = (low + high) / 2;
      const power = 2 / square;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const x = half * Math.sign(c) * Math.abs(c) ** power;
        const y = middle + ((high - low) / 2) * Math.sign(s) * Math.abs(s) ** power;
        const [tint, glow] = skin(x, y, z, s);
        this.point([x, y, z], tint, glow, ...limb);
      }
      if (last >= 0) this.band(last, first, sides);
      else this.cap(first, sides, [0, middle, z], true);
      if (n === rings.length - 1) this.cap(first, sides, [0, middle, z], false);
      last = first;
    });
    return this;
  }

  /**
   * A body turned about an upright axis, from its top down. `lobes` swells it that many times on
   * the way round, by `depth` of its own width.
   */
  turned(
    profile: readonly (readonly [y: number, half: number])[],
    sides: number,
    skin: Skin,
    { lobes = 0, depth = 0, limb = [0, 0] as readonly [along: number, beat: number] } = {},
  ): this {
    let last = -1;
    for (const [y, half] of profile) {
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const wide = Math.max(1e-4, half * (1 + depth * Math.cos(lobes * angle)));
        const x = Math.cos(angle) * wide;
        const z = Math.sin(angle) * wide;
        const [tint, glow] = skin(x, y, z, angle / Math.PI - 1);
        this.point([x, y, z], tint, glow, ...limb);
      }
      if (last >= 0)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.faces.push(last + i, first + j, first + i, last + i, last + j, first + j);
        }
      last = first;
    }
    return this;
  }

  /**
   * A leg that the graphics card will lay between a hip and a planted foot. Points hold only how
   * far they stand from the middle of it. `along` runs from hip to foot, and `beat` is its number.
   */
  leg(
    beat: number,
    sides: number,
    steps: number,
    half: (along: number) => number,
    skin: (along: number) => readonly [tint: number, glow?: number],
  ): this {
    let last = -1;
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      const [tint, glow] = skin(t);
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        this.point([Math.cos(angle) * half(t), Math.sin(angle) * half(t), 0], tint, glow, t, beat);
      }
      if (last >= 0) this.band(last, first, sides);
      last = first;
    }
    return this;
  }

  /** A round limb along a line of points, from its root out to its tip. */
  tube(
    spine: readonly Triple[],
    half: (along: number) => number,
    sides: number,
    beat: number,
    skin: (along: number) => readonly [tint: number, glow?: number],
  ): this {
    let last = -1;
    spine.forEach((at, n) => {
      const t = n / (spine.length - 1);
      const a = spine[Math.max(0, n - 1)] ?? at;
      const b = spine[Math.min(spine.length - 1, n + 1)] ?? at;
      const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const long = Math.max(1e-6, Math.hypot(...way));
      // Any two lines square to it will do, as long as they hardly turn from one ring to the next.
      const [wx, wy, wz] = [way[0] / long, way[1] / long, way[2] / long];
      const upright = Math.abs(wx) < 0.8;
      const [sx, sy, sz] = upright ? [0, wz, -wy] : [-wz, 0, wx];
      const wide = Math.hypot(sx, sy, sz);
      const u = [sx / wide, sy / wide, sz / wide] as const;
      const v = [wy * u[2] - wz * u[1], wz * u[0] - wx * u[2], wx * u[1] - wy * u[0]] as const;
      const [tint, glow] = skin(t);
      const first = this.points.length / 3;
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2;
        const [c, d] = [Math.cos(angle) * half(t), Math.sin(angle) * half(t)];
        this.point(
          [at[0] + u[0] * c + v[0] * d, at[1] + u[1] * c + v[1] * d, at[2] + u[2] * c + v[2] * d],
          ...[tint, glow, t, beat],
        );
      }
      if (last >= 0) this.band(first, last, sides);
      last = first;
    });
    const end = spine.at(-1);
    if (end && last >= 0) this.cap(last, sides, end, true);
    return this;
  }

  /**
   * A single layer of skin between two edges, for a wing. Each row is one line across it, and its
   * `along` is that row's place on the limb. `limb.y` tells how far across it a point is, from 0
   * at the leading edge to 1. Give it a material that is drawn on both sides.
   */
  sheet(
    rows: readonly { readonly lead: Triple; readonly trail: Triple; readonly along: number }[],
    across: number,
    skin: (along: number, chord: number) => readonly [tint: number, glow?: number],
  ): this {
    let last = -1;
    for (const { lead, trail, along } of rows) {
      const first = this.points.length / 3;
      for (let i = 0; i <= across; i++) {
        const t = i / across;
        const [tint, glow] = skin(along, t);
        this.point(
          [mix(lead[0], trail[0], t), mix(lead[1], trail[1], t), mix(lead[2], trail[2], t)],
          tint,
          glow,
          along,
          t,
        );
      }
      if (last >= 0)
        for (let i = 0; i < across; i++)
          this.faces.push(
            ...[last + i, first + i, first + i + 1],
            ...[last + i, first + i + 1, last + i + 1],
          );
      last = first;
    }
    return this;
  }

  /**
   * Any surface at all: `at` gives its points, `along` by `across`, each from 0 to 1. `closed` joins
   * the last line of it to the first, for something that goes right round.
   */
  patch(
    along: number,
    across: number,
    at: (u: number, v: number) => Triple,
    skin: (u: number, v: number) => readonly [tint: number, glow?: number],
    {
      closed = false,
      limb = () => [0, 0] as const,
    }: {
      readonly closed?: boolean;
      readonly limb?: (u: number, v: number) => readonly [along: number, beat: number];
    } = {},
  ): this {
    const wide = closed ? across : across + 1;
    let last = -1;
    for (let n = 0; n <= along; n++) {
      const u = n / along;
      const first = this.points.length / 3;
      for (let i = 0; i < wide; i++) {
        const v = i / across;
        const [tint, glow] = skin(u, v);
        this.point(at(u, v), tint, glow, ...limb(u, v));
      }
      if (last >= 0)
        for (let i = 0; i < across; i++) {
          const j = (i + 1) % wide;
          this.faces.push(last + i, first + i, first + j, last + i, first + j, last + j);
        }
      last = first;
    }
    return this;
  }

  fin({ root, tip, thick, steps = 3, bow = 0, tint, edge = tint, glow = 0, beat }: Fin): this {
    let last = -1;
    const [rootLead, rootTrail] = root;
    const [tipLead, tipTrail] = tip;
    // Thick at right angles to the blade, whichever way it stands.
    const c = [0, 1, 2].map((k) => (rootLead[k] ?? 0) - (rootTrail[k] ?? 0));
    const d = [0, 1, 2].map(
      (k) => (tipLead[k] ?? 0) + (tipTrail[k] ?? 0) - (rootLead[k] ?? 0) - (rootTrail[k] ?? 0),
    );
    const [cx = 0, cy = 0, cz = 0] = c;
    const [dx = 0, dy = 0, dz = 0] = d;
    const across: Triple = [cy * dz - cz * dy, cz * dx - cx * dz, cx * dy - cy * dx];
    const long = Math.max(1e-6, Math.hypot(...across));
    for (let n = 0; n <= steps; n++) {
      const t = n / steps;
      const at = (a: Triple, b: Triple): Triple => [
        mix(a[0], b[0], t),
        mix(a[1], b[1], t) + bow * Math.sin(Math.PI * t * 0.5),
        mix(a[2], b[2], t),
      ];
      const lead = at(rootLead, tipLead);
      const trail = at(rootTrail, tipTrail);
      const half = (thick / 2) * (1 - 0.85 * t);
      const spine: Triple = [
        mix(lead[0], trail[0], 0.35),
        mix(lead[1], trail[1], 0.35),
        mix(lead[2], trail[2], 0.35),
      ];
      const along = beat === undefined ? 0 : t;
      const off = (side: number): Triple => [
        spine[0] + (across[0] / long) * side * half,
        spine[1] + (across[1] / long) * side * half,
        spine[2] + (across[2] / long) * side * half,
      ];
      // A limb shines towards its tip.
      const shine = beat === undefined ? glow : glow * t;
      const first = this.point(lead, tint, 0.3 * shine, along, beat);
      this.point(off(1), tint, 0, along, beat);
      this.point(trail, edge, shine, along, beat);
      this.point(off(-1), tint, 0, along, beat);
      if (last >= 0) this.band(last, first, 4);
      last = first;
    }
    return this;
  }

  /** Both of a pair, mirrored across the middle. */
  pair(fin: Fin): this {
    const flip = ([x, y, z]: Triple): Triple => [-x, y, z];
    const { root, tip } = fin;
    return this.fin(fin).fin({
      ...fin,
      root: [flip(root[0]), flip(root[1])],
      tip: [flip(tip[0]), flip(tip[1])],
    });
  }

  /** A knob of shell, stone or eye, squashed to fit the skin it sits on. */
  knob(at: Triple, size: Triple, tint: number, crown = tint, glow = 0, sides = 6): this {
    const levels = [-0.6, 0.15, 0.75];
    let last = -1;
    for (const level of levels) {
      const first = this.points.length / 3;
      const reach = Math.sqrt(1 - level * level);
      for (let i = 0; i < sides; i++) {
        const angle = ((i + 0.37 * (level + 1)) / sides) * Math.PI * 2;
        this.point(
          [
            at[0] + Math.cos(angle) * reach * size[0],
            at[1] + level * size[1],
            at[2] - Math.sin(angle) * reach * size[2],
          ],
          level > 0 ? crown : tint,
          glow,
        );
      }
      if (last >= 0)
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          this.faces.push(last + i, last + j, first + j, last + i, first + j, first + i);
        }
      last = first;
    }
    const top = this.point([at[0], at[1] + size[1], at[2]], crown, glow);
    for (let i = 0; i < sides; i++) this.faces.push(last + i, last + ((i + 1) % sides), top);
    return this;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.points, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.tints, 3));
    geometry.setAttribute('glow', new Float32BufferAttribute(this.glows, 1));
    geometry.setAttribute('limb', new Float32BufferAttribute(this.limbs, 2));
    geometry.setIndex(this.faces);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
