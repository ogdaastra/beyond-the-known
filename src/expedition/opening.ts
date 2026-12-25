import { Float32BufferAttribute, Sphere, type BufferGeometry, type Material } from 'three';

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
