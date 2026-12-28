import {
  Color,
  CustomBlending,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  OneFactor,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  ZeroFactor,
} from 'three';
import type { GameServices, Vec3 } from '../contracts';

/** Metres that a beam can be seen in the water, and half as wide as it is at the end. */
const LONG = 11;
const WIDE = 2.3;

/**
 * Torches, as somebody else sees them from out in the water: a point, the light round it, and the
 * beam. One that looks straight at somebody blinds them. All of them are one draw, and add up.
 */
export class Torches {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  /** Where each is, and how bright. */
  private readonly at: InstancedBufferAttribute;
  private readonly way: InstancedBufferAttribute;
  private count = 0;

  constructor(
    private readonly render: Pick<GameServices['render'], 'add' | 'remove' | 'shine'>,
    private readonly most: number,
  ) {
    const geometry = new InstancedBufferGeometry();
    // Two squares: the first is turned to the eye, and the second lies along the beam.
    const corners = [0, 1].flatMap((kind) =>
      [-1, 1].flatMap((x) => [-1, 1].map((y) => [x, y, kind])),
    );
    geometry.setAttribute('position', new Float32BufferAttribute(corners.flat(), 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3, 4, 6, 5, 5, 6, 7]);
    const dynamic = () => {
      const made = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
      made.setUsage(DynamicDrawUsage);
      return made;
    };
    this.at = dynamic();
    this.way = dynamic();
    geometry.setAttribute('at', this.at);
    geometry.setAttribute('way', this.way);
    geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      name: 'torches',
      transparent: true,
      depthWrite: false,
      fog: true,
      userData: { inSea: true },
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneFactor,
      uniforms: {
        ...UniformsUtils.clone(UniformsLib.fog),
        warm: { value: new Color(0xffd9a0) },
        haze: { value: new Color(0x9fd0c4) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 at, way;
        varying vec3 lie; // Across, along, and which of the two it is.
        varying vec2 power; // How bright, and how straight it looks at them.
        varying float away;
        void main() {
          vec3 off = cameraPosition - at.xyz;
          float far = max(0.01, length(off));
          vec3 toEye = off / far;
          float ahead = dot(way.xyz, toEye);
          float blind = pow(max(0.0, ahead), 26.0);
          power = vec2(at.w, blind);
          lie = position;
          vec3 place = at.xyz;
          away = far;
          if (position.z < 0.5) {
            vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toEye) + vec3(1e-5, 0.0, 0.0));
            vec3 up = cross(toEye, right);
            float size = (0.95 + 2.1 * blind) * way.w;
            // A small light far off is never smaller than what it does to an eye.
            size *= 1.0 + far * 0.022;
            // Whatever holds it does not cut its light in half.
            float fore = min(0.75 * size, 0.4 * far);
            place += (right * position.x + up * position.y) * size * (1.0 - fore / far) + toEye * fore;
          } else {
            lie.y = 0.5 + 0.5 * position.y;
            vec3 across = cross(way.xyz, toEye);
            float side = length(across);
            across /= max(0.02, side);
            place += way.xyz * lie.y * ${LONG.toFixed(1)} * way.w
              + across * position.x * mix(0.1, ${WIDE.toFixed(1)}, lie.y) * way.w;
            // End on it is no beam at all, and the light round the lamp stands for it.
            power.x *= smoothstep(0.12, 0.55, side);
            away = distance(place, cameraPosition);
          }
          if (at.w < 0.0) {
            // Only the water behind somebody, that their light has got into.
            if (position.z > 0.5) power.x = 0.0;
            vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toEye) + vec3(1e-5, 0.0, 0.0));
            place = at.xyz + (right * position.x + cross(toEye, right) * position.y) * way.w - toEye * 0.7;
          }
          gl_Position = abs(at.w) > 0.0 ? projectionMatrix * viewMatrix * vec4(place, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 warm, haze;
        #ifdef FOG_EXP2
          uniform float fogDensity;
        #endif
        varying vec3 lie;
        varying vec2 power;
        varying float away;
        void main() {
          float clear = 1.0;
          #ifdef FOG_EXP2
            // Light gets further than the look of anything, or nobody would ever follow it.
            float path = away * 0.36;
            clear = exp(-fogDensity * fogDensity * path * path);
          #endif
          vec3 light;
          if (power.x < 0.0) {
            float r = min(1.0, length(lie.xy));
            float soft = (1.0 - r * r) * (1.0 - r);
            light = -mix(warm, haze, 0.35 + 0.65 * r) * soft * soft;
          } else if (lie.z < 0.5) {
            float r = length(lie.xy);
            if (r > 1.0) discard;
            float soft = (1.0 - r) * (1.0 - r);
            float core = exp(-420.0 * r * r) * 1.6 + exp(-50.0 * r * r) * 0.28;
            float glare = exp(-300.0 * r * r) * 2.2 + exp(-34.0 * r * r) * 0.55 + soft * soft * 0.3;
            light = warm * (core * (1.0 - power.y) + glare * power.y) + mix(warm, haze, 0.5) * soft * soft * 0.2;
          } else {
            float edge = 1.0 - lie.x * lie.x;
            float along = lie.y;
            light = mix(warm, haze, min(1.0, 0.25 + along)) * edge * edge * 0.3
              * exp(-3.1 * along) * (1.0 - along) * smoothstep(0.0, 0.03, along);
            light *= smoothstep(0.3, 2.2, away);
          }
          gl_FragColor = vec4(light * power.x * clear, 0.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'torches';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    render.add(this.mesh, 'effects');
  }

  begin(): void {
    this.count = 0;
  }

  /** `way` is a unit vector. `size` is how large a lamp it is. */
  light(at: Vec3, way: Vec3, power: number, size = 1): void {
    if (power <= 0.002 || this.count >= this.most) return;
    const i = this.count++;
    this.at.setXYZW(i, at[0], at[1], at[2], power);
    this.way.setXYZW(i, way[0], way[1], way[2], size);
    this.render.shine?.(at, way, power);
  }

  /** The glow of a lamp in the water behind whoever holds it, so that their shape stands against it. */
  glow(at: Vec3, power: number, size: number): void {
    if (power <= 0.002 || this.count >= this.most) return;
    const i = this.count++;
    this.at.setXYZW(i, at[0], at[1], at[2], -power);
    this.way.setXYZW(i, 0, 0, 1, size);
  }

  end(): void {
    const { mesh, count } = this;
    mesh.visible = count > 0;
    mesh.geometry.instanceCount = count;
    if (!count) return;
    for (const attribute of [this.at, this.way]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * 4);
      attribute.needsUpdate = true;
    }
  }

  dispose(): void {
    this.render.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
