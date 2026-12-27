import {
  CircleGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';
import {
  audioCueId,
  SYSTEM_ORDER,
  type AirSample,
  type GameServices,
  type GameSystem,
  type Unsubscribe,
  type Vec3,
} from '../contracts';

/** Gas that has collected under a roof of rock, down to the level of `at`. */
export interface GasDome {
  readonly at: Vec3;
  readonly r: number;
  readonly top: number;
  /** It is held by something with walls, and not by rock that goes on all round. */
  readonly walled?: boolean;
}

const VIEW = 95;
/** From this far under it, the skin of the water is what somebody swims up to. */
const UNDER = 2.2;

/** Where the gas is at a point, for the world to answer with. Null outside it. */
export function gasAt(domes: readonly GasDome[], [x, y, z]: Vec3): AirSample | null {
  for (const {
    at: [cx, level, cz],
    r,
    top,
    walled,
  } of domes)
    if (y > level - UNDER && y < (walled ? top : top + 1) && Math.hypot(x - cx, z - cz) < r)
      return { level, stale: false };
  return null;
}

/** The only air in deep rooms: pockets of it overhead, with a skin of water like a silver mirror. */
export class RoofGas implements GameSystem {
  readonly id = 'roof-gas';
  readonly order = SYSTEM_ORDER.gameplay + 1;
  private services: GameServices | null = null;
  private readonly off: Unsubscribe[] = [];
  private readonly time = { value: 0 };
  private readonly skins: InstancedMesh<CircleGeometry, ShaderMaterial>;
  private breathing = false;

  constructor(
    private readonly domes: readonly GasDome[],
    private readonly still: () => boolean,
    /** They had no air at all until now, and gasp for it anyway. */
    private readonly gasping: () => boolean = () => false,
  ) {
    const disc = new CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    this.skins = new InstancedMesh(disc, mirror(this.time), domes.length);
    this.skins.name = 'roof-gas-skins';
    this.skins.frustumCulled = false;
    this.skins.visible = false;
    for (const [i, { at, r, walled }] of domes.entries()) {
      // It runs on into the rock all round, so that the two always meet.
      const wide = r + (walled ? 0.08 : 1.5);
      this.skins.setMatrixAt(
        i,
        new Matrix4().makeScale(wide, 1, wide).setPosition(new Vector3(...at)),
      );
    }
  }

  init(services: GameServices): void {
    this.services = services;
    const release = services.world.addAirPocket?.({ sample: (at) => gasAt(this.domes, at) });
    if (release) this.off.push(release);
    services.render.add(this.skins, 'effects');
  }

  update(dt: number): void {
    const { services } = this;
    if (!services || services.clock.paused) return;
    const { x, y, z } = services.render.camera.position;
    this.skins.visible = this.domes.some(
      ({ at }) => Math.hypot(at[0] - x, at[1] - y, at[2] - z) < VIEW,
    );
    if (!this.still()) this.time.value = (this.time.value + dt) % 3600;
    // The first breath in one of them is worth hearing.
    const air = gasAt(this.domes, [x, y, z]);
    const breathing = !!air && y > air.level;
    if (breathing && !this.breathing && !this.gasping())
      services.bus.emit('audio:cue', { cue: audioCueId('sounding_gasp'), position: null });
    this.breathing = breathing;
  }

  dispose(): void {
    for (const release of this.off.splice(0)) release();
    this.services?.render.remove(this.skins);
    this.services = null;
    this.skins.geometry.dispose();
    this.skins.material.dispose();
    this.skins.dispose();
  }
}

/** Water seen against gas. From below it throws back whatever light there is. From above it is dark. */
function mirror(time: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    name: 'roof-gas-skin',
    side: DoubleSide,
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: {
      ...UniformsUtils.clone(UniformsLib.fog),
      time,
      silver: { value: new Color(0xcfeef2) },
      deep: { value: new Color(0x0c2f38) },
    },
    vertexShader: /* glsl */ `
      varying vec3 spot;
      varying float away;
      varying float rim;
      void main() {
        vec4 place = modelMatrix * instanceMatrix * vec4(position, 1.0);
        spot = place.xyz;
        rim = length(position.xz);
        vec4 view = viewMatrix * place;
        away = -view.z;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 silver, deep;
      uniform float time;
      #ifdef FOG_EXP2
        uniform float fogDensity;
        uniform vec3 fogColor;
      #endif
      varying vec3 spot;
      varying float away;
      varying float rim;
      // Swells that cross each other at odd angles, bent by slower ones, so that nothing repeats.
      float ripple(vec2 p, float fine) {
        p += vec2(
          1.7 * sin(0.23 * p.y + 0.11 * time) + 0.6 * sin(0.61 * p.x - 0.4 * p.y),
          1.5 * sin(0.19 * p.x - 0.13 * time + 1.7) + 0.7 * sin(0.53 * p.y + 0.47 * p.x));
        float h = 0.62 * sin(dot(p, vec2(0.71, 0.29)) + 0.55 * time)
          + 0.44 * sin(dot(p, vec2(-0.43, 1.12)) - 0.7 * time + 2.1);
        return h + fine * (0.24 * sin(dot(p, vec2(1.93, -0.88)) + 1.1 * time + 0.7)
          + 0.15 * sin(dot(p, vec2(1.31, 2.74)) - 1.5 * time)
          + 0.08 * sin(dot(p, vec2(-4.1, 2.3)) + 2.1 * time + 4.0));
      }
      void main() {
        vec2 p = spot.xz;
        // Far off the small ones run together, and would only flicker.
        float fine = exp(-away * 0.035);
        float here = ripple(p, fine);
        vec2 lean = vec2(ripple(p + vec2(0.08, 0.0), fine), ripple(p + vec2(0.0, 0.08), fine)) - here;
        vec3 normal = normalize(vec3(-lean.x * 1.5, 1.0, -lean.y * 1.5));
        vec3 look = normalize(cameraPosition - spot);
        float under = step(cameraPosition.y, spot.y);
        float facing = abs(dot(normal, look));
        // From below everything outside a narrow cone comes back down off it.
        float back = 1.0 - smoothstep(0.62, 0.86, facing);
        float glint = pow(smoothstep(-0.3, 1.5, here), 3.0);
        vec3 colour = mix(deep, silver, under * (0.16 + 0.34 * back + 0.4 * glint)
          + (1.0 - under) * (0.05 + 0.3 * pow(1.0 - facing, 3.0) + 0.12 * glint));
        // In the halls over the deep there is only what grows there to throw back.
        colour *= mix(vec3(0.2, 0.42, 0.4), vec3(1.0), smoothstep(-318.0, -345.0, spot.y));
        float alpha = mix(0.86, 0.94, back) * (1.0 - smoothstep(0.97, 1.0, rim));
        #ifdef FOG_EXP2
          colour = mix(fogColor, colour, exp(-fogDensity * fogDensity * away * away));
        #endif
        gl_FragColor = vec4(colour, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
