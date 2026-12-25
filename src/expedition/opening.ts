import { BufferGeometry, Float32BufferAttribute, Sphere, type Material } from 'three';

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
    if (i > 0) whole.setAttribute(`pose${String(i)}`, position);
  });
  const shut = poses[0]?.getAttribute('position');
  if (shut) whole.setAttribute('position', new Float32BufferAttribute(shut.array, 3));
  whole.boundingSphere = ball;
  for (const pose of poses) if (pose !== whole) pose.dispose();
  return whole;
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
  const before = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  const names = Array.from({ length: POSES - 1 }, (_, i) => `pose${String(i + 1)}`);
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.vertexShader =
      `attribute vec3 ${names.join(', ')};\n` +
      shader.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color, 1.0);').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
          #ifdef USE_INSTANCING_COLOR
            float opened = instanceColor.r * ${(POSES - 1).toFixed(1)};
            ${names
              .map(
                (name, i) =>
                  `transformed = mix(transformed, ${name}, clamp(opened - ${i.toFixed(1)}, 0.0, 1.0));`,
              )
              .join('\n')}
          #endif`,
      );
  };
  material.customProgramCacheKey = () => `${key()}-opening`;
}
