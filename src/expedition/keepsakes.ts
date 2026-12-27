import {
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';
import { Carver, blend, curve, lumps, shade, smooth, type Triple } from './carve';
import { whelk } from './early-finds';
import type { Expedition } from './expedition';
import { findSkin, type FindLook } from './find-skin';

const { abs, cos, max, PI, sin, sqrt } = Math;

/** Small things that are good for nothing, in the size that they are drawn at here. */
interface Keepsake {
  readonly draw: (c: Carver) => void;
  /** Metres that one unit of the drawing is. */
  readonly size: number;
  /** How it lies across two flippers, so that it is seen from its best side. */
  readonly turn?: Triple;
  readonly glow?: { readonly chips: number; readonly glow: number };
}

/** Rubbed round, with one pale vein all the way about it. */
function pebble(c: Carver): void {
  const [dark, grey, white] = [shade(0x565f68), shade(0x7c8790), shade(0xf0ece0, 0.12)];
  c.rock(
    ({ x, y, z, rise }) => {
      const vein = abs(
        0.62 * x + y * 0.95 - 0.1 + 0.09 * sin(z * 4) + 0.1 * lumps(x * 3, y * 3, z),
      );
      const stone = blend(dark, grey, 0.55 + 0.9 * lumps(x * 4, y * 4, z * 4) + rise);
      return blend(white, stone, smooth(vein, 0.055, 0.1));
    },
    { size: [1, 0.55, 0.76], seed: 5, cuts: 0, lump: 0.05, rough: 0.004, detail: 4 },
  );
}

function shell(c: Carver): void {
  const tints = [shade(0x9a5a4c, 0.3), shade(0xf0cdb4, 0.34), shade(0xfff3ea, 0.45)] as const;
  whelk(c, 1.5, tints, { at: [0.7, 0, 0], turn: [0, 0, PI / 2] }, 22);
}

/** A chip of a window with every edge gone soft. */
function glass(c: Carver): void {
  c.rock(({ rise }) => blend(shade(0x3f9c86, 0.5), shade(0xb6e6d4, 0.62), 0.5 + 0.22 * rise), {
    ...{ size: [1, 0.24, 0.72], seed: 11, cuts: 9, edge: 9, lump: 0.03, rough: 0.006, detail: 4 },
  });
}

/** Out of a galley, and bent since. */
function spoon(c: Carver): void {
  const [steel, dull, bright] = [shade(0xa4acb0, 0.3), shade(0x6d7274, 0.12), shade(0xe4e9ea, 0.5)];
  const worn = (x: number, z: number, up: number) =>
    blend(blend(dull, steel, 0.8 + 0.7 * lumps(x * 5, 3, z * 2)), bright, 0.6 * smooth(up, 0.4, 1));
  const stem = curve(
    [
      [0, 0.02, -0.38],
      [0, 0.09, -0.1],
      [0.01, 0.1, 0.35],
      [0.04, 0.05, 0.8],
      [0.09, -0.05, 1.2],
    ],
    26,
  );
  c.leaf(({ u, v, up }) => worn(v, u * 3, up), stem, {
    side: [1, 0, 0],
    width: (t) => 0.075 + 0.12 * smooth(t, 0.55, 0.95) * sqrt(max(0, 1 - max(0, (t - 0.9) / 0.1) ** 2)), // prettier-ignore
    cup: -0.3,
  });
  // The bowl, which is one sheet and holds a little sand.
  const bowl = Array.from({ length: 17 }, (_, i): Triple => {
    // Drawn towards the handle, so that its hollow is the side that faces up.
    const t = 1 - i / 16;
    return [0, 0.03 - 0.1 * sin(PI * t), -0.34 - 0.95 * t];
  });
  c.leaf(({ u, v, up }) => worn(v, u * 3, up), bowl, {
    side: [1, 0, 0],
    width: (t) => 0.06 + 0.56 * sin(PI * (1 - (1 - t) ** 0.88)) ** 0.5,
    cup: 0.42,
    across: 10,
  });
}

/** A seed as hard as a marble, that still has its light. */
function seed(c: Carver): void {
  c.rock(
    ({ y, z, x }) => {
      const rib = 0.5 + 0.5 * cos(7 * Math.atan2(z, x) + 2.2 * y);
      return blend(shade(0x1d6f78, 0.8), shade(0xc8fff0, 0.95), rib * (1 - y * y) + 0.15);
    },
    { size: 1, seed: 3, cuts: 0, lump: 0.02, rough: 0.003, detail: 4 },
  );
}

/** One of the plumes on its brow, with the scallops that they all have. */
function plume(c: Carver): void {
  const line = curve(
    [
      [0, 0, -1],
      [0.03, 0.06, -0.4],
      [0.02, 0.05, 0.3],
      [-0.08, -0.06, 1],
    ],
    40,
  );
  c.leaf(
    ({ u, v }) =>
      blend(
        blend(shade(0x4a6872, 0.3), shade(0xe8947f, 0.34), smooth(u, 0.15, 0.6)),
        shade(0xffd9bd, 0.4),
        smooth(abs(v), 0.45, 1) * smooth(u, 0.25, 0.9),
      ),
    line,
    {
      side: [1, 0, 0],
      width: (t) =>
        (0.06 + 0.5 * sin(PI * Math.min(1, t * 0.93) ** 0.85) * (1 + 0.16 * sin(t * 38))) *
        sqrt(max(0.0004, 1 - max(0, (t - 0.82) / 0.18) ** 2)),
      cup: -0.24,
      across: 8,
    },
  );
}

/** By the drawing that each of them has in the pack. */
const kinds: Readonly<Record<string, Keepsake>> = {
  keep_pebble: { draw: pebble, size: 0.036 },
  keep_shell: { draw: shell, size: 0.042 },
  keep_glass: { draw: glass, size: 0.038, turn: [0.95, 0, 0.15] },
  keep_spoon: { draw: spoon, size: 0.06, turn: [1.05, 1.3, 0] },
  keep_seed: { draw: seed, size: 0.024, glow: { chips: 0x7fffe0, glow: 0.5 } },
  keep_plume: { draw: plume, size: 0.075, turn: [1.05, 1.3, 0] },
};
export const keepsakeNames = Object.keys(kinds);

const kindOf = (icon: string): Keepsake => {
  const kind = kinds[icon];
  if (!kind) throw new Error(`No such keepsake: ${icon}`);
  return kind;
};

/** What it is painted with. */
export const keepsakeLook = (icon: string): FindLook => kindOf(icon).glow ?? { chips: 0 };

/** In metres, with its middle at its origin. */
export function keepsake(icon: string): BufferGeometry {
  const { draw, size, turn = [0, 0, 0] } = kindOf(icon);
  const c = new Carver();
  c.group({ turn }, () => {
    draw(c);
  });
  const shape = c.build(0);
  shape.scale(size, size, size);
  shape.computeBoundingSphere();
  return shape;
}

/**
 * The same for a case at home, where nothing has light of its own: it is three times as large, as if
 * under a lens, and has the light from over it painted on.
 */
export function onShow(icon: string): BufferGeometry {
  const shape = keepsake(icon);
  shape.scale(3, 3, 3);
  const { color, normal } = shape.attributes;
  if (!color || !normal) return shape;
  const painted = new Float32Array(color.count * 3);
  for (let i = 0; i < color.count; i++) {
    const light = 0.62 + 0.38 * normal.getY(i) + 0.12 * normal.getX(i);
    for (let k = 0; k < 3; k++) painted[i * 3 + k] = color.getComponent(i, k) * light;
  }
  shape.setAttribute('color', new Float32BufferAttribute(painted, 3));
  return shape;
}

/** Draws the one that an animal is carrying about, and puts it in the pack when it is taken. */
export class Keepsakes {
  /** In the order of the content, with the animal's own at the end. */
  readonly all: readonly string[];
  private readonly shapes = new Map<string, BufferGeometry>();
  private readonly skins = new Map<string, ReturnType<typeof findSkin>>();
  private mesh: InstancedMesh | null = null;
  private shown: string | null = null;
  private readonly pose = new Matrix4();
  private readonly ahead = new Vector3();
  private readonly over = new Vector3();
  private readonly beside = new Vector3();

  constructor(
    private readonly kit: Expedition,
    private readonly render: Pick<GameServices['render'], 'add' | 'remove'>,
  ) {
    this.all = [...kit.items.values()]
      .filter(({ category, deprecated }) => category === 'keepsake' && !deprecated)
      .map(({ id }) => id);
  }

  show(item: string | null, at: Vec3, nose: Vec3): void {
    if (item !== this.shown) this.change(item);
    const { mesh, pose, ahead, over, beside } = this;
    if (!mesh || !item) return;
    ahead.set(...nose).normalize();
    beside.set(0, 1, 0).cross(ahead);
    if (beside.lengthSq() < 1e-6) beside.set(1, 0, 0);
    beside.normalize();
    over.crossVectors(ahead, beside);
    mesh.setMatrixAt(0, pose.makeBasis(beside, over, ahead).setPosition(...at));
    mesh.instanceMatrix.needsUpdate = true;
  }

  private change(item: string | null): void {
    this.shown = item;
    const icon = item && this.kit.items.get(item)?.icon;
    if (!icon) {
      if (this.mesh) this.mesh.visible = false;
      return;
    }
    let shape = this.shapes.get(icon);
    if (!shape) this.shapes.set(icon, (shape = keepsake(icon)));
    let skin = this.skins.get(icon);
    if (!skin) this.skins.set(icon, (skin = findSkin(keepsakeLook(icon))));
    if (!this.mesh) {
      // One of a batch, like all other finds, so that it is painted by what is already there.
      this.mesh = new InstancedMesh(shape, skin, 1);
      this.mesh.name = 'keepsake';
      this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      this.render.add(this.mesh, 'world');
    }
    this.mesh.geometry = shape;
    this.mesh.material = skin;
    this.mesh.visible = true;
  }

  take(item: string): boolean {
    return this.kit.gather([{ item, count: 1 }]);
  }

  dispose(): void {
    if (this.mesh) {
      this.render.remove(this.mesh);
      this.mesh.dispose();
    }
    this.mesh = null;
    for (const each of [...this.shapes.values(), ...this.skins.values()]) each.dispose();
    this.shapes.clear();
    this.skins.clear();
  }
}
