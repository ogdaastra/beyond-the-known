import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Vector3,
  MeshStandardMaterial,
} from 'three';
import type { Finish } from './coast';
import type { Vec3 } from '../../contracts';

// Proportions relative to a one-metre plant. All three share a narrow foot.
const forms = {
  cup: { reach: 0.81, width: 0.39, twist: 0.48 },
  sail: { reach: 0.22, width: 0.13, twist: -0.42 },
  fan: { reach: 0.9, width: 0.2, twist: 0.56 },
} as const;

export interface PlantSite {
  readonly form: keyof typeof forms;
  readonly foot: Vec3;
  readonly height: number;
  readonly yaw: number;
}

const root = new Color(0x482f45);
const skin = new Color(0x964662);
const lip = new Color(0xff9569);
const underside = new Color(0xdadc8d);
const pearl = new Color(0xe1ffda);

/** Pale edges return more blue and green at depth. Keep the root dark.
 * Allow the sea material to attenuate the resulting light normally. */
function pigmentAt(site: PlantSite, target: Color) {
  const depth = MathUtils.smoothstep(-site.foot[1], 0, 20);
  const change = 0.5 + 0.5 * Math.cos(site.yaw * 2 + site.height);
  // The upper fans have thin, translucent edges and a paler centre.
  // Cool low plants keep their existing blue lift when submerged.
  const shore =
    site.form === 'cup' ? 1 - MathUtils.smoothstep(Math.abs(site.foot[1]), 0.25, 2.1) : 0;
  const dry = MathUtils.smoothstep(site.foot[1], 0, 2);
  const crown = MathUtils.smoothstep(site.foot[1], 4, 12);
  return target.setRGB(
    1.06 - 0.27 * change + shore * 0.92 + dry * (0.38 + 0.59 * change),
    0.84 + 0.32 * change + 3.6 * depth + shore * 1.8 + dry * 0.42 + crown * (1.25 + 1.2 * change),
    0.94 + 0.14 * change + 7 * depth + dry * 0.18 + crown * 0.58,
  );
}

/** Three tall vanes and a shorter, counter-rotating skirt. Both levels keep the same foot, bend and tips. */
export function plantGeometry(form: PlantSite['form'], far: boolean) {
  const { reach, width, twist } = forms[form];
  const xyz: number[] = [];
  const uv: number[] = [];
  const rgb: number[] = [];
  const indices: number[] = [];
  const sections = far ? [0, 0.6, 1] : Array.from({ length: 18 }, (_, i) => i / 17);
  const narrow = [-1, 0, 1];
  const wide = [-1, -0.92, -0.68, -0.27, 0, 0.27, 0.68, 0.92, 1];
  const tint = new Color();
  for (const [blade, height] of [1, 0.76, 0.91, 0.42, 0.59, 0.37, 0.68, 0.51, 0.46].entries()) {
    const outer = blade >= 3;
    let start = 0,
      previous = 0;
    for (const t of sections) {
      const theta = outer ? 0.85 + blade * 1.047 - twist * t : blade * 2.14 + twist * t;
      const x = Math.cos(theta);
      const z = Math.sin(theta);
      const curl = form === 'cup' ? 0.32 * Math.sin(Math.PI * t) : 0;
      const radius = outer ? 0.046 + reach * 0.88 * t : 0.024 + reach * (t * t + curl);
      const span = (outer ? 0.56 : 1.08) * width * (0.08 + 0.92 * Math.sin(Math.PI * t ** 1.45));
      const row = xyz.length / 3;
      // The tip is a single vertex. No collapsed triangles or seams along the crease.
      const tip = t === 1;
      const sides = tip ? [0] : far || t === 0 ? narrow : wide;
      for (const side of sides) {
        uv.push(0.5 + 0.48 * side, 1 - t);
        // The primary vein stands proud, with ribbed panels either side. The
        // pale returned lip and curled tip stay readable from the reverse.
        const edge = Math.abs(side);
        const flex = far || tip || t === 0 ? 0 : Math.sin(Math.PI * t);
        const scallop = Math.sin(36 * t + blade + side * 2.7);
        const wave = 0.33 * Math.sin(t * 8 + blade * 0.81);
        const keel = edge === 0 && !tip ? 0.44 : 0;
        const fold =
          flex *
          (0.32 * (1 - edge) +
            0.15 * scallop * edge +
            0.38 * edge ** 6 +
            (form === 'fan' ? wave * side : 0.08 * Math.sin(13 * side)));
        const r = radius + span * (keel + fold);
        const across = span * side * (1 + 0.17 * flex * scallop * edge ** 3);
        xyz.push(x * r - z * across, t * height + flex * span * side * wave, z * r + x * across);
        tint
          .copy(root)
          .lerp(skin, Math.min(1, t * 2))
          .lerp(lip, t * t);
        if (side === -1 || tip) tint.lerp(underside, t * t);
        if (side === 1 && !outer) tint.lerp(pearl, 0.76 * t ** 3);
        if (tip) tint.lerp(pearl, 0.54).multiplyScalar(1.35);
        if (side === 0 && !tip) tint.lerp(lip, 0.28 * t);
        if (flex) {
          if (edge === 0) tint.lerp(underside, 0.43 * t);
          else if (edge === 0.92) tint.lerp(lip, 0.67 * t);
          else tint.multiplyScalar(0.69 + 0.21 * Math.cos(t * 47 + 5 * edge));
        }
        if (outer) tint.multiplyScalar(0.74);
        rgb.push(tint.r, tint.g, tint.b);
      }
      // Join the narrow foot, fluted blade and single tip without duplicate
      // vertices or collapsed faces. Advance whichever edge ends first.
      if (previous) {
        let a = 0,
          b = 0;
        while (a < previous - 1 || b < sides.length - 1) {
          if (a < previous - 1 && (a + 1) * (sides.length - 1) <= (b + 1) * (previous - 1)) {
            indices.push(start + a, start + a + 1, row + b);
            a++;
          } else {
            indices.push(row + b, start + a, row + b + 1);
            b++;
          }
        }
      }
      previous = sides.length;
      start = row;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The breeze the plants were composed in. Weather can only add to it. */
const CALM = 0.2;

/** One batch per occupied form at each detail. Call setLevel on a tile LOD event. */
export function createCoastalPlants(sites: readonly PlantSite[], finish?: Finish) {
  const group = new Group();
  const levels = [new Group(), new Group()] as const;
  group.add(...levels);
  const material = new MeshStandardMaterial({
    vertexColors: true,
    side: DoubleSide,
    roughness: 0.71,
    emissive: 0x32111a,
  });
  finish?.(material, 'vane');
  const batches: InstancedMesh[] = [];
  const poses: ((seconds: number, still: boolean, wind: number) => void)[] = [];
  const transform = new Matrix4();
  const tilt = new Matrix4();
  const scale = new Vector3();
  const pigment = new Color();
  for (const form of ['cup', 'sail', 'fan'] as const) {
    const placements = sites.filter((site) => site.form === form);
    if (!placements.length) continue;
    for (const [level, parent] of levels.entries()) {
      const batch = new InstancedMesh(
        plantGeometry(form, level === 1),
        material,
        placements.length,
      );
      batch.name = 'coastal-' + form;
      batch.receiveShadow = true;
      for (const [i, site] of placements.entries()) {
        transform.makeRotationY(site.yaw).scale(scale.setScalar(site.height));
        batch.setColorAt(i, pigmentAt(site, pigment));
        batch.setMatrixAt(i, transform.setPosition(...site.foot));
      }
      batch.instanceMatrix.setUsage(DynamicDrawUsage);
      batch.computeBoundingSphere();
      // The farthest tip travels less than two fifths of plant height, and only in a gale.
      if (batch.boundingSphere)
        batch.boundingSphere.radius += 0.4 * Math.max(...placements.map((p) => p.height));
      const phase = placements.map(({ foot: [x, , z] }) => 0.32 * x - 0.19 * z);
      let last: number | null = null;
      poses.push((seconds, still, wind) => {
        if (!parent.visible) return;
        const stamp = still ? null : seconds;
        if (last === stamp) return;
        last = stamp;
        // More than a breeze bends them over, and the gusts work on top of that.
        const gale = Math.max(0, (wind - CALM) / (1 - CALM));
        for (let i = 0; i < placements.length; i++) {
          const site = placements[i];
          if (!site) continue;
          const offset = phase[i] ?? 0;
          // A pulse crosses dry banks between lulls. Underwater the longer
          // stroke reverses smoothly, with no wind-driven flutter.
          const wet = site.foot[1] < 0;
          const gust = Math.max(0, Math.cos(0.96 * seconds - offset * 0.32));
          const angle = still
            ? 0
            : wet
              ? 0.125 * Math.sin(1.28 * seconds - offset)
              : 0.13 * gale +
                0.018 * Math.sin(1.43 * seconds - offset) +
                (1 + 1.1 * gale) * gust * gust * (0.065 + 0.024 * Math.sin(4.1 * seconds - offset));
          // Rebuild from the authored placement. Never accumulate rotations.
          transform.makeRotationY(site.yaw);
          if (!still) transform.premultiply(tilt.makeRotationZ(-angle));
          transform.scale(scale.setScalar(site.height));
          batch.setMatrixAt(i, transform.setPosition(...site.foot));
        }
        batch.instanceMatrix.needsUpdate = true;
      });
      batches.push(batch);
      parent.add(batch);
    }
  }
  function setLevel(level: 0 | 1) {
    levels[0].visible = level === 0;
    levels[1].visible = level === 1;
  }
  setLevel(0);
  let disposed = false;
  return {
    group,
    setLevel,
    pose(seconds: number, still: boolean, wind = CALM) {
      if (disposed) return;
      for (const apply of poses) apply(seconds, still, wind);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const batch of batches) {
        batch.geometry.dispose();
        batch.dispose();
      }
      material.dispose();
      group.clear();
    },
  };
}
