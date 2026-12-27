import {
  BufferAttribute,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Matrix4,
  Mesh,
  ShaderMaterial,
  Vector3,
  type Object3D,
} from 'three';
import type { Arm } from './arm';
import { FINGERS, THUMB } from './arm-model';

const MANY = 48;
/** Metres below the eyes at which nobody sees a drop any more. */
const GONE = -0.62;
const FALL = 9.8;

/** Where water gathers on an arm before it lets go, as a point on one of its joints. */
const ENDS: readonly (readonly [bone: number, at: readonly [number, number, number]])[] = [
  ...FINGERS.map((first) => [first + 2, [0, 0, -0.02]] as const),
  [THUMB + 2, [0, 0, -0.024]],
];
/** From the middle of the palm: the heel of the hand, and the lowest part of the sleeve behind it. */
const EDGES = [
  [0, -0.036, 0.03],
  [0, -0.04, 0.12],
  [0, -0.045, 0.19],
] as const;

interface Drop {
  /** Of which arm and which end of it, while it still hangs there. */
  arm: 0 | 1;
  end: number;
  hangs: number;
  long: number;
  size: number;
  alive: boolean;
  readonly at: Vector3;
  readonly speed: Vector3;
}

/**
 * The sea that runs off somebody's sleeves. A drop gathers at a fingertip or under a cuff, grows
 * until it is too heavy, and falls straight down, however they turn or walk on. One draw, and none
 * at all when they are dry.
 */
export class Drips {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly drops: readonly Drop[] = Array.from({ length: MANY }, () => ({
    ...({ arm: 0, end: 0, hangs: 0, long: 1, size: 1, alive: false } as const),
    ...{ at: new Vector3(), speed: new Vector3() },
  }));
  private readonly place = new InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
  private readonly goes = new InstancedBufferAttribute(new Float32Array(MANY * 3), 3);
  private readonly light = { value: new Color(0.8, 0.86, 0.9) };
  private readonly before = new Matrix4();
  private readonly moved = new Matrix4();
  private readonly back = new Matrix4();
  private readonly into = new Matrix4();
  private readonly down = new Vector3();
  private readonly tip = new Vector3();
  private known = false;
  private due = 0;

  constructor() {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
    );
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('place', this.place.setUsage(DynamicDrawUsage));
    geometry.setAttribute('goes', this.goes.setUsage(DynamicDrawUsage));
    geometry.instanceCount = 0;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        name: 'drips',
        ...{ transparent: true, depthWrite: false, toneMapped: false, side: DoubleSide },
        uniforms: { light: this.light },
        vertexShader: /* glsl */ `
          attribute vec4 place;
          attribute vec3 goes;
          varying vec2 at;
          void main() {
            at = position.xy;
            vec4 seen = modelViewMatrix * vec4(place.xyz, 1.0);
            vec3 way = (modelViewMatrix * vec4(goes, 0.0)).xyz;
            float fast = length(way);
            // A drop that hangs is round, and one that falls is drawn out by how fast it goes.
            vec3 along = fast > 0.001 ? way / fast : vec3(0.0, -1.0, 0.0);
            vec3 across = normalize(cross(along, seen.xyz));
            float wide = place.w;
            seen.xyz += across * at.x * wide + along * at.y * wide * (1.15 + 1.6 * fast);
            gl_Position = projectionMatrix * seen;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 light;
          varying vec2 at;
          void main() {
            // Round at the lower end, and drawn to a point at the other.
            float narrow = mix(1.0, 0.45, smoothstep(0.1, -1.0, at.y));
            float r = length(vec2(at.x / narrow, at.y));
            if (r > 1.0) discard;
            // A lens turns what is behind it upside down: bright below, dark above, and a glint.
            vec3 c = light * mix(0.34, 1.05, smoothstep(-0.7, 0.8, at.y + 0.25 * at.x));
            c += light * 1.5 * smoothstep(0.34, 0.1, length(at - vec2(-0.3 * narrow, -0.15)));
            gl_FragColor = vec4(c, (1.0 - smoothstep(0.72, 1.0, r)) * (0.42 + 0.5 * r * r));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.name = 'drips';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 31;
    this.mesh.visible = false;
  }

  private from(arms: readonly [Arm, Arm], drop: Drop, out: Vector3): Vector3 {
    const { bones, palm } = arms[drop.arm].model;
    const end = ENDS[drop.end];
    const bone: Object3D | undefined = end && bones[end[0]];
    if (end && bone) return bone.localToWorld(out.set(...end[1])).applyMatrix4(this.into);
    const [x, y, z] = EDGES[drop.end - ENDS.length] ?? EDGES[0];
    return palm.localToWorld(out.set(x, y, z)).applyMatrix4(this.into);
  }

  /**
   * `runs` is how much there is still to drip, from 0 to 1, and `eyes` where they are in the world.
   * What the drops are drawn among moves with those, and the drops do not.
   */
  update(
    dt: number,
    runs: number,
    arms: readonly [Arm, Arm],
    eyes: Matrix4,
    light: Color | undefined,
  ): void {
    const { mesh, drops, place, goes, before, moved, back, down, tip } = this;
    const { parent } = mesh;
    const wants = runs > 0.02;
    if (!parent || dt <= 0 || (!wants && !mesh.visible)) {
      if (dt > 0) this.known = false;
      return;
    }
    parent.updateWorldMatrix(true, false);
    this.into.copy(parent.matrixWorld).invert();
    // How far they have moved since the last frame, as they see it now.
    back.copy(eyes).invert();
    moved.multiplyMatrices(back, before);
    const jumps = !this.known || tip.setFromMatrixPosition(moved).length() > 1;
    before.copy(eyes);
    this.known = true;
    down.set(0, -1, 0).transformDirection(back);
    if (light) this.light.value.copy(light).multiplyScalar(0.95);
    // Strings of it at first, then a drop here and there.
    this.due += wants ? dt * (1.2 + 44 * runs ** 3) : 0;
    let shown = 0;
    for (const drop of drops) {
      if (!drop.alive) {
        if (this.due < 1) continue;
        this.due--;
        drop.alive = true;
        drop.arm = Math.random() < 0.5 ? 0 : 1;
        drop.end = Math.floor(Math.random() * (ENDS.length + EDGES.length));
        drop.long = drop.hangs = (0.12 + 0.7 * Math.random()) * (1.25 - runs);
        drop.size = 0.0014 + 0.0014 * Math.random();
        drop.speed.set(0, 0, 0);
      }
      if (drop.hangs > 0) {
        drop.hangs -= dt;
        // Where it is now, and a little of how fast the hand swings when it lets go.
        this.from(arms, drop, tip);
        if (drop.hangs < drop.long - dt * 1.5 && drop.hangs <= 0)
          drop.speed
            .subVectors(tip, drop.at)
            .multiplyScalar(0.5 / dt)
            .clampLength(0, 0.8);
        drop.at.copy(tip);
      } else if (jumps) drop.alive = false;
      else {
        // It stays where it is in the world while they go on.
        const fast = drop.speed.length();
        drop.at.applyMatrix4(moved);
        if (fast > 0) drop.speed.transformDirection(moved).multiplyScalar(fast);
        drop.speed.addScaledVector(down, FALL * dt);
        drop.at.addScaledVector(drop.speed, dt);
        if (drop.at.y < GONE || drop.at.z > 0) drop.alive = false;
      }
      if (!drop.alive) continue;
      const grown = drop.hangs > 0 ? Math.sqrt(1 - drop.hangs / drop.long) : 1;
      place.setXYZW(shown, drop.at.x, drop.at.y, drop.at.z, drop.size * grown);
      goes.setXYZ(shown, drop.speed.x, drop.speed.y, drop.speed.z);
      shown++;
    }
    this.due = Math.min(this.due, 1);
    place.needsUpdate = goes.needsUpdate = true;
    mesh.geometry.instanceCount = shown;
    mesh.visible = shown > 0;
  }

  forget(): void {
    for (const drop of this.drops) drop.alive = false;
    this.mesh.visible = this.known = false;
    this.due = 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
