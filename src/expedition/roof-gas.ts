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
  } of domes)
    if (y > level - UNDER && y < top + 1 && Math.hypot(x - cx, z - cz) < r)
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
  ) {
    const disc = new CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    this.skins = new InstancedMesh(disc, mirror(this.time), domes.length);
    this.skins.name = 'roof-gas-skins';
    this.skins.frustumCulled = false;
    this.skins.visible = false;
    for (const [i, { at, r }] of domes.entries())
      // It runs on into the rock all round, so that the two always meet.
      this.skins.setMatrixAt(
        i,
        new Matrix4().makeScale(r + 1.5, 1, r + 1.5).setPosition(new Vector3(...at)),
      );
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
    if (breathing && !this.breathing)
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
      float ripple(vec2 p) {
        return sin(p.x * 1.7 + time * 0.9) * sin(p.y * 1.3 - time * 0.7)
          + 0.55 * sin(p.x * 3.1 - p.y * 2.3 + time * 1.3)
          + 0.3 * sin(p.x * 5.3 + p.y * 6.1 - time * 1.9);
      }
      void main() {
        vec2 p = spot.xz;
        float here = ripple(p);
        vec2 lean = vec2(ripple(p + vec2(0.08, 0.0)) - here, ripple(p + vec2(0.0, 0.08)) - here);
        vec3 normal = normalize(vec3(-lean.x * 1.5, 1.0, -lean.y * 1.5));
        vec3 look = normalize(cameraPosition - spot);
        float under = step(cameraPosition.y, spot.y);
        float facing = abs(dot(normal, look));
        // From below everything outside a narrow cone comes back down off it.
        float back = 1.0 - smoothstep(0.62, 0.86, facing);
        float glint = pow(max(0.0, 0.5 + 0.5 * here), 6.0);
        vec3 colour = mix(deep, silver, under * (0.16 + 0.34 * back + 0.4 * glint)
          + (1.0 - under) * (0.05 + 0.3 * pow(1.0 - facing, 3.0) + 0.12 * glint));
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
