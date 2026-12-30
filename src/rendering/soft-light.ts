import {
  BufferGeometry,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';

/**
 * Lines of the smaller and smaller pictures that the light is spread in, and of the one that comes
 * out. The largest has under a twentieth of the points of the whole picture, so all of them together
 * cost next to nothing. They do not follow its resolution, so the light does not jump with that.
 */
const [NEAR, WIDE, WIDEST, RESULT] = [288, 72, 18, 144] as const;
/** Places between each point and the sun that are looked at for its rays. */
const RAYS = 12;

/** Where the rays come from in the picture, from 0 to 1 each way, and how strong they are. */
export interface Rays {
  readonly x: number;
  readonly y: number;
  readonly power: number;
}

const VERTEX = `
  varying vec2 at;
  void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/**
 * Spreads the light of the finished picture. The result has, in linear light, what bright things and
 * the sun give to whatever is next to them, and in its alpha how bright it is all round each point,
 * as the screen shows it.
 */
export function createSoftLight() {
  const make = (lines: number) =>
    Object.assign(
      new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
      }),
      { lines },
    );
  const [near, wide, widest, result] = [make(NEAR), make(WIDE), make(WIDEST), make(RESULT)];
  const image = { value: null as Texture | null };
  const texel = { value: new Vector2() };
  /** The first one also writes down, in the alpha, how much light each place gives to others. */
  const least = { value: 0.3 };
  const own = { value: 0 };
  const shrink = (first: boolean) =>
    new ShaderMaterial({
      uniforms: { image, texel, least, own },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      vertexShader: VERTEX,
      fragmentShader: `
        varying vec2 at;
        uniform sampler2D image;
        uniform vec2 texel;
        uniform float least, own;
        vec4 look(vec2 off) {
          vec4 c = texture2D(image, at + off * texel * 0.25);
          ${
            first
              ? `// What is held is lit from close by, and pale. It would shine like a lamp at night.
          float was = c.a;
          c.rgb *= c.rgb;
          float light = dot(c.rgb, vec3(0.3, 0.59, 0.11));
          c.a = light * smoothstep(least, least + 0.5, sqrt(light)) * (1.0 - own * was);`
              : ''
          }
          return c;
        }
        void main() {
          gl_FragColor = 0.25 * (look(vec2(-1.0, -1.0)) + look(vec2(1.0, -1.0))
            + look(vec2(-1.0, 1.0)) + look(vec2(1.0, 1.0)));
        }`,
    });
  const [first, next] = [shrink(true), shrink(false)];
  const sun = { value: new Vector3() };
  const reach = { value: 0 };
  const gather = new ShaderMaterial({
    uniforms: {
      near: { value: near.texture },
      wide: { value: wide.texture },
      widest: { value: widest.texture },
      steps: { value: [new Vector2(), new Vector2()] },
      size: { value: new Vector2() },
      sun,
      reach,
    },
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: VERTEX,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D near, wide, widest;
      uniform vec2 steps[2], size;
      uniform vec3 sun;
      uniform float reach;
      float bright(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
      vec4 four(sampler2D from, vec2 by) {
        return 0.25 * (texture2D(from, at + by) + texture2D(from, at - by)
          + texture2D(from, at + vec2(by.x, -by.y)) + texture2D(from, at + vec2(-by.x, by.y)));
      }
      // Of all the light there, the part that it gives away.
      vec3 given(vec4 c) { return c.rgb * min(1.0, c.a / max(bright(c.rgb), 0.0001)); }
      // The smallest picture has few points, so it takes a smooth curve through them.
      vec4 smoothed(sampler2D from) {
        vec2 p = at * size - 0.5, f = fract(p);
        p -= f;
        vec2 f2 = f * f, f3 = f2 * f;
        vec2 a = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, d = f3 / 6.0;
        vec2 b = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
        vec2 low = a + b, high = 1.0 - low;
        vec2 from0 = (p - 0.5 + b / low) / size, from1 = (p + 1.5 + d / high) / size;
        return low.y * (low.x * texture2D(from, from0) + high.x * texture2D(from, vec2(from1.x, from0.y)))
          + high.y * (low.x * texture2D(from, vec2(from0.x, from1.y)) + high.x * texture2D(from, from1));
      }
      void main() {
        vec4 around = smoothed(widest);
        vec3 spread = 0.55 * given(four(near, steps[0] * 1.5)) + 0.45 * given(four(wide, steps[1] * 0.75))
          + reach * given(around);
        if (sun.z > 0.0) {
          // Whatever stands before the sun and the bright sky round it leaves a dark ray behind it.
          vec3 rays = vec3(0.0);
          vec2 way = sun.xy - at;
          float wide_ = steps[1].y / steps[1].x;
          for (int i = 0; i < ${RAYS}; i++) {
            float part = (float(i) + 0.5) / ${RAYS.toFixed(1)};
            vec2 off = way * (1.0 - part);
            off.x *= wide_;
            vec2 place = at + way * part;
            vec2 inside = step(vec2(0.0), place) * step(place, vec2(1.0));
            vec3 one = texture2D(near, place).rgb;
            rays += one * smoothstep(0.12, 0.5, bright(one)) * exp(-5.0 * dot(off, off)) * inside.x * inside.y;
          }
          way.x *= wide_;
          spread += rays * sun.z * exp(-1.6 * length(way)) / ${RAYS.toFixed(1)};
        }
        gl_FragColor = vec4(spread, sqrt(bright(around.rgb)));
      }`,
  });
  const triangle = new BufferGeometry().setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
  );
  const sheet = new Mesh(triangle, first);
  sheet.frustumCulled = false;
  const scene = new Scene();
  scene.add(sheet);
  const flat = new OrthographicCamera();

  function fit(aspect: number) {
    for (const one of [near, wide, widest, result]) {
      const width = Math.max(2, Math.round(one.lines * aspect));
      if (one.width !== width || one.height !== one.lines) one.setSize(width, one.lines);
    }
    const { steps, size } = gather.uniforms as {
      steps: { value: [Vector2, Vector2] };
      size: { value: Vector2 };
    };
    steps.value[0].set(1 / near.width, 1 / near.height);
    steps.value[1].set(1 / wide.width, 1 / wide.height);
    size.value.set(widest.width, widest.height);
  }

  return {
    /** Have its shaders built. */
    compile(renderer: WebGLRenderer): void {
      const target = renderer.getRenderTarget();
      // Its own pictures keep light as it is, so they take other shaders than the screen.
      renderer.setRenderTarget(near);
      for (const material of [first, next, gather]) {
        sheet.material = material;
        renderer.compile(scene, flat);
      }
      renderer.setRenderTarget(target);
    },
    /**
     * Spread the light of `picture`. Only what is brighter than `from` on the screen gives any away,
     * and `far` is how much of that goes a long way. With `held` its alpha says what is in the hand.
     * The place that was drawn into before is the one that is drawn into afterwards.
     */
    spread(
      renderer: WebGLRenderer,
      picture: Texture,
      aspect: number,
      from: number,
      far: number,
      held: boolean,
      { x, y, power }: Rays,
    ): Texture {
      fit(aspect);
      least.value = from;
      reach.value = far;
      own.value = held ? 0.9 : 0;
      sun.value.set(x, y, power);
      const { info, autoClear } = renderer;
      const { autoReset } = info;
      const target = renderer.getRenderTarget();
      info.autoReset = renderer.autoClear = false;
      let source = picture;
      for (const [into, material] of [
        [near, first],
        [wide, next],
        [widest, next],
        [result, gather],
      ] as const) {
        image.value = source;
        texel.value.set(1 / into.width, 1 / into.height);
        sheet.material = material;
        renderer.setRenderTarget(into);
        renderer.render(scene, flat);
        source = into.texture;
      }
      renderer.setRenderTarget(target);
      info.autoReset = autoReset;
      renderer.autoClear = autoClear;
      return result.texture;
    },
    dispose() {
      for (const one of [near, wide, widest, result]) one.dispose();
      for (const one of [first, next, gather]) one.dispose();
      triangle.dispose();
    },
  };
}
