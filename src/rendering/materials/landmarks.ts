import { BufferGeometry, Color, Float32BufferAttribute } from 'three';

// Placement brief row order, followed by the two horizon studies. No content lookup.
export const landmarkKeys = [
  'landing',
  'overlook',
  'arc',
  'steps',
  'vent',
  'slab',
  'datum',
  'pool',
  'stalks',
  'shelf',
  'inlay',
  'plinth',
  'cluster',
  'fins',
  'cleft',
] as const;
export type LandmarkKey = (typeof landmarkKeys)[number];

const stone = 0x729190,
  salt = 0xd7d7be,
  joint = 0x233040,
  metal = 0xe29e62,
  patina = 0x55857e;
type Point = [number, number, number];

// One opaque vertex-coloured batch per silhouette. Positive yaw turns +Z toward +X.
export function landmarkGeometry(key: LandmarkKey, level: 0 | 1) {
  const points: number[] = [],
    colors: number[] = [];
  const color = new Color();
  function triangle(a: Point, b: Point, c: Point) {
    points.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) color.toArray(colors, colors.length);
  }
  // Chamfered plan, swept towards a narrower offset crown. Far keeps the same extrema.
  function block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint = stone,
    lean = 0,
    taper = 1,
    yaw = 0,
    crownCut = 0,
  ) {
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    function corner(i: number, top: boolean): Point {
      const sign = i % 8;
      const cut = level === 0 ? 0.68 : 1;
      const u = (sign < 2 || sign > 5 ? 1 : -1) * (sign % 4 === 0 || sign % 4 === 3 ? 1 : cut);
      const v = (sign < 4 ? 1 : -1) * (sign % 4 === 1 || sign % 4 === 2 ? 1 : cut);
      const scale = top ? taper : 1;
      const a = u * w * 0.5 * scale + (top ? lean : 0),
        b = v * d * 0.5 * scale;
      const cutHeight = (Math.abs(crownCut) - u * crownCut) * 0.5;
      return [x + a * cos + b * sin, top ? y + h - cutHeight : y, z + b * cos - a * sin];
    }
    const step = level === 0 ? 1 : 2;
    color.setHex(tint);
    for (let i = 0; i < 8; i += step) {
      const a = corner(i, false),
        b = corner(i + step, false),
        c = corner(i, true),
        e = corner(i + step, true);
      triangle(a, c, e);
      triangle(a, e, b);
      if (i > 0 && i + step < 8) {
        triangle(corner(0, false), a, b);
        triangle(corner(0, true), e, c);
      }
    }
  }
  function ring(radius: number, count: number, h: number, d: number, tint: number) {
    for (let i = 0; i < count; i++) {
      const yaw = (i * Math.PI * 2) / count;
      block(
        radius * Math.sin(yaw),
        0,
        radius * Math.cos(yaw),
        2 * radius * Math.tan(Math.PI / count) * 0.96,
        h,
        d,
        tint,
        0,
        0.92,
        yaw,
      );
    }
  }
  // The horizon sits in haze. Carry the split, the slope of each cut and
  // the deep blue faces through both levels. Thin seams drop out first.
  function blade(x: number, z: number, h: number, width: number, sweep: number, yaw: number) {
    const base = h * 0.32;
    const depth = width * 0.72;
    block(x, 0, z, width * 1.25, base, depth * 1.2, joint, 0, 0.83, yaw);
    for (const side of [-1, 1]) {
      const offset = width * side * 0.25;
      const tall = side === (sweep > 0 ? -1 : 1);
      const rise = (tall ? h : h * 0.87) - base;
      block(
        x + offset * Math.cos(yaw),
        base,
        z - offset * Math.sin(yaw),
        width * 0.49,
        rise,
        depth,
        tall ? 0x295355 : 0x476b68,
        sweep + side * width * 0.14,
        tall ? 0.48 : 0.32,
        yaw,
        -side * h * 0.115,
      );
    }
    // A weathered lamina climbing out of the footing on the approach face.
    block(
      x + depth * 0.34 * Math.sin(yaw),
      0,
      z + depth * 0.34 * Math.cos(yaw),
      width * 0.53,
      h * 0.63,
      depth * 0.51,
      joint,
      sweep * 0.48,
      0.28,
      yaw,
      -h * 0.19,
    );
    if (!level) {
      block(x, base * 0.94, z, width * 1.12, base * 0.06, depth * 1.15, metal, 0, 1, yaw);
      block(
        x - width * 0.39,
        0,
        z + depth * 0.41,
        width * 0.31,
        h * 0.52,
        depth * 0.36,
        patina,
        sweep * 0.28,
        0.46,
        yaw,
        h * 0.12,
      );
    }
  }
  switch (key) {
    case 'landing':
      for (const s of [-1, 1]) {
        block(s * 1.42, 0, 0, 0.55, 0.84, 3, joint, -s * 0.3, 0.85);
        block(s * 1.46, 0.66, 0.38, 0.94, 0.65, 3.3, metal, -s * 0.16, 0.55);
      }
      block(0, 0.48, 0, 2.24, 1.14, 4.7, salt, 0, 0.75);
      block(0, 1.62, 0.24, 1.55, 0.68, 2.26, joint, 0, 0.66);
      break;
    case 'overlook':
      for (const s of [-1, 1]) {
        block(s * 2.5, 0, 0, 3.1, 0.82, 0.78, stone, 0, 0.91, s * 0.22);
        block(
          s * 3.72,
          0.52,
          -0.3,
          1.1,
          s < 0 ? 4.72 : 3.06,
          0.9,
          s < 0 ? salt : patina,
          -s * 0.87,
          0.38,
          s * 0.22,
          s * 0.7,
        );
      }
      block(-3.02, 0.82, -0.24, 0.6, 2.4, 0.6, metal, 0.61, 0.5, -0.17, -0.45);
      break;
    case 'arc':
      // Frame a clear gap three metres across. The two cantilevers stop
      // short of meeting. Low shoulders lead the eye up to a single high cut.
      for (const side of [-1, 1]) {
        const h = side < 0 ? 10.8 : 8.3;
        const x = side * 3.22;
        block(x, 0, 0, 2.45, 1.15, 3.35, joint, 0, 0.92);
        block(x, 1.15, 0, 2.22, 0.21, 3.1, metal, 0, 0.96);
        block(x, 1.36, 0, 2.08, h - 2.36, 2.88, stone, side * 0.5, 0.75);
        block(x + side * 0.5, h - 1, 0, 1.56, 1, 2.16, salt, -side * 0.47, 0.75);
        // A weathered return and a narrow reveal on the approach face.
        block(x - side * 0.64, 1.36, 1.31, 0.26, h * 0.5, 0.51, salt, side * 0.26, 0.68);
        block(x + side * 0.66, 1.36, 1.23, 0.19, h * 0.65, 0.72, metal, side * 0.32, 0.62);
        block(side * 2.5, 5.08, -0.35, 2.05, 1.44, 1.7, patina, -side * 1.16, 0.72);
        block(side * 2.2, 6.52, -0.35, 3.06, 0.19, 1.72, salt, side * 0.07, 0.96);
        block(side * 5.02, 0, -1.14, 1.14, h * 0.58, 1.53, stone, side * 1.3, 0.61);
        block(side * 5.02, 0, 0.42, 1.01, h * 0.38, 1.14, patina, side * 0.69, 0.71);
        block(side * 4.21, 0, -1.43, 0.71, h * 0.83, 0.9, stone, side * 0.92, 0.47);
        if (!level) {
          block(x, 0.73, 0, 2.47, 0.12, 3.4, metal);
          block(x, 1.39, 0, 2.14, 0.09, 2.94, joint);
          block(side * 4.49, 0, 1.65, 0.82, 2.81, 0.86, salt, side * 0.54, 0.44);
          for (let i = 0; i < 3; i++)
            block(x + side * 0.13, 1.71 + i * 0.35, 1.38, 0.66, 0.054, 0.25, patina);
        }
      }
      break;
    case 'steps':
      for (let i = 0; i < 6; i++) {
        const z = i * 0.85 - 2.125;
        block(0, 0, z, 2.1, 0.12 + i * 0.2, 0.83, stone);
        if (!level)
          for (const s of [-1, 1]) block(s * 1.24, 0, z, 0.32, 0.48 + i * 0.2, 0.82, salt);
      }
      if (level)
        for (const s of [-1, 1]) {
          block(s * 1.24, 0, 0, 0.32, 1.48, 5.06, salt, 0, 1, 0, 0.3);
        }
      break;
    case 'vent':
      ring(0.72, 6, 0.17, 0.4, stone);
      block(0, 0, 0, 1.15, 0.04, 1.15, joint);
      for (let i = -2; i <= 2; i++) block(i * 0.19, 0.04, 0, 0.055, 0.05, 0.85, metal);
      break;
    case 'slab':
      block(0, 0, 0, 3.4, 0.29, 2.4, joint, 0.14, 0.91);
      block(0.14, 0.29, 0, 3.08, 0.09, 2.14, stone);
      break;
    case 'datum':
      // The ridge is a narrow leaning fork against the sky, with a clean
      // slot above the alloy seat. Both levels retain the split.
      block(0, 0, 0, 3.2, 0.94, 2.4, joint, 0, 0.88);
      block(0, 0.94, 0, 2.84, 0.32, 2.1, metal, 0, 0.98);
      block(-0.8, 1.26, 0, 1.14, 7.84, 1.54, salt, -0.74, 0.52, 0.16, 1.26);
      block(0.73, 1.26, 0, 1.22, 5.2, 1.54, patina, 0.32, 0.65, -0.1, -1.12);
      block(-0.23, 1.26, 0.6, 0.47, 4.26, 0.58, metal, -0.39, 0.37, 0.08, 0.49);
      block(-0.87, 1.26, -0.89, 1.18, 5.6, 0.87, stone, -0.55, 0.52, 0.16, -0.76);
      block(0.73, 1.26, 0.68, 0.85, 2.1, 0.76, salt, 0.34, 0.64, -0.12, 0.42);
      block(1.21, 0, 0, 0.97, 3.65, 1.75, stone, 0.9, 0.36, -0.05, -0.65);
      break;
    case 'pool':
      ring(2.6, 10, 0.37, 0.82, stone);
      ring(0.44, 6, 0.72, 0.26, joint);
      break;
    case 'stalks':
      for (const x of [-0.42, 0.1, 0.45]) {
        const h = 0.9 + x * 0.58;
        block(x, 0, x * x, 0.065, h, 0.065, joint);
        for (let i = 0; i < 3; i++)
          block(x, h, x * x, 0.085, 0.46, 0.14, patina, 0.32, 0.45, (i * 2 * Math.PI) / 3);
      }
      break;
    case 'shelf':
      block(-0.2, 0, 0, 2.94, 0.35, 1.75, joint, 0.22);
      block(0, 0.35, 0, 4, 0.27, 2.1, stone, -0.1, 0.87);
      break;
    case 'inlay':
      block(0, 0, 0, 1.65, 1.05, 1.27, stone, -0.1, 0.85);
      block(-0.1, 1.05, 0, 1.45, 0.09, 1.1, metal);
      break;
    case 'plinth':
      block(0, 0, 0, 1.6, 0.8, 1, stone, 0, 0.84);
      for (let i = -2; i <= 2; i++) block(i * 0.25, 0.8, 0, 0.12, 0.09, 0.45 + 0.08 * i, metal);
      break;
    case 'cluster':
      block(0, 0, 0, 1.55, 0.07, 1.55, joint);
      for (let i = -1; i <= 1; i++) {
        const x = 1.3 * i,
          z = -1.22 * (1 - i * i);
        const h = i === 0 ? 3.23 : 1.72 - 0.46 * i;
        block(x, 0, z, 0.61, h, 0.66, stone, i * 0.32, 0.74);
        block(x + i * 0.32, h, z, 0.47, 0.32, 0.49, metal, -i * 0.12, 0.84, 0, 0.19);
      }
      break;
    case 'fins':
      // Open two generous windows of sky between the tall western cuts.
      blade(-35, 6, 30, 10, -8, -0.3);
      blade(-21, 1, 50, 13, -10, -0.08);
      blade(0, 0, 58, 16, -4, 0.12);
      blade(17, 4, 34, 10, 6, 0.1);
      blade(24, 13, 43, 9, 6, 0.28);
      break;
    case 'cleft':
      blade(-36, 1, 39, 15, -6, -0.21);
      blade(-18, 6, 48, 27, 11, 0.12);
      blade(14, 2, 36, 20, 10, -0.16);
      blade(33, -4, 29, 14, 18, 0.26);
      break;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  // Project each flat face along its dominant normal in local metres. A
  // triangle owns three vertices, so neighbouring walls need no UV seam split.
  const uv: number[] = [];
  const pigment = geometry.getAttribute('color');
  const mineral = new Color(salt);
  const glaze = new Color(0x87d7ca);
  const edge = new Color(0xffdb9a);
  const stain = new Color(0x172830);
  const normal = geometry.getAttribute('normal');
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const nx = Math.abs(normal.getX(i)),
      ny = Math.abs(normal.getY(i)),
      nz = Math.abs(normal.getZ(i));
    // A damp foot and deposits on upward-facing planes travel with the stone.
    const wet = Math.max(0, 1 - y / (0.55 + 0.12 * Math.sin(3 * x - z)));
    color
      .fromBufferAttribute(pigment, i)
      .lerp(stain, 0.65 * wet)
      .lerp(mineral, 0.24 * Math.max(0, normal.getY(i)) * (1 - wet));
    if (key !== 'fins' && key !== 'cleft') {
      // Carry light around the windward edge without brightening recessed joints.
      const rise = Math.min(1, Math.max(0, (y - 0.75) / 3.4));
      const warm = color.r > color.g * 1.4;
      const trim = warm ? edge : glaze;
      const amount =
        rise * (0.12 + 0.48 * Math.max(0, -normal.getX(i)) + 0.21 * Math.max(0, normal.getY(i)));
      color.lerp(trim, amount);
    }
    pigment.setXYZ(i, color.r, color.g, color.b);
    if (ny >= nx && ny >= nz) uv.push(x / 2.6, z / 2.6);
    else uv.push((nx > nz ? z : x) / 2.6, y / 2.6);
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.computeBoundingBox();
  return geometry;
}
