import {
  BufferGeometry,
  Float32BufferAttribute,
  Sphere,
  type BufferAttribute,
  type InterleavedBufferAttribute,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';

/** Shapes that are made of something that opens. Between two of them each point goes straight on. */
const POSES = 5;

/**
 * One shape for something that opens and shuts. It holds a few poses, and the graphics card moves
 * every point from one to the next, so there are no steps to be seen however slowly it opens.
 * `build` has to make the same points in the same order each time.
 */
export function openingShape(build: (open: number) => BufferGeometry): BufferGeometry {
  const poses = Array.from({ length: POSES }, (_, i) => build(i / (POSES - 1)));
  const whole = poses.at(-1);
  if (!whole) throw new Error('Nothing to open');
  const ball = new Sphere().copy(whole.boundingSphere ?? new Sphere());
  const count = whole.getAttribute('position').count;
  poses.forEach((pose, i) => {
    const position = pose.getAttribute('position');
    if (position.count !== count) throw new Error('A pose has other points than the rest');
    if (pose.boundingSphere) ball.union(pose.boundingSphere);
    if (i > 0) whole.setAttribute(`pose${String(i)}`, withNormals(pose));
  });
  const [shut] = poses;
  if (shut) {
    whole.setAttribute(
      'position',
      new Float32BufferAttribute(shut.getAttribute('position').array, 3),
    );
    whole.setAttribute('normal', new Float32BufferAttribute(shut.getAttribute('normal').array, 3));
  }
  whole.boundingSphere = ball;
  for (const pose of poses) if (pose !== whole) pose.dispose();
  return whole;
}

type Values = BufferAttribute | InterleavedBufferAttribute;
/** Steps in each half of a direction. Both halves together are still a whole number to a float. */
const FINE = 4095;

/** Points with the way each of them faces folded into one number, so that both fit in one place. */
function withNormals(pose: BufferGeometry): Float32BufferAttribute {
  const position: Values = pose.getAttribute('position');
  const normal: Values = pose.getAttribute('normal');
  const values = new Float32Array(position.count * 4);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    const all = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    let [u, v] = [x / all, z / all];
    if (y < 0)
      [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
    const step = (n: number) => Math.round((n * 0.5 + 0.5) * FINE);
    values.set(
      [position.getX(i), position.getY(i), position.getZ(i), step(u) * (FINE + 1) + step(v)],
      i * 4,
    );
  }
  return new Float32BufferAttribute(values, 4);
}

/** A plain copy of such a shape as it stands when it is this far open, written over `into`. */
export function standing(
  shape: BufferGeometry,
  open: number,
  into = new BufferGeometry(),
): BufferGeometry {
  if (into.userData['open'] === open) return into;
  into.userData['open'] = open;
  const at = Math.min(1, Math.max(0, open)) * (POSES - 1);
  const first = Math.min(POSES - 2, Math.floor(at));
  const pose = (i: number) => shape.getAttribute(i ? `pose${String(i)}` : 'position');
  const [from, to] = [pose(first), pose(first + 1)];
  if (!into.hasAttribute('position')) {
    into.setAttribute('position', new Float32BufferAttribute(from.count * 3, 3));
    into.setIndex(shape.index);
  }
  const points = into.getAttribute('position');
  for (let i = 0; i < points.count; i++)
    for (let axis = 0; axis < 3; axis++) {
      const a = from.getComponent(i, axis);
      points.setComponent(i, axis, a + (to.getComponent(i, axis) - a) * (at - first));
    }
  points.needsUpdate = true;
  return into;
}

/** The red of the colour that each one has says how far it is open, from 0 to 1. */
export function openingPaint(material: Material): void {
  const before = material.userData['grow'] as
    ((shader: WebGLProgramParametersWithUniforms) => void) | undefined;
  const names = Array.from({ length: POSES - 1 }, (_, i) => `pose${String(i + 1)}`);
  const step = (i: number) => `clamp(opened - ${i.toFixed(1)}, 0.0, 1.0)`;
  material.defines = { ...material.defines, BTK_OPENS: '' };
  material.userData['grow'] = (shader: WebGLProgramParametersWithUniforms) => {
    before?.(shader);
    shader.vertexShader =
      `attribute vec4 ${names.join(', ')};
      vec3 wayOf(float folded) {
        vec2 f = vec2(floor(folded / ${(FINE + 1).toFixed(1)}), mod(folded, ${(FINE + 1).toFixed(1)}));
        f = f / ${FINE.toFixed(1)} * 2.0 - 1.0;
        vec3 way = vec3(f.x, 1.0 - abs(f.x) - abs(f.y), f.y);
        float under = max(-way.y, 0.0);
        way.xz -= vec2(way.x < 0.0 ? -under : under, way.z < 0.0 ? -under : under);
        return normalize(way);
      }\n` +
      shader.vertexShader
        .replace('#include <color_vertex>', 'vColor = color;')
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          float opened = 0.0;
          #ifdef USE_INSTANCING_COLOR
            opened = instanceColor.r * ${(POSES - 1).toFixed(1)};
          #endif
          ${names.map((name, i) => `objectNormal = mix(objectNormal, wayOf(${name}.w), ${step(i)});`).join('\n')}`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          ${names.map((name, i) => `transformed = mix(transformed, ${name}.xyz, ${step(i)});`).join('\n')}`,
        );
  };
}
