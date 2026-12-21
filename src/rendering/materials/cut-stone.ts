import {
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Shape,
  Vector2,
} from 'three';

type Point = [number, number];

/** Stack cut profiles into one opaque surface. Project the broad faces and
 * edge grain separately so the shared cliff scan wraps even a narrow lip. */
export function cutStone() {
  const positions: number[] = [],
    colours: number[] = [],
    uv: number[] = [];
  function plate(outline: Point[], depth: number, z: number, hex: number, bevel = 0) {
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    const part = new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: bevel > 0,
      bevelSegments: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    const p = part.getAttribute('position'),
      n = part.getAttribute('normal');
    const tint = new Color(hex);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        w = p.getZ(i) + z;
      positions.push(x, y, w);
      const a = Math.abs(n.getX(i)),
        b = Math.abs(n.getY(i)),
        c = Math.abs(n.getZ(i));
      uv.push((a > Math.max(b, c) ? w : x) / 1.65, (b > Math.max(a, c) ? w : y) / 1.65);
      const value = 0.8 + n.getY(i) * 0.2 + c * 0.2;
      colours.push(tint.r * value, tint.g * value, tint.b * value);
    }
    part.dispose();
  }
  function bar(
    x: number,
    y: number,
    width: number,
    height: number,
    depth: number,
    z: number,
    hex: number,
  ) {
    const u = width / 2;
    plate(
      [
        [x - u, y],
        [x + u, y],
        [x + u, y + height],
        [x - u, y + height],
      ],
      depth,
      z,
      hex,
    );
  }
  function build() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    return geometry;
  }
  return { plate, bar, build };
}
