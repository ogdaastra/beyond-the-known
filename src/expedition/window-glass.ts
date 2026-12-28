import {
  AdditiveBlending,
  AlwaysStencilFunc,
  Color,
  DoubleSide,
  EqualStencilFunc,
  ReplaceStencilOp,
  ShaderMaterial,
  type Texture,
  type Vector2,
  type Vector4,
} from 'three';
import { DOOR_HALF } from './habitat-shapes';

/** What all that is seen in one pane has in common. */
export interface InPane {
  /** Its mark. Whatever is mirrored in it is drawn on that mark alone. */
  readonly mark: number;
  /** The plane of the glass in the world, facing the room. */
  readonly pane: { value: Vector4 };
  /** How clearly the pane shows it. */
  readonly clear: { value: number };
}

/** The night in the windows behind them, which would be holes round their head if it was black. */
const NIGHT = new Color().setRGB(0.2, 0.29, 0.29);

const own = `
  uniform vec4 pane;
  uniform float clear;
  varying vec3 at;
  // Only what is on this side of the glass can be seen in it, and that lies beyond it now.
  void beyond() { if (dot(vec4(at, 1.0), pane) > 0.0) discard; }
`;
const marked = ({ mark }: InPane) =>
  ({ stencilWrite: true, stencilRef: mark, stencilFunc: EqualStencilFunc }) as const;

/** The pane itself: it puts down its mark, and the night, for the rest to be drawn over. */
export const paneMaterial = ({ mark, clear }: InPane) =>
  new ShaderMaterial({
    uniforms: { clear, night: { value: NIGHT } },
    side: DoubleSide,
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    stencilWrite: true,
    stencilRef: mark,
    stencilFunc: AlwaysStencilFunc,
    stencilZPass: ReplaceStencilOp,
    vertexShader: `
      void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float clear;
      uniform vec3 night;
      void main() { gl_FragColor = vec4(night * clear, 1.0); }`,
  });

/** Walls, lamps and furniture. Those that `slide` are doors, as in `interiorMaterial`. */
export const roomMaterial = (within: InPane, light: { value: Color }, slide = false) =>
  new ShaderMaterial({
    uniforms: { pane: within.pane, clear: within.clear, light },
    vertexColors: true,
    toneMapped: false,
    ...marked(within),
    vertexShader: `
      varying vec3 at, tint;
      void main() {
        tint = color.rgb;
        vec4 place = vec4(position, 1.0);
        #ifdef USE_INSTANCING_COLOR
          tint *= instanceColor.rgb;
        #endif
        #ifdef USE_INSTANCING
          ${
            slide
              ? `float shut = max(length(instanceMatrix[2].xyz), 0.0001);
          place.z = min(place.z + ${DOOR_HALF.toFixed(3)} * (1.0 - shut), 0.0) / shut;`
              : ''
          }
          place = instanceMatrix * place;
        #endif
        place = modelMatrix * place;
        at = place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: `${own}
      uniform vec3 light;
      varying vec3 tint;
      void main() { beyond(); gl_FragColor = vec4(clear * sqrt(tint * light), 1.0); }`,
  });

/**
 * The lamps are over their head and to one side, and the room is behind them. So one half of a face
 * is in the shade, as in any window at night, and their outline is what stands out.
 */
export const figureMaterial = (within: InPane, light: { value: Color }) =>
  new ShaderMaterial({
    uniforms: { pane: within.pane, clear: within.clear, light },
    vertexColors: true,
    toneMapped: false,
    ...marked(within),
    vertexShader: `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 at, tint, out_;
      void main() {
        tint = color;
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        out_ = mat3(modelMatrix) * objectNormal;
        vec4 place = modelMatrix * vec4(transformed, 1.0);
        at = place.xyz;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    fragmentShader: `${own}
      uniform vec3 light;
      varying vec3 tint, out_;
      void main() {
        beyond();
        vec3 n = normalize(out_);
        vec3 from = normalize(vec3(0.0, 1.0, 0.0) + 0.75 * cross(pane.xyz, vec3(0.0, 1.0, 0.0)) + 0.5 * pane.xyz);
        float key = max(0.0, 0.25 + 0.75 * dot(n, from));
        float rim = pow(1.0 - abs(dot(n, pane.xyz)), 3.0) * (0.5 + 0.5 * n.y);
        vec3 lamp = light * vec3(1.0, 0.86, 0.68) * (0.4 + 2.6 * key * key + 1.3 * rim);
        gl_FragColor = vec4(clear * sqrt(tint * lamp), 1.0);
      }`,
  });

/** Lays the picture over the glass of a home. */
export const sheenMaterial = (uniforms: {
  image: { value: Texture | null };
  size: { value: Vector2 };
  power: { value: number };
}) =>
  new ShaderMaterial({
    uniforms,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
    toneMapped: false,
    fog: false,
    vertexShader: `
      varying vec3 out_, way;
      void main() {
        vec4 place = modelMatrix * vec4(position, 1.0);
        out_ = mat3(modelMatrix) * normal;
        way = place.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * place;
      }`,
    // A little soft, evenly to every side. Fewer points further apart would show it several times.
    fragmentShader: `
      uniform sampler2D image;
      uniform vec2 size;
      uniform float power;
      varying vec3 out_, way;
      void main() {
        float facing = -dot(normalize(out_), normalize(way));
        // From out there, the window of another room gives back the sea and not this one.
        if (facing < 0.0) discard;
        vec2 at = gl_FragCoord.xy / size;
        vec2 off = vec2(0.6) / vec2(textureSize(image, 0));
        vec3 one = texture2D(image, at + off).rgb
          + texture2D(image, at - off).rgb
          + texture2D(image, at + vec2(-off.x, off.y)).rgb
          + texture2D(image, at + vec2(off.x, -off.y)).rgb;
        float gives = 1.0 + 1.6 * pow(1.0 - facing, 4.0);
        gl_FragColor = vec4(0.25 * one * power * gives, 1.0);
      }`,
  });
